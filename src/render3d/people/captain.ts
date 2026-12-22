import * as THREE from 'three';
import type { Detail } from '../../model/settings';
import { SCENE } from '../sceneConfig';
import { buildFigure, type FigureModel } from './figure';
import { CAPTAIN_LOOK } from './figureLooks';

/**
 * The captain on the boat (PHASE_PEOPLE_SPEC 7.6): the figure, placed and posed each frame from
 * `captainPlacement`, plus an invisible tap area (the pick proxy) so a tap on him opens his card.
 */
export function buildCaptain(detail: Detail): FigureModel {
  const figure = buildFigure(detail, CAPTAIN_LOOK);
  figure.mesh.name = 'captain_body';
  figure.mesh.userData = { partId: 'person_captain', noPick: true };

  const { radiusM, heightM, segments } = SCENE.people.pick;
  const proxy = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusM, radiusM, heightM, segments),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxy.name = 'captain_pick';
  proxy.position.y = heightM / 2;
  proxy.userData = { partId: 'person_captain' };
  figure.object.name = 'captain';
  figure.object.add(proxy);
  return figure;
}
