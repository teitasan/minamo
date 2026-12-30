import { MathUtils, Vector3 } from 'three';
import { CONFIG } from '../config';
import { directionOf } from '../core/angles';
import { Angler } from '../angler/angler';
import type { Lure } from '../angler/lures';
import type { Species } from '../creatures/species';
import { isExposed, type Creature } from '../ecosystem/creature';
import { Population } from '../ecosystem/population';
import { Ecosystem, type Visitor } from '../ecosystem/ecosystem';
import { findWater, Kin } from '../family/kin';
import { Swimmer, type SwimIntent } from '../player/swimmer';
import { biteChance, biteDamage, biteReach } from '../rules/bite';
import { skyAt } from '../rules/day';
import { grow, growthTo } from '../rules/growth';
import { boost, born, canCourt, FIRST, inherit, isGrown, nourish, type Lineage, type Physique, type Trait } from '../rules/lineage';
import { areaAt, areaOf, AREAS, type Area } from '../world/areas';
import { createCurrent } from '../world/current';
import { aboveGreatFall, frothAt } from '../world/river/map';
import { relationTo } from '../rules/size';
import { feed, fillOf, fullVitals, hurt, isDead, spend, thrive, tick, type Vitals } from '../rules/vitals';
import type { Obstacles } from '../world/obstacles';

const B = CONFIG.bite;
const D = CONFIG.danger;
const F = CONFIG.family;
const L = CONFIG.lock;
const V = CONFIG.vitals;

const G = CONFIG.growth;
const GROWTH = growthTo(G.playerLimit, CONFIG.size.playerStart, G.playerPeak, G.playerTime);

/** 死因。by は食べた相手。いなければ、釣り上げられたか餓死 */
export interface Death {
  readonly by: Species | null;
  readonly landed: boolean;
}

export interface GameEvents {
  /** プレイヤーが食べた */
  ate?(prey: Creature): void;
  /** 毒のあるものを食べて、体が痺れた */
  numbed?(): void;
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
  /** 一族で初めて、大滝を越えた */
  crossed?(generation: number): void;
  /** 子を残せる大きさになり、相手が現れた */
  grown?(area: Area): void;
  /** 同じ種の相手が、どこかで跳ねた */
  leapt?(kin: Kin): void;
  /** 相手のそばにいるが、まだ子を残せない。hungry なら腹が足りず、でなければ体が小さい */
  refused?(hungry: boolean): void;
  /** 子を残した */
  bred?(next: Lineage): void;
  /** 親が稚魚のそばを離れた */
  parted?(): void;
  died?(death: Death): void;
  /** 生き物どうしで食べられた */
  eaten?(prey: Creature): void;
  /** 砂に潜った */
  buried?(c: Creature): void;
  /** 石の藻を削り取った */
  scraped?(at: Vector3): void;
  ripple?(x: number, z: number, strength: number): void;
}

/** 一つの水域と、その生き物から見たプレイヤー */
interface Habitat {
  readonly area: Area;
  readonly ecosystem: Ecosystem;
  readonly visitor: Visitor;
}

/** まだ食べられない相手を、狙う順の後ろへ回す値 */
const UNREADY = 1000;

const IDLE = { thrust: false, dash: false, brake: false, steer: 0 };

/** 一度の遊び。画面には触れないので、描画なしでも進められる */
export class Game {
  readonly player: Swimmer;
  private readonly habitats: readonly Habitat[];
  /** 動いている水域と、生き物を置き終えた水域 */
  private awake: readonly Habitat[] = [];
  private readonly settled = new Set<Habitat>();
  private stocked = false;
  private rouseWait = 0;
  /** 相手の現れた水域 */
  courtArea: Area | null = null;
  readonly anglers: readonly Angler[];
  /** 今の時刻（0〜1）。0 が真夜中 */
  time: number = CONFIG.day.start;
  vitals: Vitals = fullVitals();
  /** 食べてきたもので変わっていく体 */
  physique: Physique;
  /** 毒で痺れている残り時間 */
  numbTime = 0;
  /** 時間がたっても腹が減らない。負荷などを調べるときに使う */
  sated = false;
  /** 体長（cm）。見た目と動きの大きさは、これに少し遅れて追いつく */
  size: number = CONFIG.size.playerStart;
  catches = 0;
  /** 噛みついた回数 */
  strikes = 0;
  /** 噛まれた回数 */
  bites = 0;
  death: Death | null = null;
  /** 一族で初めて大滝を越えたのは何代目か。まだなら null */
  crossed: number | null;
  /** 子を残す相手。大人になると現れる */
  readonly mates: Kin[] = [];
  /** 稚魚を守る親。しばらくすると離れていく */
  parent: Kin | null = null;
  /** 寄り添っている相手と、その進み具合（0〜1） */
  partner: Kin | null = null;
  courtship = 0;
  /** 子を残した後の、次の世代。入ったら、この遊びは終わり */
  next: Lineage | null = null;
  private grown = false;
  private guardTime = 0;
  private refuseWait = 0;
  private readonly nest = new Vector3();
  /** 水草に隠れているか */
  hidden = false;
  dashing = false;
  /** 噛みつけば飛びかかる相手 */
  aimed: Creature | null = null;
  /** 見ている方にいる相手。右クリックで狙えるのも、画面に名前を出すのも、この相手 */
  pointed: Creature | null = null;
  /** 狙い続けている相手。カメラが追い、噛みつくときも優先する */
  locked: Creature | null = null;
  private lockLost = 0;
  private chased = false;
  /** 襲われない残り時間 */
  safeTime: number = D.startSafeTime;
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
    readonly lineage: Lineage = FIRST,
    readonly observing = false,
    public population?: Population,
  ) {
    this.player = new Swimmer(obstacles, (x, z, strength) => events.ripple?.(x, z, strength));
    this.player.scale = this.size / 10;
    this.physique = born(lineage);
    this.player.current = createCurrent(obstacles, cover);
    this.player.froth = frothAt;
    this.crossed = lineage.crossed;
    const home = areaOf(lineage.home);
    this.player.place(...home.start);
    if (lineage.parentSize) {
      this.nest.copy(this.player.pose.position);
      this.parent = this.createKin(home, lineage.parentSize, this.nest.clone().add(new Vector3(F.guardRadius, 0, 0)));
      this.guardTime = F.guardTime;
    }
    this.habitats = AREAS.map((area) => ({
      area,
      visitor: this.visit(area),
      ecosystem: new Ecosystem(obstacles, cover, random, {
        eaten: (prey) => events.eaten?.(prey),
        buried: (c) => events.buried?.(c),
        scraped: (_c, at) => events.scraped?.(at),
        ripple: (x, z, strength) => events.ripple?.(x, z, strength),
        attacked: (by) => this.suffer(by),
        evaded: (by) => events.evaded?.(by),
        left: (c) => this.handOver(area, c),
      }, area, this.player.current),
    }));
    this.anglers = Array.from({ length: CONFIG.angling.anglers }, () => new Angler(obstacles, random, {
      ripple: (x, z, strength) => events.ripple?.(x, z, strength),
      freed: (lure) => {
        this.safeTime = D.safeTime;
        events.freed?.(lure);
      },
      landed: () => this.die(null, true),
    }));
    this.rouse();
  }

  /** 生き物を置く。まだ遠い水域には、近づいたときに置く */
  populate(): void {
    this.population ??= new Population(Math.floor(this.random() * 0x100000000));
    for (const h of this.habitats) h.ecosystem.population = this.population.areas[h.area.id];
    this.stocked = true;
    this.rouse();
  }

  /** 流れていくものを、隣の動いている水域へ渡す。渡せなければ false */
  private handOver(from: Area, c: Creature): boolean {
    const next = this.awake.find(({ area }) => area !== from && area === areaAt(c.position.x, c.position.z));
    // 移動先に個体群がない種は、区間外の個体群には混ぜない。
    if (c.species.life && this.population && !next?.ecosystem.population?.groups[(c.becomes ?? c.species).id]) return false;
    next?.ecosystem.adopt(c);
    return next !== undefined;
  }

  private visit(area: Area): Visitor {
    const game = this;
    return {
      position: this.player.pose.position,
      velocity: this.player.velocity,
      observing: this.observing,
      get size() {
        return game.size;
      },
      get alive() {
        // 釣り人と引き合っている間と、親に守られている間、よその水域にいる間は襲わせない
        return !game.death && !game.next && !game.angler.fight && !game.guarded && game.safeTime <= 0 && area.holds(this.position.x, this.position.z);
      },
      get loud() {
        return game.dashing || game.biteWait > 0;
      },
    };
  }

  /** 魚を掛けている釣り人。いなければ、一人目 */
  get angler(): Angler {
    return this.anglers.find((a) => a.fight || a.landed) ?? this.anglers[0]!;
  }

  /** プレイヤーのいる水域 */
  get area(): Area {
    const { x, z } = this.player.pose.position;
    return areaAt(x, z);
  }

  private get habitat(): Habitat {
    return this.habitats.find((h) => h.area === this.area)!;
  }

  /** プレイヤーのいる水域の生き物 */
  get ecosystem(): Ecosystem {
    return this.habitat.ecosystem;
  }

  /** プレイヤーの近くの、動いている水域の生き物 */
  get ecosystems(): readonly Ecosystem[] {
    return this.awake.map((h) => h.ecosystem);
  }

  /** 世代交代時も同じ水域の個体群を引き継ぐ。 */
  passPopulation(): Population | undefined {
    for (const h of this.settled) h.ecosystem.release();
    this.settled.clear();
    return this.population;
  }

  /** 遠くの水域は個体群だけで進め、近くは一部を実体化する。 */
  private rouse(): void {
    const { x, z } = this.player.pose.position;
    this.awake = this.habitats.filter(({ area }) => area.gap(x, z) < CONFIG.ecosystem.wakeRange);
    for (const h of this.settled) if (!this.awake.includes(h)) {
      h.ecosystem.release();
      this.settled.delete(h);
    }
    for (const h of this.awake) {
      if (!this.stocked || this.settled.has(h)) continue;
      this.settled.add(h);
      h.ecosystem.sky = skyAt(this.time);
      h.ecosystem.populate(h.visitor);
    }
  }

  /** 別の場所へ一瞬で移す。追っ手も釣り人も親も、置いていく。調べものに使う */
  travel({ x, y, z }: Vector3, yaw: number): void {
    for (const angler of this.anglers) angler.packUp();
    this.player.place(x, y, z, yaw);
    this.locked = this.pointed = this.aimed = this.prey = this.partner = this.parent = null;
    this.lungeTime = this.biteWish = this.courtship = this.guardTime = 0;
    this.safeTime = Math.max(this.safeTime, D.startSafeTime);
    this.rouse();
  }

  /** その生き物の暮らす水域 */
  private homeOf(c: Creature): Habitat {
    return this.awake.find(({ ecosystem }) => ecosystem.creatures.includes(c)) ?? this.habitat;
  }

  /** 身についた力の効き目 */
  private boost(trait: Trait): number {
    return boost(this.physique, trait);
  }

  /** 噛みつくときの体の大きさ。噛む力が強いほど、大きな獲物を食べられる */
  get jaw(): number {
    return this.size * this.boost('bite');
  }

  /** 親がそばで守っているか */
  get guarded(): boolean {
    return this.parent !== null && this.guardTime > 0 && this.nest.distanceTo(this.player.pose.position) < F.guardRange;
  }

  /** プレイヤーを追っている、一番近い相手 */
  get chaser(): Creature | null {
    let [nearest, best]: [number, Creature | null] = [Infinity, null];
    for (const { ecosystem, visitor } of this.awake) {
      const c = ecosystem.chaserOf(visitor);
      const d = c ? c.position.distanceToSquared(visitor.position) : Infinity;
      if (d < nearest) [nearest, best] = [d, c];
    }
    return best;
  }

  /** 今噛みついたら食べられる確率 */
  chanceOf(c: Creature): number {
    return biteChance(this.jaw, c.size, c.energy.health);
  }

  /** 噛みつける相手。ルアーは獲物と見分けずに扱う */
  private *targets(): Generator<Creature> {
    for (const { ecosystem } of this.awake) yield* ecosystem.creatures;
    for (const { lure } of this.anglers) if (lure) yield lure;
  }

  bite(): void {
    if (!this.observing) this.biteWish = B.buffer;
  }

  /** 見ている方の相手を狙う。食べられない天敵も狙える。すでに狙っていれば外す。狙う相手がいなければ false */
  toggleLock(lookYaw: number, lookPitch: number): boolean {
    if (this.locked) {
      this.locked = null;
      return true;
    }
    this.locked = this.pointed = this.seek(lookYaw, lookPitch);
    this.lockLost = 0;
    return this.locked !== null;
  }

  /** 見ている方の相手を選ぶ */
  private seek(lookYaw: number, lookPitch: number): Creature | null {
    if (this.death || this.next || this.angler.fight) return null;
    const { position } = this.player.pose;
    // 画面の中央に見えているものを選べるよう、カメラのあたりから測る
    const aim = directionOf(lookYaw, lookPitch, this.aim);
    const eye = this.eye.copy(position).addScaledVector(aim, -CONFIG.camera.distance * this.player.scale ** CONFIG.camera.distanceGrowth);
    const range = L.range * this.player.scale ** B.rangeGrowth;
    let best: Creature | null = null;
    let bestScore = Infinity;
    for (const c of this.targets()) {
      if (!isExposed(c)) continue;
      const d = c.position.distanceTo(position);
      if (d > range) continue;
      const to = this.offset.subVectors(c.position, eye).normalize();
      const cosine = to.dot(aim);
      if (cosine < L.coneCosine) continue;
      // 中央に近いほど優先し、同じくらいなら近い相手を選ぶ。群れの中で名前が跳び回らないよう、いまの相手を少し優先する
      const score = Math.acos(Math.min(1, cosine)) + d * L.farness - (c === this.pointed ? L.keep : 0);
      if (score < bestScore && this.clearTo(c)) {
        bestScore = score;
        best = c;
      }
    }
    return best;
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
    const intent: SwimIntent = this.death || this.next
      ? { ...wish, ...IDLE }
      : { ...wish, dash: wish.dash && !this.vitals.exhausted };
    this.dashing = intent.dash && !intent.brake && !player.airborne;
    this.safeTime -= dt;
    this.numbTime -= dt;
    player.power = this.boost('swim') * (this.numbTime > 0 ? V.numbSpeed : 1);
    player.spring = this.boost('leap');
    this.angler.pull(dt, player);
    if (this.death?.landed) this.angler.haul(dt, player);
    else player.step(dt, intent);
    player.scale = MathUtils.damp(player.scale, this.size / 10, 4, dt);
    const { x, y, z } = player.pose.position;
    this.hidden = !player.airborne && this.cover(x, y, z);

    if (this.observing) {
      this.focus(dt, intent);
    } else if (!this.death && !this.next) {
      const resting = this.hidden && player.velocity.length() < player.cruiseSpeed * 0.2;
      this.vitals = tick(this.vitals, dt, {
        spend: this.dashing ? CONFIG.swim.dashCostPerSecond / this.boost('store') : 0,
        // 噛みつきの合間は回復させず、連打すると息切れするようにする
        recovery: this.biteWait > 0 ? 0 : resting ? CONFIG.energy.hiddenRest : 1,
        healing: resting ? CONFIG.energy.hiddenRest : 1,
        hunger: this.sated ? 0 : CONFIG.energy.hungerPerSecond / this.boost('store'),
      });
      this.size = grow(this.size, GROWTH, thrive(this.vitals.belly), dt);
      if (this.crossed === null && !player.airborne && aboveGreatFall(x, z)) {
        this.crossed = this.lineage.generation;
        this.events.crossed?.(this.crossed);
      }
      this.hunt(dt, intent);
      this.court(dt);
      if (isDead(this.vitals)) this.die(null);
    }
    this.moveKin(dt);
    // 追われているときと襲われない間は、投げ込ませない
    const calm = !this.death && !this.next && !this.guarded && this.courtship === 0 && this.safeTime <= 0 && !this.chaser;
    if (!this.observing) {
      const { fight } = this.angler;
      for (const angler of this.anglers) {
        const others = this.anglers.filter((a) => a !== angler && a.present).map((a) => a.foot);
        angler.step(dt, player, this.size, { ...intent, dash: this.dashing }, calm && !fight, others);
      }
    }
    this.time = (this.time + dt / CONFIG.day.length) % 1;
    const sky = skyAt(this.time);
    this.rouseWait -= dt;
    if (this.rouseWait <= 0) {
      this.rouseWait = 0.5;
      this.rouse();
    }
    for (const { ecosystem, visitor } of this.awake) {
      ecosystem.sky = sky;
      ecosystem.step(dt, visitor);
    }
    if (this.population?.step(dt)) {
      for (const { ecosystem, visitor } of this.awake) ecosystem.replenish(visitor);
    }
    // 襲われたら狙いを外す。カメラが獲物を追い続けると、逃げる向きを選べない
    const chased = this.chaser !== null;
    if (chased && !this.chased) this.locked = null;
    this.chased = chased;
  }

  // ---- 噛みつく ----

  /** 噛みつこうとして、まだ相手に届いていないか */
  get striking(): boolean {
    return this.lungeTime > 0;
  }

  private focus(dt: number, intent: SwimIntent): void {
    this.holdLock(dt);
    this.pointed = this.locked ?? this.seek(intent.lookYaw, intent.lookPitch);
  }

  private hunt(dt: number, intent: SwimIntent): void {
    if (this.angler.fight) {
      this.aimed = this.pointed = this.locked = null;
      this.biteWish = this.lungeTime = 0;
      this.biteWait -= dt;
      return;
    }
    this.focus(dt, intent);
    this.aimed = this.findTarget(intent);
    this.biteWait -= dt;
    this.biteWish -= dt;
    if (this.biteWish > 0 && this.biteWait <= 0) {
      this.biteWish = 0;
      this.biteWait = B.cooldown;
      this.lungeTime = B.lungeTime;
      this.strikes++;
      this.prey = this.aimed;
      // 息切れ中は飛び出せず、口の届く相手だけに噛みつける
      if (!this.vitals.exhausted) this.player.lunge(B.lungeTime, this.prey?.position ?? null);
      this.vitals = spend(this.vitals, B.cost / this.boost('store'));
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
    const angler = this.anglers.find((a) => a.lure === prey);
    if (angler) {
      const lure = angler.hook();
      for (const other of this.anglers) if (other !== angler) other.recall();
      this.events.hooked?.(lure);
      return;
    }
    const { ecosystem, visitor } = this.homeOf(prey);
    if (relationTo(this.size, prey.size) === 'predator') {
      // 大きな相手に手を出したら、襲われない時間は終わり。噛まれた直後の無敵を攻めに使わせない
      this.safeTime = 0;
    } else {
      ecosystem.startle(prey.species, this.player.pose.position);
    }
    const missed = this.random() >= this.chanceOf(prey);
    if (missed && ecosystem.provoke(prey, visitor, biteDamage(this.jaw, prey.size))) {
      this.events.escaped?.(prey);
      return;
    }
    prey.alive = false;
    this.catches++;
    const { id, gives } = prey.species;
    const fill = fillOf(this.size, prey.size);
    this.vitals = feed(this.vitals, fill);
    this.physique = nourish(this.physique, id, gives === 'poison' ? null : gives, fill);
    this.events.ate?.(prey);
    if (gives !== 'poison') return;
    this.numbTime = V.numbTime;
    this.events.numbed?.();
  }

  private touches(c: Creature): boolean {
    const reach = this.player.scale * 0.5 + c.scale * 0.35 + 0.1;
    return this.player.pose.position.distanceToSquared(c.position) < reach * reach;
  }

  /** 正面で一番狙いやすい相手。まだ食べられない相手は、狙い続けているか、ほかにいないときだけ選ぶ */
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
      if (d > biteReach(scale, c.scale)) continue;
      const cosine = d > 0 ? to.dot(aim) / d : 1;
      // 口元にいる相手は、角度が大きくても狙える
      if (cosine < (d < scale * 0.7 ? 0.2 : B.coneCosine)) continue;
      if (c === this.locked) return c;
      const score = d * (1 + (1 - cosine) * 4) + (this.chanceOf(c) > 0 ? 0 : UNREADY);
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  // ---- 命をつなぐ ----

  private createKin(area: Area, size: number, at: Vector3): Kin {
    return new Kin(area, this.obstacles, this.random, size, at, {
      splash: (x, z, strength) => this.events.ripple?.(x, z, strength),
      leapt: (kin) => this.events.leapt?.(kin),
    });
  }

  /** ここから一番近い、性格の違う水域 */
  private abroad(): Area {
    const { x, z } = this.player.pose.position;
    const { zone } = this.area;
    return AREAS.filter((a) => a.zone !== zone && a.roomy).reduce((near, a) => (a.gap(x, z) < near.gap(x, z) ? a : near));
  }

  /** 大人になったら、相手をよその水域に置く。生まれた水域では出会えず、旅に出ることになる */
  private meetMates(): void {
    const area = (this.courtArea ??= this.abroad());
    for (let i = 0; i < F.mates; i++) {
      const size = F.mateSize[0] + (F.mateSize[1] - F.mateSize[0]) * this.random();
      const at = findWater(area, this.obstacles, this.random, size / 16, this.player.pose.position, F.mateDistance);
      if (at) this.mates.push(this.createKin(area, size, at));
    }
  }

  /** そばにいる相手に寄り添い続けると、子を残す */
  private court(dt: number): void {
    if (!this.grown && isGrown(this.size)) {
      this.grown = true;
      this.courtArea = this.abroad();
      this.events.grown?.(this.courtArea);
    }
    // 置ける場所が見つからなければ、次の更新でまた探す
    if (this.grown && this.mates.length === 0) this.meetMates();
    this.refuseWait -= dt;
    const { position } = this.player.pose;
    const near = this.angler.fight ? undefined : this.mates.find((m) => m.position.distanceTo(position) < F.courtRange * (m === this.partner ? 1.4 : 1));
    if (near && !canCourt(this.size, this.vitals.belly) && this.refuseWait <= 0) {
      this.refuseWait = 8;
      this.events.refused?.(isGrown(this.size));
    }
    this.partner = near && canCourt(this.size, this.vitals.belly) ? near : null;
    if (!this.partner) {
      this.courtship = Math.max(0, this.courtship - dt / F.courtTime);
      return;
    }
    this.courtship += dt / F.courtTime;
    if (this.courtship < 1) return;
    this.next = inherit({ ...this.lineage, crossed: this.crossed }, this.physique, this.size, this.area.id);
    this.aimed = this.pointed = this.locked = null;
    this.events.bred?.(this.next);
  }

  private moveKin(dt: number): void {
    for (const mate of this.mates) {
      if (mate === this.partner) mate.circle(dt, this.player.pose.position, F.courtRange * 0.55);
      else mate.roam(dt);
    }
    if (!this.parent) return;
    const guarding = this.guardTime > 0;
    this.guardTime -= dt;
    if (guarding && this.guardTime <= 0) this.events.parted?.();
    if (this.guardTime > 0) this.parent.circle(dt, this.nest, F.guardRadius);
    else this.parent.roam(dt);
    // 離れていったら、見えないところで姿を消す
    if (this.guardTime < -10 && this.parent.position.distanceTo(this.player.pose.position) > 60) this.parent = null;
  }

  // ---- 襲われる ----

  private suffer(by: Creature): void {
    if (this.death) return;
    this.bites++;
    // 育ちきっていない天敵は、顎も小さい
    this.vitals = hurt(this.vitals, (by.species.damage * Math.min(1, by.size / by.species.size[0]) * (by.angry ? D.angryBite : 1)) / this.boost('guard'));
    this.safeTime = D.safeTime;
    this.player.push(by.position, D.knockback);
    this.events.bitten?.(by);
    if (isDead(this.vitals)) this.die(by.species);
  }

  private die(by: Species | null, landed = false): void {
    this.death = { by, landed };
    this.aimed = this.pointed = this.locked = null;
    this.angler.quit();
    this.events.died?.(this.death);
  }
}
