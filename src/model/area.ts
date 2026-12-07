import adriatic from '../../content/areas/adriatic.json';
import type { HorizonLandData } from './horizonLand';
import type { MarinaLayoutId } from './marina';
import type { PlaceId, PlaceKind } from './places';
import type { RealAreaData } from './realArea';
import type { SeabedType } from './seabed';
import type { SeaSetting } from './waves';

/** One place the boat can be put in (M42, PHASE7_SPEC 8.2): open water has a position, the others a sea. */
export interface PlaceData {
  id: PlaceId;
  /** How the place behaves (PHASE_REAL_AREA_SPEC 2): the Adriatic's three ids equal their kinds. */
  kind: PlaceKind;
  eastM?: number;
  northM?: number;
  headingDeg?: number;
  /** The Waves setting the place sets when the boat goes there (checked with `isSeaSetting`). */
  sea?: SeaSetting;
}

/** The marina block of the area file (M42, PHASE7_SPEC 8.2). */
export interface MarinaData {
  quayFaceNorthM: number;
  quayWidthM: number;
  quayHeightM: number;
  westEndEastM: number;
  eastEndEastM: number;
  wallWidthM: number;
  pontoonWidthM: number;
  pontoonHeightM: number;
  depthM: number;
  berthsPerRow: number;
  ourBerth: number;
  sternGapM: number;
  berthZoneM: number;
  startInsetM: number;
  /** M44: how far south of the quay face the lazy line's weight lies, on the bottom, on each north-row berth's centre line. */
  lazyLineLengthM: number;
  /** M45: the marina's water as a rectangle (the depth `depthM` inside it). */
  basin: { west: number; east: number; south: number; north: number };
  /** M45: what the marina's bottom is made of. */
  seabed: SeabedType;
  layouts: Record<MarinaLayoutId, { berthWidthM: number; fairwayM: number }>;
  yachts: { lengthM: number; beamM: number }[];
  /** `busy` takes every berth; the others list the taken berth indices of each row. */
  traffic: { busy: 'all'; half: number[]; empty: number[] };
  /** M59: the "put the fenders out" hint shows when the stern is this close to our berth's rings, backing in with the fenders in the locker. */
  fendersHintM: number;
  fendersHintNote: string;
  /** PHASE10_SPEC 17.4: a moored yacht's lazy line leaves her bow `deckAboveM` above the water and runs ahead and down (`slope` m down per m ahead); a part of our hull within `catchM` to the side of it catches it. */
  bowLine: { deckAboveM: number; slope: number; catchM: number };
  bowLineNote: string;
  /** PHASE10_SPEC 15.2: a made-up rock breakwater round the marina. */
  breakwater: { westM: number; moleWidthM: number; lightInsetM: number; landDepthM: number };
  /** Made-up low buildings behind the quay: [east, north, width, depth, wall height], metres. */
  buildings: readonly (readonly [number, number, number, number, number])[];
}

/** A round patch on the map: a hidden rock or a patch of sea grass (M45, PHASE7_SPEC 11.2). */
export interface BayRock {
  eastM: number;
  northM: number;
  radiusM: number;
  /** Depth over the top of the rock, metres. */
  topDepthM: number;
}

/** The bay block of the area file (M45, PHASE7_SPEC 11.2): depths, seabed, shore rings and buoys. */
export interface BayData {
  /** The land as a polygon (east, north); outside it is water. */
  coast: [number, number][];
  /** Rectangles that make up the land, for contact (each lies inside the coast). */
  landObstacles: { west: number; east: number; south: number; north: number }[];
  /** Depth gained per metre away from the coast. */
  slope: number;
  /** Height gained per metre inland. */
  landSlope: number;
  landMaxHeightM: number;
  rocks: BayRock[];
  weed: { eastM: number; northM: number; radiusM: number }[];
  /** Water this close to the coast is rock. */
  rockShoreM: number;
  rings: [number, number][];
  ringHeightM: number;
  buoys: [number, number][];
  buoyRingHeightM: number;
}

/** A sailing area's data (content/areas/<id>.json; PHASE3_SPEC 6.2, PHASE7_SPEC 8.2). A real area (PHASE_REAL_AREA_SPEC 4.2) has `real` and no marina, bay or made-up horizon land. */
export type AreaData = Omit<typeof adriatic, 'places' | 'marina' | 'bay' | 'horizonLand'> & {
  places: PlaceData[];
  marina?: MarinaData;
  bay?: BayData;
  horizonLand?: HorizonLandData;
  real?: RealAreaData;
};
export const AREAS: Readonly<Record<string, AreaData>> = {
  adriatic: adriatic as unknown as AreaData,
};
export const DEFAULT_AREA_ID = 'adriatic' as const;
/** The areas that can be chosen (the real one's file is loaded on demand by `main.ts`). */
export const AREA_IDS = ['adriatic', 'trogir'] as const;
export type AreaId = (typeof AREA_IDS)[number];

export function isAreaId(value: string): value is AreaId {
  return (AREA_IDS as readonly string[]).includes(value);
}

const ADRIATIC = adriatic as unknown as AreaData;

/**
 * The marina block of an area, or the Adriatic's for an area without one (PHASE_REAL_AREA_SPEC
 * 4.4): pure geometry for code that only acts in the marina; whatever draws the marina or makes
 * it solid checks `areaData.marina` itself.
 */
export function marinaOf(a: AreaData = area): MarinaData {
  return a.marina ?? (ADRIATIC.marina as MarinaData);
}

/** The bay block of an area, or the Adriatic's (as `marinaOf`). */
export function bayOf(a: AreaData = area): BayData {
  return a.bay ?? (ADRIATIC.bay as BayData);
}

/** The area in use: the Adriatic unless `useArea` ran. A live binding: read it at call time, never copy it. */
export let area: AreaData = adriatic as unknown as AreaData;

/** Puts an area in place before the app's modules load (as `useBoat` does for the boat). */
export function useArea(data: AreaData): void {
  area = data;
}

/** True for an area built from real map data. */
export function isRealArea(a: AreaData = area): boolean {
  return a.real !== undefined;
}
