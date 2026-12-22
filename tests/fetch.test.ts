import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import trogirFile from '../content/areas/trogir.json';
import { createStore } from '../src/app/store';
import { parseUrlState, serializeUrlState } from '../src/app/urlState';
import { AREAS, useArea, type AreaData } from '../src/model/area';
import { mapFetchKm } from '../src/model/fetch';
import {
  isSeaSetting,
  seaFetchKm,
  seaSettings,
  significantHeightM,
  waveTrains,
} from '../src/model/waves';

const trogir = trogirFile as unknown as AreaData;
const km = (id: string, fromDeg: number) => {
  const p = trogir.places.find((place) => place.id === id);
  return mapFetchKm(p?.eastM ?? 0, p?.northM ?? 0, fromDeg, trogir);
};
const [BURA, JUGO, MAESTRAL] = [45, 135, 315];

describe('Automatic waves: the fetch from the real map', () => {
  beforeAll(() => useArea(trogir));
  afterAll(() => useArea(AREAS.adriatic as AreaData));

  it('PT-39 the fetch is short behind land and long over open water', () => {
    // Saldun and Nečujam open to the north; the jugo comes over the land behind them.
    expect(km('saldun', JUGO)).toBeLessThan(1);
    expect(km('necujam', JUGO)).toBeLessThan(1);
    expect(km('necujam', BURA)).toBeGreaterThan(3);
    // The Split channel lies open to the south-east for tens of kilometres.
    expect(km('channel', JUGO)).toBeGreaterThan(20);
    // The Trogir channel is narrow: hardly any fetch from any side but the sea's.
    for (const from of [BURA, JUGO, MAESTRAL]) expect(km('trogir', from)).toBeLessThan(1);
    // Past the edge of the map to the south-west lies the open Adriatic.
    expect(mapFetchKm(-8000, -15000, 225, trogir)).toBeCloseTo(150, 0);
  });

  it('PT-39 the same jugo raises big waves outside the islands and none in the harbour', () => {
    const sea = (e: number, n: number) =>
      parseUrlState(`?ar=trogir&sea=auto&wd=135&ws=24&pl=trogir&pe=${e}&pn=${n}`).sea;
    const outside = significantHeightM(waveTrains(sea(-8000, -15000)));
    const harbour = significantHeightM(waveTrains(sea(0, 0)));
    expect(outside).toBeGreaterThan(1.4);
    expect(harbour).toBeLessThan(0.2);
  });

  it('follows the boat, easing in over some seconds', () => {
    const store = createStore(
      parseUrlState('?ar=trogir&sea=auto&wd=135&ws=20&pl=trogir&pe=0&pn=0&held=1'),
    );
    const state = store.getState();
    const before = seaFetchKm(state.sea);
    store.dispatch({
      type: 'load',
      state: { ...state, boat: { ...state.boat, eastM: 5008, northM: -8985 } },
    });
    store.dispatch({ type: 'step', dt: 0.1 });
    const soon = seaFetchKm(store.getState().sea);
    expect(soon).toBeGreaterThan(before);
    expect(soon).toBeLessThan(before + 1);
    for (let i = 0; i < 1200; i += 1) store.dispatch({ type: 'step', dt: 0.1 });
    expect(seaFetchKm(store.getState().sea)).toBeGreaterThan(20);
  });

  it('is offered only on the real map, where every place starts with it, and is in the link', () => {
    expect(seaSettings()[0]).toBe('auto');
    for (const place of trogir.places) expect(place.sea).toBe('auto');
    expect(serializeUrlState(parseUrlState('?ar=trogir&pl=channel'))).toContain('sea=auto');
    useArea(AREAS.adriatic as AreaData);
    expect(isSeaSetting('auto')).toBe(false);
    expect(parseUrlState('?sea=auto').sea.setting).toBe('coastal');
    useArea(trogir);
  });
});
