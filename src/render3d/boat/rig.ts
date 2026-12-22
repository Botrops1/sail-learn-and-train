import * as THREE from 'three';
import { boat, hasFeature, isDinghy } from '../../model/boat';
import {
  CENTRED_BOOM,
  selfTackingTrackEnds,
  shroudSegments as rigShroudSegments,
  spreaderSegments as rigSpreaderSegments,
  vangStrutEnds,
  type BoomPose,
} from '../../model/rigGeometry';
import { backstayRig } from '../../model/backstay';
import { mainsheetBlocks } from '../../model/mainsheet';
import { guideBlockCentre, turningBlockHeading, turningBlockPoint } from '../../model/ropePaths';
import type { Detail } from '../../model/settings';
import { vec3, type Vec3 } from '../../model/vec3';
import type { BoatMaterials } from './materials';
import {
  asThin,
  boxAt,
  cylinderBetween,
  partMesh,
  blockGeometry,
  type BlockGeometry,
  blockMeshes,
  smallPartMesh,
  v3,
  type PickSegment,
} from './parts';

const DEG = Math.PI / 180;

export interface Rig {
  objects: THREE.Object3D[];
  /** Pivot at the gooseneck. */
  boomPivot: THREE.Group;
  /** Swings and pitches the boom and lets the rigid vang strut follow it. */
  setBoomPose(pose: BoomPose): void;
  /** Slides the self-tacking car along its track (z, + = starboard). */
  setCarZ(z: number): void;
}

/** Mast, spreaders, standing rigging, boom and the rig fittings (PHASE1_SPEC 6.1). */
export function buildRig(materials: BoatMaterials, detail: Detail = 'high'): Rig {
  const segments = detail === 'high' ? 24 : 12;
  const boomPivot = buildBoom(materials, segments);
  // M113: the dinghy's kicker is a rope tackle (drawn with the ropes): no rigid strut.
  const vang = isDinghy() ? { tubes: [], follow: () => undefined } : buildVangStrut(materials);
  const setPose = (pose: BoomPose) => {
    setBoomPose(boomPivot, pose);
    vang.follow(pose);
  };
  setPose(CENTRED_BOOM);
  // The jib's track and car, the standing rigging, the mast-foot blocks and the furling gearbox
  // are on the boat only with their feature (PHASE_DINGHY_SPEC 7.5).
  const track = hasFeature('jib') ? buildSelfTackingTrack(materials) : null;
  const standing = hasFeature('standingRigging');
  return {
    objects: [
      buildMast(materials, segments),
      ...(standing ? buildSpreadersAndShrouds(materials) : []),
      ...(standing
        ? [
            buildStay(
              'part_forestay',
              vec3(boat.rig.forestay.bottom),
              vec3(boat.rig.forestay.top),
              materials,
            ),
            ...buildBackstay(materials, segments),
          ]
        : []),
      boomPivot,
      ...vang.tubes,
      buildGooseneck(materials),
      ...(hasFeature('winches') ? buildTurningBlocks(materials) : []),
      ...(hasFeature('cabin') ? buildDeckBlocks(materials, segments) : []),
      ...(hasFeature('mainFurling') ? buildGearbox(materials) : []),
      ...(track ? [buildJibFurler(materials), track.track, track.car] : []),
    ],
    boomPivot,
    setBoomPose: setPose,
    setCarZ(z) {
      if (track) track.car.position.z = z;
    },
  };
}

/**
 * Sets the boom's swing θ (+ = to starboard) and pitch ψ (+ = end up), PHASE1_SPEC 4.
 * Euler order YZX applies the pitch first (around z, negative = end up for an aft-pointing
 * boom), then the swing around y: direction = (−cos ψ cos θ, sin ψ, cos ψ sin θ), as in 8.2.
 */
export function setBoomPose(pivot: THREE.Object3D, pose: BoomPose): void {
  pivot.rotation.set(0, pose.thetaDeg * DEG, -pose.psiDeg * DEG, 'YZX');
}

/** An elliptical tube along y, `foreAft` × `athwart`, from y0 to y1 (in-mast furling section). */
function ellipticalTube(
  x: number,
  y0: number,
  y1: number,
  foreAft: number,
  athwart: number,
  segments: number,
): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(0.5, 0.5, y1 - y0, segments, 1);
  geometry.scale(foreAft, 1, athwart);
  geometry.translate(x, (y0 + y1) / 2, 0);
  return geometry;
}

function buildMast(materials: BoatMaterials, segments: number): THREE.Object3D {
  const m = boat.rig.mast;
  return partMesh(
    'part_mast',
    [ellipticalTube(m.x, m.footY, m.topY, m.sectionForeAft, m.sectionAthwart, segments)],
    materials.spar,
    [
      [
        [m.x, m.footY, 0],
        [m.x, m.topY, 0],
      ],
    ],
  );
}

function buildSpreadersAndShrouds(materials: BoatMaterials): THREE.Object3D[] {
  const spreaderGeometries: THREE.BufferGeometry[] = [];
  const spreaderSegments: PickSegment[] = [];
  const shroudGeometries: THREE.BufferGeometry[] = [];
  const shroudSegments: PickSegment[] = [];
  for (const side of [1, -1] as const) {
    for (const { a, b, radius } of rigSpreaderSegments(side)) {
      spreaderGeometries.push(cylinderBetween(a, b, radius, 8));
      spreaderSegments.push([a, b]);
    }
    for (const { a, b, radius } of rigShroudSegments(side)) {
      shroudGeometries.push(cylinderBetween(a, b, radius, 6));
      shroudSegments.push([a, b]);
    }
  }
  return [
    asThin(partMesh('part_spreader', spreaderGeometries, materials.spreader, spreaderSegments)),
    asThin(partMesh('part_shroud', shroudGeometries, materials.wire, shroudSegments)),
  ];
}

function buildStay(id: string, a: Vec3, b: Vec3, materials: BoatMaterials): THREE.Object3D {
  return asThin(
    partMesh(id, [cylinderBetween(a, b, boat.modelDetail.wireRenderRadius, 6)], materials.wire, [
      [a, b],
    ]),
  );
}

/**
 * The backstay (M34, owner on PR #81): from the masthead to a block low on the stay, then two
 * ends in a V down to the aft face of the rope boxes. One pick target for the three wires, one
 * for the block; both are the backstay.
 */
function buildBackstay(materials: BoatMaterials, segments: number): THREE.Object3D[] {
  const { top, block, legs } = backstayRig();
  const radius = boat.modelDetail.wireRenderRadius;
  const wires: [Vec3, Vec3][] = [
    [top, block],
    [block, legs[0]],
    [block, legs[1]],
  ];
  return [
    asThin(
      partMesh(
        'part_backstay',
        wires.map(([a, b]) => cylinderBetween(a, b, radius, 6)),
        materials.wire,
        wires,
      ),
    ),
    // Not a small fitting: a small mesh with this id would make every tap on the wires win over
    // the small fittings near them in the top view (picking.ts, first rule).
    ...blockMeshes(
      'part_backstay',
      [blockGeometry(block, [0, 0, 1], boat.modelDetail.block.radius, [0, 1, 0], segments)],
      materials,
      { pickSegments: [] },
    ),
  ];
}

/**
 * Boom in a pivot group at the gooseneck. In the group's frame the boom points aft (−x);
 * the three mainsheet boom blocks hang under it, centred on mainsheet.boomDistance.
 */
function buildBoom(materials: BoatMaterials, segments: number): THREE.Group {
  const { boom, mainsheet } = boat.rig;
  const section = boat.modelDetail.boomSection;
  const blockRadius = boat.modelDetail.block.radius;
  const pivot = new THREE.Group();
  pivot.name = 'boomPivot';
  pivot.position.copy(v3(vec3(boom.gooseneck)));
  pivot.add(
    partMesh(
      'part_boom',
      [
        new THREE.CylinderGeometry(0.5, 0.5, boom.length, segments, 1)
          .scale(section.height, 1, section.width)
          .rotateZ(Math.PI / 2)
          .translate(-boom.length / 2, 0, 0),
      ],
      materials.spar,
      [
        [
          [0, 0, 0],
          [-boom.length, 0, 0],
        ],
      ],
    ),
  );
  // Dark end fittings, a little wider than the boom.
  const cap = boat.modelDetail.boomEndCap;
  pivot.add(
    partMesh(
      'part_boom',
      [cap.lengthM / 2, boom.length - cap.lengthM / 2].map((x) =>
        new THREE.CylinderGeometry(0.5, 0.5, cap.lengthM, segments, 1)
          .scale(section.height * cap.widthShare, 1, section.width * cap.widthShare)
          .rotateZ(Math.PI / 2)
          .translate(-x, 0, 0),
      ),
      materials.dark,
    ),
  );
  const spacing = boat.modelDetail.mainsheetBoomBlockSpacing;
  const blocks: Vec3[] = mainsheetBlocks().offsets.map((k) => [
    -mainsheet.boomDistance + k * spacing,
    -section.height / 2 - blockRadius,
    0,
  ]);
  pivot.add(
    ...blockMeshes(
      'fit_mainsheet_boom_blocks',
      blocks.map((p) => blockGeometry(p, [0, 0, 1], blockRadius, [0, 1, 0])),
      materials,
      { hitPoints: blocks },
    ),
  );
  return pivot;
}

function buildGooseneck(materials: BoatMaterials): THREE.Object3D {
  const g = vec3(boat.rig.boom.gooseneck);
  const size = boat.modelDetail.gooseneckSize;
  return smallPartMesh('part_gooseneck', [boxAt(g, [size, size, size])], materials.fitting, [g]);
}

/**
 * Spring-mounted mainsheet deck blocks: each block stands on a short spring that keeps it
 * upright when the sheet is slack (photo mainsheet-german.jpg).
 */
function buildDeckBlocks(materials: BoatMaterials, segments: number): THREE.Object3D[] {
  const d = boat.rig.mainsheet.deckBlocks;
  const radius = boat.modelDetail.block.radius;
  const roof = boat.deck.coachroof.topY;
  const points: Vec3[] = [
    [d.x, d.y, -d.halfZ],
    [d.x, d.y, d.halfZ],
  ];
  const blocks = points.map((p) => {
    const block = blockGeometry(p, [0, 0, 1], radius, [0, -1, 0], segments);
    block.cheeks.push(
      cylinderBetween([p[0], roof, p[2]], [p[0], p[1] - radius, p[2]], radius * 0.45, 8),
    );
    return block;
  });
  return blockMeshes('fit_mainsheet_deck_blocks', blocks, materials, { hitPoints: points });
}

/**
 * In-mast furling gearbox on the mast's aft face (M50, from the owner's photo): a grey plate with
 * the IN/OUT switch window, and below it a round drum with a steel cap and the handle socket
 * facing aft. `rig.mainFurlingGearbox.position` is the centre of the drum's front face. All
 * meshes are the one part; the first (the drum) carries the tap point, its centre.
 */
function buildGearbox(materials: BoatMaterials): THREE.Object3D[] {
  const p = vec3(boat.rig.mainFurlingGearbox.position);
  const m = boat.modelDetail.mainFurlingGearbox;
  const id = 'part_main_furling_gearbox';
  const alongX = (x0: number, x1: number, radius: number): THREE.BufferGeometry =>
    cylinderBetween([x0, p[1], p[2]], [x1, p[1], p[2]], radius, 24);
  const drumEnd = p[0] - m.drum.depth;
  const capEnd = drumEnd - m.cap.depth;
  const socketEnd = capEnd - m.socket.depth;
  const plateTop = p[1] + m.plate.topAboveCentreM;
  const plateAft = p[0] - m.plate.thickness;
  const plateCentre: Vec3 = [p[0] - m.plate.thickness / 2, plateTop - m.plate.height / 2, p[2]];
  const windowCentre: Vec3 = [
    plateAft - 0.001,
    plateTop - m.switchWindow.belowPlateTopM - m.switchWindow.height / 2,
    p[2],
  ];
  return [
    smallPartMesh(id, [alongX(p[0], drumEnd, m.drum.diameter / 2)], materials.dark, [
      [p[0] - m.drum.depth / 2, p[1], p[2]],
    ]),
    partMesh(
      id,
      [boxAt(plateCentre, [m.plate.thickness, m.plate.height, m.plate.width])],
      materials.gearboxPlate,
    ),
    partMesh(
      id,
      [boxAt(windowCentre, [0.002, m.switchWindow.height, m.switchWindow.width])],
      materials.fitting,
    ),
    partMesh(id, [alongX(drumEnd, capEnd, m.cap.diameter / 2)], materials.chrome),
    partMesh(id, [alongX(capEnd, socketEnd, m.socket.diameter / 2)], materials.dark),
  ];
}

function buildJibFurler(materials: BoatMaterials): THREE.Object3D {
  const f = boat.rig.jibFurler;
  const drum = vec3(f.drum);
  const top: Vec3 = [drum[0], drum[1] + f.drumHeight, drum[2]];
  const radius = boat.modelDetail.jibFurlerDrumDiameter / 2;
  const middle: Vec3 = [drum[0], drum[1] + f.drumHeight / 2, drum[2]];
  return smallPartMesh(
    'part_jib_furler',
    [cylinderBetween(drum, top, radius, 16)],
    materials.dark,
    [middle],
  );
}

/**
 * Straight self-tacking track and its car. The car is built around its own origin (on the
 * track's centre line) so sliding it only changes its z; its hit area moves with it.
 */
function buildSelfTackingTrack(materials: BoatMaterials): {
  track: THREE.Object3D;
  car: THREE.Object3D;
} {
  const [portEnd, starboardEnd] = selfTackingTrackEnds();
  const radius = boat.modelDetail.selfTackingTrack.radius;
  const size = boat.modelDetail.selfTackingCar;
  // The car reaches up to the jib sheet's block, where the jib solver measures the sheet.
  const height = boat.rig.selfTackingTrack.sheetBlockHeight - radius;
  const carCentre: Vec3 = [0, radius + height / 2, 0];
  const car = smallPartMesh(
    'fit_self_tacking_car',
    // The car runs athwartships along the track, so its length lies along z.
    [boxAt(carCentre, [size.width, height, size.length])],
    materials.dark,
    [carCentre],
  );
  car.position.set(portEnd[0], portEnd[1], 0);
  return {
    track: partMesh(
      'fit_self_tacking_track',
      // A flat black track whose top is where the car runs.
      [boxAt([portEnd[0], portEnd[1] + radius / 2, 0], [2 * radius, radius, -2 * portEnd[2]])],
      materials.dark,
      [[portEnd, starboardEnd]],
    ),
    car,
  };
}

/**
 * Rigid vang (Selden Rodkicker): a thick tube fixed at the mast point and a thin tube fixed at
 * the boom point, sliding inside each other. Each tube is a unit cylinder along +y, so
 * following the boom only needs a new position, direction and length.
 */
function buildVangStrut(materials: BoatMaterials): {
  tubes: THREE.Object3D[];
  follow(pose: BoomPose): void;
} {
  const size = boat.modelDetail.vangStrut;
  const [restA, restB] = vangStrutEnds(CENTRED_BOOM);
  const tubeLength = size.tubeFraction * v3(restA).distanceTo(v3(restB));
  const unitTube = (diameter: number) => {
    const geometry = new THREE.CylinderGeometry(diameter / 2, diameter / 2, 1, 12);
    geometry.translate(0, 0.5, 0);
    return partMesh('part_vang_strut', [geometry], materials.spar, [
      [
        [0, 0, 0],
        [0, 1, 0],
      ],
    ]);
  };
  const lower = unitTube(size.lowerDiameter);
  const upper = unitTube(size.upperDiameter);
  const up = new THREE.Vector3(0, 1, 0);
  const place = (tube: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) => {
    tube.position.copy(from);
    tube.quaternion.setFromUnitVectors(up, to.clone().sub(from).normalize());
    tube.scale.set(1, tubeLength, 1);
    tube.updateMatrixWorld();
  };
  return {
    tubes: [lower, upper],
    follow(pose) {
      const [a, b] = vangStrutEnds(pose).map(v3) as [THREE.Vector3, THREE.Vector3];
      place(lower, a, b);
      place(upper, b, a);
    },
  };
}

/**
 * Turning blocks around the mast foot, one per line (rig.lineLead.lines): each sheave stands
 * upright in the plane from the mast down to the line's straight run to its guide block, the line
 * coming down from the mast and leaving flat along the roof. M60c: at the end of that run each
 * line turns round a flat guide block (its sheave level, the axle upright) into the channel.
 */
function buildTurningBlocks(materials: BoatMaterials): THREE.Object3D[] {
  const { blockDiameter, cheekGapM, cheekThicknessM } = boat.modelDetail.mastBaseTurningBlocks;
  const radius = blockDiameter / 2;
  const options = { gapM: cheekGapM, cheekThicknessM, shackle: false };
  const points: Vec3[] = [];
  const blocks: BlockGeometry[] = [];
  for (const line of boat.rig.lineLead.lines) {
    const p = turningBlockPoint(line);
    const heading = turningBlockHeading(line);
    const axle: Vec3 = [-heading[2], 0, heading[0]];
    blocks.push(blockGeometry(p, axle, radius, [boat.rig.mast.x - p[0], 0, -p[2]], 12, options));
    points.push(p);
    const guide = guideBlockCentre(line);
    blocks.push(blockGeometry(guide, [0, 1, 0], radius, [0, -1, 0], 12, options));
    points.push(guide);
  }
  return blockMeshes('fit_mast_base_turning_blocks', blocks, materials, { hitPoints: points });
}
