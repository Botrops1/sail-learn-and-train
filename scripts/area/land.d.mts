// Types of the land data step's pure functions (scripts/area/land.mjs), for the unit tests.
export declare const LAND_KINDS: readonly ['wood', 'scrub', 'orchard', 'rock'];
export declare function landKindOf(
  tags: Record<string, string>,
): 'wood' | 'scrub' | 'orchard' | 'rock' | null;
export declare function orientedBox(ring: number[][]): {
  eastM: number;
  northM: number;
  lengthM: number;
  widthM: number;
  angleDeg: number;
  areaM2: number;
} | null;
export declare function buildingHeight(tags: Record<string, string>, areaM2: number): number;
export declare function joinOuterWays(ways: number[][][]): number[][][];
export declare function fromGeojson(geojson: {
  features: {
    geometry: { type: string; coordinates: unknown } | null;
    properties: Record<string, string> | null;
  }[];
}): {
  buildings: { elements: unknown[] };
  areas: { elements: unknown[] };
  trees: { elements: unknown[] };
};
