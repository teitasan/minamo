import { MathUtils, Vector3 } from 'three';
import { CONFIG } from '../config';
import { swing, swingFrom } from '../creatures/swing';
import { Swimmer } from '../player/swimmer';
import { settled, type Area } from '../world/areas';
import type { Obstacles } from '../world/obstacles';
import { floorHeight, waterAt } from '../world/terrain';

const F = CONFIG.family;

export interface KinEvents {
  splash(x: number, z: number, strength: number): void;
  /** 水面から跳ねた */
  leapt?(kin: Kin): void;
}

/** 水域の中で、生き物がいられる場所を探す。from があれば、そこから minDistance より離す。見つからなければ null */
export function findWater(
  area: Area, obstacles: Obstacles, random: () => number, clear: number, from?: Vector3, minDistance = 0,
  range: readonly [number, number] = [-0.375, 0.375],
): Vector3 | null {
  for (let i = 0; i < 60; i++) {
    const [x, z] = area.place((random() - 0.5) * 0.75, range[0] + (range[1] - range[0]) * random());
    const low = floorHeight(x, z) + clear;
    const high = waterAt(x, z) - 4 * area.shoaling;
    const y = low + (high - low) * random();
    if (low > high || !settled(x, z) || obstacles.distance(x, y, z) < clear) continue;
    if (from && Math.hypot(from.x - x, from.z - z) < minDistance) continue;
    return new Vector3(x, y, z);
  }
  return null;
}

/** プレイヤーと同じ種の魚。子を残す相手と、稚魚を守る親に使う。食物連鎖には加わらず、流れにも流されない */
export class Kin {
  readonly body: Swimmer;
  /** 描画に使う、体を波打たせる位相と強さ */
  readonly swing = swingFrom(0);
  swimEffort = 0;
  private readonly goal = new Vector3();
  private readonly offset = new Vector3();
  private goalTime = 0;
  private leapWait: number;
  private leapTime = 0;

  constructor(
    /** 暮らしている水域 */
    readonly area: Area,
    private readonly obstacles: Obstacles,
    private readonly random: () => number,
    readonly size: number,
    at: Vector3,
    private readonly events: KinEvents,
  ) {
    this.body = new Swimmer(obstacles, (x, z, strength) => events.splash(x, z, strength));
    this.body.scale = size / 10;
    this.body.place(at.x, at.y, at.z, random() * Math.PI * 2);
    this.goal.copy(at);
    this.leapWait = this.between(F.leapWait) * random();
  }

  get position(): Vector3 {
    return this.body.pose.position;
  }

  /** 気ままに泳ぎ回り、ときどき跳ねて居場所を知らせる */
  roam(dt: number): void {
    this.goalTime -= dt;
    if (this.goalTime <= 0 || this.position.distanceTo(this.goal) < 5) {
      this.goalTime = 14;
      const { x, z } = this.position;
      const [low, high] = this.area.within(x, z);
      const next = findWater(this.area, this.obstacles, this.random, this.body.scale * 0.6, undefined, 0, [Math.max(-0.375, low), Math.min(0.375, high)]);
      if (next && this.area.linked(x, z, next.x, next.z)) this.goal.copy(next);
    }
    this.leapWait -= dt;
    if (this.leapWait <= 0) {
      this.leapWait = this.between(F.leapWait);
      this.leapTime = 3;
    }
    if (this.leapTime > 0) this.leap(dt);
    else this.swimTo(dt, this.goal, F.roamPace);
  }

  /** center のまわりを、radius だけ離れて回る */
  circle(dt: number, center: Vector3, radius: number): void {
    this.leapTime = 0;
    this.offset.subVectors(this.position, center).setY(0);
    // 少し先の円周上を目指し続けると、円を描く
    const angle = Math.atan2(this.offset.x, this.offset.z) + 0.8;
    this.goal.set(center.x + Math.sin(angle) * radius, center.y, center.z + Math.cos(angle) * radius);
    this.swimTo(dt, this.goal, F.circlePace);
  }

  private leap(dt: number): void {
    const { body } = this;
    const before = body.airborne;
    this.leapTime -= dt;
    body.power = 1;
    this.drive(dt, body.pose.yaw, 1.15, true);
    if (before && !body.airborne) this.leapTime = 0;
    if (!before && body.airborne) this.events.leapt?.(this);
  }

  private swimTo(dt: number, goal: Vector3, pace: number): void {
    const { body, position } = this;
    const to = this.offset.subVectors(goal, position);
    const yaw = Math.atan2(to.x, to.z);
    let pitch = MathUtils.clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.8, 0.8);
    // 行く手に岩や水底があれば、上へよける
    const ahead = body.scale * 1.2;
    const { x, y, z } = position;
    const facing = body.pose.yaw;
    if (this.obstacles.distance(x + Math.sin(facing) * ahead, y, z + Math.cos(facing) * ahead) < body.scale * 0.35) pitch = 0.9;
    // 水面から飛び出さないようにする
    if (y > waterAt(x, z) - body.scale * 0.6) pitch = Math.min(pitch, -0.2);
    body.power = pace;
    this.drive(dt, yaw, pitch, false);
  }

  private drive(dt: number, lookYaw: number, lookPitch: number, dash: boolean): void {
    this.body.step(dt, { lookYaw, lookPitch, thrust: true, dash, brake: false, steer: 0 });
    this.swimEffort = MathUtils.damp(this.swimEffort, dash ? 1 : 0.3, 5, dt);
    swing(this.swing, dt, { scale: this.body.scale, effort: this.swimEffort, knee: 0.3, haste: (this.swimEffort - 0.3) / 0.7 });
  }

  private between([min, max]: readonly [number, number]): number {
    return min + (max - min) * this.random();
  }
}
