import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import { directionOf, shortestTurn } from '../core/angles';
import type { Obstacles } from '../world/obstacles';
import { cameraFloorHeight } from '../world/terrain';

const { damp, clamp } = MathUtils;
const C = CONFIG.camera;
const { waterLevel } = CONFIG.world;

export interface CameraTarget {
  readonly position: Vector3;
  /** 体長 / 10cm */
  readonly scale: number;
  readonly airborne: boolean;
  readonly dashing: boolean;
}

/** 後ろが塞がれているときに試す、上下に回り込む角度 */
const LIFTS = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2];
/** これだけ離れられれば、ほかの角度は試さない */
const ENOUGH_REACH = 0.8;

/**
 * 魚の後ろにつくカメラ。向きはマウスで決まり、常に水平を保つ。獲物を狙っている間は、そちらへ向く。
 * 水面や水底で下がれないときは、縮める代わりに横へ滑らせて距離を保つ。
 * 後ろが岩や流木で塞がっているときは、上か下へ回り込む。
 */
export class FollowCamera {
  yaw = 0;
  pitch = -0.1;

  private readonly focus = new Vector3();
  private readonly pivot = new Vector3();
  private readonly look = new Vector3();
  private readonly goal = new Vector3();
  private readonly aim = new Vector3();
  /** カメラの距離の倍率。魚ほどは大きくせず、育つほど画面の中でも大きく見せる */
  private scale = 1;
  private arm = 0;
  private steerRate = 0;
  /** 上下に回り込んでいる角度。上が正 */
  private lift = 0;
  private ceiling = waterLevel - C.surfaceGap;

  constructor(
    readonly camera: PerspectiveCamera,
    private readonly obstacles: Obstacles,
  ) {}

  rotate(dx: number, dy: number): void {
    this.yaw -= dx * C.sensitivity;
    this.pitch = clamp(this.pitch - dy * C.sensitivity, -C.maxPitch, C.maxPitch);
  }

  /** A/D の旋回。rate は右回りの速さ（ラジアン毎秒） */
  steer(rate: number, dt: number): void {
    this.steerRate = damp(this.steerRate, rate, 14, dt);
    this.yaw -= this.steerRate * dt;
  }

  /** 狙っている相手の方へ向く。to は魚から相手へのベクトル */
  track(to: Vector3, dt: number): void {
    const { pull, turnRate } = CONFIG.lock;
    // すぐそばを通り過ぎるときに、カメラが振り回されないようにする
    const strength = (1 - Math.exp(-pull * dt)) * MathUtils.smoothstep(to.length() / this.scale, 0.6, 2.2);
    const most = turnRate * dt;
    const pitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
    this.yaw += clamp(shortestTurn(this.yaw, Math.atan2(to.x, to.z)) * strength, -most, most);
    this.pitch = clamp(this.pitch + clamp((pitch - this.pitch) * strength, -most, most), -C.maxPitch, C.maxPitch);
  }

  /** 位置を滑らかにつながず、すぐに魚の後ろへ置く */
  snap(target: CameraTarget): void {
    this.focus.copy(target.position);
    this.scale = target.scale ** C.distanceGrowth;
    this.arm = C.distance * this.scale;
    this.lift = 0;
    this.ceiling = waterLevel - C.surfaceGap;
    this.update(1 / 60, target);
  }

  /** カメラが魚に近すぎるとき 0、十分離れているとき 1 */
  get clearance(): number {
    return MathUtils.smoothstep(this.arm / this.scale, 0.7, 1.7);
  }

  update(dt: number, target: CameraTarget): void {
    const { focus, pivot, look, goal, aim, camera } = this;
    this.scale = damp(this.scale, target.scale ** C.distanceGrowth, 2, dt);
    const distance = C.distance * this.scale;
    focus.x = damp(focus.x, target.position.x, 14, dt);
    focus.y = damp(focus.y, target.position.y, 14, dt);
    focus.z = damp(focus.z, target.position.z, 14, dt);

    // 水面の上限は、跳んだら外し、水に戻ったら滑らかに戻す
    const limit = waterLevel - C.surfaceGap;
    this.ceiling = target.airborne
      ? damp(this.ceiling, waterLevel + distance * 2, 5, dt)
      : damp(Math.min(this.ceiling, Math.max(limit, camera.position.y)), limit, 9, dt);

    pivot.copy(focus);
    pivot.y += C.height * this.scale;

    let best = -1;
    let bestLift = 0;
    for (const lift of LIFTS) {
      this.placeGoal(distance, lift);
      const reach = this.obstacles.sweep(target.position, goal, C.radius);
      if (reach > best + 0.05) {
        best = reach;
        bestLift = lift;
      }
      if (best >= ENOUGH_REACH) break;
    }
    this.lift = damp(this.lift, bestLift, 8, dt);
    this.placeGoal(distance, this.lift);

    const full = goal.distanceTo(target.position);
    const free = full * this.obstacles.sweep(target.position, goal, C.radius);
    // 遮られたらすぐ寄せ、空いたらゆっくり離す
    this.arm = free < this.arm ? free : damp(this.arm, free, 5, dt);
    const reach = full > 0 ? this.arm / full : 0;
    camera.position.lerpVectors(target.position, goal, reach);
    const above = camera.position.y - waterLevel;
    if (Math.abs(above) < C.surfaceSkip) {
      camera.position.y = waterLevel + (above > 0 ? C.surfaceSkip : -C.surfaceSkip);
    }

    // 回り込んだ分だけ視線を戻し、魚を画面に残す
    directionOf(this.yaw, clamp(this.pitch - this.lift * 0.5, -C.maxPitch, C.maxPitch), look);
    // 寄った分だけ注視点も魚に近づけ、画面の中の魚の位置を変えない
    aim.copy(pivot).addScaledVector(look, C.lookAhead * this.scale);
    aim.lerpVectors(target.position, aim, reach);
    camera.lookAt(aim);

    const fov = damp(camera.fov, target.dashing ? C.dashFov : C.fov, 5, dt);
    if (Math.abs(fov - camera.fov) > 1e-4) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  /** 魚の後ろ distance の位置を、水面と水底の間に収めて goal に入れる */
  private placeGoal(distance: number, lift: number): void {
    const { pivot, goal } = this;
    const elevation = clamp(lift - this.pitch, -C.maxPitch, C.maxPitch);
    const height = pivot.y + Math.sin(elevation) * distance;
    let back = Math.cos(elevation) * distance;
    for (let i = 0; i < 2; i++) {
      const x = pivot.x - Math.sin(this.yaw) * back;
      const z = pivot.z - Math.cos(this.yaw) * back;
      const y = Math.min(this.ceiling, Math.max(cameraFloorHeight(x, z) + C.floorGap, height));
      const drop = clamp(y - pivot.y, -distance, distance);
      goal.set(x, y, z);
      back = Math.sqrt(distance * distance - drop * drop);
    }
  }
}
