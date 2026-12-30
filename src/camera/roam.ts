import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, test } from 'vitest';
import { CONFIG } from '../config';
import { Swimmer } from '../player/swimmer';
import { createCurrent } from '../world/current';
import { createLayout, createWorldLayout, seeded } from '../world/layout';
import { createObstacles, type Obstacles } from '../world/obstacles';
import { floorOf, levelAt, pointAt } from '../world/river/course';
import { floorHeight, waterAt } from '../world/terrain';
import { FollowCamera } from './followCamera';

const DT = 1 / 60;
/** カメラを寄せ切るだけのホイールの量。これより回すと、魚の目からの視点に入る */
export const NEAREST = Math.log(CONFIG.camera.zoom.nearest) / CONFIG.camera.zoom.step;

interface Place {
  readonly name: string;
  readonly obstacles: Obstacles;
  /** 背びれが出るほどの浅瀬では、カメラが魚に寄る。それが許される割合 */
  readonly close: number;
  /** 泳ぎ始める場所。何回目かで変える */
  start(run: number): readonly [x: number, y: number, z: number];
}

/** 岸際へ低く跳ぶと、乗り上げずにごく浅い水へ落ちるので、カメラが寄る時間は川と同じくらいある */
const pond: Place = { name: '池', obstacles: createObstacles(createLayout(7)), close: 0.05, start: () => [0, 18, 0] };
/** 川の線の上の、水面と水底の真ん中 */
const midwater = (s: number): readonly [number, number, number] => [pointAt(s)[0], (levelAt(s) + floorOf(s, 0)) / 2, pointAt(s)[1]];
/** 池の口と、中流の瀬、渓流の淵から始める */
export const river: Place = {
  name: '池の口と川',
  obstacles: createObstacles(createWorldLayout()),
  close: 0.04,
  start: (run) => ([[76, 24, 24], midwater(1390), midwater(105), midwater(500)] as const)[run % 4]!,
};

/** 無作為に見回しながら、ダッシュや急停止も混ぜて泳ぎ続ける */
function wander({ obstacles, start }: Place, scale: number, seed: number, seconds: number, wheel: number) {
  const random = seeded(seed);
  const swimmer = new Swimmer(obstacles);
  swimmer.scale = scale;
  swimmer.current = createCurrent(obstacles, () => false);
  swimmer.place(...start(seed));
  const camera = new PerspectiveCamera(65, 16 / 9, 0.1, 250);
  const follow = new FollowCamera(camera, obstacles);
  const target = () => ({ position: swimmer.pose.position, scale, airborne: swimmer.airborne, dashing: false, outside: false });
  follow.snap(target());
  follow.zoomBy(wheel);
  follow.snap(target());

  const result = {
    bodyDepth: Infinity, cameraGap: Infinity, cameraFloor: Infinity, underwaterCeiling: -Infinity,
    surfaceGap: Infinity, offScreen: 0, close: 0, pops: 0, frames: 0, jumps: 0, reach: 0,
  };
  let turn = 0, tilt = 0, thrust = true, dash = false, steer = 0;
  const view = new Vector3();
  const last = new Vector3();
  let wasAirborne = false;
  // 引いた分だけ、同じ見回し方でもカメラは大きく動く
  const leap = 1.2 * scale * (wheel > 0 ? CONFIG.camera.zoom.widest : 1);
  for (let i = 0; i < seconds * 60; i++) {
    if (i % 45 === 0) {
      turn = (random() - 0.5) * 900;
      tilt = (random() - 0.5) * 700;
      thrust = random() < 0.85;
      dash = random() < 0.35;
      steer = random() < 0.2 ? (random() < 0.5 ? -1 : 1) : 0;
    }
    follow.rotate(turn * DT, tilt * DT);
    swimmer.step(DT, { lookYaw: follow.yaw, lookPitch: follow.pitch, thrust, dash, brake: false, steer });
    last.copy(camera.position);
    follow.steer(steer * swimmer.steerRate, DT);
    follow.update(DT, target());
    camera.updateMatrixWorld();

    const p = swimmer.pose.position;
    const c = camera.position;
    result.frames++;
    result.reach = Math.max(result.reach, Math.abs(p.x), Math.abs(p.z));
    result.bodyDepth = Math.min(result.bodyDepth, obstacles.distance(p.x, p.y, p.z));
    result.cameraGap = Math.min(result.cameraGap, obstacles.solidDistance(c.x, c.y, c.z));
    result.cameraFloor = Math.min(result.cameraFloor, c.y - floorHeight(c.x, c.z));
    result.surfaceGap = Math.min(result.surfaceGap, Math.abs(c.y - waterAt(c.x, c.z)));
    if (swimmer.airborne && !wasAirborne) result.jumps++;
    wasAirborne = swimmer.airborne;
    if (swimmer.depth > 2 * scale) result.underwaterCeiling = Math.max(result.underwaterCeiling, c.y - waterAt(c.x, c.z));
    // 魚の目から見ている間は、自分の体は映らない
    if (follow.inside === 0 && follow.clearance < 0.5) result.close++;
    else if (follow.inside === 0) {
      view.copy(p).project(camera);
      if (Math.abs(view.x) > 1 || Math.abs(view.y) > 1 || view.z > 1) result.offScreen++;
    }
    if (last.distanceTo(c) > leap) result.pops++;
  }
  return result;
}

/** 時間がかかるため、サイズごとに別のテストファイルから呼び、並列に走らせる */
export function describeRoam(size: number, place = pond, wheel = 0): void {
  describe(`体長 ${size}cm で${place.name}の岩や壁際を含めて泳ぐ${wheel ? `（${wheel > 0 ? 'カメラを引き切る' : wheel < NEAREST ? '魚の目から見る' : 'カメラを寄せ切る'}）` : ''}`, () => {
    const scale = size / 10;
    // 経路ごとのばらつきが大きいので、短い経路を多めに試す
    const runs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((seed) => wander(place, scale, seed, 60, wheel));
    const total = (key: 'offScreen' | 'close' | 'pops' | 'frames' | 'jumps') => runs.reduce((a, r) => a + r[key], 0);

    test('魚は岩や水底に、カメラは岩や流木、岸の土にめり込まない', () => {
      for (const r of runs) {
        expect(r.bodyDepth).toBeGreaterThan(0.1);
        expect(r.cameraGap).toBeGreaterThan(0.05);
        expect(r.cameraFloor).toBeGreaterThan(0.1);
      }
    });

    test('潜っている間は水面を越えず、またぐときも水面すれすれに留まらない', () => {
      for (const r of runs) {
        // 引き切ると、跳んですぐ深く潜ったときに、水へ戻るのがほんの一瞬遅れる
        expect(r.underwaterCeiling).toBeLessThan(wheel > 0 ? 0.25 : 0);
        expect(r.surfaceGap).toBeGreaterThan(0.19);
      }
      expect(total('jumps')).toBeGreaterThan(0);
    });

    test('魚が画面から外れず、カメラが乱れない', () => {
      expect(total('offScreen') / total('frames')).toBeLessThan(0.002);
      expect(total('close') / total('frames')).toBeLessThan(place.close);
      expect(total('pops') / total('frames')).toBeLessThan(0.002);
    });
  });
}
