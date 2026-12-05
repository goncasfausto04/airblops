/**
 * Mid-range cover: the aprons beside the fuselage, the north cargo yard, the
 * south tug lane and the backyards behind the ops buildings. Every solid part
 * of a prop has a collider (nothing to walk or shoot through by accident), and
 * entries keep a clear lane.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';
import { HALF_X, OPS } from './layout.js';

/** Open apron between the buildings and the fuselage: mirrored mid-range cover. */
export function apron(B, M) {
  const F = OPS.front;
  [-1, 1].forEach((s) => {
    // Engine fan-cowl half resting on its stand (tall cover)
    const cx = s * 10.5, cz = -5.0;
    B.box(cx, 0.5, cz, 2.6, 1.0, 2.0, M.paint, { tint: 0x2f6aa8, surface: 'metal' });
    B.vis(Assets.getGeo('cowl', () => new THREE.CylinderGeometry(1.1, 1.1, 2.2, 20, 1, true, 0, Math.PI)), M.wing, cx, 1.0, cz, { rz: Math.PI / 2, ry: Math.PI / 2 });
    B.collider(cx, 1.55, cz, 2.2, 1.1, 2.2, 0, { surface: 'metal' });
    // Crate stack
    B.props.crate(s * 11.6, 5.0); B.props.crate(s * 12.8, 4.8); B.props.crate(s * 12.2, 4.9, 1.1, 1.2, 0.4);
    // Sandbag walls flanking each roll-up door: cover for defenders, the doorway itself stays clear
    [-4.3, 4.3].forEach((z) => B.props.sandbags(s * (F - 2.4), z, Math.PI / 2, 2.2));
    // Tool chests, a ground power unit (clear of the lane under the fuselage) and a pallet of drums
    B.props.toolChest(s * 5.6, 8.2, 0.2 * s);
    B.props.toolChest(s * 5.8, -8.4, -0.3 * s, 0x1d4ed8);
    B.props.vehicle(s * 7.5, 4.2, Math.PI / 2, 2.2, 1.3, 0.9, 0x6b7280, { wheel: 0.26 });
    B.props.pallet(s * 14.2, -9.8, 0.2 * s, 1.1);
    B.props.cone(s * 3.6, 10.6); B.props.cone(s * 3.6, -10.6);
  });
}

/** North lane: containers on dollies, container stacks and pallets. */
export function cargoYard(B) {
  const curtains = [0x2a5aa6, 0xc4581c, 0x3f7a34, 0xa8322a];
  [-1, 1].forEach((s, k) => {
    B.props.dolly(s * 4.4, -19.5, Math.PI / 2, curtains[k]);
    B.props.dolly(s * 8.8, -19.5, Math.PI / 2, curtains[k + 2]);
    B.props.uld(s * 15.0, 0, -18.6, 0, curtains[(k + 1) % 4]);
    B.props.uld(s * 15.0, 1.63, -18.4, 0, curtains[(k + 3) % 4]);
    B.props.uld(s * 21.8, 0, -22.4, Math.PI / 2, curtains[k]);
    B.props.uld(s * 29.5, 0, -19.2, s < 0 ? Math.PI : 0, curtains[(k + 2) % 4]);
    B.props.pallet(s * 7.6, -14.8, 0, 1.3);
    B.props.crate(s * 24.5, -13.2, 1.2); B.props.crate(s * 25.6, -13.4);
  });
  B.props.vehicle(0, -22.2, Math.PI / 2, 2.8, 1.5, 0.8, 0xc49a2c, { wheel: 0.33, cab: 1.0 });
}

/** South lane: pushback tug in the middle, baggage carts and belt loaders. */
export function tugLane(B, M) {
  const tug = B.props.vehicle(0, 18.2, Math.PI / 2, 5.6, 2.6, 0.9, 0xd8a31f, { wheel: 0.45 });
  tug.box(0, 1.75, 1.8, 2.2, 1.0, 1.6, M.paint, { tint: 0x1d1c1b, surface: 'metal', bevel: 0.06 });
  [-1, 1].forEach((s) => {
    // Two open baggage carts with luggage
    [0, 2.6].forEach((dx) => {
      const x = s * (10.5 + dx);
      B.box(x, 0.55, 21.2, 2.2, 0.3, 1.4, M.paint, { tint: 0x2a4a80, surface: 'metal', noCol: true });
      [-0.8, 0.8].forEach((lx) => [-0.6, 0.6].forEach((lz) => B.vis(Assets.cylGeo(0.2, 0.2, 0.14, 10), M.rubber, x + lx, 0.2, 21.2 + lz, { rx: Math.PI / 2 })));
      for (let i = 0; i < 3; i++) B.vis(Assets.chamferBox(0.6, 0.38, 0.9, 0.05), M.fabric, x - 0.6 + i * 0.6, 0.9, 21.2, { tint: [0x1c1f26, 0xa83228, 0x2a4a80][i] });
      B.collider(x, 0.6, 21.2, 2.2, 1.2, 1.4, 0, { surface: 'metal' });
    });
    // Belt loader: the inclined conveyor is solid (stepped colliders you can walk up)
    const bx = s * 20.5, bz = 15.2;
    const f = B.props.vehicle(bx, bz, 0, 4.0, 1.9, 0.7, 0x2b4a7a, { wheel: 0.34 });
    const pitch = 0.3, beltLen = 5.6, beltY = 1.75, beltZ = -1.2;
    f.vis(Assets.boxGeo(0.9, 0.12, beltLen), M.dark, 0, beltY, beltZ, { rx: pitch });
    [-0.35, 0.35].forEach((lx) => f.vis(Assets.boxGeo(0.12, 0.88, 0.12), M.steel, lx, 1.48, -1.9, { tint: 0x4b5058 }));
    const segs = 5, seg = beltLen / segs;
    for (let i = 0; i < segs; i++) {
      const t = -beltLen / 2 + (i + 0.5) * seg;
      const y = beltY - t * Math.sin(pitch), z = beltZ + t * Math.cos(pitch);
      f.col(0, y, z, 0.9, 0.12 + seg * Math.sin(pitch), seg * Math.cos(pitch), { surface: 'metal' });
    }
    B.props.cone(s * 25.0, 13.4);
    B.props.vehicle(s * 27.0, 20.2, Math.PI / 2, 2.4, 1.4, 1.1, 0x8a8f96, { wheel: 0.28 });
  });
}

/**
 * Backyards behind the ops buildings (team spawns): a catering truck and a
 * generator against the hangar wall, crates by the corners. The back door lane
 * and the spawn points stay clear.
 */
export function backyards(B, M) {
  const back = OPS.front + OPS.depth;
  [-1, 1].forEach((s) => {
    const x = s * (back + (HALF_X - back) / 2);
    // Catering truck parked along the hangar wall, north part of the yard
    const truck = B.props.vehicle(s * (HALF_X - 1.6), -16.5, 0, 6.2, 2.3, 0.9, 0xe8e4dc, { wheel: 0.42, cab: 1.6 });
    truck.box(0, 2.3, 0.9, 2.3, 2.1, 4.2, M.panel, { tint: 0xf1efe9, surface: 'metal', bevel: 0.05 });
    // Generator block (cover between the back door and the south lane)
    B.box(s * (HALF_X - 1.2), 0.65, 13.5, 1.4, 1.3, 2.6, M.paint, { tint: 0xc9a227, surface: 'metal', bevel: 0.05 });
    B.vis(Assets.boxGeo(1.2, 0.12, 2.3), M.steel, s * (HALF_X - 1.2), 1.36, 13.5, { tint: 0x55595d });
    // Crate stacks at the building's back corners (beside, not in front of, the side exits)
    B.props.crate(x, -10.4, 1.2); B.props.crate(x + s * 1.3, -10.6); B.props.crate(x, -10.4, 1.0, 1.2, 0.3);
    B.props.crate(x - s * 0.6, 9.8, 1.2);
    B.props.toolChest(s * (HALF_X - 0.6), 5.5, s < 0 ? Math.PI / 2 : -Math.PI / 2);
  });
}
