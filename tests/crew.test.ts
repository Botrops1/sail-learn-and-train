import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { boat } from '../src/model/boat';
import { crewAboard, crewSeat, crewWalk } from '../src/model/crew';
import { deckPoints } from '../src/model/people';
import { buildCrew } from '../src/render3d/people/crew';
import { buildCaptain } from '../src/render3d/people/captain';
import { SCENE } from '../src/render3d/sceneConfig';

describe('the crew', () => {
  it('sit in the cockpit in Easy ropes; in Realistic ropes only With crew', () => {
    expect(crewAboard('easy', null)).toBe(true);
    expect(crewAboard('easy', 'alone')).toBe(true);
    expect(crewAboard('realistic', null)).toBe(false);
    expect(crewAboard('realistic', 'alone')).toBe(false);
    expect(crewAboard('realistic', 'crew')).toBe(true);
  });

  it('have a seat each, on the cushions, facing inboard', () => {
    const { bench } = boat.modelDetail.cockpitFurniture;
    SCENE.people.crew.looks.forEach((_, i) => {
      const seat = crewSeat(i);
      const [x, y, z] = seat.hip ?? [0, 0, 0];
      expect(x).toBeGreaterThan(bench.aftX);
      expect(x).toBeLessThan(bench.fwdX);
      expect(y).toBeGreaterThan(bench.seatY);
      expect(Math.abs(z)).toBeGreaterThan(bench.innerZ);
      expect(seat.faceDeg).toBe(z > 0 ? -90 : 90);
    });
  });

  it('walk the lazy line from the stern to the bow on its side, and back the same way', () => {
    const points = deckPoints();
    for (const side of [1, -1] as const) {
      const from = points[`${boat.people.crewSeats.walkFrom}${side === 1 ? '_s' : '_p'}`];
      expect(crewWalk(side, 0, false).feet).toEqual(from?.at);
      expect(crewWalk(side, 1, false).feet).toEqual(points.bow?.at);
      expect(Math.sign(crewWalk(side, 0.5, false).feet[2])).toBe(side);
      crewWalk(side, 0.4, false).feet.forEach((v, i) =>
        expect(crewWalk(side, 0.4, true).feet[i]).toBeCloseTo(v, 6),
      );
      expect(Math.abs(crewWalk(side, 0.4, false).faceDeg)).toBeLessThan(90);
      expect(Math.abs(crewWalk(side, 0.4, true).faceDeg)).toBeGreaterThan(90);
    }
  });

  it('are drawn when aboard; the one with the lazy line is drawn alone, walks back and is gone', () => {
    const crew = buildCrew();
    const shown = () => crew.object.children.map((c) => c.visible);
    crew.update(true, null, 0, 0);
    expect(shown()).toEqual([true, true]);
    crew.update(false, null, 0, 0.1);
    expect(shown()).toEqual([false, false]);
    crew.update(false, { side: 1, share: 1 }, 0, 0.1);
    expect(shown()).toEqual([true, false]);
    expect(crew.object.children[0]?.position.x).toBeCloseTo(4.85, 6);
    for (let i = 0; i < 50; i += 1) crew.update(false, null, 0, 0.1);
    expect(shown()).toEqual([true, false]);
    expect(crew.object.children[0]?.position.x).toBeLessThan(1);
    for (let i = 0; i < 100; i += 1) crew.update(false, null, 0, 0.1);
    expect(shown()).toEqual([false, false]);
  });

  it('cannot be tapped and stay light to draw', () => {
    let triangles = 0;
    buildCrew().object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      expect(o.userData).toEqual({ noPick: true });
      triangles += o.geometry.getAttribute('position').count / 3;
    });
    expect(triangles).toBeLessThan(20000);
  });
});

describe('the captain at the wheel', () => {
  it('holds the rim with both hands', () => {
    const captain = buildCaptain('high');
    const helm = boat.cockpitHardware.helms.find((h) => h.id === 'helm_starboard');
    const feet = deckPoints().helm_s;
    if (!helm || !feet) throw new Error('no helm');
    captain.update({ feet: feet.at, faceDeg: 0, pose: 'steer', walkedM: 0 }, false, 0, 0);
    captain.object.updateMatrixWorld(true);
    const { gripY, gripZ } = SCENE.people.hands;
    const rim = boat.cockpitHardware.wheelDiameter / 2 - boat.modelDetail.wheel.rimTubeRadius;
    for (const side of ['l', 'r']) {
      const elbow = captain.object.getObjectByName(`elbow_${side}`) as THREE.Object3D;
      const at = elbow.localToWorld(new THREE.Vector3(0, gripY, gripZ));
      const radius = Math.hypot(at.y - boat.cockpitHardware.wheelHubY, at.z - helm.z);
      expect(Math.abs(at.x - helm.x)).toBeLessThan(0.015);
      expect(Math.abs(radius - rim)).toBeLessThan(0.015);
    }
  });
});
