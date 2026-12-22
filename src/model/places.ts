import { area, type AreaData } from './area';
import { isSeaSetting, type SeaSetting } from './waves';
import { boat, type BoatData } from './boat';
import { distanceToRect, marinaBounds, marinaGeometry, type MarinaGeometry } from './marina';
import type { HarbourState } from './harbour';
import { berthStart, realHarbour } from './realHarbour';

/**
 * Places the boat can be put in (M42, M45, PHASE7_SPEC 8.3, 11.3; by area, PHASE_REAL_AREA_SPEC
 * 4.2): each area lists its places, each with a kind that says how it behaves. Pure.
 */
export type PlaceId = string;
/** How a place behaves: open water, a marina with our berth in it, a bay. */
export type PlaceKind = 'open' | 'marina' | 'bay';

/** The area's place ids, in file order. */
export function placeIds(a: AreaData = area): PlaceId[] {
  return a.places.map((p) => p.id);
}

export function isPlace(value: string, a: AreaData = area): value is PlaceId {
  return a.places.some((p) => p.id === value);
}

/** The kind of a place of the area; open water for an unknown id. */
export function placeKind(id: PlaceId, a: AreaData = area): PlaceKind {
  return a.places.find((p) => p.id === id)?.kind ?? 'open';
}

/** The area's first place: open water in the Adriatic, Trogir in the real area. */
export function defaultPlace(a: AreaData = area): PlaceId {
  return a.places[0]?.id ?? 'open';
}

/** The Waves setting the place sets, or null. */
function placeSea(id: PlaceId, areaData: AreaData): SeaSetting | null {
  const sea = areaData.places.find((place) => place.id === id)?.sea;
  return sea !== undefined && isSeaSetting(sea) ? sea : null;
}

export interface PlaceStart {
  eastM: number;
  northM: number;
  headingDeg: number;
  /** The Waves setting the place sets, or null when the sea is left as it is. */
  sea: SeaSetting | null;
}

/** Where the boat starts in the place of `h`, and the sea the place sets. */
export function placeStart(h: HarbourState, areaData: AreaData = area): PlaceStart {
  const real = placeKind(h.place, areaData) === 'marina' ? realHarbour(h.traffic, areaData) : null;
  if (real) {
    // The real marina: in our berth, tied up (the lines come from `mooredLines`).
    const gapM = areaData.real?.harbour?.berths.sternGapM ?? 0;
    return { ...berthStart(real, gapM), sea: placeSea(h.place, areaData) };
  }
  const marina = areaData.marina;
  if (marina && placeKind(h.place, areaData) === 'marina') {
    const { fairway } = marinaGeometry(h.layout, h.traffic, areaData);
    const entry = areaData.places.find((place) => place.id === h.place);
    const sea = entry?.sea;
    return {
      eastM: marina.westEndEastM + marina.startInsetM,
      northM: (fairway.north + fairway.south) / 2,
      headingDeg: 90,
      sea: sea !== undefined && isSeaSetting(sea) ? sea : null,
    };
  }
  const entry =
    areaData.places.find((place) => place.id === h.place) ??
    areaData.places.find((place) => place.id === defaultPlace(areaData));
  const sea = entry?.sea;
  return {
    eastM: entry?.eastM ?? 0,
    northM: entry?.northM ?? 0,
    headingDeg: entry?.headingDeg ?? 0,
    sea: sea !== undefined && isSeaSetting(sea) ? sea : null,
  };
}

/**
 * Which solid surroundings act on the boat this frame (PHASE10_SPEC 15.3): the place's own, and
 * the marina or the bay when the boat is near them from any place.
 */
export function solidAround(
  place: PlaceId,
  eastM: number,
  northM: number,
  geometry: MarinaGeometry,
  areaData: AreaData = area,
  data: BoatData = boat,
): { marina: boolean; bay: boolean } {
  const bayData = areaData.bay;
  if (!areaData.marina || !bayData) return { marina: false, bay: false };
  const nearM = data.physics.contact.nearM;
  const coastEast = Math.max(...bayData.coast.map((p) => p[0]));
  return {
    marina: place === 'marina' || distanceToRect(marinaBounds(geometry), eastM, northM) <= nearM,
    bay: place === 'bay' || eastM <= coastEast + nearM,
  };
}
