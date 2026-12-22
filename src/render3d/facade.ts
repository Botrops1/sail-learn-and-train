import * as THREE from 'three';
import { SCENE } from './sceneConfig';

/** 0 by day … 1 at night: some windows are lit then. The scene sets it once a frame. */
export const townNight = { value: 0 };

const SIZE_OF_INSTANCE = /* glsl */ `
#ifdef USE_INSTANCING
vec3 houseSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
vec3 houseAt = instanceMatrix[3].xyz;
#else
vec3 houseSize = vec3(1.0);
vec3 houseAt = vec3(0.0);
#endif
`;

const HASH = /* glsl */ `
float townHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1137, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
`;

/**
 * Paints windows with shutters, a stone foot and a line under the roof on the walls of houses that
 * are drawn as instances of a unit box (`topY`: the box's upper face before scaling). Nothing is
 * added to the shapes, so a town costs no more triangles.
 */
export function addFacade(material: THREE.MeshStandardMaterial, topY: number): void {
  const f = SCENE.facade;
  const uniforms = {
    uTownNight: townNight,
    uGlass: { value: new THREE.Color(f.glass) },
    uShutters: { value: f.shutters.map((hex) => new THREE.Color(hex)) },
    uLamp: { value: new THREE.Color(f.lamp) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec4 vWall;\nflat varying vec2 vHouse;\nflat varying float vSide;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  ${SIZE_OF_INSTANCE}
  bool end = abs(normal.x) > 0.5;
  // Metres along the wall and below its top, the wall's length and height.
  vWall = vec4(
    (end ? position.z : position.x) * (end ? houseSize.z : houseSize.x),
    (${topY.toFixed(1)} - position.y) * houseSize.y,
    end ? houseSize.z : houseSize.x,
    houseSize.y
  );
  vHouse = floor(houseAt.xz * 0.5);
  vSide = abs(normal.y) > 0.5 ? 0.0 : (end ? 2.0 : 1.0) * (normal.x + normal.z > 0.0 ? 1.0 : -1.0);
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTownNight;
uniform vec3 uGlass;
uniform vec3 uShutters[${f.shutters.length}];
uniform vec3 uLamp;
varying vec4 vWall;
flat varying vec2 vHouse;
flat varying float vSide;
vec3 townLight = vec3(0.0);
${HASH}
/** 1 inside a box of half size b round the point, with a soft edge e. */
float inBox(vec2 p, vec2 b, float e) {
  vec2 d = smoothstep(b + e, b - e, abs(p));
  return d.x * d.y;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
if (abs(vSide) > 0.5) {
  float e = max(fwidth(vWall.x), fwidth(vWall.y)) * 0.7 + 0.005;
  float far_ = smoothstep(0.35, 1.1, e);
  float down = vWall.y - ${f.eavesM.toFixed(2)};
  float row = floor(down / ${f.storeyM.toFixed(2)});
  float columns = max(1.0, floor(vWall.z / ${f.windowEveryM.toFixed(2)}));
  float cell = vWall.z / columns;
  float along = vWall.x + vWall.z * 0.5;
  float column = clamp(floor(along / cell), 0.0, columns - 1.0);
  vec2 p = vec2(along - (column + 0.5) * cell, down - row * ${f.storeyM.toFixed(2)} - ${f.windowMiddleM.toFixed(2)});
  float h = townHash(vec3(column + 7.0 * vSide, row, vHouse.x * 1.7 + vHouse.y));
  float house = townHash(vec3(vHouse, 3.0));
  vec2 pane = vec2(${(f.windowM[0] / 2).toFixed(2)}, ${(f.windowM[1] / 2).toFixed(2)});
  float here = step(0.0, down) * step(vWall.y, vWall.w - 0.9) * step(h, 0.9);
  vec3 shutter = uShutters[int(floor(house * ${(f.shutters.length - 0.01).toFixed(2)}))];
  // Frame, glass with a lighter sky at its foot, the shadow of the lintel; then the shutters.
  float frame = inBox(p, pane + 0.1, e) * here;
  float glass = inBox(p, pane, e) * here;
  float bars = max(1.0 - smoothstep(0.02, 0.02 + e, abs(p.x)), 1.0 - smoothstep(0.02, 0.02 + e, abs(p.y + 0.15)));
  vec3 wall = diffuseColor.rgb;
  // Weather: a little darker towards the foot, uneven plaster.
  wall *= 0.94 + 0.1 * townHash(vec3(floor(vWall.xy * 1.3), house)) - 0.12 * smoothstep(0.55, 1.0, vWall.y / vWall.w);
  wall *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.35, vWall.y));
  wall = mix(wall, vec3(0.42, 0.39, 0.34), step(vWall.w - 0.7, vWall.y) * 0.6);
  vec3 withWindow = mix(wall, vec3(0.8, 0.78, 0.72), frame);
  vec3 dark = uGlass * (0.7 + 0.9 * smoothstep(-pane.y, pane.y, p.y)) * (p.y < -pane.y + 0.14 ? 0.5 : 1.0);
  withWindow = mix(withWindow, mix(dark, vec3(0.7), bars * 0.6), glass);
  float open = step(0.3, h);
  float leaf = open > 0.5
    ? inBox(vec2(abs(p.x) - pane.x - 0.1 - pane.x * 0.5, p.y), vec2(pane.x * 0.5, pane.y + 0.04), e)
    : inBox(p, pane + 0.02, e);
  float slats = 0.82 + 0.18 * step(0.5, fract(p.y * 9.0)) * (1.0 - smoothstep(0.02, 0.06, e));
  withWindow = mix(withWindow, shutter * slats, leaf * here);
  // A front door in the middle of the long walls, under a small light-coloured lintel.
  vec2 atDoor = vec2(along - (floor(columns * 0.5) + 0.5) * cell, vWall.w - ${f.doorFootM.toFixed(2)} - vWall.y);
  float hasDoor = step(abs(vSide), 1.5) * step(vSide * (house - 0.5), 0.0);
  float around = inBox(atDoor - vec2(0.0, 1.15), vec2(0.68, 1.27), e) * hasDoor;
  float door = inBox(atDoor - vec2(0.0, 1.05), vec2(0.5, 1.05), e) * hasDoor;
  withWindow = mix(withWindow, vec3(0.78, 0.75, 0.68), around);
  withWindow = mix(withWindow, shutter * 0.75, door);
  // Far away a window is less than a pixel: only its average is left.
  diffuseColor.rgb = mix(withWindow, wall * 0.84, far_);
  townLight = uLamp * uTownNight * glass * open * step(0.55, townHash(vec3(h * 91.0, house * 37.0, row))) * (1.0 - far_ * 0.6);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += townLight;',
      );
  };
  material.customProgramCacheKey = () => `facade-${topY}`;
}

/** Cut stone on walls and towers of any shape: rows of blocks, each its own shade, weathered below. */
export function addMasonry(material: THREE.MeshStandardMaterial): void {
  const [long, high] = SCENE.facade.blockM;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vStone;\nvarying vec3 vFacing;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvStone = position;\nvFacing = normal;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vStone;\nvarying vec3 vFacing;\n${HASH}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 facing = abs(vFacing);
  vec2 at = facing.y > 0.7 ? vStone.xz : vec2(facing.x > facing.z ? vStone.z : vStone.x, vStone.y);
  float row = floor(at.y / ${high.toFixed(2)});
  float shift = townHash(vec3(row, 3.0, 7.0));
  vec2 block = vec2(at.x / ${long.toFixed(2)} + shift, at.y / ${high.toFixed(2)});
  vec2 width = fwidth(block);
  float seen = 1.0 - smoothstep(0.25, 0.8, max(width.x, width.y));
  float one = townHash(vec3(floor(block), 11.0));
  vec2 joint = smoothstep(vec2(0.0), vec2(0.05, 0.09) + width, fract(block)) * smoothstep(vec2(0.0), vec2(0.05, 0.09) + width, 1.0 - fract(block));
  float shade = (0.84 + 0.3 * one) * mix(0.7, 1.0, joint.x * joint.y);
  diffuseColor.rgb *= mix(0.95, shade, seen);
  // Rain and salt: long pale and dark stains down the wall, darker at the foot.
  float stain = townHash(vec3(floor(at.x * 0.9), 2.0, 5.0)) * 0.6 + townHash(vec3(floor(at.x * 2.3), 8.0, 1.0)) * 0.4;
  diffuseColor.rgb *= 0.93 + 0.14 * stain;
  diffuseColor.rgb *= mix(vec3(0.72, 0.72, 0.68), vec3(1.0), smoothstep(0.0, 5.0, vStone.y));
}`,
      );
  };
  material.customProgramCacheKey = () => 'masonry';
}

/** Rows of tiles on a pitched roof drawn as instances: channels down the slope, courses across it. */
export function addRoofTiles(material: THREE.MeshStandardMaterial): void {
  const f = SCENE.facade;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRoof;\nflat varying vec2 vRoofHouse;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  ${SIZE_OF_INSTANCE}
  // Along the eaves: x on the faces that look to ±z, z on the others.
  vRoof = vec3(abs(normal.x) * houseSize.z > abs(normal.z) * houseSize.x ? position.z * houseSize.z : position.x * houseSize.x, position.y * houseSize.y, abs(normal.y));
  vRoofHouse = houseAt.xz;
}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vRoof;\nflat varying vec2 vRoofHouse;\n${HASH}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec2 tile = vec2(vRoof.x / ${f.tileM[0].toFixed(2)}, vRoof.y / ${f.tileM[1].toFixed(2)});
  vec2 width = fwidth(tile);
  float seen = 1.0 - smoothstep(0.3, 0.9, max(width.x, width.y));
  float one = townHash(vec3(floor(tile), floor(vRoofHouse.x)));
  float wave = 0.5 + 0.5 * cos(6.2831853 * tile.x);
  float course = smoothstep(0.0, 0.25, fract(tile.y));
  float shade = mix(0.88, 1.12, wave) * mix(0.8, 1.0, course) * (0.86 + 0.28 * one);
  diffuseColor.rgb *= mix(0.95, shade, seen) * (0.88 + 0.24 * townHash(vec3(floor(vRoofHouse), 5.0)));
}`,
      );
  };
  material.customProgramCacheKey = () => 'roof-tiles';
}

/** A hipped roof over a 1 × 1 base, 1 high, its ridge along x. */
export function hipRoofGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const r = 0.3;
  const p = [
    [-0.5, 0, -0.5],
    [0.5, 0, -0.5],
    [0.5, 0, 0.5],
    [-0.5, 0, 0.5],
    [-r, 1, 0],
    [r, 1, 0],
  ];
  const faces = [
    [0, 4, 5, 1],
    [2, 5, 4, 3],
    [1, 5, 2],
    [3, 4, 0],
  ];
  const pos: number[] = [];
  for (const f of faces) {
    const tri = f.length === 4 ? [f[0], f[1], f[2], f[0], f[2], f[3]] : f;
    for (const i of tri) pos.push(...(p[i ?? 0] ?? [0, 0, 0]));
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A lamp that is off by day and glows at night. */
export function glowAtNight(material: THREE.MeshStandardMaterial, hex: string): void {
  const uniforms = { uTownNight: townNight, uLamp: { value: new THREE.Color(hex) } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uTownNight;\nuniform vec3 uLamp;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uLamp * uTownNight * 2.5;',
      );
  };
  material.customProgramCacheKey = () => 'night-lamp';
}
