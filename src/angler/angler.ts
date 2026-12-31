import { MathUtils, Vector3 } from 'three';
import { CONFIG } from '../config';
import { directionOf, shortestTurn } from '../core/angles';
import { speciesOf } from '../creatures/species';
import { createCreature, type Creature } from '../ecosystem/creature';
import type { Swimmer, SwimIntent } from '../player/swimmer';
import { biteReach } from '../rules/bite';
import { noShake, shake, wearRate, type Shake } from '../rules/line';
import { areaAt, settled, stockOf, type Area } from '../world/areas';
import type { Obstacles } from '../world/obstacles';
import { floorHeight, waterAt } from '../world/terrain';
import { chooseLure, type Lure } from './lures';
import { shoresNear } from './shores';

const { damp, clamp } = MathUtils;
const A = CONFIG.angling;
/** 体の中心から口まで（体長に対する割合） */
const MOUTH = 0.46;

export interface AnglerEvents {
  ripple?(x: number, z: number, strength: number): void;
  /** 糸が切れた */
  freed?(lure: Lure): void;
  /** 岸まで寄せられた */
  landed?(): void;
}

/** 針に掛かってからの引き合い */
export interface Fight {
  readonly lure: Lure;
  /** 釣り人が引いているか。false なら緩めている */
  reeling: boolean;
  /** 引く・緩めるの、残り時間 */
  phaseTime: number;
  /** 糸の傷み（0〜1）。1 で切れる */
  wear: number;
  /** 糸が岩や流木に触れているか */
  rubbing: boolean;
  /** 竿先の下までの水平距離 */
  distance: number;
}

/** 食いついて正体の分かったルアー。口元にぶら下がる */
export interface Snagged {
  readonly lure: Lure;
  /** ルアーの長さ（体長10cmを1とする） */
  readonly scale: number;
}

/** 岸からルアーを投げ込む釣り人。一度に出すルアーは一つだけ */
export class Angler {
  /** 泳がせているルアー。獲物と同じ形で扱う。引き合いの間はない */
  lure: Creature | null = null;
  fight: Fight | null = null;
  snagged: Snagged | null = null;
  /** 糸がきらめいている残り時間 */
  glint = 0;
  /** 竿先。糸はここへ伸びる */
  readonly tip = new Vector3();
  /** 釣り人の足元 */
  readonly foot = new Vector3();
  /** 次に投げ込むまでの時間 */
  wait: number;
  private kind: Lure | null = null;
  private lureTime = 0;
  /** 引く秒数と止める秒数。寄せる距離に合わせて、投げ込むたびに決める */
  private twitch: readonly [pull: number, rest: number] = [1, 1];
  /** 引き上げ始めてからの秒数 */
  private liftTime = 0;
  private depth = 0;
  private leaving = false;
  /** プレイヤーが、噛みつきの届く所まで来ているか */
  private close = false;
  private shaking: Shake = noShake;
  private readonly offset = new Vector3();
  private readonly mouth = new Vector3();
  private readonly away = new Vector3();

  constructor(
    private readonly obstacles: Obstacles,
    private readonly random: () => number,
    private readonly events: AnglerEvents = {},
  ) {
    this.wait = this.between(...A.firstWait);
  }

  /** 釣り上げたか。魚は糸にぶら下がっている */
  landed = false;

  /** 岸に立っているか */
  get present(): boolean {
    return this.lure !== null || this.fight !== null || this.landed;
  }

  /** もうすぐ引き始めるか */
  get warning(): boolean {
    return this.fight !== null && !this.fight.reeling && this.fight.phaseTime < A.warnTime;
  }

  /** ルアーに食いついた */
  hook(): Lure {
    const lure = this.kind!;
    const { x, z } = this.lure!.position;
    const distance = Math.hypot(this.tip.x - x, this.tip.z - z);
    this.fight = { lure, reeling: true, phaseTime: this.between(...A.reelTime), wear: 0, rubbing: false, distance };
    this.snagged = { lure, scale: this.lure!.scale };
    this.shaking = noShake;
    this.dropLure();
    return lure;
  }

  /** 引き合いをやめる */
  quit(): void {
    this.fight = null;
    if (!this.landed) this.snagged = null;
    this.wait = this.between(...A.wait);
  }

  /** 仕掛けを片付ける。魚が、遠くへ一瞬で移ったときに使う */
  packUp(): void {
    this.dropLure();
    this.quit();
  }

  /** 釣り上げた魚を、竿先の下まで引き上げる */
  haul(dt: number, player: Swimmer): void {
    this.mouth.copy(this.tip).y -= 5 + player.scale;
    player.carry(dt, this.mouth, 13);
  }

  /** 泳がせているルアーを引き上げにかかる。ほかの釣り人に魚が掛かったときに使う */
  recall(): void {
    this.leaving = true;
    // 糸を切って逃げた直後に、入れ替わりで投げ込まない
    this.wait = Math.max(this.wait, A.wait[0]);
  }

  /** 引き合いの力を、泳ぐ前の速度に足す */
  pull(dt: number, player: Swimmer): void {
    const { fight, offset, tip } = this;
    if (!fight) return;
    // 竿先へまっすぐ引くと水から吊り上がるので、竿先の真下の水面へ引く
    offset.set(tip.x, waterAt(tip.x, tip.z) - 1, tip.z).sub(player.pose.position).normalize();
    const growth = player.scale ** A.pullGrowth;
    const speed = fight.reeling ? A.reelSpeed : -A.slipSpeed * growth;
    const force = (fight.reeling ? A.reelPull : A.holdPull) * growth * (player.airborne ? 0.25 : 1);
    const lack = speed - player.velocity.dot(offset);
    if (lack > 0) player.velocity.addScaledVector(offset, Math.min(lack, force * dt));
  }

  /** others は、ほかの釣り人の足元 */
  step(dt: number, player: Swimmer, size: number, intent: SwimIntent, calm: boolean, others: readonly Vector3[] = []): void {
    if (this.fight) {
      this.struggle(dt, this.fight, player, intent);
    } else if (this.lure) {
      this.retrieve(dt, this.lure, player);
    } else if (calm) {
      this.wait -= dt;
      if (this.wait <= 0 && !this.cast(player.pose.position, size, others)) this.wait = 1;
    }
  }

  // ---- ルアー ----

  /** near の近くへ投げ込む。よい場所がなければ false */
  cast(near: Vector3, playerSize: number, others: readonly Vector3[] = []): boolean {
    const area = areaAt(near.x, near.z);
    if (!area.holds(near.x, near.z)) return false;
    for (let i = 0; i < 24; i++) {
      const angle = this.random() * Math.PI * 2;
      const r = this.between(...A.castDistance);
      const x = near.x + Math.sin(angle) * r;
      const z = near.z + Math.cos(angle) * r;
      const surface = waterAt(x, z);
      if (!area.holds(x, z) || Math.abs(area.share(x, z)[1]) > 0.5 - 16 / area.depth || floorHeight(x, z) > surface - 9 * area.shoaling) continue;
      if (!settled(x, z) || this.obstacles.solidDistance(x, surface - 3, z) < 2) continue;
      if (!this.standNear(area, x, z, others)) continue;
      this.kind = chooseLure(playerSize, this.random, (id) => stockOf(area, speciesOf(id)).population > 0);
      const species = speciesOf(this.kind.id);
      // どの体長で食いついても、一口で飲み込める大きさにする
      const largest = playerSize / (CONFIG.size.swallowRatio + 0.05);
      const lure = createCreature(species, Math.min(this.between(...this.kind.size), largest), -1, new Vector3(x, surface, z), this.random);
      lure.yaw = lure.previousYaw = Math.atan2(this.tip.x - x, this.tip.z - z);
      this.lure = lure;
      this.lureTime = this.liftTime = 0;
      this.twitch = this.rhythm(Math.hypot(this.tip.x - x, this.tip.z - z) - A.retrieveUntil);
      this.leaving = this.close = false;
      const bed = floorHeight(x, z);
      this.depth = species.motion === 'bottom' ? bed : clamp(near.y + this.between(-3, 3), Math.min(bed + 3, surface - 1.5), surface - 1.5 - 1.5 * area.shoaling);
      this.events.ripple?.(x, z, 0.7);
      return true;
    }
    return false;
  }

  /** run だけ寄せるのに、短くても soak 秒かかる引き方。引く速さは変えず、引きを小さく、間を長くする */
  private rhythm(run: number): readonly [pull: number, rest: number] {
    const [pull, rest] = A.twitch;
    const { speed } = this.kind!;
    const natural = (run / (speed * pull)) * (pull + rest);
    if (natural >= A.soak) return [pull, rest];
    const long = MathUtils.lerp(A.longRest, rest, natural / A.soak);
    return [Math.max(0.2, (run * long) / (A.soak * speed - run)), long];
  }

  /** 糸の長さが足りる、一番近い岸に立つ。なければ false */
  private standNear(area: Area, x: number, z: number, others: readonly Vector3[]): boolean {
    let nearest = Infinity;
    for (const { tip, foot } of shoresNear(area, x, z, (min, max) => this.between(min, max))) {
      const d = Math.hypot(tip[0] - x, tip[1] - z);
      if (d < A.minLine || d >= nearest || others.some((o) => Math.hypot(o.x - foot[0], o.z - foot[1]) < A.apart)) continue;
      nearest = d;
      this.tip.set(tip[0], waterAt(...tip) + A.tipHeight, tip[1]);
      this.foot.set(foot[0], floorHeight(...foot), foot[1]);
    }
    return nearest < Infinity;
  }

  /** 引いては止め、岸へ寄せる */
  private retrieve(dt: number, c: Creature, player: Swimmer): void {
    const { offset, tip, obstacles } = this;
    const { position, velocity } = c;
    c.previousPosition.copy(position);
    c.previousYaw = c.yaw;
    c.previousPitch = c.pitch;
    const before = this.lureTime;
    this.lureTime += dt;
    offset.set(tip.x - position.x, 0, tip.z - position.z);
    const arrived = offset.length() < A.retrieveUntil;
    if (arrived) {
      const near = position.distanceTo(player.pose.position) < A.teaseRange;
      if (this.lureTime > A.soak + (near ? A.teaseTime : 0)) this.leaving = true;
    }
    // 岩に引っかかったままなら、諦めて引き上げる
    if (this.lureTime > A.longest) this.leaving = true;
    offset.normalize();

    const [pullTime, restTime] = this.twitch;
    const cycle = pullTime + restTime;
    const pulling = this.lureTime % cycle < pullTime;
    const tugged = Math.floor(before / cycle) !== Math.floor(this.lureTime / cycle);
    const floating = c.species.motion === 'surface';
    const sunken = c.species.motion === 'bottom';
    // 引き上げるときは、その場から真上へ持ち上げる
    const speed = this.leaving ? 1.5 : pulling ? this.kind!.speed * (arrived ? A.teasePace : 1) : 0;
    const [slow, gain, most] = A.liftSpeed;
    if (this.leaving) this.liftTime += dt;
    velocity.x = damp(velocity.x, offset.x * speed, A.snap, dt);
    velocity.z = damp(velocity.z, offset.z * speed, A.snap, dt);
    if (this.leaving) velocity.y = damp(velocity.y, Math.min(most, slow + gain * this.liftTime), 4, dt);
    else if (floating) velocity.y = 0;
    // 水底に着いてからは、引かれるたびに跳ねて、また沈む
    else if (sunken) velocity.y = tugged && position.y < floorHeight(position.x, position.z) + 0.5 ? 6 : damp(velocity.y, -5, 2.5, dt);
    // 引くと浮き、止めると沈む
    else velocity.y = damp(velocity.y, clamp((this.depth - position.y) * 1.5, -4, 4) + (pulling ? 0.5 : -0.7), 4, dt);
    position.addScaledVector(velocity, dt);
    if (!floating) {
      position.y = Math.max(position.y, floorHeight(position.x, position.z) + (sunken ? 0.12 * c.scale : 1.5));
      const gap = obstacles.solidDistance(position.x, position.y, position.z) - 0.8;
      // 岩や流木に掛からないよう、面から離しながら、上へ乗り越えさせる
      if (gap < 0) {
        position.addScaledVector(obstacles.normal(position, this.away), Math.min(-gap, 12 * dt));
        velocity.y = Math.max(velocity.y, 3);
      }
    }

    const flat = Math.hypot(velocity.x, velocity.z);
    if (flat > 0.3) c.yaw += shortestTurn(c.yaw, Math.atan2(velocity.x, velocity.z)) * (1 - Math.exp(-8 * dt));
    c.pitch = damp(c.pitch, floating || sunken ? 0 : clamp(Math.atan2(velocity.y, Math.max(1, flat)), -0.5, 0.8), 6, dt);
    c.swimEffort = damp(c.swimEffort, pulling ? 0.7 : 0.1, 8, dt);
    c.swing.depth = c.swimEffort;
    c.swing.phase += dt * (4 + c.swimEffort * 14);
    c.swing.fin += dt * CONFIG.swing.fin;
    if (floating && tugged) {
      this.events.ripple?.(position.x, position.z, 0.3);
    }
    if (this.leaving && position.y >= waterAt(position.x, position.z) + (floating ? 1 : 0)) {
      this.events.ripple?.(position.x, position.z, 0.3);
      this.dropLure();
      this.wait = this.between(...A.wait);
      return;
    }
    this.gleam(dt, c, player, tugged);
  }

  /** 噛みつきが届く所まで近づかれると、ときどき糸が光る */
  private gleam(dt: number, c: Creature, player: Swimmer, tugged: boolean): void {
    this.glint = Math.max(0, this.glint - dt);
    const range = biteReach(player.scale, c.scale);
    const d = c.position.distanceTo(player.pose.position);
    const near = d < range;
    if (near && (!this.close || tugged) && this.glint === 0 && this.random() < A.glintChance) this.glint = A.glintTime;
    // 境目を行き来するだけで、何度も光らせない
    this.close = near || (this.close && d < range * 1.5);
  }

  private dropLure(): void {
    if (this.lure) this.lure.alive = false;
    this.lure = null;
    this.glint = 0;
  }

  // ---- 引き合い ----

  private struggle(dt: number, fight: Fight, player: Swimmer, intent: SwimIntent): void {
    const { tip, mouth, offset } = this;
    const { position, yaw, pitch } = player.pose;
    fight.phaseTime -= dt;
    if (fight.phaseTime <= 0) {
      fight.reeling = !fight.reeling;
      fight.phaseTime = fight.reeling ? this.between(...A.reelTime) : this.between(...A.slackTime);
    }

    const facing = directionOf(yaw, pitch, offset);
    mouth.copy(position).addScaledVector(facing, MOUTH * player.scale);
    fight.rubbing = this.obstacles.sweep(mouth, tip, 0.05) < 1;
    const dx = tip.x - position.x;
    const dz = tip.z - position.z;
    fight.distance = Math.hypot(dx, dz);
    const driving = (intent.thrust || intent.dash) && !intent.brake;
    const against = driving ? -(facing.x * dx + facing.z * dz) / Math.max(0.01, fight.distance) : 0;
    fight.wear += wearRate({ taut: fight.reeling, against, dash: intent.dash, rubbing: fight.rubbing }) * dt;

    const { next, hit } = shake(this.shaking, Math.sign(intent.steer), dt);
    this.shaking = next;
    if (hit && player.airborne) fight.wear += A.airShakeWear;
    else if (hit && fight.reeling) fight.wear += A.shakeWear;

    if (fight.wear >= 1) {
      this.quit();
      this.events.freed?.(fight.lure);
    } else if (fight.distance < A.landDistance) {
      this.landed = true;
      this.events.ripple?.(position.x, position.z, 1);
      this.events.landed?.();
    }
  }

  private between(min: number, max: number): number {
    return min + this.random() * (max - min);
  }
}
