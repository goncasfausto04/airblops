/**
 * Mid-range cover: the aprons beside the fuselage, the north cargo yard and the south tug lane.
 * Vehicles are burnt out and paint is faded; collision shapes match the original layout.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

/** Open apron between the buildings and the fuselage: mirrored mid-range cover. */
export function apron(B, M) {
  [-1, 1].forEach((s) => {
    // Engine fan-cowl half resting on its stand (tall cover)
    const cx = s * 9.5, cz = -4.6;
    B.box(cx, 0.5, cz, 2.6, 1.0, 2.0, M.paint, { tint: 0x2a4f78, surface: 'metal' });
    B.vis(Assets.getGeo('cowl', () => new THREE.CylinderGeometry(1.1, 1.1, 2.2, 20, 1, true, 0, Math.PI)), M.wing, cx, 1.0, cz, { rz: Math.PI / 2, ry: Math.PI / 2 });
    B.collider(cx, 1.55, cz, 2.2, 1.1, 2.2, 0, { surface: 'metal' });
    // Crate stack
    B.props.crate(s * 10.2, 4.6); B.props.crate(s * 11.4, 4.4); B.props.crate(s * 10.8, 4.5, 1.1, 1.2, 0.4);
    // Sandbag walls flanking each roll-up door: cover for defenders, the doorway itself stays clear
    [-4.3, 4.3].forEach((z) => B.props.sandbags(s * 13.6, z, Math.PI / 2, 2.2));
    // Tool chests and a ground power unit (parked clear of the lane under the fuselage)
    B.props.toolChest(s * 5.2, 7.4, 0.2 * s);
    B.props.toolChest(s * 5.4, -7.6, -0.3 * s, 0x1d4ed8);
    B.props.vehicle(s * 7.0, 3.8, Math.PI / 2, 2.2, 1.3, 0.9, 0x5b5650, { wheel: 0.26 });
    B.props.cone(s * 3.6, 9.6); B.props.cone(s * 3.6, -9.6);
  });
}

/** North lane: containers on dollies, a container stack and pallets. */
export function cargoYard(B) {
  const curtains = [0x2a4a86, 0x9a4a1c, 0x3c5a34, 0x7e2a24];
  [-1, 1].forEach((s, k) => {
    B.props.dolly(s * 4.2, -16.5, Math.PI / 2, curtains[k]);
    B.props.dolly(s * 8.4, -16.5, Math.PI / 2, curtains[k + 2]);
    B.props.uld(s * 13.4, 0, -15.6, 0, curtains[(k + 1) % 4]);
    B.props.uld(s * 13.4, 1.63, -15.4, 0, curtains[(k + 3) % 4]);
    B.props.uld(s * 18.8, 0, -18.4, Math.PI / 2, curtains[k]);
    B.props.uld(s * 25.0, 0, -16.0, s < 0 ? Math.PI : 0, curtains[(k + 2) % 4]);
    B.props.pallet(s * 7.0, -12.6, 0, 1.3);
  });
  B.props.vehicle(0, -18.6, Math.PI / 2, 2.8, 1.5, 0.8, 0x8a7130, { wheel: 0.33, cab: 1.0 });
}

/** South lane: pushback tug in the middle, baggage carts and belt loaders. */
export function tugLane(B, M) {
  const tug = B.props.vehicle(0, 15.2, Math.PI / 2, 5.6, 2.6, 0.9, 0x6e5a2a, { wheel: 0.45 });
  tug.box(0, 1.75, 1.8, 2.2, 1.0, 1.6, M.paint, { tint: 0x1d1c1b, surface: 'metal', bevel: 0.06 });
  [-1, 1].forEach((s) => {
    // Two open baggage carts with luggage
    [0, 2.6].forEach((dx) => {
      const x = s * (9 + dx);
      B.box(x, 0.55, 17.6, 2.2, 0.3, 1.4, M.paint, { tint: 0x2a3550, surface: 'metal', noCol: true });
      [-0.8, 0.8].forEach((lx) => [-0.6, 0.6].forEach((lz) => B.vis(Assets.cylGeo(0.2, 0.2, 0.14, 10), M.rubber, x + lx, 0.2, 17.6 + lz, { rx: Math.PI / 2 })));
      for (let i = 0; i < 3; i++) B.vis(Assets.chamferBox(0.6, 0.38, 0.9, 0.05), M.fabric, x - 0.6 + i * 0.6, 0.9, 17.6, { tint: [0x1c1f26, 0x5a2620, 0x2a3550][i] });
      B.collider(x, 0.6, 17.6, 2.2, 1.2, 1.4, 0, { surface: 'metal' });
    });
    // Belt loader
    const f = B.props.vehicle(s * 17.2, 13.0, 0, 4.0, 1.9, 0.7, 0x2b3240, { wheel: 0.34 });
    f.vis(Assets.boxGeo(0.9, 0.12, 5.6), M.dark, 0, 1.75, -1.2, { rx: 0.3 });
    [-0.35, 0.35].forEach((lx) => f.vis(Assets.boxGeo(0.12, 0.88, 0.12), M.steel, lx, 1.48, -1.9, { tint: 0x4b5058 }));
    B.props.cone(s * 21.5, 11.6);
    B.props.vehicle(s * 22.8, 16.6, Math.PI / 2, 2.4, 1.4, 1.1, 0x6b665f, { wheel: 0.28 });
  });
}
