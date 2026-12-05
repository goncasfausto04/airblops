/**
 * The rest of the airbase around the playable area (backdrop on the platform):
 * two damaged hangars (one still carries its sign), the gutted control tower
 * and burnt airliner wrecks. The A380, the terrain, the bridge, the towns and
 * the landmarks beyond the platform have their own files.
 */
import * as THREE from 'three';
import { Assets } from '../../assets/index.js';

export function backdrop(B, M) {
  // Kept off the north and south sightlines (over those fences you see the bridge and Lisbon):
  // the hangars and the tower stand west and east, behind the map's tall side walls
  B.props.farHangar(-86, -8, 46, 30, 16, 0xb4ada2, { ruined: true, ry: Math.PI / 2 });
  B.props.farHangar(100, 6, 40, 26, 14, 0xa69f95, { ruined: true, ry: -Math.PI / 2 - 0.15 });
  const farSign = new THREE.MeshStandardMaterial({ map: B.signTex([{ text: 'AIRBUS', y: 0.55, size: 0.7 }], { w: 1024, h: 256, bg: '#1a3a7a', fg: '#f2efe8' }), roughness: 0.7 });
  B.vis(Assets.boxGeo(24, 6, 0.2), farSign, -70.5, 12.5, -8, { keepUV: true, cast: false, ry: Math.PI / 2, rz: 0.04 });
  const T = [84, -40];
  B.vis(Assets.cylGeo(2.4, 3.2, 30, 16), M.panel, T[0], 15, T[1], { tint: 0xb9b3aa, cast: false });
  B.vis(Assets.cylGeo(5.4, 4.2, 4.2, 16, true), M.steel, T[0], 32.1, T[1], { tint: 0x2a2826, cast: false });
  B.vis(Assets.cylGeo(4.4, 4.4, 4.2, 16), M.dark, T[0], 32.1, T[1], { cast: false });
  B.vis(Assets.cylGeo(5.8, 5.8, 0.8, 16), M.paint, T[0] + 0.6, 34.5, T[1], { tint: 0x22355a, rz: 0.12, cast: false });

  // Burnt airliners on the aprons
  B.props.wreckedJet(-55, 60, 1.9);
  B.props.wreckedJet(50, 70, -1.2, 1.1);
  B.props.wreckedJet(-72, 48, 0.4);
}
