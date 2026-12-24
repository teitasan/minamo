import { PerspectiveCamera } from 'three';
import { expect, test } from 'vitest';
import { Swimmer } from '../player/swimmer';
import { createObstacles } from '../world/obstacles';
import { FollowCamera } from './followCamera';

const DT = 1 / 60;
const obstacles = createObstacles({ rocks: [], logs: [], weeds: [] });

test('A/D では魚の頭が先に曲がり、離すとカメラと揃う', () => {
  for (const thrust of [true, false]) {
    const swimmer = new Swimmer(obstacles);
    swimmer.place(0, 18, 0);
    const follow = new FollowCamera(new PerspectiveCamera(), obstacles);
    for (let i = 0; i < 60 * 4; i++) {
      const steer = i < 60 * 3 ? 1 : 0;
      swimmer.step(DT, { lookYaw: follow.yaw, lookPitch: 0, thrust, dash: false, brake: false, steer });
      follow.steer(steer * swimmer.steerRate, DT);
      // 右回りで yaw は減る。頭が逆を向いて見えてはいけない
      if (steer) expect(swimmer.pose.yaw).toBeLessThan(follow.yaw + 0.02);
      if (steer && thrust && i > 30) expect(follow.yaw - swimmer.pose.yaw).toBeGreaterThan(0.05);
    }
    expect(follow.yaw / (-3 * swimmer.steerRate)).toBeCloseTo(1, 1);
    expect(swimmer.pose.yaw).toBeCloseTo(follow.yaw, 1);
  }
});
