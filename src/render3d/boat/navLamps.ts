import * as THREE from 'three';
import { DEG } from '../../model/angles';
import { boat } from '../../model/boat';
import { sheerAt } from '../../model/hullShape';
import { requirePartId } from '../../model/registry';
import { type NavLight, seenFrom } from '../../model/navLights';
import type { Vec3 } from '../../model/vec3';
import { SCENE } from '../sceneConfig';
import { buildGlowPoints } from '../glowPoints';

const ORDER: readonly NavLight[] = ['port', 'starboard', 'stern', 'masthead', 'anchor'];

/** Where each lamp hangs, boat frame. */
export function navLampAt(light: NavLight): Vec3 {
  const n = boat.modelDetail.navLights;
  const mast = boat.rig.mast;
  switch (light) {
    case 'port':
    case 'starboard':
      return [
        n.sideX,
        sheerAt(n.sideX) + n.sideAboveDeckM,
        (light === 'starboard' ? 1 : -1) * n.sideHalfApartM,
      ];
    case 'stern':
      return [n.sternX, sheerAt(n.sternX) + n.sternAboveDeckM, n.sternOutM];
    case 'masthead':
      return [
        mast.x + mast.sectionForeAft / 2 + 0.06,
        mast.footY + (mast.topY - mast.footY) * n.mastheadShare,
        0,
      ];
    case 'anchor':
      return [mast.x, mast.topY + n.anchorAboveMastM, 0];
  }
}

export interface NavLamps {
  object: THREE.Points;
  /** `eye`: the camera in the boat frame. Each lamp is seen only from inside its own arc. */
  update(shown: readonly NavLight[], eye: Vec3): void;
}

/** The boat's navigation lights as glows: red, green and white, each seen from where the rules say. */
export function buildNavLamps(): NavLamps {
  const c = SCENE.night.navLights;
  const glow = buildGlowPoints(
    ORDER.map((light) => ({
      at: navLampAt(light),
      colour: light === 'port' ? c.red : light === 'starboard' ? c.green : c.white,
      sizeM: c.glowM,
    })),
  );
  glow.object.name = 'nav-lamps';
  glow.object.userData = { partId: requirePartId('part_hull'), noPick: true, glows: true };
  return {
    object: glow.object,
    update(shown, eye) {
      glow.setPower(
        ORDER.map((light) => {
          if (!shown.includes(light)) return 0;
          const [x, , z] = navLampAt(light);
          const bearing = Math.atan2(eye[2] - z, eye[0] - x) / DEG;
          return seenFrom(light, bearing) ? 1 : 0;
        }),
      );
    },
  };
}
