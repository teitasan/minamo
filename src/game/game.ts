import { MathUtils, Vector3 } from 'three';
import { CONFIG } from '../config';
import { directionOf } from '../core/angles';
import { Angler } from '../angler/angler';
import type { Lure } from '../angler/lures';
import { SPECIES, type Species } from '../creatures/species';
import { isExposed, type Creature } from '../ecosystem/creature';
import { Ecosystem, type Visitor } from '../ecosystem/ecosystem';
import { Swimmer, type SwimIntent } from '../player/swimmer';
import { biteChance } from '../rules/bite';
import { skyAt } from '../rules/day';
import { eat, fullEnergy, hurt, isDead, spend, tick, type Energy } from '../rules/energy';
import { grow, growthTo } from '../rules/growth';
import type { Obstacles } from '../world/obstacles';

const B = CONFIG.bite;
const D = CONFIG.danger;
const L = CONFIG.lock;

const G = CONFIG.growth;
const GROWTH = growthTo(G.playerLimit, CONFIG.size.playerStart, G.playerPeak, G.playerTime);

/** これ以上育つと、どの生き物も一口で食べられる */
const PEAK_SIZE = Math.max(...SPECIES.map((s) => s.size[1])) * CONFIG.size.swallowRatio;

/** 死因。by は食べた相手。いなければ、釣り上げられたか餓死 */
export interface Death {
  readonly by: Species | null;
  readonly landed: boolean;
}

export interface GameEvents {
  /** プレイヤーが食べた */
  ate?(prey: Creature): void;
  /** 噛みついたが逃げられた */
  escaped?(prey: Creature): void;
  /** プレイヤーが噛まれた */
  bitten?(by: Creature): void;
  /** 追ってきた相手を振り切った */
  evaded?(by: Creature): void;
  /** 食べたものがルアーで、針に掛かった */
  hooked?(lure: Lure): void;
  /** 糸を切って逃げ、ルアーを奪った */
  freed?(lure: Lure): void;
  /** 水場でいちばん大きな魚になった */
  crowned?(): void;
  died?(death: Death): void;
  /** 生き物どうしで食べられた */
  eaten?(prey: Creature): void;
  /** 砂に潜った */
  buried?(c: Creature): void;
  ripple?(x: number, z: number, strength: number): void;
}

const IDLE = { thrust: false, dash: false, brake: false, steer: 0 };

/** 一度の遊び。画面には触れないので、描画なしでも進められる */
export class Game {
  readonly player: Swimmer;
  readonly ecosystem: Ecosystem;
  readonly angler: Angler;
  /** 今の時刻（0〜1）。0 が真夜中 */
  time: number = CONFIG.day.start;
  energy: Energy = fullEnergy();
  /** 体長（cm）。見た目と動きの大きさは、これに少し遅れて追いつく */
  size: number = CONFIG.size.playerStart;
  catches = 0;
  /** 噛まれた回数 */
  bites = 0;
  death: Death | null = null;
  /** 天敵のいない大きさになったか */
  crowned = false;
  /** 水草に隠れているか */
  hidden = false;
  dashing = false;
  /** 噛みつけば飛びかかる相手 */
  aimed: Creature | null = null;
  /** 狙い続けている相手。カメラが追い、噛みつくときも優先する */
  locked: Creature | null = null;
  private lockLost = 0;
  private chased = false;
  /** 襲われない残り時間 */
  safeTime: number = D.startSafeTime;
  private readonly visitor: Visitor;
  private biteWait = 0;
  /** 押してから、噛みつけるようになるまで覚えておく時間 */
  private biteWish = 0;
  private prey: Creature | null = null;
  private lungeTime = 0;
  private readonly aim = new Vector3();
  private readonly offset = new Vector3();
  private readonly eye = new Vector3();

  constructor(
    private readonly obstacles: Obstacles,
    private readonly cover: (x: number, y: number, z: number) => boolean,
    private readonly random: () => number,
    private readonly events: GameEvents = {},
  ) {
    this.player = new Swimmer(obstacles, (x, z, strength) => events.ripple?.(x, z, strength));
    this.player.scale = this.size / 10;
    this.player.place(0, CONFIG.world.waterLevel * 0.6, 0);
    const game = this;
    this.visitor = {
      position: this.player.pose.position,
      velocity: this.player.velocity,
      get size() {
        return game.size;
      },
      get alive() {
        // 釣り人と引き合っている間は襲わせない
        return !game.death && !game.angler.fight && game.safeTime <= 0;
      },
      get loud() {
        return game.dashing || game.biteWait > 0;
      },
    };
    this.ecosystem = new Ecosystem(obstacles, cover, random, {
      eaten: (prey) => events.eaten?.(prey),
      buried: (c) => events.buried?.(c),
      ripple: (x, z, strength) => events.ripple?.(x, z, strength),
      attacked: (by) => this.suffer(by),
      evaded: (by) => events.evaded?.(by),
    });
    this.angler = new Angler(obstacles, random, {
      ripple: (x, z, strength) => events.ripple?.(x, z, strength),
      freed: (lure) => {
        this.safeTime = D.safeTime;
        events.freed?.(lure);
      },
      landed: () => this.die(null, true),
    });
  }

  populate(): void {
    this.ecosystem.populate(this.visitor);
  }

  /** プレイヤーを追っている、一番近い相手 */
  get chaser(): Creature | null {
    return this.ecosystem.chaserOf(this.visitor);
  }

  /** 噛みつける相手。ルアーは獲物と見分けずに扱う */
  private *targets(): Generator<Creature> {
    yield* this.ecosystem.creatures;
    if (this.angler.lure) yield this.angler.lure;
  }

  bite(): void {
    this.biteWish = B.buffer;
  }

  /** 見ている方の相手を狙う。食べられない天敵も狙える。すでに狙っていれば外す。狙う相手がいなければ false */
  toggleLock(lookYaw: number, lookPitch: number): boolean {
    if (this.locked) {
      this.locked = null;
      return true;
    }
    if (this.death || this.angler.fight) return false;
    const { position } = this.player.pose;
    // 画面の中央に見えているものを選べるよう、カメラのあたりから測る
    const aim = directionOf(lookYaw, lookPitch, this.aim);
    const eye = this.eye.copy(position).addScaledVector(aim, -CONFIG.camera.distance * this.player.scale ** CONFIG.camera.distanceGrowth);
    let bestScore = Infinity;
    for (const c of this.targets()) {
      if (!isExposed(c)) continue;
      const d = c.position.distanceTo(position);
      if (d > L.range * this.player.scale ** B.rangeGrowth || !this.clearTo(c)) continue;
      const to = this.offset.subVectors(c.position, eye).normalize();
      const cosine = to.dot(aim);
      if (cosine < L.coneCosine) continue;
      // 中央に近いほど優先し、同じくらいなら近い相手を選ぶ
      const score = Math.acos(Math.min(1, cosine)) + d * 0.012;
      if (score < bestScore) {
        bestScore = score;
        this.locked = c;
      }
    }
    this.lockLost = 0;
    return this.locked !== null;
  }

  private clearTo(c: Creature): boolean {
    return this.obstacles.sweep(this.player.pose.position, c.position, 0.1) > 0.9;
  }

  /** 狙いを外す条件を見る */
  private holdLock(dt: number): void {
    const c = this.locked;
    if (!c) return;
    this.lockLost = this.clearTo(c) ? 0 : this.lockLost + dt;
    const far = L.loseRange * this.player.scale ** B.rangeGrowth;
    if (!isExposed(c) || this.lockLost > L.loseTime || c.position.distanceTo(this.player.pose.position) > far) {
      this.locked = null;
    }
  }

  step(dt: number, wish: SwimIntent): void {
    const { player } = this;
    const intent: SwimIntent = this.death
      ? { ...wish, ...IDLE }
      : { ...wish, dash: wish.dash && !this.energy.exhausted };
    this.dashing = intent.dash && !intent.brake && !player.airborne;
    this.safeTime -= dt;
    this.angler.pull(dt, player);
    if (this.death?.landed) this.angler.haul(dt, player);
    else player.step(dt, intent);
    player.scale = MathUtils.damp(player.scale, this.size / 10, 4, dt);
    const { x, y, z } = player.pose.position;
    this.hidden = !player.airborne && this.cover(x, y, z);

    if (!this.death) {
      const resting = this.hidden && player.velocity.length() < player.cruiseSpeed * 0.2;
      this.energy = tick(this.energy, dt, {
        spend: this.dashing ? CONFIG.swim.dashCostPerSecond : 0,
        // 噛みつきの合間は回復させず、連打すると息切れするようにする
        recovery: this.biteWait > 0 ? 0 : resting ? CONFIG.energy.hiddenRest : 1,
      });
      this.size = grow(this.size, GROWTH, this.energy.max, dt);
      if (!this.crowned && this.size >= PEAK_SIZE) {
        this.crowned = true;
        this.events.crowned?.();
      }
      this.hunt(dt, intent);
      if (isDead(this.energy)) this.die(null);
    }
    // 追われているときと襲われない間は、投げ込ませない
    const calm = !this.death && this.safeTime <= 0 && !this.chaser;
    this.angler.step(dt, player, this.size, { ...intent, dash: this.dashing }, calm);
    this.time = (this.time + dt / CONFIG.day.length) % 1;
    this.ecosystem.sky = skyAt(this.time);
    this.ecosystem.step(dt, this.visitor);
    // 襲われたら狙いを外す。カメラが獲物を追い続けると、逃げる向きを選べない
    const chased = this.chaser !== null;
    if (chased && !this.chased) this.locked = null;
    this.chased = chased;
  }

  // ---- 噛みつく ----

  private hunt(dt: number, intent: SwimIntent): void {
    if (this.angler.fight) {
      this.aimed = this.locked = null;
      this.biteWish = this.lungeTime = 0;
      this.biteWait -= dt;
      return;
    }
    this.holdLock(dt);
    this.aimed = this.findTarget(intent);
    this.biteWait -= dt;
    this.biteWish -= dt;
    if (this.biteWish > 0 && this.biteWait <= 0) {
      this.biteWish = 0;
      this.biteWait = B.cooldown;
      this.lungeTime = B.lungeTime;
      this.prey = this.aimed;
      // 息切れ中は飛び出せず、口の届く相手だけに噛みつける
      if (!this.energy.exhausted) this.player.lunge(B.lungeTime, this.prey?.position ?? null);
      this.energy = spend(this.energy, B.cost);
    }
    if (this.lungeTime <= 0) return;
    this.lungeTime -= dt;
    // 狙いがなくても、口に触れた相手には噛みつく
    const prey = this.prey ?? this.aimed;
    if (!prey || !isExposed(prey) || !this.touches(prey)) return;
    this.lungeTime = 0;
    this.player.endLunge();
    this.snap(prey);
  }

  private snap(prey: Creature): void {
    if (prey === this.angler.lure) {
      this.events.hooked?.(this.angler.hook());
      return;
    }
    this.ecosystem.startle(prey.species, this.player.pose.position);
    const missed = this.random() >= biteChance(this.size, prey.size, prey.woundTime > 0);
    if (missed && this.ecosystem.wound(prey, this.player.pose.position)) {
      this.events.escaped?.(prey);
      return;
    }
    prey.alive = false;
    this.catches++;
    this.energy = eat(this.energy, this.size, prey.size, CONFIG.energy.mealPower);
    this.events.ate?.(prey);
  }

  private touches(c: Creature): boolean {
    const reach = this.player.scale * 0.5 + c.scale * 0.35 + 0.1;
    return this.player.pose.position.distanceToSquared(c.position) < reach * reach;
  }

  /** 正面で一番狙いやすい相手。大きすぎて噛みつけない相手は選ばない */
  private findTarget({ lookYaw, lookPitch }: SwimIntent): Creature | null {
    const { pose, scale } = this.player;
    const facing = directionOf(pose.yaw, pose.pitch, this.offset);
    const aim = directionOf(lookYaw, lookPitch, this.aim);
    // 惰性で泳ぎながら後ろを見ているときは、魚の正面を狙う
    if (facing.dot(aim) < 0.5) aim.copy(facing);
    let best: Creature | null = null;
    let bestScore = Infinity;
    for (const c of this.targets()) {
      if (!isExposed(c)) continue;
      const to = this.offset.subVectors(c.position, pose.position);
      const d = to.length();
      if (d > B.range * scale ** B.rangeGrowth + c.scale * 0.35) continue;
      const cosine = d > 0 ? to.dot(aim) / d : 1;
      // 口元にいる相手は、角度が大きくても狙える
      if (cosine < (d < scale * 0.7 ? 0.2 : B.coneCosine)) continue;
      if (biteChance(this.size, c.size, false) === 0) continue;
      if (c === this.locked) return c;
      const score = d * (1 + (1 - cosine) * 4);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  // ---- 襲われる ----

  private suffer(by: Creature): void {
    if (this.death) return;
    this.bites++;
    // 育ちきっていない天敵は、顎も小さい
    this.energy = hurt(this.energy, by.species.damage * Math.min(1, by.size / by.species.size[0]));
    this.safeTime = D.safeTime;
    this.player.push(by.position, D.knockback);
    this.events.bitten?.(by);
    if (isDead(this.energy)) this.die(by.species);
  }

  private die(by: Species | null, landed = false): void {
    this.death = { by, landed };
    this.aimed = this.locked = null;
    this.angler.quit();
    this.events.died?.(this.death);
  }
}
