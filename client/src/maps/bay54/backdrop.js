/**
 * Scenery outside the playable area: far hangars, sign, control tower, parked jets, hills.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

export function backdrop(B, M) {
  B.props.farHangar(-40, -62, 46, 28, 16, 0xe2e8f0);
  B.props.farHangar(18, -66, 40, 26, 14, 0xcbd5e1);
  const farSign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: 'AIRBUS', y: 0.55, size: 0.7 }], { w: 1024, h: 256 }), roughness: 0.5 });
  B.vis(Assets.boxGeo(24, 6, 0.2), farSign, -40, 12, -47.8, { keepUV: true, cast: false });
  // Control tower
  B.vis(Assets.cylGeo(2.4, 3.2, 30, 16), M.panel, 70, 15, -50, { tint: 0xf1f5f9 });
  B.vis(Assets.cylGeo(5.4, 4.2, 4.2, 16), M.glass, 70, 32.1, -50, { cast: false });
  B.vis(Assets.cylGeo(5.8, 5.8, 0.8, 16), M.paint, 70, 34.6, -50, { tint: 0x1b2f5a });
  B.props.farJet(-36, 52, Math.PI / 2 + 0.1);
  B.props.farJet(30, 56, -Math.PI / 2, 1.1);
  B.props.farJet(-78, -10, 0.4);
  B.props.hills();
}
