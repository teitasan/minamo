import { MathUtils, Vector3 } from 'three';
import { CONFIG } from '../config';
import { directionOf, shortestTurn } from '../core/angles';
import type { Current } from '../world/current';
import type { Obstacles } from '../world/obstacles';
import { confine, floorHeight, waterAt } from '../world/terrain';

const { damp, clamp } = MathUtils;
const B = CONFIG.bite;
const C = CONFIG.swim;

export interface SwimIntent {
  /** カメラの向き。推進中はこちらへ向き直る */
  lookYaw: number;
  lookPitch: number;
  thrust: boolean;
  dash: boolean;
  /** 止まる。止まった後も続けると、ゆっくり下がる */
  brake: boolean;
  /** A/D の旋回。右が +1、左が -1 */
  steer: number;
}

export interface Pose {
  readonly position: Vector3;
  yaw: number;
  pitch: number;
  roll: number;
}

const newPose = (): Pose => ({ position: new Vector3(), yaw: 0, pitch: 0, roll: 0 });

function copyPose(from: Pose, to: Pose): void {
  to.position.copy(from.position);
  to.yaw = from.yaw;
  to.pitch = from.pitch;
  to.roll = from.roll;
}

/** 体に沿って置く衝突判定の球（体長に対する位置と半径） */
const BODY_POINTS = [0.32, 0, -0.3];
const BODY_RADIUS = 0.17;
/** 体の中心から尾びれまで（体長に対する割合） */
const TAIL_OFFSET = 0.42;
/** 体高の半分（体長に対する割合） */
const BODY_HALF_HEIGHT = 0.16;

const isDriving = (intent: SwimIntent) => (intent.thrust || intent.dash) && !intent.brake;

const isLand = (x: number, z: number) => floorHeight(x, z) >= waterAt(x, z);

/** 横たわったときに、胴の幅と頭から尾までを支えられる岸か。落下中の頭の傾きには左右されない */
function supportedOnBank({ position: { x, z }, yaw }: Pose, scale: number): boolean {
  const radius = BODY_RADIUS * scale;
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  const half = 0.5 * scale;
  return isLand(x, z) &&
    isLand(x + dz * radius, z - dx * radius) && isLand(x - dz * radius, z + dx * radius) &&
    isLand(x + dx * half, z + dz * half) && isLand(x - dx * half, z - dz * half);
}

export class Swimmer {
  readonly pose = newPose();
  /** 水に対する速度。流れに運ばれる分は含まない */
  readonly velocity = new Vector3();
  /** 流れに運ばれている速度。水から出ても、しばらくは勢いとして残る */
  readonly carried = new Vector3();
  /** 水の流れ。null なら流されない */
  current: Current | null = null;
  /** 水のつかみにくさ（0〜1）。泡立つ水では、水から出ているときと同じように、進めず、落ちる */
  froth: ((x: number, z: number) => number) | null = null;
  /** 体長 / 10cm */
  scale = 1;
  /** 泳ぐ速さの倍率 */
  power = 1;
  /** 跳ぶ高さの倍率。跳んでいる間は軽くなり、空中で動ける幅も同じだけ広がる */
  spring = 1;
  /** 体がすべて水から出ているか */
  airborne = false;
  /** 乾いた岸に着いてから水に戻るまで。跳ねて地面を離れている間も含む */
  ashore = false;
  /** 岸に着いてから地面を蹴るまでの秒数。体のしなりにも使う */
  groundedTime = 0;

  private readonly previous = newPose();
  private yawRate = 0;
  private pitchRate = 0;
  private reverseWait = 0;
  private lungeTime = 0;
  private lungeAim: Vector3 | null = null;
  /** 飛びかかった勢いが残っているか */
  private surging = false;
  /** 着水の勢いを水が受け止め終わるまでの秒数 */
  private sinkTime = 0;
  private readonly forward = new Vector3();
  private readonly wish = new Vector3();
  private readonly point = new Vector3();
  private readonly normal = new Vector3();
  private readonly bankNormal = new Vector3();

  constructor(
    private readonly obstacles: Obstacles,
    /** 水面を抜けた・落ちたとき。strength は縦の速さに応じた 0〜1 */
    private readonly onSplash: (x: number, z: number, strength: number) => void = () => {},
  ) {}

  get cruiseSpeed(): number {
    return C.speed * this.scale ** C.speedGrowth * this.power;
  }

  get dashSpeed(): number {
    return C.dashSpeed * this.scale ** C.speedGrowth * this.power;
  }

  /** A/D で曲がる速さ。カメラも同じ速さで回す */
  get steerRate(): number {
    return C.steerRate * this.scale ** C.turnGrowth;
  }

  /**
   * 水から出ている割合（0〜1）。上を向いているときは尾びれの高さで決め、
   * 尾が抜けるまで水をかけられる。下を向いているときは体の中心で決め、
   * 潜り始めに尾が水面から出ても空中とみなさない。
   */
  private get exposed(): number {
    const y = this.pose.position.y - Math.max(0, Math.sin(this.pose.pitch)) * TAIL_OFFSET * this.scale;
    return clamp((y - waterAt(this.pose.position.x, this.pose.position.z)) / (BODY_HALF_HEIGHT * 2 * this.scale) + 0.5, 0, 1);
  }

  /** 水面からの深さ。空中では負になる */
  get depth(): number {
    const { x, y, z } = this.pose.position;
    return waterAt(x, z) - y;
  }

  place(x: number, y: number, z: number, yaw = 0): void {
    this.pose.position.set(x, y, z);
    Object.assign(this.pose, { yaw, pitch: 0, roll: 0 });
    this.velocity.set(0, 0, 0);
    this.carried.set(0, 0, 0);
    this.yawRate = this.pitchRate = this.reverseWait = this.lungeTime = this.sinkTime = 0;
    this.airborne = this.ashore = this.surging = false;
    this.groundedTime = 0;
    copyPose(this.pose, this.previous);
  }

  /** 噛みつくために短く飛び出す。aim があれば、動く相手へ吸い付く。すでにもっと速ければ、その勢いのまま向かう */
  lunge(duration: number, aim: Vector3 | null): void {
    if (this.ashore) return;
    this.lungeTime = duration;
    this.lungeAim = aim;
    this.surging = true;
    const speed = Math.max(this.velocity.length(), B.lungeSpeed * this.scale ** C.speedGrowth);
    this.velocity.copy(this.lungeDirection()).multiplyScalar(speed);
  }

  /** 噛みつくために飛び出しているか */
  get lunging(): boolean {
    return this.lungeTime > 0;
  }

  /** 吸い付くのをやめる。勢いは残り、水の抵抗で緩やかに落ちる */
  endLunge(): void {
    this.lungeTime = 0;
  }

  /** from から遠ざかる向きへ突き飛ばす */
  push(from: Vector3, speed: number): void {
    this.lungeTime = 0;
    this.surging = false;
    this.point.subVectors(this.pose.position, from);
    if (this.point.lengthSq() < 1e-6) this.point.set(0, 0, 1);
    this.velocity.copy(this.point.normalize()).multiplyScalar(speed * this.scale ** C.speedGrowth);
  }

  /** 自分では動けず、頭を上にして to へ運ばれる */
  carry(dt: number, to: Vector3, speed: number): void {
    const { pose, velocity, wish } = this;
    copyPose(pose, this.previous);
    wish.subVectors(to, pose.position);
    wish.clampLength(0, speed);
    velocity.lerp(wish, 1 - Math.exp(-5 * dt));
    pose.position.addScaledVector(velocity, dt);
    pose.pitch = damp(pose.pitch, 1.3, 6, dt);
    pose.roll = damp(pose.roll, 0, 6, dt);
    this.crossSurface();
  }

  step(dt: number, intent: SwimIntent): void {
    copyPose(this.pose, this.previous);
    // 水から出た分だけ推進力と抵抗が減り、重力がかかる。跳べるかどうかの判定は持たない
    const { x, z } = this.pose.position;
    const out = this.exposed;
    const exposed = out + (1 - out) * (this.froth?.(x, z) ?? 0);
    if (this.lungeTime > 0 && !this.airborne) {
      this.dart(dt);
    } else {
      this.turn(dt, intent);
      if (!this.ashore) {
        if (this.airborne) this.drift(dt, intent);
        this.propel(dt * (1 - exposed), intent);
      }
    }
    const float = this.airborne ? Math.min(1, this.scale ** (this.velocity.y < 0 ? C.float.fall : C.float.rise)) : 1;
    this.velocity.y -= (this.ashore ? C.flop.gravity : (C.gravity * float * exposed) / this.spring) * dt;
    this.soften(dt);
    this.pose.position.addScaledVector(this.velocity, dt);
    this.ride(dt);
    this.collide();
    this.crossSurface();
    if (this.airborne && this.bankNormal.y > 0) this.land(dt, intent);
    else this.groundedTime = 0;
  }

  /** 着水した後、沈む勢いだけを落とす。前へ進む勢いは残し、急に止まって見えないようにする */
  private soften(dt: number): void {
    if (this.sinkTime <= 0) return;
    const { drag, time } = C.splashdown;
    if (this.velocity.y < 0) this.velocity.y *= Math.exp((-drag * this.sinkTime * dt) / (time * Math.sqrt(this.scale)));
    this.sinkTime -= dt;
  }

  /** 直前と最新の更新の間を補って、描画用の姿勢を out に入れる */
  interpolate(alpha: number, out: Pose): Pose {
    out.position.lerpVectors(this.previous.position, this.pose.position, alpha);
    out.yaw = MathUtils.lerp(this.previous.yaw, this.pose.yaw, alpha);
    out.pitch = MathUtils.lerp(this.previous.pitch, this.pose.pitch, alpha);
    out.roll = MathUtils.lerp(this.previous.roll, this.pose.roll, alpha);
    return out;
  }

  /** 流れに運ばれる */
  private ride(dt: number): void {
    if (!this.current) return;
    const { position } = this.pose;
    if (!this.airborne) {
      this.current(position.x, position.y, position.z, this.point);
      this.carried.lerp(this.point, 1 - Math.exp(-CONFIG.current.carry * dt));
    }
    position.addScaledVector(this.carried, dt);
  }

  /** 飛び出している間の動き */
  private dart(dt: number): void {
    const { pose, velocity } = this;
    const wish = this.lungeDirection();
    const speed = velocity.length() * Math.exp(-C.glideDrag * dt);
    velocity.copy(wish).multiplyScalar(speed);
    this.fade(dt, 0);
    pose.yaw += shortestTurn(pose.yaw, Math.atan2(wish.x, wish.z)) * (1 - Math.exp(-18 * dt));
    pose.pitch = damp(pose.pitch, Math.asin(clamp(wish.y, -1, 1)), 18, dt);
    this.lungeTime -= dt;
  }

  private lungeDirection(): Vector3 {
    const { position, yaw, pitch } = this.pose;
    if (!this.lungeAim) return directionOf(yaw, pitch, this.wish);
    return this.wish.subVectors(this.lungeAim, position).normalize();
  }

  /** 飛びかかった勢いのうち、base を超える分を水の抵抗で落とす */
  private fade(dt: number, base: number): void {
    const speed = this.velocity.length();
    const growth = this.scale ** C.speedGrowth;
    const excess = speed - base;
    if (excess <= 0.5 * growth) {
      this.surging = false;
      return;
    }
    // 速さの2乗に比例する抵抗を、dt の間かけた結果
    this.velocity.multiplyScalar((base + excess / (1 + (B.lungeDrag / growth) * excess * dt)) / speed);
  }

  /** 向きの変化。左右は空中でも曲がれ、上下は空中では進む向きに倒れていく */
  private turn(dt: number, intent: SwimIntent): void {
    const { pose, velocity } = this;
    const driving = isDriving(intent);
    const maxTurn = C.turnRate * this.scale ** C.turnGrowth;

    // 左右と上下を別々に回す。回転を直接補間すると、真後ろを向くとき裏返ることがある
    const yawError = driving ? shortestTurn(pose.yaw, intent.lookYaw) : 0;
    // A/D ではカメラと同じ速さで回す。推進中は、曲がる側へ頭が先に向くようにする
    const steering = -intent.steer * (this.steerRate + (driving ? C.steerLead * 7 : 0));
    const yawGoal = clamp(yawError * 7 + steering, -maxTurn, maxTurn);
    let pitchGoal = intent.lookPitch;
    if (this.ashore) pitchGoal = clamp(velocity.y / Math.sqrt(this.scale) * 0.13, -0.38, 0.38);
    else if (this.airborne) pitchGoal = clamp(Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z)), -1.35, 1.35);
    const pitchError = driving || this.airborne ? pitchGoal - pose.pitch : 0;
    this.yawRate = damp(this.yawRate, yawGoal, 14, dt);
    this.pitchRate = damp(this.pitchRate, clamp(pitchError * 7, -maxTurn, maxTurn), 14, dt);
    pose.yaw += this.yawRate * dt;
    pose.pitch += this.pitchRate * dt;
    // 止まったままなら、ゆっくり水平に戻る
    const resting = !driving && !intent.brake && !this.airborne;
    if (resting && velocity.length() < this.cruiseSpeed * 0.12) pose.pitch = damp(pose.pitch, 0, 1.2, dt);
    let lean = this.airborne ? intent.steer * C.bankAngle : (-this.yawRate / maxTurn) * C.bankAngle;
    if (this.ashore) lean = this.groundedTime > 0 ? 1.32 : 0.52;
    pose.roll = damp(pose.roll, lean, this.ashore ? 12 : 7, dt);
  }

  /** 推進と水の抵抗。dt は水に浸かっている割合をかけた時間 */
  private propel(dt: number, intent: SwimIntent): void {
    if (dt <= 0) return;
    const { pose, velocity } = this;
    const driving = isDriving(intent);
    const forward = directionOf(pose.yaw, pose.pitch, this.forward);
    const along = velocity.dot(forward);
    const drag = intent.brake ? C.brakeDrag : driving ? C.thrustDrag : C.glideDrag;
    // 進む向きと横滑りで抵抗を変え、体の向きへ速度が揃うようにする
    const sideDrag = Math.max(drag, C.sideDrag);
    velocity.addScaledVector(forward, -along).multiplyScalar(Math.exp(-sideDrag * dt));
    velocity.addScaledVector(forward, along * Math.exp(-drag * dt));

    if (!intent.brake) this.reverseWait = 0;
    else if (along > this.cruiseSpeed * 0.1) this.reverseWait = C.reverseDelay;
    else if (this.reverseWait > 0) this.reverseWait -= dt;
    else velocity.addScaledVector(forward, -this.cruiseSpeed * C.reverseRatio * drag * dt);

    if (driving) {
      // 見ている方から体がそれている間は、弱く進む
      const aligned = Math.max(
        0.25,
        Math.cos(shortestTurn(pose.yaw, intent.lookYaw)) * Math.cos(intent.lookPitch - pose.pitch),
      );
      const top = intent.dash ? this.dashSpeed : this.cruiseSpeed;
      velocity.addScaledVector(forward, top * C.thrustDrag * aligned * dt);
      if (this.surging) this.fade(dt, top);
    } else if (this.surging) {
      this.fade(dt, 0);
    }
  }

  /** 空中で、見ている向きを基準に前後左右へ少し動く。高さには影響しない */
  private drift(dt: number, intent: SwimIntent): void {
    const forward = Number(isDriving(intent)) - Number(intent.brake);
    const wish = this.wish.set(
      Math.sin(intent.lookYaw) * forward - Math.cos(intent.lookYaw) * intent.steer,
      0,
      Math.cos(intent.lookYaw) * forward + Math.sin(intent.lookYaw) * intent.steer,
    );
    if (wish.lengthSq() === 0) return;
    wish.normalize();
    const growth = this.scale ** C.speedGrowth;
    // すでにその向きへ速く動いていれば足さない。跳ぶ勢いより速くはならない
    const room = C.airSpeed * this.spring * growth - this.velocity.dot(wish);
    if (room > 0) this.velocity.addScaledVector(wish, Math.min(room, C.airAccel * this.spring * growth * dt));
  }

  /** 岸では着地してから身を曲げ、一度だけ地面を蹴る。空中で再加速しない */
  private land(dt: number, intent: SwimIntent): void {
    this.ashore = true;
    this.carried.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.lungeTime = 0;
    this.surging = false;
    this.groundedTime += dt;
    if (this.groundedTime < C.flop.rest || (!isDriving(intent) && !intent.brake)) return;

    // 同じ体長比の弧を描くよう、高さから初速と滞空時間を求める
    const up = Math.sqrt(2 * C.flop.gravity * C.flop.height * this.scale);
    const speed = C.flop.reach * this.scale * C.flop.gravity / (2 * up);
    directionOf(this.pose.yaw, 0, this.velocity).multiplyScalar(intent.brake ? -speed : speed);
    // 急な土手を登る力だけを除く。下りや横へは自分で跳ねて抜け出せる
    if (this.bankNormal.y < C.flop.minUp) {
      const downhill = this.wish.copy(this.bankNormal).setY(0).normalize();
      this.velocity.addScaledVector(downhill, -Math.min(0, this.velocity.dot(downhill)));
    }
    this.velocity.y = up;
    this.groundedTime = 0;
  }

  private collide(): void {
    const { pose, velocity, obstacles, point, normal, bankNormal } = this;
    confine(pose.position);
    bankNormal.set(0, 0, 0);

    const forward = directionOf(pose.yaw, pose.pitch, this.forward);
    const radius = BODY_RADIUS * this.scale;
    for (let pass = 0; pass < 3; pass++) {
      let touched = false;
      for (const offset of BODY_POINTS) {
        point.copy(pose.position).addScaledVector(forward, offset * this.scale);
        const distance = obstacles.distance(point.x, point.y, point.z);
        const gap = distance - radius;
        if (gap >= 0) continue;
        touched = true;
        obstacles.normal(point, normal);
        if (normal.y > 0.3 && distance < obstacles.solidDistance(point.x, point.y, point.z)) {
          if (isLand(point.x, point.z) && supportedOnBank(pose, this.scale)) {
            if (normal.y > bankNormal.y) bankNormal.copy(normal);
            // 着地後は高さだけを合わせる。法線方向に押すと毎コマ斜面を滑ってしまう
            if (this.groundedTime > 0) {
              pose.position.y -= gap / normal.y;
              continue;
            }
          } else if (this.airborne && offset !== 0) {
            // 片端だけが岸の凹凸に掛かり胴が水上に浮くときは、接触点から胴の下までの傾きで落とす
            const { x, z } = pose.position;
            const floor = floorHeight(x, z);
            const rise = point.y - radius - floor;
            const dx = x - point.x;
            const dz = z - point.z;
            const runSq = dx * dx + dz * dz;
            if (floor < waterAt(x, z) && rise > radius && runSq > 0) {
              normal.set(dx, runSq / rise, dz).normalize();
            }
          }
        }
        pose.position.addScaledVector(normal, -gap);
        const into = velocity.dot(normal);
        if (into < 0) velocity.addScaledVector(normal, -into);
      }
      if (!touched) break;
    }
    // 押し戻された結果、水際へはみ出した場合も重力で落とす
    if (bankNormal.y > 0 && !supportedOnBank(pose, this.scale)) bankNormal.set(0, 0, 0);
  }

  /** 出入りの瞬間に水しぶきを知らせる。動きには影響しない */
  private crossSurface(): void {
    // 出るときと戻るときの高さを変え、水面際で細かく切り替わらないようにする
    const airborne = this.airborne ? this.exposed > 0.5 : this.exposed >= 1;
    if (airborne === this.airborne) return;
    this.airborne = airborne;
    // 水から出たら飛びかかりは終わり。戻ったときに、残った勢いで急に止まらないようにする
    if (airborne) {
      this.lungeTime = 0;
      this.surging = false;
      this.sinkTime = 0;
    } else {
      this.ashore = false;
      this.sinkTime = C.splashdown.time;
    }
    const { x, z } = this.pose.position;
    this.onSplash(x, z, clamp(Math.abs(this.velocity.y) / this.dashSpeed, 0.15, 1));
  }
}
