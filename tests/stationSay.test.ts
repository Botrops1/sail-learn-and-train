import { describe, expect, it } from 'vitest';
import de from '../content/lang/de/ui.json';
import en from '../content/lang/en/ui.json';
import no from '../content/lang/no/ui.json';
import ru from '../content/lang/ru/ui.json';
import { parseUrlState } from '../src/app/urlState';
import { initialState, type AppState } from '../src/app/store';
import {
  reduceRealistic,
  stationWinch,
  tailSpecs,
  type NoticeKey,
  type RealisticAction,
  type TailNote,
  type TailReport,
} from '../src/model/realistic';
import { cardLines, stationSay } from '../src/ui/stationSay';

const LANGUAGES: Record<string, Record<string, string>> = { en, de, no, ru };
/** The room of the text line: 232 px of 12.5 px text. */
const MAX_CHARS = 36;

/** Every note and notice of the model; `satisfies` fails when one is added without its string. */
const NOTES = Object.keys({
  slipping: 1,
  wrongWay: 1,
  noTurns: 1,
  grabby: 1,
  noLoad: 1,
  tooHeavy: 1,
  cutOutFighting: 1,
  cutOutEnd: 1,
  cutOutBlocked: 1,
  cutOutLoad: 1,
  fullyEased: 1,
  stallFirst: 1,
  stallSecond: 1,
  stuckFighting: 1,
  stuckEnd: 1,
  stuckBlocked: 1,
} satisfies Record<TailNote, 1>);
const NOTICES = Object.keys({
  clutchClosed: 1,
  inSelfTailer: 1,
  winchBusy: 1,
  winchEmpty: 1,
  needTurns: 1,
  staticRope: 1,
  notHere: 1,
  onWinch: 1,
  turnsOn: 1,
  handleElsewhere: 1,
  handleNotIn: 1,
  noSocket: 1,
  gearboxNotHere: 1,
  handleInHand: 1,
  wrongWayJaw: 1,
  closedOnRunning: 1,
  walking: 1,
} satisfies Record<NoticeKey, 1>);

/** The app as a link opens it, at Starboard. */
function at(query: string): AppState {
  const base = initialState();
  const url = parseUrlState(`?mode=realistic&st=starboard&${query}`, base.settings.detail);
  return { ...base, ...url, paused: false };
}

const act = (state: AppState, action: RealisticAction): AppState => ({
  ...state,
  realistic: reduceRealistic(state.realistic, action),
});

/** The same state with one line's report changed. */
function reporting(state: AppState, key: string, change: Partial<TailReport>): AppState {
  const calm: TailReport = {
    loadN: 0,
    haulLoadN: 0,
    holdN: 0,
    motion: 'held',
    speedMps: 0,
    note: null,
    blockers: [],
  };
  const reports = { ...state.realistic.reports, [key]: { ...calm, ...change } };
  return { ...state, realistic: { ...state.realistic, reports } };
}

const say = (state: AppState, selected: string | null) => stationSay(state, 'starboard', selected);

describe("the station card's line of text (M136, PHASE_CONSOLE_SPEC 16.4)", () => {
  const sheet = at('co=a5&wsb=a5.3.t');

  it('1: says what holds the line', () => {
    expect(say(sheet, 'a5').key).toBe('real.say.jaw');
    const winch = stationWinch('starboard') ?? '';
    const free = act(sheet, { type: 'selfTailer', winch, into: false });
    expect(say(free, 'a5').key).toBe('real.say.hand');
    const closed = act(sheet, { type: 'clutch', key: 'a5', open: false });
    expect(say(closed, 'a5').key).toBe('real.say.closed');
    expect(say(sheet, 'a1')).toEqual({
      key: 'real.say.busy',
      params: { line: 'Jib sheet' },
      tone: 'plain',
    });
    expect(say(at(''), null).key).toBe('real.say.choose');
    // Nothing chosen: the winch's own line.
    expect(say(sheet, null).key).toBe('real.say.jaw');
  });

  it('1b: a line of another side, a line that stays shut, and Pause', () => {
    expect(say(at('sel=rope_vang'), null)).toEqual({
      key: 'real.say.elsewhere',
      params: { side: 'Port' },
      tone: 'plain',
    });
    const halyard = tailSpecs().find((s) => s.station === 'starboard' && s.controlId === null);
    expect(say(at(''), halyard?.key ?? '').key).toBe('real.say.static');
    expect(say({ ...sheet, paused: true }, 'a5').key).toBe('real.say.paused');
    // The wheel is chosen like a line, but it is none.
    expect(say(at('sel=part_rudder'), null).key).toBe('real.say.choose');
  });

  it('2: an action that is refused says why', () => {
    const jaw = act(sheet, { type: 'ease', key: 'a5', metres: 0.05 });
    expect(say(jaw, 'a5')).toEqual({ key: 'real.say.notice.inSelfTailer', tone: 'warn' });
    const closed = act(at('wsb=a5.3.t'), { type: 'ease', key: 'a5', metres: 0.05 });
    expect(say(closed, 'a5').key).toBe('real.say.notice.clutchClosed');
    // Another line's refusal is not this line's.
    expect(say(jaw, 'a1').key).toBe('real.say.busy');
    // The self-tailer works the winch's line, so its refusal shows whichever line is chosen.
    const winch = stationWinch('starboard') ?? '';
    const bare = act(at('co=a5&wsb=a5.0.t'), { type: 'selfTailer', winch, into: true });
    expect(say(bare, 'a1').key).toBe('real.say.notice.needTurns');
    const wrong = act(bare, { type: 'turn', winch, delta: -1 });
    const refused = act(wrong, { type: 'selfTailer', winch, into: true });
    expect(say(refused, 'a1').key).toBe('real.say.notice.wrongWayJaw');
  });

  it('3: a line that runs out comes first, but its own note before that', () => {
    const slips = reporting(sheet, 'a5', { motion: 'running', note: 'slipping' });
    expect(say(slips, 'a5')).toEqual({ key: 'real.say.note.slipping', tone: 'warn' });
    const runs = reporting(sheet, 'a1', { motion: 'running' });
    expect(say(runs, 'a5')).toEqual({
      key: 'real.say.running',
      params: { line: 'Mainsheet' },
      tone: 'warn',
    });
    expect(say({ ...runs, paused: true }, 'a5').key).toBe('real.say.runningPaused');
  });

  it('3b: the motor shows its load, the hand does not', () => {
    const hauls = reporting(sheet, 'a5', { motion: 'hauling' });
    expect(say(hauls, 'a5')).toEqual({ key: 'real.say.hauling', tone: 'good' });
    const winches = Object.fromEntries(
      Object.entries(hauls.realistic.winches).map(([id, w]) => [
        id,
        w.tail === 'a5' ? { ...w, button: true, strain: 0.5 } : w,
      ]),
    );
    const motor = { ...hauls, realistic: { ...hauls.realistic, winches } };
    expect(say(motor, 'a5')).toEqual({
      key: 'real.say.haulingLoad',
      params: { kn: '3.5', max: '7.0' },
      tone: 'good',
    });
  });

  it('4: every note and notice has its string, and every text fits the line', () => {
    for (const [code, strings] of Object.entries(LANGUAGES)) {
      for (const note of NOTES) expect(strings[`real.say.note.${note}`], note).toBeTruthy();
      for (const key of NOTICES) expect(strings[`real.say.notice.${key}`], key).toBeTruthy();
      const longest = (keys: string[]) =>
        keys.map((key) => strings[key] ?? '').sort((a, b) => b.length - a.length)[0] ?? '';
      const line = longest(Object.keys(strings).filter((key) => key.startsWith('lines.short.')));
      const side = longest(['port', 'starboard', 'helm'].map((id) => `real.station.${id}`));
      for (const [key, text] of Object.entries(strings)) {
        if (!key.startsWith('real.say.') && !key.startsWith('lines.short.')) continue;
        const full = text
          .replace('{line}', line)
          .replace('{side}', side)
          .replace('{kn}', '10.0')
          .replace('{max}', '7.0');
        expect(full.length, `${code} ${key}: ${full}`).toBeLessThanOrEqual(MAX_CHARS);
      }
    }
  });
});

describe('the rows of the station card (M136, 16.2)', () => {
  const keys = (side: 'port' | 'starboard', stage: AppState['gennaker']['stage']) =>
    cardLines(side, stage).map((spec) => spec.key);

  it('6: the clutches in slot order, the jib roll clutch, then the gennaker sheet', () => {
    expect(keys('port', 0)).toEqual(['b2', 'b3', 'b4', 'b5', 'r1']);
    expect(keys('starboard', 0)).toEqual(['a1', 'a2', 'a3', 'a5']);
    expect(keys('port', 4)).toEqual(['b2', 'b3', 'b4', 'b5', 'r1', 'g1']);
    expect(keys('starboard', 4)).toEqual(['a1', 'a2', 'a3', 'a5', 'g2']);
    for (const side of ['port', 'starboard'] as const) {
      for (const key of keys(side, 4)) {
        for (const strings of Object.values(LANGUAGES)) {
          expect(strings[`lines.short.${key}`], key).toBeTruthy();
        }
      }
    }
  });
});
