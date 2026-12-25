import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { onMap } from './mapView';

test('画面で前に見えるものは上、右に見えるものは右に出る', () => {
  const camera = new PerspectiveCamera();
  for (const look of [0, 0.7, 2.4, -1.9]) {
    camera.lookAt(Math.sin(look), 0, Math.cos(look));
    camera.updateMatrixWorld();
    for (const [dx, dz] of [[6, 2], [-3, 8], [1, -9], [-7, -4]] as const) {
      const seen = camera.worldToLocal(new Vector3(dx, 0, dz));
      const { right, up } = onMap(dx, dz, look, 20);
      expect(right * 20).toBeCloseTo(seen.x);
      expect(up * 20).toBeCloseTo(-seen.z);
    }
  }
});

test('地図の外にあるものは、向きを保ったまま縁に置く', () => {
  const near = onMap(3, 4, 0.5, 10);
  const far = onMap(300, 400, 0.5, 10);
  expect(Math.hypot(near.right, near.up)).toBeCloseTo(0.5);
  expect(Math.hypot(far.right, far.up)).toBeCloseTo(1);
  expect(Math.atan2(far.right, far.up)).toBeCloseTo(Math.atan2(near.right, near.up));
});
