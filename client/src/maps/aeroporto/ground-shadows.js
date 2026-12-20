/**
 * Soft ground shadows on the airport apron. Four masks in one alpha map share the
 * distant vehicles' existing draw call. All footprints are fixed when the map is built.
 * patch for distant props, baseShade for low vehicles, gearShade for a wheel group,
 * tyreContact for tyres (axle along Z), solidShade for cover, seatShade for cabin rows. apronProps, axle and
 * wheel place the shadow together with the model.
 */
import * as THREE from 'three';
import { axle as kitAxle, wheel as kitWheel } from '../../world/vehicle-kit.js';
import { Assets } from '../../assets/index.js';

const FAR = 0, BODY = 1, GEAR = 2, TYRE = 3;
let dark = null;

function masks() {
  const smooth = (t) => t * t * (3 - 2 * t);
  const edge = (d) => Math.min(1, (1 - d - 1 / 64) / 0.48);
  return Assets.pixelTex(128, (u, v, x, y) => {
    const tile = (x >= 64 ? 1 : 0) + (y >= 64 ? 2 : 0);
    const a = Math.abs((x % 64 - 31.5) / 32), b = Math.abs((y % 64 - 31.5) / 32);

    const d2 = a * a + b * b;
    let alpha;
    if (tile === FAR) alpha = 215 * smooth(edge(a) * edge(b));
    else if (tile === BODY) alpha = 159 * smooth(Math.max(0, 1 - a ** 4)) * smooth(Math.max(0, 1 - b ** 3));
    else if (tile === GEAR) alpha = 103 * Math.max(0, 1 - d2) ** 2;
    else alpha = 151 * Math.exp(-13 * d2) + 77 * Math.max(0, 1 - d2) ** 3;
    return [alpha, alpha, alpha];
  }, { clamp: true, srgb: false });
}

function material() {
  dark ||= new THREE.MeshBasicMaterial({
    color: 0x0c0d10, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    alphaMap: masks()
  });
  return dark;
}

// Each placement may use the map builder or a rotated vehicle frame.
function shade(B, tile, x, z, w, d, ry = 0, y = 0.022) {
  const plane = Assets.getGeo('apronShade' + tile, () => {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (tile % 2 + uv.getX(i)) / 2, (1 - Math.floor(tile / 2) + uv.getY(i)) / 2);
    }
    return g;
  });
  B.vis(plane, material(), x, y, z, { cast: false, keepUV: true, sx: w, sz: d, ry });
}

export const seatShade = (B, x, floor, z, pitch, width) => shade(B, BODY, x, z, pitch * 1.32, width + 0.48, 0, floor + 0.006);
export const patch = (B, x, z, w, d, ry) => shade(B, FAR, x, z, w, d, ry);
export const baseShade = (B, x, z, w, d, ry) => shade(B, BODY, x, z, w, d, ry);
export const gearShade = (B, x, z, w, d) => shade(B, GEAR, x, z, w, d);
export const tyreContact = (B, x, z, r, w, ry) => shade(B, TYRE, x, z, 2.8 * r, 3 * w, ry);

// A solid footprint needs the same short falloff along a long wall as across its ends.
// Stretch only the middle of the mask, keeping a 24 cm border around the object.
export function solidShade(B, x, z, w, d, ry = 0) {
  const plane = Assets.getGeo(`apronSolid_${w}_${d}`, () => {
    const g = new THREE.PlaneGeometry(1, 1, 3, 3).rotateX(-Math.PI / 2);
    const { position, uv } = g.attributes;
    const edge = (v, size) => Math.sign(v) * (size / 2 + (Math.abs(v) > 0.4 ? 0.24 : -0.04));
    // Sample the fading edge of the FAR mask at the wall instead of its dark centre.
    const stops = [0, 0.18, 0.82, 1];
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(i, edge(position.getX(i), w), 0, edge(position.getZ(i), d));
      uv.setXY(i, stops[i % 4] / 2, 1 - stops[Math.floor(i / 4)] / 2);
    }
    return g;
  });
  B.vis(plane, material(), x, 0.022, z, { cast: false, keepUV: true, ry });
}

// Vehicle-kit axles run along local X. The tyre mask's long axis follows travel.
function contact(f, x, z, r, w) {
  shade(f, TYRE, x, z, 3 * w, 2.8 * r);
}
export function wheel(f, M, x, z, r, w, o = {}) {
  kitWheel(f, M, x, z, r, w, o);
  if (o.y === undefined || o.y === r) contact(f, x, z, r, w);
}
export function axle(f, M, z, o) {
  kitAxle(f, M, z, o);
  for (const sign of [-1, 1]) contact(f, sign * (o.x - o.w / 2), z, o.r, o.w);
}

/** Shared props used at ground level on this map. Keep the bridge's props untouched. */
export function apronProps(B) {
  const props = B.props;
  return {
    ...props,
    pallet(x, z, ry, h) {
      solidShade(B, x, z, 3, 2.4, ry);
      props.pallet(x, z, ry, h);
    },
    crate(x, z, size = 1.2, y = 0, ry = 0) {
      if (y === 0) solidShade(B, x, z, size, size, ry);
      props.crate(x, z, size, y, ry);
    },
    sandbags(x, z, ry, len, rows) {
      solidShade(B, x, z, len, 0.65, ry);
      props.sandbags(x, z, ry, len, rows);
    },
    toolChest(x, z, ry, tint) {
      baseShade(B, x, z, 1.9, 1.15, ry);
      props.toolChest(x, z, ry, tint);
    },
    cone(x, z) {
      baseShade(B, x, z, 0.62, 0.62);
      props.cone(x, z);
    }
  };
}
