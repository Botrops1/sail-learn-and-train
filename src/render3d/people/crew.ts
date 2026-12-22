import * as THREE from 'three';
import { crewSeat, crewWalk } from '../../model/crew';
import { SCENE } from '../sceneConfig';
import { buildFigure } from './figure';
import { CREW_LOOKS } from './figureLooks';

/**
 * The crew on the Hanse (High detail): two people on the cockpit seats. The first one also takes
 * the lazy line to the bow and walks back. They are not tappable: they have no job of their own.
 */

export interface CrewModel {
  object: THREE.Group;
  /**
   * `aboard`: they sit in the cockpit. `job`: the walk with the lazy line, on which side and how
   * far (0 … 1); it is shown whether or not they are aboard. `t` and `dt` in seconds.
   */
  update(aboard: boolean, job: { side: 1 | -1; share: number } | null, t: number, dt: number): void;
}

export function buildCrew(): CrewModel {
  const object = new THREE.Group();
  object.name = 'crew';
  const figures = CREW_LOOKS.map((look, i) => {
    const figure = buildFigure('high', look);
    figure.mesh.name = `crew_${i + 1}`;
    figure.mesh.userData = { noPick: true };
    figure.mesh.castShadow = true;
    figure.mesh.receiveShadow = true;
    object.add(figure.object);
    return figure;
  });
  let walk: { side: 1 | -1; share: number } | null = null;

  return {
    object,
    update(aboard, job, t, dt) {
      if (job) walk = { ...job };
      else if (walk) {
        const { lengthM } = crewWalk(walk.side, walk.share, true);
        walk.share -= (SCENE.people.crew.walkBackMps * dt) / lengthM;
        if (walk.share <= 0) walk = null;
      }
      figures.forEach((figure, i) => {
        const placement =
          i === 0 && walk ? crewWalk(walk.side, walk.share, job === null) : crewSeat(i);
        // Each at their own moment, so they do not move as one.
        figure.update(placement, !aboard && !(i === 0 && walk), t + 7.3 * i, dt);
      });
    },
  };
}
