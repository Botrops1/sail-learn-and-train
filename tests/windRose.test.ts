import { describe, expect, it } from 'vitest';
import type { AppState } from '../src/app/store';
import { roseNow, roseShown } from '../src/app/windRose';
import { parseUrlState } from '../src/app/urlState';
import { pointOfSail } from '../src/model/pointsOfSail';
import { SCENE } from '../src/render3d/sceneConfig';
import { presetPose } from '../src/render3d/cameraPresets';
import { noGoHalfDeg, roseNames, roseRadiusM } from '../src/render3d/windRose';

const at = (query: string): AppState => parseUrlState(query);
const now = (windDeg: number, headingDeg: number) => {
  const state = at('?wd=60&ws=14');
  return roseNow({
    wind: { ...state.wind, dirDeg: windDeg },
    boat: { ...state.boat, headingDeg },
  });
};

describe('the ring of courses on the water (PHASE_DESKTOP_SPEC 9)', () => {
  it('lights the course and the side the rest of the app names, at every angle', () => {
    for (let twa = -179; twa <= 180; twa += 1) {
      const rose = now(120, 120 - twa);
      expect(rose.lit).toBe(pointOfSail(twa).id);
      expect(rose.side).toBe(twa >= 0 ? 'starboard' : 'port');
    }
  });

  it('puts every name at an angle at which she sails that course, on the side of its wind', () => {
    for (const { word, angleDeg, side } of roseNames()) {
      if (word === 'wind') continue;
      // With her bow at a name, the wind stands as far to the other hand.
      const rose = now(0, angleDeg);
      expect(rose.lit, word).toBe(word);
      if (side !== null) expect(rose.side, word).toBe(side);
    }
  });

  it('the red sector ends where the no-go zone ends, on both sides', () => {
    const half = noGoHalfDeg();
    expect(half).toBeGreaterThan(0);
    for (const side of [1, -1]) {
      expect(pointOfSail(side * (half - 0.5)).id).toBe('no_go');
      expect(pointOfSail(side * (half + 0.5)).id).not.toBe('no_go');
    }
  });

  it('stays with the wind: after a tack its place on the map has not turned', () => {
    for (const headingDeg of [315, 45, 180]) {
      expect((headingDeg + now(0, headingDeg).windFromBowDeg + 360) % 360).toBeCloseTo(0);
    }
  });

  it('shows while she sails, not held still, in a calm, on the map, at a berth or anchored', () => {
    expect(roseShown(at('?wd=60&ws=14'))).toBe(true);
    expect(roseShown(at('?wd=60&ws=14&held=1'))).toBe(false);
    expect(roseShown(at('?wd=60&ws=0'))).toBe(false);
    expect(roseShown(at('?wd=60&ws=14&cam=map'))).toBe(false);
    expect(roseShown(at('?pl=marina&pe=2.8&pn=1490.4&hdg=180&ln=sp:2.55,ss:2.55&ws=14'))).toBe(
      false,
    );
    const anchored = 'pl=bay&pe=-1640.0&pn=0.0&hdg=90&ws=14&an=34.0&ax=-1606.0,0.0&as=1';
    expect(at(anchored).anchor.phase).not.toBe('stowed');
    expect(roseShown(at(anchored))).toBe(false);
  });

  it('under engine it needs a sail and 3 knots', () => {
    const query = '?wd=60&ws=14&eng=1';
    expect(at(query).engine.running).toBe(true);
    expect(roseShown(at(`${query}&bs=5`))).toBe(true);
    expect(roseShown(at(`${query}&bs=2`))).toBe(false);
    expect(roseShown(at(`${query}&bs=5&mf=0&jf=0`))).toBe(false);
  });

  it('the Top view stands back far enough for the ring, and only for it', () => {
    const lens = { verticalFovDeg: 40, aspect: 1.6 };
    const half = roseRadiusM() * SCENE.windRose.topFit;
    const close = presetPose('top', lens);
    const wide = presetPose('top', lens, { seaHalfM: half });
    const seen = (height: number) => height * Math.tan((20 * Math.PI) / 180);
    expect(seen(wide.position[1])).toBeGreaterThanOrEqual(half * 0.99);
    expect(seen(close.position[1])).toBeLessThan(half);
    expect(presetPose('top', lens, { seaHalfM: 0 })).toEqual(close);
    expect(presetPose('side-port', lens, { seaHalfM: half })).toEqual(
      presetPose('side-port', lens),
    );
  });
});
