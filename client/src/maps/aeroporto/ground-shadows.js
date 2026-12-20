/** Airport prop shadows and the shared helpers used by the apron and cabin. */
import { baseShade, solidShade } from '../ground-shadows.js';
export { axle, baseShade, gearShade, patch, seatShade, solidShade, tyreContact, wheel } from '../ground-shadows.js';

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
