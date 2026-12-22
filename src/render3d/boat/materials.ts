import * as THREE from 'three';
import { boat } from '../../model/boat';
import type { Detail } from '../../model/settings';
import { sheerAt } from '../../model/hullShape';
import { SCENE } from '../sceneConfig';
import { createDeckShade, type DeckShade } from './deckShade';
import { addShading, type Finish } from './shading';
import { nonSlipTexture, sailSeamTexture, teakTexture } from './textures';

/**
 * Base materials of the boat. partMesh() clones them so each part can be highlighted alone.
 * M3b: at high detail they are physically based (gelcoat with a clear coat, anodised and
 * stainless metal, teak, non-slip deck, sailcloth) and pick up the sky's reflections
 * (scene.environment); at low detail they are cheaper Lambert materials with the same colours
 * and textures.
 */
export interface BoatMaterials {
  /** Gelcoat topsides, with anti-fouling below the waterline and a boot stripe. */
  hull: THREE.Material;
  /** Non-slip deck and coachroof top. */
  deck: THREE.Material;
  teak: THREE.Material;
  /** Smooth white gelcoat: coachroof sides, coamings. */
  gelcoat: THREE.Material;
  /** Line channel covers: light grey moulding, so they stand out from the white deck. */
  cover: THREE.Material;
  /** Black plastic and hard-anodised fittings: clutches, blocks, wheels, winch drums. */
  dark: THREE.Material;
  appendage: THREE.Material;
  /** Silver anodised mast and boom. */
  spar: THREE.Material;
  /** Dark anodised spreaders. */
  spreader: THREE.Material;
  wire: THREE.Material;
  /** Polished stainless: stanchions, pulpits, sprayhood frame, track. */
  fitting: THREE.Material;
  /** Chrome winch tops. */
  chrome: THREE.Material;
  /** M62: the wheel's leather-wrapped rim. */
  leather: THREE.Material;
  /** M50: the mid-grey plate of the mast furling gearbox. */
  gearboxPlate: THREE.Material;
  block: THREE.Material;
  /** M61: the wheel a rope runs on inside a block. */
  sheave: THREE.Material;
  fabric: THREE.Material;
  /** The seats' cushions. */
  cushion: THREE.Material;
  /** Dark, shiny windows in the hull and the cabin's side. */
  window: THREE.Material;
  glass: THREE.Material;
  /** Sailcloth without marks (the gennaker's bag and sock), the mainsail's and the jib's. */
  sail: THREE.Material;
  sailMain: THREE.Material;
  sailJib: THREE.Material;
  /** Telltale ribbons on the port (red) and starboard (green) face of a sail, and a torn sail's tear (M9). */
  telltalePort: THREE.Material;
  telltaleStarboard: THREE.Material;
  tear: THREE.Material;
  /** M33: the dark rubber of the fenders, and the pale line they hang on. */
  fender: THREE.Material;
  fenderLine: THREE.Material;
  /** M41: the dark inside of the thrusters' tunnels. */
  thrusterTunnel: THREE.Material;
  /** M41: the white water jet shown while a thruster runs. */
  thrusterJet: THREE.Material;
}

type Look = {
  color: string;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  map?: THREE.Texture;
  bumpMap?: THREE.Texture;
  bumpScale?: number;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
};

/** A texture that tiles every `u` × `v` metres on geometry whose uv is in metres. */
function tiled(texture: THREE.Texture, u: number, v: number): THREE.Texture {
  const copy = texture.clone();
  copy.repeat.set(1 / u, 1 / v);
  copy.needsUpdate = true;
  return copy;
}

/** The deck edge's height as a + b·x + c·x² (least squares over the hull's length). */
function sheerCurve(): [number, number, number] {
  const { stemX, transomX } = boat.hull;
  const steps = 24;
  // Normal equations of the fit, solved by elimination.
  const rows = [0, 1, 2].map(() => [0, 0, 0, 0]);
  for (let i = 0; i <= steps; i += 1) {
    const x = transomX + ((stemX - transomX) * i) / steps;
    const powers = [1, x, x * x];
    rows.forEach((row, j) => {
      const p = powers[j] ?? 0;
      powers.forEach((q, k) => (row[k] = (row[k] ?? 0) + p * q));
      row[3] = (row[3] ?? 0) + p * sheerAt(x);
    });
  }
  for (let j = 0; j < 3; j += 1) {
    const pivot = rows[j] as number[];
    const d = pivot[j] || 1;
    for (let k = j; k < 4; k += 1) pivot[k] = (pivot[k] ?? 0) / d;
    rows.forEach((row, i) => {
      if (i === j) return;
      const f = row[j] ?? 0;
      for (let k = j; k < 4; k += 1) row[k] = (row[k] ?? 0) - f * (pivot[k] ?? 0);
    });
  }
  return rows.map((row) => row[3] ?? 0) as [number, number, number];
}

export function createMaterials(
  detail: Detail = 'high',
  shade: DeckShade = createDeckShade(boat.dinghy?.cockpit.floorY ?? boat.deck.cockpit.soleY),
): BoatMaterials {
  const c = SCENE.boat;
  const tex = SCENE.textures;
  const high = detail === 'high';
  // Double-sided: hull, deck and sails are open surfaces; three.js flips the normal for back
  // faces, so lighting stays right whichever side is seen.
  const make = (look: Look, finish: Finish = 'plain', options = {}): THREE.Material => {
    const material = plain(look);
    addShading(material, shade, finish, options);
    return material;
  };
  const plain = (look: Look): THREE.Material => {
    const common = {
      color: look.color,
      side: THREE.DoubleSide,
      ...(look.map ? { map: look.map } : {}),
      ...(look.transparent ? { transparent: true, opacity: look.opacity ?? 1 } : {}),
      ...(look.depthWrite === false ? { depthWrite: false } : {}),
    };
    if (!high) return new THREE.MeshLambertMaterial(common);
    const standard = {
      ...common,
      roughness: look.roughness ?? 0.6,
      metalness: look.metalness ?? 0,
      ...(look.bumpMap ? { bumpMap: look.bumpMap, bumpScale: look.bumpScale ?? 1 } : {}),
    };
    return look.clearcoat
      ? new THREE.MeshPhysicalMaterial({
          ...standard,
          clearcoat: look.clearcoat,
          clearcoatRoughness: c.clearcoatRoughness,
        })
      : new THREE.MeshStandardMaterial(standard);
  };

  const hull = make({ color: c.hull, roughness: 0.35, clearcoat: 1 }, 'hull', {
    paint: { sheer: sheerCurve() },
  });
  const cloth: Look = {
    color: c.sail,
    roughness: 0.85,
    map: tiled(sailSeamTexture(), 1, boat.modelDetail.sailPanelHeightM),
    transparent: true,
    opacity: c.sailOpacity,
  };
  const e = c.emblem3d;
  const foot = boat.sails.main.footLength;
  const nonSlip = tiled(nonSlipTexture(), tex.nonSlip.tileM, tex.nonSlip.tileM);
  return {
    hull,
    deck: make({ color: c.deck, roughness: 0.85, bumpMap: nonSlip, bumpScale: 1.2 }),
    teak: make({
      color: '#ffffff',
      roughness: 0.8,
      map: tiled(
        teakTexture(),
        tex.teak.tileLengthM,
        tex.teak.planksPerTile * tex.teak.plankWidthM,
      ),
    }),
    gelcoat: make({ color: c.gelcoat, roughness: 0.3, clearcoat: 0.6 }),
    cover: make({ color: c.channelCover, roughness: 0.4 }),
    dark: make({ color: c.dark, roughness: 0.45 }),
    appendage: make({ color: c.appendage, roughness: 0.75 }),
    spar: make({ color: c.spar, roughness: 0.32, metalness: 0.75 }),
    spreader: make({ color: c.spreader, roughness: 0.4, metalness: 0.5 }),
    wire: make({ color: c.wire, roughness: 0.3, metalness: 0.9 }),
    fitting: make({ color: c.fitting, roughness: 0.22, metalness: 0.72 }),
    chrome: make({ color: c.chrome, roughness: 0.1, metalness: 0.85 }),
    leather: make({ color: c.leather, roughness: 0.85 }),
    gearboxPlate: make({ color: c.gearboxPlate, roughness: 0.5 }),
    block: make({ color: c.block, roughness: 0.5 }),
    sheave: make({ color: c.sheave, roughness: 0.55 }),
    fabric: make({ color: c.fabric, roughness: 0.9 }),
    cushion: make({ color: c.cushion, roughness: 0.95 }),
    window: make({ color: c.window, roughness: 0.12, clearcoat: 1 }, 'window'),
    glass: make({
      color: c.glass,
      roughness: 0.05,
      transparent: true,
      opacity: c.glassOpacity,
      depthWrite: false,
    }),
    sail: make(cloth, 'sail'),
    sailMain: make(cloth, 'sail', {
      marks: {
        stripM: 0,
        strip: 0,
        emblemFromLeechM: foot * (1 - e.heightShare) * e.fromLeechShare,
        emblemRadiusM: Math.min(e.radiusM, foot * 0.16),
      },
    }),
    sailJib: make(cloth, 'sail', {
      marks: { stripM: c.jibStripM, strip: 1, emblemFromLeechM: 0, emblemRadiusM: 0 },
    }),
    telltalePort: make({ color: SCENE.telltales.portColor, roughness: 0.9 }),
    telltaleStarboard: make({ color: SCENE.telltales.starboardColor, roughness: 0.9 }),
    tear: make({ color: SCENE.telltales.tear.color, roughness: 0.9 }),
    fender: make({ color: boat.deckFittings.fenders.colour, roughness: 0.7 }),
    fenderLine: make({ color: boat.deckFittings.fenders.lineColour, roughness: 0.9 }),
    thrusterTunnel: make({ color: SCENE.thrusters.tunnelColour, roughness: 0.6 }),
    thrusterJet: make({
      color: SCENE.thrusters.jetColour,
      roughness: 1,
      transparent: true,
      opacity: SCENE.thrusters.jetOpacity,
      depthWrite: false,
    }),
  };
}
