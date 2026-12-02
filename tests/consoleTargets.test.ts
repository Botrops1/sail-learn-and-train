import { afterEach, describe, expect, it } from 'vitest';
import { consoleTargets, isExtraTarget } from '../src/app/consoleTargets';
import { isBarRowId, parseRealisticRow } from '../src/app/exerciseBar';
import { exerciseStartLink, parseUrlState } from '../src/app/urlState';
import { initialState, reduce } from '../src/app/store';
import {
  DINGHY,
  HANSE_508,
  boat,
  boatHasControl,
  hasFeature,
  isDinghy,
  useBoat,
} from '../src/model/boat';
import { isControlId } from '../src/model/controls';
import { EXERCISES, exerciseDef, type ExerciseDef } from '../src/model/exercises';
import { keyAction } from '../src/ui/keyboard';

const def = (id: string): ExerciseDef => {
  const found = exerciseDef(id);
  if (!found) throw new Error(`no exercise ${id}`);
  return found;
};

afterEach(() => useBoat(HANSE_508.meta.id, HANSE_508.meta.name, HANSE_508));

/** True if the boat in use has what a target works (11.8 test 6). */
function boatHas(target: string): boolean {
  if (isExtraTarget(target)) return true;
  if (target.startsWith('control:')) {
    const id = target.slice('control:'.length);
    return isControlId(id) && boatHasControl(id);
  }
  if (target.startsWith('autopilot:')) return hasFeature('autopilot');
  if (target === 'engine') return hasFeature('engine');
  if (target === 'thrusters') return boat.hull.thrusters.length > 0;
  if (target === 'fenders' || target.startsWith('line:')) return hasFeature('harbour');
  if (target === 'windlass') return hasFeature('anchor');
  if (target.startsWith('gennaker:')) return hasFeature('gennaker');
  if (target.startsWith('dinghy:') || target === 'capsize:steps') return isDinghy();
  if (target.startsWith('clutch:') || target.startsWith('winch:')) {
    return hasFeature('winches') && parseRealisticRow(target) !== null;
  }
  return false;
}

describe('consoleTargets (M123, PHASE_CONSOLE_SPEC 11.2)', () => {
  it('1: points-of-sail, step 0, Easy', () => {
    expect(consoleTargets(def('points-of-sail'), 0, 'easy')).toEqual([
      'control:ctl_mainsheet',
      'sail:main',
      'sail:jib',
      'wind',
    ]);
  });

  it('2: points-of-sail, step 2, Easy', () => {
    expect(consoleTargets(def('points-of-sail'), 2, 'easy')).toEqual([
      'autopilot:turn',
      'control:ctl_mainsheet',
      'control:ctl_jib_sheet',
      'sail:main',
      'wind',
    ]);
  });

  it('3: set-sails, step 1, Realistic', () => {
    expect(consoleTargets(def('set-sails'), 1, 'realistic')).toEqual([
      'clutch:starboard:a2',
      'winch:starboard:winch_primary_starboard:a3',
    ]);
  });

  it('4: set-sails, step 2, Realistic', () => {
    expect(consoleTargets(def('set-sails'), 2, 'realistic')).toEqual([
      'clutch:starboard:a2',
      'winch:starboard:winch_primary_starboard:a3',
      'autopilot:mode',
      'autopilot:turn',
      'sail:main',
      'wind',
    ]);
  });

  it('5: gennaker-rig, step 0, Easy', () => {
    expect(consoleTargets(def('gennaker-rig'), 0, 'easy')).toEqual(['gennaker:steps']);
  });

  it('a step outside the steps gives nothing', () => {
    expect(consoleTargets(def('points-of-sail'), 99, 'easy')).toEqual([]);
    expect(consoleTargets(def('points-of-sail'), -1, 'easy')).toEqual([]);
  });

  it('6: every step of every exercise names valid targets the boat has', () => {
    expect(EXERCISES.length).toBe(26);
    for (const exercise of EXERCISES) {
      if (exercise.boat === 'dinghy') useBoat(DINGHY.id, DINGHY.name, DINGHY.data);
      else useBoat(HANSE_508.meta.id, HANSE_508.meta.name, HANSE_508);
      exercise.steps.forEach((_, step) => {
        for (const target of consoleTargets(exercise, step, exercise.ropes)) {
          const where = `${exercise.id} step ${step}: ${target}`;
          expect(isBarRowId(target) || isExtraTarget(target), where).toBe(true);
          expect(boatHas(target), where).toBe(true);
        }
      });
    }
  });

  it('8: a Realistic control row without barRealistic becomes its clutch (11.2 rule 2)', () => {
    const base = def('set-sails');
    const [first, second] = base.steps;
    if (!first || !second) throw new Error('set-sails has two steps');
    const handBuilt: ExerciseDef = {
      ...base,
      steps: [
        { ...first, bar: ['control:ctl_jib_sheet'], barRealistic: undefined, check: {} },
        { ...second, bar: ['control:ctl_gennaker_sheet'], barRealistic: undefined, check: {} },
      ],
    };
    expect(consoleTargets(handBuilt, 0, 'realistic')).toEqual(['clutch:starboard:a5']);
    // A line led to a winch with no clutch (the gennaker sheets) gives its winch leads.
    const leads = consoleTargets(handBuilt, 1, 'realistic');
    expect(leads.length).toBeGreaterThan(0);
    for (const target of leads) expect(target).toMatch(/^winch:(port|starboard):[^:]+:g\d+$/);
  });
});

describe('keys during a run on the console (11.6)', () => {
  it('7: → steers during a run on the console, and does nothing off it', () => {
    const opened = parseUrlState(exerciseStartLink('points-of-sail', initialState(), 'easy'));
    // Its link starts with the wind pilot on: switch it off, as the learner does (11.9 check 2).
    const started = reduce(opened, { type: 'exercise', command: 'start' });
    const running = reduce(started, { type: 'autopilot', command: 'off' });
    expect(running.exercise?.status).toBe('running');
    expect(running.autopilot.mode).toBe('off');
    expect(keyAction('ArrowRight', '', false, running, true)).toEqual({
      type: 'setControls',
      values: { ctl_rudder: running.controls.ctl_rudder + running.settings.step },
    });
    expect(keyAction('ArrowRight', '', false, running, false)).toBeNull();
    expect(keyAction('ArrowRight', '', false, running)).toBeNull();
  });
});
