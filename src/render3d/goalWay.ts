import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wayShown } from '../app/goal';
import type { AppState } from '../app/store';
import { requirePartId } from '../model/registry';
import { distance } from '../model/route';
import { SCENE } from './sceneConfig';

export interface GoalWayView {
  /** Added to the world group; everything in it is placed relative to the boat. */
  object: THREE.Group;
  /** `heightAt` is the water's: the dots and the flag lie on the drawn waves. */
  update(state: AppState, heightAt: (dEastM: number, dNorthM: number) => number): void;
  /** What is drawn now (for the browser checks). */
  shown(): { dots: number; flag: boolean };
}

/**
 * The way to the goal as yellow dots on the water, and the goal as a flag in a ring, green once
 * she is there (PHASE_GOAL_SPEC 6.6). The dots stand still on the map: every `spacingM` along each
 * leg, fewer and bigger further away. The world group's local x is north and z is east.
 */
export function buildGoalWay(): GoalWayView {
  const c = SCENE.goal;
  const object = new THREE.Group();
  object.name = 'goalWay';

  const dots = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: c.colour,
      transparent: true,
      opacity: c.opacity,
      depthWrite: false,
      fog: false,
    }),
    c.maxDots,
  );
  dots.name = 'goalDots';
  dots.userData.partId = requirePartId('env_goal_way');
  // The instances move every frame: no culling by a stale bounding sphere.
  dots.frustumCulled = false;
  // After the see-through water and its grid lines, which would otherwise be drawn over them.
  dots.renderOrder = 2;
  dots.visible = false;

  const [flagWidthM, flagHeightM] = c.flagM;
  const flagGeometry = mergeGeometries([
    new THREE.CylinderGeometry(c.poleRadiusM, c.poleRadiusM, c.poleM).translate(0, c.poleM / 2, 0),
    new THREE.PlaneGeometry(flagWidthM, flagHeightM).translate(
      flagWidthM / 2,
      c.poleM - flagHeightM / 2,
      0,
    ),
    new THREE.TorusGeometry(c.ringM, c.ringTubeM, 6, 40)
      .rotateX(Math.PI / 2)
      .translate(0, c.aboveM, 0),
  ]);
  const flagMaterial = new THREE.MeshBasicMaterial({
    color: c.colour,
    side: THREE.DoubleSide,
    fog: false,
  });
  const flag = new THREE.Mesh(flagGeometry, flagMaterial);
  flag.name = 'goalFlag';
  flag.userData = {
    partId: requirePartId('env_goal'),
    hitPoints: [[flagWidthM / 2, c.poleM - flagHeightM / 2, 0]],
  };
  flag.visible = false;
  object.add(dots, flag);

  const matrix = new THREE.Matrix4();

  function placeDots(
    state: AppState,
    heightAt: (dEastM: number, dNorthM: number) => number,
  ): number {
    const { goal, boat } = state;
    if (goal === null || !wayShown(state)) return 0;
    let count = 0;
    for (let i = goal.leg; i < goal.legs.length; i += 1) {
      const leg = goal.legs[i];
      if (!leg) continue;
      const length = distance(leg.from, leg.to);
      if (length === 0) continue;
      const ue = (leg.to[0] - leg.from[0]) / length;
      const un = (leg.to[1] - leg.from[1]) / length;
      const e = boat.eastM - leg.from[0];
      const n = boat.northM - leg.from[1];
      // The boat's foot on the leg's line, and the part of the line within `toM` of her.
      const foot = e * ue + n * un;
      const half2 = c.toM ** 2 - (e * un - n * ue) ** 2;
      if (half2 <= 0) continue;
      const half = Math.sqrt(half2);
      const start = Math.max(0, foot - half, i === goal.leg ? foot : 0);
      const end = Math.min(length, foot + half);
      for (let k = Math.ceil(start / c.spacingM); k * c.spacingM <= end; k += 1) {
        const dE = leg.from[0] + ue * k * c.spacingM - boat.eastM;
        const dN = leg.from[1] + un * k * c.spacingM - boat.northM;
        const d = Math.hypot(dE, dN);
        const step = 2 ** Math.max(0, Math.floor(Math.log2(d / c.spacingFromM)));
        if (k % step !== 0) continue;
        if (count >= c.maxDots) return count;
        const radius = Math.max(c.dotRadiusM, d * c.dotPerM);
        matrix.makeScale(radius, 1, radius);
        matrix.setPosition(dN, heightAt(dE, dN) + c.aboveM, dE);
        dots.setMatrixAt(count, matrix);
        count += 1;
      }
    }
    return count;
  }

  return {
    object,
    update(state, heightAt) {
      const count = placeDots(state, heightAt);
      dots.count = count;
      dots.visible = count > 0;
      if (count > 0) {
        dots.instanceMatrix.needsUpdate = true;
        // A tap measures it again for the dots as they lie now.
        dots.boundingSphere = null;
      }
      const { goal, boat } = state;
      if (goal === null) {
        flag.visible = false;
        return;
      }
      const dE = goal.target.eastM - boat.eastM;
      const dN = goal.target.northM - boat.northM;
      const d = Math.hypot(dE, dN);
      flag.visible = d <= c.flagToM;
      if (!flag.visible) return;
      flag.position.set(dN, heightAt(dE, dN), dE);
      flag.scale.setScalar(Math.max(1, Math.min(8, d / 150)));
      // The flag lies across the line of sight from the boat.
      flag.rotation.y = Math.atan2(dN, dE);
      flagMaterial.color.set(goal.done ? c.doneColour : c.colour);
    },
    shown: () => ({ dots: dots.visible ? dots.count : 0, flag: flag.visible }),
  };
}
