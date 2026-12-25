import { Euler, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { floorHeight, leanOnFloor } from './terrain';

/** 池の西の岸へ向かって上る、なめらかな坂 */
const [x, z] = [-50, 0];

test('水底に沿う傾きは、上り坂へ向けば頭が上がり、振り返れば下がる', () => {
  expect(floorHeight(x - 1, z)).toBeGreaterThan(floorHeight(x + 1, z));
  const [up] = leanOnFloor(x, z, -Math.PI / 2, 0.5);
  const [down] = leanOnFloor(x, z, Math.PI / 2, 0.5);
  expect(up).toBeGreaterThan(0.1);
  expect(down).toBeCloseTo(-up);
});

test('どちらを向いても、足の裏の面が水底と平行になる', () => {
  const e = 0.3;
  const normal = new Vector3(floorHeight(x - e, z) - floorHeight(x + e, z), 2 * e, floorHeight(x, z - e) - floorHeight(x, z + e));
  const height = normal.length() / normal.y;
  normal.normalize();
  for (const yaw of [0, 0.7, 2, -2.5]) {
    const [pitch, roll, factor] = leanOnFloor(x, z, yaw, e);
    // 描くときと同じ順に回す（shoal.ts）
    const up = new Vector3(0, 1, 0).applyEuler(new Euler(-pitch, yaw, roll, 'YXZ'));
    expect(up.dot(normal)).toBeGreaterThan(0.999);
    expect(factor).toBeCloseTo(height, 1);
  }
});
