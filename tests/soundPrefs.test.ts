import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SOUND_PREFS,
  groupSlider,
  groupSliderPatch,
  onSoundPrefs,
  parseSoundPrefs,
  setSoundPrefs,
} from '../src/audio/prefs';

describe('sound prefs (M87)', () => {
  it('a volume that is not a finite number takes the default', () => {
    expect(parseSoundPrefs('{"volume":"loud"}').volume).toBe(50);
    expect(parseSoundPrefs('{"volume":null}').volume).toBe(50);
  });

  it('missing or bad text gives the defaults', () => {
    expect(parseSoundPrefs(null)).toEqual(DEFAULT_SOUND_PREFS);
    expect(parseSoundPrefs('nope')).toEqual(DEFAULT_SOUND_PREFS);
    expect(parseSoundPrefs('[1,2]')).toEqual(DEFAULT_SOUND_PREFS);
  });

  it('clamps and rounds the volume, keeps the other fields', () => {
    expect(parseSoundPrefs('{"on":true,"volume":250}')).toEqual({
      ...DEFAULT_SOUND_PREFS,
      on: true,
      volume: 100,
    });
    const odd = parseSoundPrefs('{"volume":-3,"music":"yes"}');
    expect(odd.volume).toBe(0);
    expect(odd.music).toBe(true);
    expect(parseSoundPrefs('{"volume":42.6}').volume).toBe(43);
  });

  it('setSoundPrefs calls a listener once, synchronously; the unsubscribe stops it; no storage in node', () => {
    const seen: boolean[] = [];
    const off = onSoundPrefs((p) => seen.push(p.on));
    expect(() => setSoundPrefs({ on: true })).not.toThrow();
    expect(seen).toEqual([true]);
    off();
    setSoundPrefs({ on: false });
    expect(seen).toEqual([true]);
  });

  it('the default overall volume is 50 and every group starts at 100', () => {
    expect(DEFAULT_SOUND_PREFS).toMatchObject({
      volume: 50,
      musicVolume: 100,
      surroundingsVolume: 100,
      boatVolume: 100,
    });
  });

  it('keeps the volume saved by an older version, and gives the group volumes their default', () => {
    const old = parseSoundPrefs('{"on":true,"music":true,"volume":70}');
    expect(old.volume).toBe(70);
    expect(old.musicVolume).toBe(100);
  });

  it("clamps, rounds and defaults each group's volume", () => {
    const p = parseSoundPrefs('{"musicVolume":42.6,"surroundingsVolume":-5,"boatVolume":"x"}');
    expect(p.musicVolume).toBe(43);
    expect(p.surroundingsVolume).toBe(0);
    expect(p.boatVolume).toBe(100);
    expect(setSoundPrefs({ musicVolume: 900 }).musicVolume).toBe(100);
    setSoundPrefs({ musicVolume: 100 });
  });

  it('setSoundPrefs clamps the volume', () => {
    expect(setSoundPrefs({ volume: 500 }).volume).toBe(100);
    expect(setSoundPrefs({ volume: Number.NaN }).volume).toBe(50);
    setSoundPrefs({ volume: 50 });
  });

  it('one slider per group: the far left is off and keeps the volume (M167)', () => {
    const prefs = { ...DEFAULT_SOUND_PREFS, musicVolume: 60 };
    expect(groupSlider(prefs, 'music')).toBe(60);
    const off = { ...prefs, ...groupSliderPatch('music', 0) };
    expect(off).toMatchObject({ music: false, musicVolume: 60 });
    expect(groupSlider(off, 'music')).toBe(0);
    expect({ ...off, ...groupSliderPatch('music', 25) }).toMatchObject({
      music: true,
      musicVolume: 25,
    });
  });
});
