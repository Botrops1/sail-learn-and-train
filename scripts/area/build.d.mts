type Pt = number[];
export function project(
  origin: { latitudeDeg: number; longitudeDeg: number },
  lat: number,
  lon: number,
): number[];
export function joinChains(
  ways: { id: number; nodes: number[] }[],
  nodes: Map<number, Pt>,
): { closed: Pt[][]; open: Pt[][] };
export function closeRings(
  openChains: Pt[][],
  closedRings: Pt[][],
  box: { west: number; east: number; south: number; north: number },
): Pt[][];
export function ringArea(ring: Pt[]): number;
export function simplifyRing(ring: Pt[], tol: number): Pt[];
export function lightOf(
  tags: Record<string, string>,
): { colour: string; character: string; group: number; periodS: number } | null;
export function seamarkOf(
  el: {
    type: string;
    lat?: number;
    lon?: number;
    center?: { lat: number; lon: number };
    tags?: Record<string, string>;
  },
  origin: { latitudeDeg: number; longitudeDeg: number },
): Record<string, unknown> | null;
