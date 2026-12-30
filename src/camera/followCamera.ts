import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { CONFIG } from '../config';
import { directionOf, shortestTurn } from '../core/angles';
import type { Obstacles } from '../world/obstacles';
import { floorHeight, waterAt } from '../world/terrain';

const { damp, clamp } = MathUtils;
const C = CONFIG.camera;

export interface CameraTarget {
  readonly position: Vector3;
  /** 体長 / 10cm */
  readonly scale: number;
  readonly airborne: boolean;
  readonly dashing: boolean;
  /** 死んだときなど、一人称でも体を外から見せる */
  readonly outside: boolean;
}

/** 後ろが塞がれているときに試す、上下に回り込む角度 */
const LIFTS = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2];
/** 斜面を避けて見上げる角度を探す刻み（ラジアン） */
const CLIMB = 0.12;
/** これだけ離れられれば、ほかの角度は試さない */
const ENOUGH_REACH = 0.8;
/** 倍率がこれを切ると、魚の目からの視点に入る。寄せ切った所から、1目盛りの半分ほど先 */
const EYE_ZOOM = C.zoom.nearest * 0.93;

/**
 * 魚の後ろにつくカメラ。向きはマウスで決まり、常に水平を保つ。獲物を狙っている間は、そちらへ向く。
 * 水面で上がれないときは横へ、岸や水底で下がれないときは斜面に沿って上へ回り、距離を保つ。
 * 後ろが岩や流木で塞がっているときは、上か下へ回り込む。寄せ切った先では、魚の目の位置から見る。
 */
export class FollowCamera {
  yaw = 0;
  pitch = -0.1;

  private readonly focus = new Vector3();
  private readonly pivot = new Vector3();
  private readonly look = new Vector3();
  private readonly goal = new Vector3();
  private readonly aim = new Vector3();
  private readonly probe = new Vector3();
  private readonly gaze = new Vector3();
  private readonly eye = new Vector3();
  /** カメラの距離の倍率。魚ほどは大きくせず、育つほど画面の中でも大きく見せる */
  private scale = 1;
  /** ホイールで選んだ距離の倍率と、そこへ滑らかに近づく今の倍率 */
  private wanted = 1;
  private zoom = 1;
  /** 後ろからの視点で 0、魚の目からの視点で 1 */
  private within = 0;
  private arm = 0;
  private steerRate = 0;
  /** 上下に回り込んでいる角度。上が正 */
  private lift = 0;
  /** 斜面を避けて上へ回っている角度 */
  private climb = 0;
  /** 上がれる高さ。その場所の水面から測る */
  private ceiling: number = -C.surfaceGap;

  constructor(
    readonly camera: PerspectiveCamera,
    private readonly obstacles: Obstacles,
  ) {}

  rotate(dx: number, dy: number): void {
    this.yaw -= dx * C.sensitivity;
    this.pitch = clamp(this.pitch - dy * C.sensitivity, -C.maxPitch, C.maxPitch);
  }

  /** 正で引き、負で寄る。命が変わっても、選んだ距離のまま */
  zoomBy(pixels: number): void {
    this.wanted = clamp(this.wanted * Math.exp(pixels * C.zoom.step), C.zoom.nearest * 0.87, this.widest);
  }

  /** 魚の目の位置にどれだけ入っているか。1 なら自分の体は見えない */
  get inside(): number {
    return this.within;
  }

  /** ホイールで選んだ、体の後ろからの距離の倍率 */
  private get chosen(): number {
    return clamp(this.wanted, C.zoom.nearest, this.widest);
  }

  private insideFor(target: CameraTarget): number {
    return this.wanted < EYE_ZOOM && !target.outside ? 1 : 0;
  }

  private get widest(): number {
    return Math.min(C.zoom.widest, C.zoom.farthest / (C.distance * this.scale));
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
    this.zoom = this.chosen;
    this.within = this.insideFor(target);
    this.arm = C.distance * this.scale * this.zoom;
    this.lift = 0;
    this.climb = 0;
    this.ceiling = -C.surfaceGap;
    this.update(1 / 60, target);
  }

  /** カメラが魚に近すぎるとき 0、十分離れているとき 1 */
  get clearance(): number {
    return MathUtils.smoothstep(this.arm / this.scale, 0.7, 1.7);
  }

  update(dt: number, target: CameraTarget): void {
    const { focus, pivot, look, goal, aim, camera } = this;
    this.scale = damp(this.scale, target.scale ** C.distanceGrowth, 2, dt);
    this.zoom = damp(this.zoom, this.chosen, 10, dt);
    const within = this.insideFor(target);
    this.within = damp(this.within, within, 12, dt);
    if (Math.abs(this.within - within) < 0.005) this.within = within;
    // 高さと注視点も同じ倍率にして、画面の中の魚の位置を変えない
    const size = this.scale * this.zoom;
    const distance = C.distance * size;
    focus.x = damp(focus.x, target.position.x, 14, dt);
    focus.y = damp(focus.y, target.position.y, 14, dt);
    focus.z = damp(focus.z, target.position.z, 14, dt);

    // 水面の上限は、跳んだら外し、水に戻ったら滑らかに戻す
    const over = camera.position.y - waterAt(camera.position.x, camera.position.z);
    this.ceiling = target.airborne
      ? damp(this.ceiling, distance * 2, 5, dt)
      : damp(Math.min(this.ceiling, Math.max(-C.surfaceGap, over)), -C.surfaceGap, 9, dt);

    pivot.copy(focus);
    pivot.y += C.height * size;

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
    // 斜面からはすぐ離れ、過ぎたらゆっくり戻る
    this.climb = Math.max(damp(this.climb, 0, 3, dt), this.placeGoal(distance, this.lift));
    this.placeGoal(distance, this.lift, this.climb);

    const full = goal.distanceTo(target.position);
    const free = full * this.obstacles.sweep(target.position, goal, C.radius);
    // 遮られたらすぐ寄せ、空いたらゆっくり離す
    this.arm = free < this.arm ? free : damp(this.arm, free, 5, dt);
    let reach = full > 0 ? this.arm / full : 0;
    camera.position.lerpVectors(target.position, goal, reach);
    for (let i = 0; i < 20 && !this.clearOf(camera.position, 0.6); i++) camera.position.lerpVectors(target.position, goal, (reach *= 0.9));
    directionOf(this.yaw, this.pitch, this.gaze);
    if (this.within > 0) camera.position.lerp(this.placeEye(target), this.within);
    const surface = waterAt(camera.position.x, camera.position.z);
    const above = camera.position.y - surface;
    if (Math.abs(above) < C.surfaceSkip) {
      // 波打ち際のように、水面の下に収まる深さがなければ、水の上から見る
      const shallow = surface - floorHeight(camera.position.x, camera.position.z) < C.surfaceSkip * 2;
      const side = above > 0 || shallow ? 1 : -1;
      camera.position.y = surface + side * C.surfaceSkip;
      // 水面から突き出た倒木や岩に、ずらした先でめり込まないようにする
      const { x, y, z } = camera.position;
      const gap = this.obstacles.solidDistance(x, y, z) - C.radius;
      if (gap < 0) {
        camera.position.addScaledVector(this.obstacles.normal(camera.position, look).setY(0).normalize(), -gap);
        // 川は横へ避けた先で水位が変わる。水面に近づいた分だけ離す
        const movedSurface = waterAt(camera.position.x, camera.position.z);
        camera.position.y += side * Math.max(0, side * (movedSurface - surface));
      }
    }

    // 回り込んだ分だけ視線を戻し、魚を画面に残す
    directionOf(this.yaw, clamp(this.pitch - (this.lift + this.climb) * 0.5, -C.maxPitch, C.maxPitch), look);
    // 寄った分だけ注視点も魚に近づけ、画面の中の魚の位置を変えない
    aim.copy(pivot).addScaledVector(look, C.lookAhead * size);
    aim.lerpVectors(target.position, aim, Math.min(1, camera.position.distanceTo(target.position) / distance));
    if (this.within > 0) aim.lerp(this.probe.copy(camera.position).addScaledVector(this.gaze, C.lookAhead * size), this.within);
    camera.lookAt(aim);

    const fov = damp(camera.fov, MathUtils.lerp(target.dashing ? C.dashFov : C.fov, target.dashing ? C.eye.dashFov : C.eye.fov, this.within), 5, dt);
    if (Math.abs(fov - camera.fov) > 1e-4) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  /** 魚の目の位置。岩や水底に鼻先が付いていても、面から離す */
  private placeEye({ position, scale }: CameraTarget): Vector3 {
    const { eye, probe, obstacles } = this;
    probe.copy(position).addScaledVector(this.gaze, C.eye.ahead * scale);
    probe.y += C.eye.above * scale;
    eye.lerpVectors(position, probe, obstacles.sweep(position, probe, C.radius));
    for (let i = 0; i < 3; i++) {
      const gap = obstacles.distance(eye.x, eye.y, eye.z) - C.radius;
      if (gap >= 0) break;
      eye.addScaledVector(obstacles.normal(eye, probe), -gap);
    }
    return eye;
  }

  /**
   * 魚の後ろ distance の位置を、水面と水底の間に収めて goal に入れる。
   * 斜面にめり込むときは、上へ回り込む。回り込んだ角度を返す
   */
  private placeGoal(distance: number, lift: number, climb = 0): number {
    const lowest = clamp(lift - this.pitch, -C.maxPitch, C.maxPitch);
    let blocked = lowest;
    let elevation = Math.min(C.maxPitch, lowest + climb);
    while (!this.reachGoal(distance, elevation)) {
      if (elevation >= C.maxPitch) {
        this.shortenGoal();
        return elevation - lowest;
      }
      blocked = elevation;
      elevation = Math.min(C.maxPitch, elevation + CLIMB);
    }
    if (blocked < elevation && elevation > lowest + climb) {
      let free = elevation;
      for (let i = 0; i < 5; i++) {
        const middle = (blocked + free) / 2;
        if (this.reachGoal(distance, middle)) free = middle;
        else blocked = middle;
      }
      elevation = free;
      this.reachGoal(distance, elevation);
    }
    return elevation - lowest;
  }

  /** elevation だけ見下ろす位置を goal に入れ、地面に遮られずに置けるかを返す */
  private reachGoal(distance: number, elevation: number): boolean {
    const { pivot, goal } = this;
    const rise = Math.sin(elevation) * distance;
    const far = Math.sqrt(distance * distance - Math.min(rise * rise, distance * distance));
    const surface = waterAt(pivot.x - Math.sin(this.yaw) * far, pivot.z - Math.cos(this.yaw) * far);
    const y = Math.min(surface + this.ceiling, pivot.y + rise);
    const drop = clamp(y - pivot.y, -distance, distance);
    const back = Math.sqrt(distance * distance - drop * drop);
    goal.set(pivot.x - Math.sin(this.yaw) * back, y, pivot.z - Math.cos(this.yaw) * back);
    return this.clearAt(1) && this.clearAt(0.7) && this.clearAt(0.4);
  }

  /** 魚から goal まで、t だけ進んだ所が地面から離れているか */
  private clearAt(t: number): boolean {
    return this.clearOf(this.probe.lerpVectors(this.pivot, this.goal, t), t);
  }

  /** 地面から floorGap の share 倍より離れているか。急な斜面でも画面の端が地面を切らないよう、まわりの一番高い所から測る */
  private clearOf({ x, y, z }: Vector3, share: number): boolean {
    const e = C.radius;
    const floor = Math.max(floorHeight(x + e, z), floorHeight(x - e, z), floorHeight(x, z + e), floorHeight(x, z - e));
    return y > floor + C.floorGap * share;
  }

  /** 水面と斜面に挟まれて下がれないときは、置ける所まで魚に寄る */
  private shortenGoal(): void {
    const { pivot, goal } = this;
    for (let i = 0; i < 24 && !(this.clearAt(1) && this.clearAt(0.6)); i++) {
      goal.x += (pivot.x - goal.x) * 0.1;
      goal.z += (pivot.z - goal.z) * 0.1;
    }
  }
}
