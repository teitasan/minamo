import { MathUtils, Vector3 } from 'three';
import type { Group, PopulationArea } from './population';
import { CONFIG } from '../config';
import { directionOf, shortestTurn } from '../core/angles';
import { SPECIES, speciesOf, type Life, type Species, type SpeciesId } from '../creatures/species';
import { appetite, huntingRange } from '../rules/appetite';
import { biteChance, biteDamage } from '../rules/bite';
import { bodyOf, overlap } from '../rules/body';
import { cohesion, DAYTIME, dayPace, grazingDepth, huntingMood, isHour, predatorSight, prowl, restRatio, stillness, wariness, type Sky } from '../rules/day';
import { bedShare, FOODS, grazeRate, menuOf, type Food } from '../rules/diet';
import { eat, reproduce } from '../rules/energy';
import { feed, hurt, isDead, spend, tick } from '../rules/vitals';
import { roamingPace, worth } from '../rules/forage';
import { grow, vigor } from '../rules/growth';
import { fishStage, fitsMouth } from '../rules/fishStages';
import { relationTo } from '../rules/size';
import { arrivalOf, courseOf, ebbOf, glideOf, slipLeft, spinOf, tiltOf, tipOf, turnRate } from '../rules/turn';
import { POND, settled, stockOf, type Area } from '../world/areas';
import type { Current } from '../world/current';
import type { Obstacles } from '../world/obstacles';
import { floorHeight, waterAt } from '../world/terrain';
import { adultSize, createCreature, footing, isExposed, resize, type Creature, type Mode, type Quarry } from './creature';
import { habitOf, springOf } from '../creatures/bite';
import { roam, settling, stepLimbs, type Limbs } from '../creatures/limbs';
import { surgeOf, swing } from '../creatures/swing';
import { atBed, besideStone, closeOn, coasts, findStone, grubs, openFor, scrapeEnds, scrapeRest, NOTHING, sideOf, stepBite, stepPeck, tasteOf } from './feeding';
import { affinity, lakeShelf, offshore } from './habitat';
import { surfaceFeeders, Vibrations } from './vibration';
import { Larder, type Carcass } from './food';

const { waterLevel } = CONFIG.world;
const C = CONFIG.ecosystem;
const D = CONFIG.danger;
const L = CONFIG.life;
const F = L.forage;
const { damp, clamp, lerp } = MathUtils;

/** 水面からこれだけ離れるまでは、浮いているものは水面についていく */
const AFLOAT = 0.35;
/** 水面で息をする秒数と、頭を上げる角度 */
const AIR_TIME = 1.8;
const AIR_TILT = 0.5;

/** 見えない餌だけで暮らす大きさか */
const grazes = ({ species: { life }, size }: Creature) => life !== null && size <= life.graze.until;

/** 獲物を探しに出る積極さ（0〜1）。噛みつき始めるより少し早くから探す */
const searching = ({ species: { hunt }, energy }: Creature, mood: number) => (hunt ? appetite(hunt, energy.belly - F.lead - mood) : 0);

/** 頭から曲がり、体が遅れて付いてくる種か */
const arcing = ({ species, limbs }: Creature) => species.kind === 'fish' || limbs !== null;

/**
 * 向きを変える速さの限り（毎秒ラジアン）。足のある種は、ふだんはゆっくり回り、襲うときと逃げるときは、足で踏ん張ってすばやく向き直る。
 * 休みに下りる途中で壁に行き当たり、進めないときは、足で掻いてゆっくり向きを変える
 */
function swerveOf({ species: { cruise, burst }, speed, scale, limbs, mode, restTime }: Creature, pace: number): number {
  const usual = cruise * speed;
  if (!limbs) return turnRate(pace, usual, scale);
  if (mode !== 'wander') return turnRate(Math.max(pace, burst * speed * 0.5), usual, scale);
  const least = restTime > 0 ? Math.min(CONFIG.limbs.pivot, turnRate(usual, usual, scale) * limbs.habit.swerve) : 0;
  return Math.max(least, turnRate(pace, usual, scale) * limbs.habit.swerve);
}

/** 空から落ちてくる種か。減っても、また落ちてくる */
const falls = ({ motion }: Species) => motion === 'surface' || motion === 'sink';

/** 体の真ん中が上がれる、いちばん高い所。息をする種は、鼻先を水面に出せる */
const ceiling = ({ species: { breath, rests }, scale, position: { x, z } }: Creature) =>
  waterAt(x, z) - (breath || rests?.at === 'surface' ? 0.05 : 0.16) * scale;

const fits = (hunter: Creature, prey: Creature) => fitsMouth(hunter.species, hunter.size, prey.species, prey.size);

/** 魚の泳ぎの型。魚のほかは undefined */
const styleOf = ({ style }: Species) => (style ? C.styles[style] : undefined);

/** 飛びかかる噛みつきの値。使わない種では undefined */
type Lunge = Readonly<Record<keyof typeof C.lunges.apex, number>>;
const LUNGES: Partial<Record<SpeciesId, Lunge>> = C.lunges;
const UP = new Vector3(0, 1, 0);
/** 面の向きの上向きの成分が、これより大きければ、体を載せて休める */
const BEARS = 0.6;
/** 行く手がふさがれたとき、順に試す向き */
const ASIDE = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5, Math.PI];

/** 魚を食べる種か。薄暗い時間を狙うのは、この種だけ */
const huntsFish = (species: Species) => species.damage > 0;

/** その種を食べる種 */
const PREDATORS = new Map(SPECIES.map((s) => [s.id, SPECIES.filter((p) => p.diet.includes(s.id)).map((p) => p.id)]));

/** 生き物から見たプレイヤー。alive でない間は襲われない */
export interface Visitor extends Quarry {
  /** 観察者には近づかれても逃げず、獲物にも選ばない */
  readonly observing?: boolean;
  /** ダッシュや噛みつきで目立っているか。水草の中でも見つかる */
  readonly loud?: boolean;
}

export interface EcosystemEvents {
  /** 生き物が食べられた */
  eaten?(prey: Creature, by: Creature): void;
  /** プレイヤーに噛みついた */
  attacked?(by: Creature): void;
  /** プレイヤーを追っていたが、見失うか追いつけずに諦めた */
  evaded?(by: Creature): void;
  /** 砂に潜った */
  buried?(c: Creature): void;
  /** 石の藻を削るか、水底を探った */
  scraped?(c: Creature, at: Vector3): void;
  /** 流れに運ばれて、この水域を出た。隣の水域が引き取ったら true */
  left?(c: Creature): boolean;
  /** 水面が揺れた。strength は 0〜1 */
  ripple?(x: number, z: number, strength: number): void;
}

interface School {
  readonly goal: Vector3;
  time: number;
  /** 今の仲間。更新のたびに作り直す */
  readonly members: Creature[];
}

/** 一つの水域の生き物。水域の外へは出ない */
export class Ecosystem {
  readonly creatures: Creature[] = [];
  readonly carcasses: Carcass[] = [];
  /** 種ごとの一覧。更新のたびに作り直す */
  private readonly groups = new Map<SpeciesId, Creature[]>(SPECIES.map((s) => [s.id, []]));
  private readonly newborn: Creature[] = [];
  /** この更新で、流れに運ばれて出ていったもの */
  private readonly leavers: Creature[] = [];
  readonly larder: Larder;
  private readonly vibrations: Vibrations;
  /** 今の空。暮らし方が変わる */
  sky: Sky = DAYTIME;
  private insectWait = 0;
  private readonly schools = new Map<SpeciesId, School[]>();
  private readonly desired = new Vector3();
  private readonly offset = new Vector3();
  private readonly ahead = new Vector3();
  private readonly normal = new Vector3();
  private readonly facing = new Vector3();

  constructor(
    private readonly obstacles: Obstacles,
    private readonly hidden: (x: number, y: number, z: number) => boolean,
    private readonly random: () => number,
    private readonly events: EcosystemEvents = {},
    private readonly area: Area = POND,
    /** 水の流れ。null なら止まった水 */
    private readonly current: Current | null = null,
  ) {
    this.vibrations = new Vibrations(area, (s, scale, p) => this.habitat(s, scale, p));
    this.larder = new Larder(area, obstacles, hidden);
  }

  population?: PopulationArea;

  private groupOf(c: Creature) {
    return this.population?.groups[(c.becomes ?? c.species).id];
  }

  private stageOf(c: Creature, g: Group): number {
    return c.becomes ? 0 : c.size >= g.life.mature ? 2 : g.life.larva || c.size >= (g.life.birth + g.life.mature) / 2 ? 1 : 0;
  }

  /** 水域が遠ざかったら、生き残った実体を現在の成長段階で戻す。 */
  release(): void {
    this.vibrations.clear();
    for (const c of this.creatures) {
      const g = this.groupOf(c);
      if (g) {
        g.visible--;
        if (c.alive) g.stages[this.stageOf(c, g)]!.count++;
        else g.count--;
      }
      c.alive = false;
    }
    this.creatures.length = this.carcasses.length = 0;
    this.schools.clear();
  }

  /** 初回は全体の約1/25。以後は離れた適地で少しずつ入れ替える。 */
  replenish(visitor: Visitor, initial = false): void {
    if (!this.population) return;
    for (const g of Object.values(this.population.groups)) {
      const species = speciesOf(g.speciesId);
      if (species.hours && !isHour(this.sky, species.hours)) continue;
      const target = Math.min(Math.round(g.count / this.population.scale), stockOf(this.area, species).crowd);
      if (g.visible > target && !initial) {
        const index = this.creatures.findIndex(c => this.groupOf(c) === g && c.alive && c.mode === 'wander'
          && visitor.position.distanceToSquared(c.position) > 105 ** 2);
        if (index >= 0) {
          const c = this.creatures.splice(index, 1)[0]!;
          g.stages[this.stageOf(c, g)]!.count++;
          g.visible--;
          c.alive = false;
        }
        continue;
      }
      const missing = target - g.visible;
      if (missing <= 0 || (!initial && this.random() > Math.min(1, missing * 0.25))) continue;
      for (let i = 0; i < (initial ? missing : 1); i++) {
        let pick = this.random() * (g.count - g.visible);
        const u = g.stages.find(stage => (pick -= stage.count) < 0);
        if (!u) break;
        const kind = u.ageClass === 0 && g.life.larva ? speciesOf(g.life.larva) : species;
        const size = u.ageClass === 2 ? Math.max(g.life.mature, adultSize(kind, this.random(), kind.size[0] / kind.size[1])) : u.profile.size;
        if (this.settle(kind, visitor, { size, parent: kind === species ? null : species, initial })) {
          u.count--;
          g.visible++;
        }
      }
    }
  }

  /** 最初の生き物を置く。visitor のすぐそばは避ける */
  populate(visitor: Visitor): void {
    for (const species of SPECIES) {
      const stock = stockOf(this.area, species);
      const schools = Array.from({ length: stock.schools }, (): School => {
        const goal = new Vector3();
        this.findHome(species, 1, null, 0, goal);
        return { goal, time: this.between(8, 20), members: [] };
      });
      // 群れの番号を保ったまま、未成熟の間は成魚と別の餌場へ向かう。
      if (species.kind === 'fish') {
        for (const adult of schools.slice()) schools.push({ goal: adult.goal.clone(), time: 0, members: [] });
      }
      this.schools.set(species.id, schools);
      if (species.hours && !isHour(this.sky, species.hours)) continue;
      if (species.life && this.population) continue;
      for (let i = 0; i < stock.population; i++) this.settle(species, visitor);
    }
    this.replenish(visitor, true);
  }

  /** 隣の水域から流れてきたものを引き取る */
  adopt(c: Creature): void {
    const g = this.groupOf(c);
    if (g) { g.visible++; g.count++; }
    this.creatures.push(c);
  }

  count(id: SpeciesId): number {
    return this.creatures.reduce((n, c) => n + Number(c.species.id === id), 0);
  }

  /** visitor を追っている、一番近い生き物 */
  chaserOf(visitor: Visitor): Creature | null {
    let best: Creature | null = null;
    let nearest = Infinity;
    for (const c of this.creatures) {
      if (!c.alive || c.target !== visitor) continue;
      const d = c.position.distanceToSquared(visitor.position);
      if (d < nearest) {
        nearest = d;
        best = c;
      }
    }
    return best;
  }

  /** 噛まれたが逃げようとする。深手なほど、しばらく遅くなる。弱りきって逃げられなければ false */
  wound(c: Creature, from: Vector3, damage: number): boolean {
    if (!this.weaken(c, damage)) return false;
    c.mode = 'flee';
    c.fleeTime = 2;
    c.target = null;
    c.threat.copy(from);
    // 噛まれた勢いで、ひととき飛び出す
    this.offset.subVectors(c.position, from).normalize();
    c.velocity.addScaledVector(this.offset, c.species.burst * c.speed * 0.8);
    return true;
  }

  /** プレイヤーに噛まれた。プレイヤーを獲物とみなす大きさの魚は、逃げずに襲い返す。弱りきっていれば false */
  provoke(c: Creature, visitor: Visitor, damage: number): boolean {
    c.bitten = true;
    if (!huntsFish(c.species) || relationTo(c.size, visitor.size) !== 'prey') return this.wound(c, visitor.position, damage);
    if (!this.weaken(c, damage)) return false;
    const chaser = this.chaserOf(visitor);
    // 構えている間に噛まれ続けても、構え直さない
    if (visitor.alive && !chaser) this.pursue(c, visitor, D.angryWindup);
    c.angry = c.target === visitor;
    return true;
  }

  /** HPを削り、しばらく遅くする。力尽きたら false */
  private weaken(c: Creature, damage: number): boolean {
    const B = CONFIG.bite;
    if (c.species.life) c.energy = hurt(c.energy, damage);
    if (isDead(c.energy)) return false;
    const limp = lerp(1, B.woundSlow, Math.min(1, damage / B.damage));
    c.limp = c.woundTime > 0 ? Math.min(c.limp, limp) : limp;
    c.woundTime = B.woundTime;
    return true;
  }

  private pursue(c: Creature, target: Quarry, windup: number): void {
    c.mode = 'chase';
    c.lostTime = 0;
    c.excursion = 0;
    this.vibrations.beginChase(c);
    c.pursuitStart.copy(c.position);
    c.sighted = true;
    c.lastSeen.copy(target.position);
    c.windTime = windup;
    c.braced = windup > 0;
    c.lunge = null;
    c.recoverTime = c.misses = 0;
    c.target = target;
  }

  /** 仲間が噛まれたので、近くの同じ種が一斉に散る */
  startle(species: Species, from: Vector3): void {
    if (species.alarm === 0) return;
    for (const c of this.creatures) {
      if (!isExposed(c) || c.species !== species || c.position.distanceTo(from) > CONFIG.bite.startleRange) continue;
      c.mode = 'flee';
      c.fleeTime = this.between(1.2, 2.4);
      c.target = null;
      c.threat.copy(from);
    }
  }

  private schoolOf(c: Creature): School | undefined {
    if (c.school < 0) return undefined;
    const schools = this.schools.get(c.species.id);
    if (!schools?.length) return undefined;
    const count = c.species.kind === 'fish' ? schools.length / 2 : schools.length;
    return schools[c.school % count + (fishStage(c.species, c.size) === 'adult' ? 0 : count)];
  }

  step(dt: number, visitor: Visitor): void {
    this.vibrations.step(dt);
    for (const group of this.groups.values()) group.length = 0;
    for (const schools of this.schools.values()) for (const school of schools) school.members.length = 0;
    for (const c of this.creatures) {
      if (!c.alive) continue;
      this.groups.get(c.species.id)!.push(c);
      this.schoolOf(c)?.members.push(c);
    }
    this.larder.step(dt);
    this.steerSchools(dt);
    for (const c of this.creatures) {
      if (!c.alive || !this.live(c, dt)) continue;
      c.previousPosition.copy(c.position);
      c.previousYaw = c.yaw;
      c.previousPitch = c.pitch;
      c.senseTime -= dt;
      if (c.senseTime <= 0) {
        // プレイヤーを追っている間は、視線が切れたのを見落とさないよう細かく見る
        c.senseTime = c.target === visitor ? 0.05 : this.between(0.12, 0.24);
        this.sense(c, visitor);
        this.vibrations.listen(c);
        this.current?.(c.position.x, c.position.y, c.position.z, c.flow);
      }
      c.hungerTime -= dt;
      c.woundTime -= dt;
      c.goalTime -= dt;
      if (c.species.motion === 'surface') this.skate(c, dt);
      else if (c.species.motion === 'sink') this.sink(c, dt);
      else if (c.species.motion === 'bottom') this.crawl(c, dt);
      else this.swim(c, dt, visitor);
      this.animate(c, dt);
    }
    this.partBodies(dt);
    this.sinkCarcasses(dt);
    this.renew(dt, visitor);
  }

  // ---- 見る ----

  private mood(species: Species): number {
    if (species.nocturnal) return Math.max(huntingMood(this.sky), 10 - 20 * this.sky.light);
    return huntsFish(species) ? huntingMood(this.sky) : 0;
  }

  private habitat(species: Species, scale: number, at: Vector3): number {
    return species.kind === 'fish' || species.runs ? affinity(species.id, this.area, at, scale, this.obstacles, this.hidden) : 0;
  }

  private sees(c: Creature, point: Vector3, range: number, hunting = false): boolean {
    if (hunting && c.species.kind === 'fish') {
      // 至近距離の餌は取れるが、苦手な場所にいる獲物を遠くからは狙わない
      if (c.species.id === 'apex' && offshore(point, this.hidden, this.area.id === 'pond') > 0.75) return false;
      range *= 0.8 + 0.2 * this.habitat(c.species, c.scale, point);
    }
    const reach = this.hidden(point.x, point.y, point.z) ? range * C.hiddenRatio : range;
    const d = c.position.distanceTo(point);
    if (d > reach) return false;
    if (d > 1 + c.scale) {
      directionOf(c.yaw, c.pitch, this.facing);
      const cosine = this.offset.subVectors(point, c.position).dot(this.facing) / d;
      if (cosine < C.viewCosine) return false;
    }
    return this.obstacles.sweep(c.position, point, 0.1) > 0.9;
  }

  private covers(p: Vector3): boolean {
    return this.hidden(p.x, p.y, p.z);
  }

  private sense(c: Creature, visitor: Visitor): void {
    const { species } = c;
    const wary = species.alarm * wariness(this.sky);
    const sight = species.sight * predatorSight(this.sky);
    const mood = this.mood(species);
    if (c.buryTime > 0) c.mode = 'wander';
    let nearest = Infinity;
    if (wary > 0) {
      // 追跡中の1.3倍が最大。種の順と個体の順を保ったまま、届かない相手は先に除く。
      const limit = (wary * 1.3) ** 2;
      for (const id of PREDATORS.get(species.id)!) {
        for (const o of this.groups.get(id)!) {
          if (!o.alive) continue;
          const d = o.position.distanceToSquared(c.position);
          if (d >= nearest || d >= limit || relationTo(o.size, c.size) !== 'prey' || !fits(o, c)) continue;
          const range = wary * (o.mode === 'chase' ? 1.3 : lerp(0.6, 1, appetite(o.species.hunt!, o.energy.belly - this.mood(o.species))));
          if (d < range * range && this.sees(c, o.position, range)) {
            nearest = d;
            c.threat.copy(o.position);
          }
        }
      }
      if (!visitor.observing && relationTo(visitor.size, c.size) === 'prey') {
        // ゆっくり近づけば、速く寄るより近くまで許す
        const range = wary * clamp(visitor.velocity.length() / 9, 0.35, 1.1);
        const d = visitor.position.distanceToSquared(c.position);
        // 魚は、速く近づくものが押す水を、死角からでも体の横で感じる
        const felt = species.kind === 'fish' ? species.alarm * C.lateral * clamp(visitor.velocity.length() / 9, 0, 1.1) : 0;
        if (d < nearest && (d < felt * felt || (d < range * range && this.sees(c, visitor.position, range)))) {
          nearest = d;
          c.threat.copy(visitor.position);
        }
      }
    }
    if (nearest < Infinity) {
      c.mode = 'flee';
      const [least, most] = styleOf(species)?.flee ?? L.fleeTime;
      c.fleeTime = this.between(least, most);
      c.target = null;
      return;
    }
    if (c.mode === 'chase' && c.target) {
      const { position } = c.target;
      // 岩陰に入られると見失う。プレイヤーが水草に入れば、どれだけ近くても見失う
      const onVisitor = c.target === visitor;
      c.sighted = !(onVisitor && this.covers(position)) && this.sees(c, position, sight * (styleOf(species)?.follow ?? 1));
      if (c.sighted) c.lastSeen.copy(position);
      if (species.kind === 'fish') {
        const cost = species.id === 'apex'
          ? offshore(c.lastSeen, this.hidden, this.area.id === 'pond') * 2 + Math.min(1, c.position.distanceTo(c.pursuitStart) / 25)
          : Math.max(0, 0.55 - this.habitat(species, c.scale, c.lastSeen));
        c.excursion += cost * c.senseTime;
      }
      // 飛びかかりを外して行き過ぎた間は、見失ったうちに入れない
      if (!c.sighted) c.lostTime += c.lunge || c.recoverTime > 0 ? 0 : c.senseTime;
      else if (!onVisitor) c.lostTime = 0;
      return;
    }
    const { hunt } = species;
    if (c.mode !== 'wander' || !hunt) return;

    const { belly, stamina, exhausted } = c.energy;
    // 休んだ後、息が整ってから追い始める
    if (c.hungerTime > 0 || exhausted || stamina < CONFIG.energy.cap * 0.6) return;
    let best: Quarry | null = null;
    // 腹が減るほど、遠くの獲物まで狙う
    const range = huntingRange(appetite(hunt, belly - mood), c.scale, sight);
    // 飢えると、確実でない相手にも噛みつく
    const least = belly < Math.min(L.desperateAt, hunt.full) ? L.desperateLeast : 1;
    // 物音の近くだけ注意深く見る。視野・遮蔽・食性・体格の条件は普段と同じ。
    const focus = this.vibrations.focus(c);
    const alert = focus && c.position.distanceToSquared(focus) < 16 ** 2;
    if (range > 0 || alert) {
      const limit = (alert ? Math.max(sight, range) : range) ** 2;
      for (const id of species.diet) {
        for (const o of this.groups.get(id)!) {
          if (!isExposed(o)) continue;
          const d = o.position.distanceToSquared(c.position);
          if (d >= nearest || d >= limit) continue;
          const reach = alert && o.position.distanceToSquared(focus) < 4 ** 2 ? Math.max(sight, range) : range;
          if (d < reach ** 2 && fits(c, o) && biteChance(c.size, o.size) >= least && this.sees(c, o.position, reach, true)) {
            nearest = d;
            best = o;
          }
        }
      }
    }
    // 小魚を食べる種は、小さなプレイヤーも狙う。普段の獲物より早い空腹で、遠くからでも寄ってくる
    const temptedRange = huntingRange(appetite(hunt, belly - D.temptation - mood), c.scale, sight);
    const tempted = !visitor.observing && visitor.alive && temptedRange > 0;
    // 水草の中のプレイヤーには、目立つ動きをしない限り気づかない
    if (tempted && species.diet.includes('minnow') && relationTo(c.size, visitor.size) === 'prey') {
      const d = visitor.position.distanceToSquared(c.position);
      if (d < nearest && d < temptedRange ** 2 && (visitor.loud || !this.covers(visitor.position))
        && !this.chaserOf(visitor) && this.sees(c, visitor.position, temptedRange, true)) best = visitor;
    }
    if (best) this.pursue(c, best, best === visitor ? D.windup : 0);
  }

  // ---- 動く ----

  private swim(c: Creature, dt: number, visitor: Visitor): void {
    if (c.aloft) return this.fall(c, dt);
    if (c.heedTime > 0) c.heedTime -= dt;
    const { species, position, velocity } = c;
    const cruise = species.cruise * c.speed;
    const style = styleOf(species);
    const burst = species.burst * c.speed * (c.woundTime > 0 ? c.limp : 1) * (c.energy.exhausted ? style?.tired ?? L.tiredSpeed : 1);
    const desired = this.desired.set(0, 0, 0);
    // 飛び出した勢いは、水の抵抗だけで落ちる。速いほど強く効き、遅くなるほど長く滑る
    const slides = style && c.mode === 'wander' && !(c.whipTime > 0) && velocity.length() > cruise * 1.5;
    let accel = slides ? (C.coast * velocity.lengthSq()) / c.scale : species.cruise * 2;
    if (c.mode !== 'wander') c.scrape = null;
    if (c.mode !== 'chase') c.lunge = null;

    if (c.mode === 'flee') {
      c.fleeTime -= dt;
      c.energy = spend(c.energy, (style ? CONFIG.energy.cap / style.lasting : CONFIG.swim.dashCostPerSecond * L.fleeCost) * dt);
      if (c.fleeTime <= 0) c.mode = 'wander';
      desired.subVectors(position, c.threat).normalize();
      // 群れが同じ方向へ固まらず、散るようにする
      desired.x += Math.sin(c.swimPhase * 0.7 + c.size * 9) * 0.6;
      desired.y = desired.y * 0.6 + Math.cos(c.size * 23) * 0.3;
      desired.z += Math.cos(c.swimPhase * 0.6 + c.size * 5) * 0.6;
      desired.normalize().multiplyScalar(burst);
      if (species.hugs) desired.y = Math.max(desired.y, this.glide(c, this.heightOver(c), Math.hypot(desired.x, desired.z)));
      accel = species.burst * (style?.kick ?? 5);
    } else if (c.mode === 'chase' && c.target && style && LUNGES[species.id]) {
      this.hunt(c, c.target, LUNGES[species.id]!, visitor, burst, desired, dt);
      const most = species.burst * style.kick;
      if (c.lunge && c.lunge.wait <= 0) accel = most * 2;
      // 溜めるときは、すっと勢いを抜いて止まる。噛みついた後は、ふだんの泳ぎへ滑らかに戻す
      else if ((c.mode as Mode) === 'chase') accel = c.windTime > 0 || c.recoverTime > 0 ? Math.min(most, Math.max(species.cruise, velocity.length()) * C.settle) : most;
    } else if (c.mode === 'chase' && c.target) {
      const { target } = c;
      const onVisitor = target === visitor;
      // 見えていない間は、相手の今の場所ではなく、最後に見た場所へ向かう
      const blind = !c.sighted || (onVisitor && this.covers(target.position));
      const d = target.position.distanceTo(position);
      // 飢えているほど、必死に追う
      const chase = burst * (onVisitor ? D.chaseRatio : 1) * lerp(1.05, 0.85, c.energy.belly / CONFIG.energy.cap);
      /** 噛みつける距離まで、あとどれだけか */
      const gap = d - (c.scale * 0.45 + target.size * 0.02 + 0.12);
      const reach = style ? burst * style.lasting * C.stalk.reach : 0;
      const stalking = style?.stalks === true && !c.braced && gap > reach && !blind;
      if (style?.stalks && !c.braced && !stalking && !blind) {
        // 間合いに入ったら、いったん止まって体を溜める。溜めたら、届かなくても飛び出す
        c.braced = true;
        c.windTime = habitOf(species.id).coilTime;
      }
      if (c.windTime > 0) c.windTime -= dt;
      else {
        // 待ち伏せる魚は、遠くからは忍び寄り、間合いに入ってから突進する。プレイヤーには、構えてからすぐ飛び出す
        const cost = stalking ? CONFIG.swim.dashCostPerSecond * C.stalk.cost : style ? CONFIG.energy.cap / style.lasting : CONFIG.swim.dashCostPerSecond;
        c.energy = spend(c.energy, cost * dt);
      }
      if (this.lost(c, target, visitor)) {
        this.giveUp(c, visitor);
      } else if (!blind && !(c.windTime > 0) && gap < 0) {
        if (onVisitor) this.attack(c);
        else this.snap(c, target as Creature);
      } else {
        if (!blind && !(c.windTime > 0)) {
          const closing = this.offset.subVectors(target.position, position).normalize().dot(this.ahead.subVectors(velocity, target.velocity));
          openFor(c, gap, Math.max(closing, chase * 0.35));
        }
        if (!stalking && c.windTime <= 0) this.vibrations.rush(c);
        // 逃げる先を少し読んで追う
        desired
          .copy(blind ? c.lastSeen : target.position)
          .addScaledVector(target.velocity, blind ? 0 : Math.min(0.4, d / chase))
          .sub(position)
          .normalize()
          .multiplyScalar(c.windTime > 0 ? cruise * 0.5 : stalking ? cruise * 1.5 : chase);
        accel = species.burst * (style?.kick ?? 3);
      }
    }
    // 全力で泳ぐ魚は、尾で蹴るたびに伸び、滑る間に落ちる
    if (style && c.mode !== 'wander' && !c.lunge && !(c.windTime > 0) && desired.length() > cruise * 1.6) desired.multiplyScalar(surgeOf(c.swing));
    /** 目当てがあって、急な角度でも上り下りするか */
    let steep = c.mode !== 'wander';
    if (c.mode !== 'wander') c.restTime = c.airTime = 0;
    else if (species.leaps && this.leap(c, dt, desired)) {
      // 跳び出した勢いを、水の中の動きや水面の境で消さない
      if (c.aloft) return;
      accel = species.burst * 3;
      steep = true;
    }
    else if (!(species.breath && this.breathe(c, dt, desired)) && !(species.rests && this.rest(c, dt, desired)) && !(grubs(c) && this.scrape(c, dt, desired))) {
      if (coasts(c)) directionOf(c.yaw, 0, desired).multiplyScalar(cruise);
      else if (!this.vibrations.approach(c, desired)) this.wander(c, desired);
      if (c.limbs) this.amble(c, c.limbs, dt, desired);
      if (species.hugs) this.hug(c, desired);
    }
    // 流れに逆らう分を足す前の、行きたい速さで決める
    if (c.limbs) c.limbs.braced = c.mode === 'wander' && c.airTime === 0 && Math.hypot(desired.x, desired.z) < 1e-3 && !this.sinks(c);

    c.checked = false;
    if (c.scrape || species.hugs || c.restTime > 0 || (species.breath && c.breathTime <= 0)) steep = true;

    // 石に口を当てる間と、休む間は、面を避けない。休みに下りる間は、slideBy が壁や岩に沿わせる。飛びかかる間も、底の近くの相手から逸れないよう、決めた線を進む
    const lies = c.restTime > 0 && ((c.mode === 'wander' && !(species.breath && c.breathTime <= 0)) || !(species.hugs && this.sinks(c)));
    if (!c.scrape && !lies && !c.lunge) {
      const eager = desired.length();
      this.avoid(c, desired);
      // 行き先が岸や岩の向こうなら、面の前で止まってしまうので、選び直す
      if (c.mode === 'wander' && desired.length() < eager * C.turn.stuck) c.goalTime = 0;
    }
    // ふだんは流れに逆らって居場所を保つ。追うときと逃げるときは、流れの向きで速さが変わる
    if (c.mode === 'wander') desired.sub(c.flow).clampLength(0, burst * 0.9);
    // 魚は、その場で回らず、進みながら弧を描いて曲がる。追う間も、外して向き直るときと、大きく向きを変えるときは同じ。逃げるときは、すばやく向きを変える
    const calm = arcing(c) && (c.mode === 'wander' || (c.mode === 'flee' && c.limbs !== null));
    // 餌の間近では、行き過ぎないようにまっすぐ寄る。飛びかかる間は、決めた弧に体を沿わせる
    const arcs = calm ? !(c.scrape && c.scrape.gap < c.scale) : this.wheels(c, desired);
    const before = velocity.length();
    if (!arcs || !this.steer(c, desired, accel, steep, dt)) {
      const change = this.offset.subVectors(desired, velocity);
      const limit = (velocity.length() > desired.length() ? this.slowing(c, change.length(), accel) : accel) * dt;
      if (change.length() > limit) change.setLength(limit);
      c.push = change.length() / dt;
      velocity.add(change);
    } else c.push = Math.max(0, velocity.length() - before) / dt;
    if (!style || c.mode === 'wander' || desired.length() <= before) c.push = 0;
    if (c.mode === 'wander' && (c.scrape || (calm && c.checked && !species.hugs) || (style && velocity.length() > cruise * 1.5))) this.skim(c, dt);
    stepBite(c, dt);
    stepPeck(c, dt);
    position.addScaledVector(velocity, dt).addScaledVector(c.flow, dt);
    this.contain(c);

    // 飛びかかる弧には、体の向きを遅れずに沿わせる。遅れると、横滑りして見える
    const rate = 9 * c.scale ** -0.35 * (c.lunge && c.gliding ? C.lungeTurn : 1);
    if (c.scrape?.beside) {
      const { x, y, z } = c.scrape.forward;
      const pace = species.cruise * c.speed;
      const most = species.kind === 'fish' ? turnRate(pace, pace, c.scale) * dt : Infinity;
      c.yaw += clamp(shortestTurn(c.yaw, Math.atan2(x, z)) * (1 - Math.exp(-rate * dt)), -most, most);
      if (species.kind === 'fish') this.tip(c, Math.asin(y), dt);
      else c.pitch = damp(c.pitch, Math.asin(y), rate, dt);
    } else if (velocity.length() > 0.2) {
      const along = Math.hypot(velocity.x, velocity.z);
      const turn = shortestTurn(c.yaw, Math.atan2(velocity.x, velocity.z)) * (1 - Math.exp(-rate * dt));
      const most = calm || c.limbs ? swerveOf(c, Math.max(along, species.cruise * c.speed)) * dt : Infinity;
      if (!arcs) c.yaw += clamp(turn, -most, most);
      if (arcs) {
        // 傾きは steer が決めた
      } else if (c.scrape && species.kind === 'fish') this.tip(c, tiltOf(velocity.y, along, C.turn.climb[1]!), dt);
      else {
        // 水底で休みに入るときは、止まりながら沈むので、進む向きに合わせると頭から倒れ込む
        const lowest = c.restTime > 0 && species.rests!.at === 'bed' ? glideOf(this.heightOver(c), c.scale) : 1.1;
        c.pitch = damp(c.pitch, clamp(Math.atan2(velocity.y, along), -lowest, 1.1), rate, dt);
      }
    } else if (arcs) {
      // 傾きは steer が決めた
    } else if (c.airTime > 0) c.pitch = damp(c.pitch, AIR_TILT, 3, dt);
    else if (c.restTime > 0) c.pitch = damp(c.pitch, species.rests!.tilt ?? 0, 3, dt);
    if (!arcs) {
      // 追うのをやめて曲がり始めるときに、頭の回る勢いを引き継ぐ
      const quick = C.turn.quick * c.scale ** -0.4;
      c.spin = clamp(shortestTurn(c.previousYaw, c.yaw) / dt, -quick, quick);
      c.turned = c.whipTime = 0;
    }
    if (!arcs && !(c.scrape && species.kind === 'fish')) c.tip = clamp((c.pitch - c.previousPitch) / dt, -C.turn.quick, C.turn.quick);
  }

  /** 追っている魚が、大きく向き直っている途中か。まっすぐ追う間は、狙いに体を合わせる */
  private wheels(c: Creature, desired: Vector3): boolean {
    const { velocity, yaw } = c;
    if (!arcing(c) || c.mode !== 'chase' || c.lunge) return (c.wheeling = false);
    const off = Math.abs(shortestTurn(yaw, Math.atan2(desired.x, desired.z)));
    // 足のある種は、ほとんど後ろの相手にだけ、回り込んで向き直る
    if (c.limbs) return (c.wheeling = off > C.turn.sharp * (c.wheeling ? 1 : 1.6));
    // 横滑りが収まるまで続ける。途中でやめると、体の向きが滑っている向きへ引き戻される
    const slip = Math.abs(shortestTurn(yaw, Math.atan2(velocity.x, velocity.z)));
    return (c.wheeling = c.recoverTime > 0 || off > C.turn.sharp || (c.wheeling && (off > 0.2 || slip > 0.15)));
  }

  /** 遅くなるとき、毎秒どれだけ速さを落とせるか。ふだんは滑りながら緩める。飛び出した勢いは、水の抵抗に任せる */
  private slowing(c: Creature, excess: number, accel: number): number {
    if (c.mode !== 'wander' || c.velocity.length() > c.species.cruise * c.speed * 1.5) return accel;
    return Math.min(accel, ebbOf(Math.max(0, excess), c.scale) * (c.scrape || c.checked || (c.limbs && c.breathTime <= 0) ? C.turn.firm : 1));
  }

  /** 頭を上下へ傾ける */
  private tip(c: Creature, wanted: number, dt: number): void {
    const cruise = c.species.cruise * c.speed;
    c.tip = tipOf(c.tip, c.pitch, wanted, turnRate(Math.max(c.velocity.length(), cruise), cruise, c.scale), c.scale, dt);
    c.pitch += c.tip * dt;
  }

  /**
   * 左右も上下も、頭から向きを変え、体はそれまでの勢いで滑りながら付いてくる。大きく曲がった終わりには、尾を戻して水を蹴る。
   * わずかに下がりたいだけで、向きを変えずに漂うときは false
   */
  private steer(c: Creature, desired: Vector3, accel: number, steep: boolean, dt: number): boolean {
    const { velocity, species, scale } = c;
    const cruise = species.cruise * c.speed;
    if (c.limbs?.braced) {
      this.tip(c, 0, dt);
      c.spin = spinOf(c.spin, 0, Infinity, scale, dt);
      c.yaw += c.spin * dt;
      c.turned = c.limbs.aim = 0;
      return false;
    }
    const level = Math.hypot(desired.x, desired.z);
    const turn = level > 1e-3 ? shortestTurn(c.yaw, Math.atan2(desired.x, desired.z)) : 0;
    // 首を、体より先に行き先へ向ける
    if (c.limbs) c.limbs.aim = clamp(turn, -1, 1);
    const course = courseOf(turn, level, cruise);
    const lift = C.turn.lift * cruise;
    // 真下の餌へは、頭を下げて寄る
    const hovers = !c.scrape && (course.hold || level < 0.05 * cruise);
    const limit = C.turn.climb[steep ? 1 : 0]!;
    const pace = Math.hypot(velocity.x, velocity.z);
    const wanted = !hovers ? tiltOf(desired.y, level, limit) : c.airTime > 0 ? AIR_TILT : c.restTime > 0 ? species.rests!.tilt ?? 0 : 0;
    this.tip(c, wanted, dt);
    // その場では、ひれだけでゆっくり上下する
    if (hovers && !species.hugs) desired.y = clamp(desired.y, -lift, lift);
    if (course.hold && hovers) {
      desired.x *= course.speed / level;
      desired.z *= course.speed / level;
      c.spin = spinOf(c.spin, 0, Infinity, scale, dt);
      c.yaw += c.spin * dt;
      c.turned = 0;
      return false;
    }
    c.spin = spinOf(c.spin, turn, swerveOf(c, pace), scale, dt);
    c.yaw += c.spin * dt;
    // 向きを変え終わるころ、ためた尾を戻して抜け出す
    if (Math.abs(turn) > C.turn.lead) c.turned += c.spin * dt;
    else {
      // 足で掻く種は、曲がり終わりに尾で蹴らない
      if (Math.abs(c.turned) > C.turn.sharp && !c.limbs) c.whipTime = C.turn.whip.time * scale ** 0.4;
      c.turned = 0;
    }
    c.whipTime = Math.max(0, c.whipTime - dt);
    const swift = c.whipTime > 0 ? Math.max(course.speed, cruise * C.turn.whip.speed) : course.speed;
    const most = (c.whipTime > 0 ? accel * 2 : accel) * dt;
    // 水底に沿う魚は、起伏に遅れないように、上下だけを別に動かす。底から離れているほど、頭の向く方へ滑る
    const height = velocity.y;
    const nose = directionOf(c.yaw, species.hugs ? 0 : c.pitch, this.ahead);
    if (species.hugs) velocity.y = 0;
    const steepest = swift * Math.tan(limit);
    const speed = species.hugs || hovers ? swift : steep ? Math.max(swift, desired.length()) : Math.hypot(swift, clamp(desired.y, -steepest, steepest));
    const along = velocity.dot(nose);
    const left = slipLeft(velocity.length(), scale, dt);
    velocity.addScaledVector(nose, -along).multiplyScalar(left).addScaledVector(nose, along + clamp(speed - along, -(c.whipTime > 0 ? most : this.slowing(c, along - speed, accel) * dt), most));
    if (species.hugs) {
      // 足で歩く種は、急な下りでも水底から離れないように、底の近くでは傾きを待たずに下りる
      const free = MathUtils.smoothstep(this.heightOver(c) / scale, c.limbs ? 0.5 : 0.08, c.limbs ? 1 : 0.3);
      velocity.y = height + clamp(lerp(desired.y, hovers ? desired.y : pace * Math.tan(c.pitch), free) - height, -most, most);
    }
    // ひれで上下するのは、体を傾けても足りない分だけ
    else velocity.y += (1 - left) * clamp(desired.y - Math.sin(wanted) * speed, -lift, lift);
    return true;
  }

  /** 追うのをやめるときか */
  private lost(c: Creature, target: Quarry, visitor: Visitor): boolean {
    const { species } = c;
    const style = styleOf(species);
    const onVisitor = target === visitor;
    const patience = style ? style.giveUp[onVisitor ? 1 : 0] : (onVisitor ? D : C).giveUpTime;
    return (!onVisitor && !fits(c, target as Creature)) || c.excursion >= 1 || !isExposed(target) || c.energy.exhausted || c.lostTime >= patience - 1e-6
      || target.position.distanceTo(c.position) > species.sight * predatorSight(this.sky) * 1.3 * (style?.follow ?? 1);
  }

  /** 逃げられたので追うのをやめ、しばらく息を整える */
  private giveUp(c: Creature, visitor: Visitor): void {
    const onVisitor = c.target === visitor;
    c.mode = 'wander';
    c.target = null;
    c.hungerTime = restRatio(this.sky) * this.between(...L.missRest) * lerp(0.4, 1, c.energy.belly / CONFIG.energy.cap);
    if (onVisitor) {
      c.hungerTime = this.between(...D.evadedRest);
      c.angry = false;
      // 見失ったあたりを少し探してから、離れていく
      c.goal.copy(c.lastSeen);
      c.goalTime = this.between(1, 2);
      if (visitor.alive) this.events.evaded?.(c);
    }
    if (c.excursion >= 1 || c.species.id === 'apex') {
      c.goal.copy(c.pursuitStart);
      c.goalTime = 12;
      c.hungerTime = Math.max(c.hungerTime, 4);
    }
  }

  /** 忍び寄るか追いかけて間合いに入り、向きを決めて飛びかかる。desired に泳ぐ向きと速さを入れる */
  private hunt(c: Creature, target: Quarry, lunge: Lunge, visitor: Visitor, burst: number, desired: Vector3, dt: number): void {
    const { species, position, velocity, scale } = c;
    const style = styleOf(species)!;
    const cruise = species.cruise * c.speed;
    const onVisitor = target === visitor;
    const blind = !c.sighted || (onVisitor && this.covers(target.position));
    /** 相手の体の太さの目安 */
    const girth = target.size * 0.02 + 0.12;
    /** 口先から相手まで、あとどれだけか */
    const gap = target.position.distanceTo(position) - scale * 0.45 - girth;
    const speed = burst * lunge.speed;
    // 近いほど、まっすぐ噛みに行く。間近で弧を描くと、相手の周りを回って外す
    const bow = lunge.bow * clamp(gap / scale, 0, 1) * sideOf(c);

    if (c.lunge && c.lunge.wait > 0) {
      // 狙いを定めたまま、飛び出す寸前まで溜める
      c.lunge.wait -= dt;
      c.windTime -= dt;
      desired.copy(c.lunge.velocity).setLength(cruise * 0.5);
      return;
    }
    if (c.lunge) {
      // 溜めた体が伸びるのに合わせて、速さを乗せる。1コマで全速にすると、飛んで見える
      c.lunge.since += dt;
      const flow = lunge.glide > 0 ? MathUtils.smoothstep(c.lunge.since, 0, springOf(scale)) : 1;
      c.lunge.time -= dt * flow;
      c.gliding = lunge.glide > 0;
      c.energy = spend(c.energy, (CONFIG.energy.cap / style.lasting) * dt);
      desired.copy(c.lunge.velocity).multiplyScalar(flow);
      c.lunge.velocity.multiplyScalar(Math.exp(-c.lunge.drag * dt * flow));
      this.arc(c.lunge, position, velocity.length() * dt, scale);
      const closing = this.offset.subVectors(target.position, position).normalize().dot(this.ahead.subVectors(velocity, target.velocity));
      if (gap > 0) openFor(c, gap, Math.max(closing, speed * 0.35));
      if (isExposed(target) && this.mouthMeets(c, target.position, girth + scale * C.gape)) {
        c.lunge = null;
        if (onVisitor) this.attack(c);
        else this.snap(c, target as Creature);
      } else if (c.lunge.time <= 0) {
        // 外した。諦めるか、行き過ぎた所で体勢を立て直す
        c.lunge = null;
        c.braced = false;
        if (++c.misses < lunge.tries) c.recoverTime = lunge.again;
        else this.giveUp(c, visitor);
      }
      return;
    }

    const braced = c.windTime > 0;
    c.windTime -= dt;
    c.recoverTime -= dt;
    const waiting = c.windTime > 0 || c.recoverTime > 0;
    if (this.lost(c, target, visitor)) return this.giveUp(c, visitor);
    const within = !blind && gap < lunge.range * scale;
    if (within && c.recoverTime <= 0) {
      if (lunge.brace > 0 && !c.braced) {
        // 間合いに入ったら、止まって体を溜める
        c.braced = true;
        c.windTime = onVisitor ? lunge.brace : habitOf(species.id).coilTime;
      } else if (c.windTime <= (onVisitor ? lunge.lock : 0)) {
        // 相手の動きを少し読んで、向きを決める。速く動く相手は読み切れない
        const wait = Math.max(0, c.windTime);
        const drag = lunge.glide > 0 ? speed / (lunge.glide * scale) : 0;
        const timeTo = (d: number) => drag > 0 ? -Math.log(1 - Math.min(0.95, (d * drag) / speed)) / drag : d / speed;
        const until = wait + (lunge.glide > 0 ? springOf(scale) / 2 : 0) + Math.min(0.5, timeTo(Math.max(0, gap)));
        const away = this.ahead.copy(target.velocity).clampLength(0, lunge.lead);
        const aim = this.offset.copy(target.position).addScaledVector(away, until).sub(position);
        // 溜めた側へ回り込む弧にする。弧の終わりで、体の真ん中ではなく口が相手に届くよう、頭の長さだけ手前を通す
        const axis = UP.clone().applyAxisAngle(this.normal.copy(aim).normalize(), this.between(-lunge.tilt, lunge.tilt));
        if (bow !== 0) aim.addScaledVector(this.normal.applyAxisAngle(axis, bow), -Math.min(scale * 0.33, aim.length() * 0.5));
        c.braced = true;
        c.lunge = { velocity: aim.clone().applyAxisAngle(axis, -bow).setLength(speed), wait, since: 0, time: timeTo(lunge.range * lunge.over * scale), drag, goal: aim.clone().add(position) };
        desired.copy(c.lunge.velocity).setLength(wait > 0 || lunge.glide > 0 ? cruise * 0.5 : speed);
        return;
      }
    } else if (braced && !waiting) c.braced = false; // 溜めている間に離れられたら、また忍び寄る
    const creeping = style.stalks || waiting;
    if (!waiting) c.energy = spend(c.energy, (creeping ? CONFIG.swim.dashCostPerSecond * C.stalk.cost : CONFIG.energy.cap / style.lasting) * dt);
    const pace = waiting ? cruise * 0.5 : creeping ? cruise * 1.5 : burst * (onVisitor ? D.chaseRatio : 1);
    desired.copy(blind ? c.lastSeen : target.position).addScaledVector(target.velocity, blind || waiting ? 0 : Math.min(0.4, (gap + scale) / pace)).sub(position).setLength(pace);
    // 溜めている間から、弧の出だしの向きに構えておく
    if (waiting) desired.applyAxisAngle(UP, -bow);
  }

  /** 飛びかかる向きを、今の場所から、飛び出す前に決めた所へ届く弧に沿わせる。相手は追わない。通り過ぎたら、まっすぐ進む */
  private arc({ velocity, goal }: NonNullable<Creature['lunge']>, position: Vector3, step: number, scale: number): void {
    const to = this.ahead.subVectors(goal, position);
    const far = to.length();
    const axis = this.normal.crossVectors(velocity, to);
    const off = velocity.angleTo(to);
    if (far < 0.15 * scale || off > 1.4 || axis.lengthSq() < 1e-9) return;
    velocity.applyAxisAngle(axis.normalize(), Math.min(off, ((2 * Math.sin(off)) / far) * step));
  }
  /** 頭から口先までが、相手の体に触れたか */
  private mouthMeets({ position, velocity, scale }: Creature, at: Vector3, radius: number): boolean {
    const ahead = this.ahead.copy(velocity).normalize();
    const along = clamp(this.offset.subVectors(at, position).dot(ahead), scale * 0.2, scale * 0.45);
    return this.offset.addScaledVector(ahead, -along).lengthSq() < radius ** 2;
  }

  /** 育った個体は時々、水面へ駆け上がって跳ぶ。跳ばないときは false */
  private leap(c: Creature, dt: number, desired: Vector3): boolean {
    c.leapTime -= dt;
    if (c.leapTime > 0 || c.scrape || c.size < c.species.life!.mature) return false;
    const { position, velocity, yaw, scale } = c;
    const { height, speed, retry } = C.leap;
    const [ex, ez] = [Math.sin(yaw), Math.cos(yaw)];
    if (ceiling(c) - position.y > 0.1 * scale) {
      desired.set(ex, 1.3, ez).setLength(c.species.burst * c.speed * 0.8);
      return true;
    }
    // 落ちる先まで水が続き、岩や倒木がなければ跳ぶ
    const rise = this.between(...height);
    const up = Math.sqrt(2 * CONFIG.swim.gravity * rise);
    const reach = (2 * up / CONFIG.swim.gravity) * speed;
    const clear = [0.35, 0.7, 1.05, 1.4].every((t) => {
      const [x, z] = [position.x + ex * reach * t, position.z + ez * reach * t];
      const surface = waterAt(x, z);
      return floorHeight(x, z) < surface - 0.5 * scale - 1
        && this.obstacles.solidDistance(x, surface, z) > 0.5 * scale && this.obstacles.solidDistance(x, surface + rise, z) > 0.5 * scale;
    });
    if (!clear) {
      c.leapTime = retry;
      return false;
    }
    velocity.set(ex * speed, up, ez * speed);
    c.aloft = true;
    c.leapTime = c.species.leaps! * this.between(0.5, 1.5);
    this.events.ripple?.(position.x, position.z, 0.5);
    return true;
  }

  /** 跳び上がってから、水に落ちるまで */
  private fall(c: Creature, dt: number): void {
    const { position, velocity } = c;
    velocity.y -= CONFIG.swim.gravity * dt;
    position.addScaledVector(velocity, dt);
    this.area.fence(position);
    c.pitch = clamp(Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z)), -1.1, 1.1);
    if (velocity.y > 0 || position.y > ceiling(c)) return;
    c.aloft = false;
    this.events.ripple?.(position.x, position.z, 0.8);
  }

  /** 時々、水面へ上がって息をする。息をしに行かないときは false */
  private breathe(c: Creature, dt: number, desired: Vector3): boolean {
    c.breathTime -= dt;
    if (c.breathTime > 0) return false;
    const { species, position, speed, scale } = c;
    c.restTime = 0;
    const rise = ceiling(c) - position.y;
    if (c.airTime === 0 && rise > 0.1 * scale + 0.05) {
      desired.set(Math.sin(c.yaw) * 0.5, 1, Math.cos(c.yaw) * 0.5).setLength(species.cruise * speed * (c.limbs ? clamp((rise / scale) * 1.2, 0.5, 1.3) : 1.3));
      return true;
    }
    if (c.airTime === 0) this.events.ripple?.(position.x, position.z, Math.min(0.4, 0.1 + scale * 0.1));
    c.airTime += dt;
    if (c.airTime < AIR_TIME) return true;
    c.airTime = 0;
    c.breathTime = species.breath! * this.between(0.7, 1.3);
    c.goalTime = 0;
    return true;
  }

  /** 着くたびに、時々しばらく足を止める。水底で休む種は底に着き、水面で休む種はその場に浮く。止まらないときは false */
  private rest(c: Creature, dt: number, desired: Vector3): boolean {
    const { species, position, speed, scale } = c;
    const { at, share, depth = 0.05 } = species.rests!;
    if (c.restTime <= 0) {
      const arrived = c.goalTime <= 0 || position.distanceTo(c.goal) < 2 + scale;
      if (!arrived || this.random() > share) return false;
      c.restTime = this.between(...C.restTime);
    }
    const cruise = species.cruise * speed;
    const rise = (at === 'bed' ? floorHeight(position.x, position.z) + footing(c) : waterAt(position.x, position.z) - depth * scale) - position.y;
    desired.set(0, clamp(rise * 2, -cruise, cruise), 0);
    // 水底へは、腹が着くまで前へ滑り、着いてから止まる。手前で止まると、真下へ沈んで見える
    const lands = at === 'bed' && this.sinks(c);
    // 着くまでは、前へ進みながら近づく。下がれなくなったら、そこで休む
    if (lands || (at !== 'bed' && Math.abs(rise) > 0.1 + 0.2 * scale && c.velocity.length() > 0.2)) {
      // 着く前に緩め、着いた所でぴたりと止まらないようにする
      const pace = cruise * (lands ? lerp(0.55, 0.9, clamp(this.heightOver(c) / (0.3 * scale), 0, 1)) : 0.4);
      directionOf(c.yaw, 0, desired);
      if (lands) this.slideBy(c, desired);
      desired.multiplyScalar(pace);
      if (lands) this.hug(c, desired);
      return true;
    }
    c.restTime -= dt;
    // 休み終えたら、次の行き先へ向かう
    if (c.restTime <= 0) this.setOut(c);
    return true;
  }

  /** 水底へ下りる途中で、行く手が壁や岩、切り立った岸なら、いちばん近い空いた向きへ曲がる。その場で止まると、真下へ沈んで見える */
  private slideBy({ position: { x, y, z }, yaw, spin, scale }: Creature, heading: Vector3): void {
    const reach = scale * 0.9;
    // いま曲がっている側から先に見て、左右で迷わないようにする
    const side = spin < 0 ? -1 : 1;
    let widest = -Infinity;
    for (const turn of ASIDE) {
      const toward = yaw + turn * side;
      const [px, pz] = [x + Math.sin(toward) * reach, z + Math.cos(toward) * reach];
      const room = Math.min(this.obstacles.solidDistance(px, y, pz), y - floorHeight(px, pz));
      if (room <= widest) continue;
      widest = room;
      directionOf(toward, 0, heading);
      if (room > scale * 0.2) return;
    }
  }

  /** 足のある種は、遠くへは泳ぎ、水底の近くでは歩く速さに緩める */
  private amble(c: Creature, limbs: Limbs, dt: number, desired: Vector3): void {
    const { scale, speed, position, goal, species } = c;
    const W = CONFIG.limbs;
    const far = position.distanceTo(goal) > W.hop * scale * (limbs.roams ? 0.5 : 1);
    if (roam(limbs, dt, far, species.hugs === true) || this.heightOver(c) > W.lift[1]! * scale) return;
    const most = species.hugs && settling(limbs) && !this.sinks(c) ? 0 : limbs.habit.walk * species.cruise * speed;
    const level = Math.hypot(desired.x, desired.z);
    if (level > most) {
      desired.x *= most / level;
      desired.z *= most / level;
    }
  }

  /** 水底の起伏に沿って進む */
  private hug(c: Creature, desired: Vector3): void {
    const { species: { cruise }, position, velocity, scale, speed, yaw } = c;
    const above = this.heightOver(c) - (c.limbs?.roams && !(c.restTime > 0) ? CONFIG.limbs.hover * scale * (1 - c.limbs.habit.walk) : 0);
    // 底から離れているほど、急いで戻る
    const haste = 1 + C.turn.homing * clamp(above / scale, 0, 1);
    desired.x *= haste;
    desired.z *= haste;
    let level = Math.hypot(desired.x, desired.z);
    // 少なくとも鼻先の下までは、先を見る
    const run = Math.max(0.5 * scale, Math.hypot(velocity.x, velocity.z) * 0.4);
    const grade = (floorHeight(position.x + Math.sin(yaw) * run, position.z + Math.cos(yaw) * run) - floorHeight(position.x, position.z)) / run;
    // 足で歩く種は、急な下りで宙へ飛び出さないように、ゆっくり下りる
    const most = cruise * speed * 0.8;
    if (c.limbs && above < scale && -grade * level > most) {
      const share = most / (-grade * level);
      desired.x *= share;
      desired.z *= share;
      level *= share;
    }
    /** 坂を上り下りする速さ。下りる角度は、坂の傾きから測る。休みに下りる間は、実際に進んでいる分だけ */
    const slope = grade * (c.restTime > 0 ? Math.min(level, Math.hypot(velocity.x, velocity.z)) : level);
    desired.y = clamp(slope + (above < 0 ? -above * 3 : this.glide(c, above, level, slope)), -cruise * speed * 1.3, cruise * speed);
  }

  /** 腹が水底に着くまでの高さ */
  private heightOver(c: Creature): number {
    return c.position.y - floorHeight(c.position.x, c.position.z) - footing(c);
  }

  /** 腹がまだ、水底にも、倒木などにも着いていないか */
  private sinks(c: Creature): boolean {
    const { position: { x, y, z }, scale } = c;
    const near = 0.01 + 0.02 * scale;
    if (this.heightOver(c) <= near) return false;
    // 壁や岩に横から触れただけでは、着いたとみなさない
    return this.obstacles.distance(x, y, z) > footing(c) + near || this.obstacles.normal(c.position, this.normal).y < BEARS;
  }

  /** 水底へ滑り下りる速さ。level は水平に進む速さ。頭を起こすのにかかる間を見越して、早めに緩める。前へ進んでいなければ、ひれでゆっくり沈む */
  private glide({ species, velocity, scale, speed }: Creature, above: number, level: number, slope = 0): number {
    // 壁に当たるなどして進めていない間は、下りる速さも落とす
    const pace = Math.min(level, Math.hypot(velocity.x, velocity.z));
    const soon = above + Math.min(0, velocity.y - slope) * C.turn.foresee * scale ** 0.4;
    return -Math.max(Math.tan(glideOf(soon, scale)) * pace, Math.min(above * 2, C.turn.lift * species.cruise * speed));
  }

  /** 時々、近くの石や水底へ寄り、口を当てて餌をとる。行かないときは false */
  private scrape(c: Creature, dt: number, desired: Vector3): boolean {
    const S = CONFIG.feeding.scrape;
    if (!c.scrape) {
      c.scrapeWait -= dt * (c.energy.belly < L.breedAt ? S.eager : 1);
      if (c.scrapeWait > 0) return false;
      c.scrapeWait = scrapeRest(c);
      // 食べ尽くした所では、口を下ろさずに通り過ぎる
      if (this.larder.taste(tasteOf(c), c.position.x, c.position.z) < S.least) return false;
      c.scrape = findStone(c, this.obstacles);
      if (!c.scrape) return false;
    }
    const { scrape } = c;
    besideStone(scrape, c.scale, desired).sub(c.position);
    const gap = desired.length();
    scrape.gap = gap;
    scrape.beside = scrape.time > 0 || gap < 0.18 * c.scale;
    // 口を下ろす前に、体の向きを合わせる
    const { x, z } = scrape.forward;
    if (scrape.time > 0 || (scrape.beside && Math.abs(shortestTurn(c.yaw, Math.atan2(x, z))) < S.aligned)) {
      const { strokeTime } = S;
      const strokes = Math.floor(scrape.time / strokeTime + 0.55);
      scrape.time += dt;
      if (Math.floor(scrape.time / strokeTime + 0.55) > strokes) this.events.scraped?.(c, scrape.spot);
      desired.multiplyScalar(arrivalOf(1, c.scale, true));
      if (scrape.time > scrapeEnds(c)) c.scrape = null;
    } else {
      scrape.patience -= dt;
      if (scrape.patience <= 0) c.scrape = null;
      // 着くところで止まるように、近づくほど遅くする
      desired.multiplyScalar(Math.min(c.species.cruise * c.speed * 1.2, arrivalOf(gap, c.scale, true) + 0.15) / gap);
    }
    return true;
  }

  /** 追いも逃げもしていないときは、餌を探して泳ぐ */
  private wander(c: Creature, desired: Vector3): void {
    const { species, position } = c;
    let pace: number;
    const school = this.schoolOf(c);
    if (school) {
      // 暗くなると群れがほどけ、めいめいに漂う
      const together = cohesion(this.sky);
      pace = dayPace(this.sky);
      if (c.heedTime > 0) desired.set(Math.sin(c.yaw), 0, Math.cos(c.yaw));
      else desired.subVectors(school.goal, position).normalize();
      desired.multiplyScalar(0.7 * lerp(0.4, 1, together));
      desired.x += Math.sin(c.swimPhase * 0.11 + c.growth!.limit * 41) * (1 - together) * 0.7;
      desired.z += Math.cos(c.swimPhase * 0.09 + c.growth!.limit * 67) * (1 - together) * 0.7;
      this.flock(c, school, desired, together);
    } else {
      const arrived = position.distanceTo(c.goal) < 2 + c.scale;
      // 待ち伏せや定位採餌をする魚は、着いたら流れに逆らってその場に留まる
      const waits = species.id === 'apex' || species.id === 'akame' || species.id === 'char' || species.id === 'amago' || species.id === 'cherrysalmon'
        || species.id === 'dollyvarden' || species.id === 'eyespotperch' || species.id === 'sleeper';
      if (c.goalTime <= 0 || (arrived && !waits)) this.setOut(c);
      pace = grazes(c) ? dayPace(this.sky) : prowl(this.sky) * roamingPace(searching(c, this.mood(species)));
      // 留まる所へは、滑って止まれるように、手前から緩める
      desired.subVectors(c.goal, position).multiplyScalar(arrivalOf(1, c.scale, false) / (species.cruise * c.speed * pace)).clampLength(0, 1);
      for (const o of this.groups.get(species.id)!) {
        if (o === c || !o.alive) continue;
        const gap = this.offset.subVectors(position, o.position);
        const d = gap.length();
        if (d > 0 && d < c.scale * 4) desired.addScaledVector(gap, (1 - d / (c.scale * 4)) / d);
      }
    }
    desired.clampLength(0, 1).multiplyScalar(species.cruise * c.speed * pace);
  }

  /** 次の行き先を決める */
  private setOut(c: Creature): void {
    // 繁殖期のナマズは、互いに行き来できる範囲で浅い方の個体に寄る。
    const { species, position } = c;
    if (species.id === 'catfish' && species.life && this.canBreed(c, species.life)) {
      const depth = waterAt(position.x, position.z) - floorHeight(position.x, position.z);
      for (const mate of this.groups.get(species.id)!) {
        if (mate === c || !this.canBreed(mate, species.life)) continue;
        const p = mate.position;
        if (position.distanceToSquared(p) > 125 ** 2 || !this.area.linked(position.x, position.z, p.x, p.z)) continue;
        const floor = floorHeight(p.x, p.z);
        if (waterAt(p.x, p.z) - floor > Math.min(22, depth)) continue;
        c.goal.set(p.x, floor + footing(c), p.z);
        c.goalTime = 12;
        return;
      }
    }
    this.findFood(c.species, c.scale, c.position, this.foodFor(c), c.goal, this.seeks(c) ? c : null);
    c.goalTime = this.between(8, 18);
  }

  /** 見えない餌では足りず、獲物を探しに出ているか */
  private seeks(c: Creature): boolean {
    const { life } = c.species;
    return life !== null && grazeRate(life.graze, c.size) < life.hunger && searching(c, this.mood(c.species)) > 0.3;
  }

  /** ある場所の餌の多さ（0〜1）を答える関数。満ち足りていれば、どこも同じとみなして近場で過ごす */
  private foodFor(c: Creature): (at: Vector3) => number {
    // 見えない餌だけでは腹がもたない種は、減ってくると獲物のいる所を探す
    const menu = tasteOf(c);
    if (menu !== NOTHING && !this.seeks(c)) return ({ x, z }) => this.larder.taste(menu, x, z);
    if (searching(c, this.mood(c.species)) === 0) return () => 0;
    return (at) => {
      let count = 0;
      for (const id of c.species.diet) {
        for (const o of this.groups.get(id)!) {
          if (o.alive && fits(c, o) && relationTo(c.size, o.size) === 'prey' && o.position.distanceToSquared(at) < F.preyRange ** 2) {
            if (++count >= F.plenty) return 1;
          }
        }
      }
      return Math.min(1, count / F.plenty);
    };
  }

  /** いくつかの場所を見比べ、餌が多くて近い所を選ぶ */
  private findFood(species: Species, scale: number, from: Vector3, food: (at: Vector3) => number, out: Vector3, seeker: Creature | null = null): void {
    const spot = new Vector3();
    const range = this.area.within(from.x, from.z);
    let best = -Infinity;
    const ambush = species.id === 'apex';
    const inlet = ambush && this.area.id === 'pond';
    const tries = ambush ? 4 * F.candidates : F.candidates;
    if (ambush) out.copy(from);
    for (let i = 0; i < tries; i++) {
      // 獲物を探している間は、音やにおいをたどって、獲物のいる所も見比べる
      const tracked = seeker !== null && i % 2 === 1 && this.track(seeker, spot);
      if (!(tracked || this.findSpot(species, scale, null, 0, spot, range)) || !this.area.linked(from.x, from.z, spot.x, spot.z)) continue;
      // ウグイは淵で休み、群れで平瀬にも採餌に出る
      const preference = species.id === 'redfin' && fishStage(species, scale * 10) === 'adult' && i % 2 === 0
        ? 1 - this.habitat(species, scale, spot) : this.habitat(species, scale, spot);
      // 岸に囲まれた入り江では対岸の餌場にも出る。実際に追う時間は深さで制限する。
      if (ambush && !inlet && offshore(spot, this.hidden) > 0.6) continue;
      const score = worth(food(spot) * (inlet ? 3 : 1), spot.distanceTo(from)) + preference * (ambush && !inlet ? 3 : 1.1);
      if (score <= best) continue;
      best = score;
      out.copy(spot);
    }
  }

  /** 気配の届く範囲にいる獲物を1匹選び、その居場所を out に入れる。いなければ false */
  private track(c: Creature, out: Vector3): boolean {
    const { species, position } = c;
    let total = 0;
    for (const id of species.diet) total += this.groups.get(id)!.length;
    if (total === 0) return false;
    // 数の多い獲物ほど選びやすい。少なくなった種ばかりを追い詰めない
    for (let i = 0; i < F.tracks; i++) {
      let n = Math.floor(this.random() * total);
      for (const id of species.diet) {
        const group = this.groups.get(id)!;
        if (n >= group.length) {
          n -= group.length;
          continue;
        }
        const o = group[n]!;
        if (!isExposed(o) || !fits(c, o) || relationTo(c.size, o.size) !== 'prey' || o.position.distanceToSquared(position) > F.scent ** 2) break;
        out.copy(o.position);
        if (species.hugs) out.y = floorHeight(out.x, out.z) + footing(c);
        return true;
      }
    }
    return false;
  }

  /** 魚どうしの体がめり込んでいたら、小さいほうを大きく動かして離す */
  private partBodies(dt: number): void {
    const { margin, rate, speed } = C.apart;
    const fish = this.creatures.filter((c) => c.alive && c.species.girth && !c.aloft).sort((a, b) => a.position.x - b.position.x);
    const widest = fish.reduce((most, c) => Math.max(most, c.scale), 0);
    const body = ({ species, position: { x, y, z }, yaw, pitch, scale }: Creature) => {
      const [wide, tall] = species.girth!;
      return bodyOf([x, y, z], yaw, pitch, scale, [wide * margin, tall * margin]);
    };
    for (let i = 0; i < fish.length; i++) {
      const a = fish[i]!;
      for (let k = i + 1; k < fish.length; k++) {
        const b = fish[k]!;
        if (b.position.x - a.position.x > (a.scale + widest) / 2) break;
        // 噛みつく相手には触れられるようにする
        if (a.position.distanceToSquared(b.position) > ((a.scale + b.scale) / 2) ** 2 || a.target === b || b.target === a) continue;
        const hit = overlap(body(a), body(b));
        if (!hit) continue;
        const push = this.offset.set(...hit.push);
        const share = b.scale ** 3 / (a.scale ** 3 + b.scale ** 3);
        const move = Math.min(hit.depth * (1 - Math.exp(-rate * dt)), speed * dt);
        // ふだんの泳ぎでは、ぶつかりに行く勢いも消す
        const closing = Math.min(0, this.ahead.subVectors(a.velocity, b.velocity).dot(push));
        for (const [c, by] of [[a, share], [b, share - 1]] as const) {
          c.position.addScaledVector(push, move * by);
          if (c.mode === 'wander') c.velocity.addScaledVector(push, -closing * by);
          this.contain(c);
        }
      }
    }
  }

  /** 分離・整列・結合 */
  private flock(c: Creature, { members }: School, desired: Vector3, together: number): void {
    const roomy = lerp(3, 1, together);
    const own = C.flockSpacing * c.scale ** C.flockGrowth;
    const range = Math.max(C.flockRange, own * C.flockReach);
    let count = 0;
    let cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0;
    for (const o of members) {
      if (o === c || !o.alive) continue;
      const dx = o.position.x - c.position.x;
      const dy = o.position.y - c.position.y;
      const dz = o.position.z - c.position.z;
      const dd = dx * dx + dy * dy + dz * dz;
      if (dd > range ** 2 || dd === 0) continue;
      const d = Math.sqrt(dd);
      count++;
      cx += dx; cy += dy; cz += dz;
      // 流れに逆らう分は除いてそろえる。入れると、群れごと上流の端へずれていく
      vx += o.velocity.x + o.flow.x; vy += o.velocity.y + o.flow.y; vz += o.velocity.z + o.flow.z;
      const spacing = roomy * (own + C.flockSpacing * o.scale ** C.flockGrowth) / 2;
      if (d < spacing) {
        const push = ((1 - d / spacing) * 2.2 * lerp(0.4, 1, together)) / d;
        desired.x -= dx * push; desired.y -= dy * push; desired.z -= dz * push;
      }
    }
    if (count === 0) return;
    // 間隔の広い群れほど、同じ離れ具合でも弱く寄る
    const pull = (C.flockPull * together * Math.min(1, C.flockSpacing / own)) / count;
    const align = (0.8 * together) / (count * c.species.cruise);
    desired.x += cx * pull + vx * align;
    desired.y += cy * pull + vy * align;
    desired.z += cz * pull + vz * align;
  }

  /** 進む先に岩や水底があれば、面から離れる向きを足す */
  private avoid(c: Creature, desired: Vector3): void {
    const ahead = this.ahead.copy(c.position).addScaledVector(c.velocity, 0.5).addScaledVector(c.flow, 0.5);
    const margin = 0.5 + c.scale * 0.5;
    // 水底に沿って動く種は、岩だけを横へよける
    const low = c.species.hugs === true && c.mode === 'wander' && (c.breathTime > 0 || c.restTime > 0);
    const d = low ? this.obstacles.solidDistance(ahead.x, ahead.y, ahead.z) : this.obstacles.distance(ahead.x, ahead.y, ahead.z);
    c.checked = d < margin;
    if (c.checked) {
      const speed = Math.max(c.species.cruise, desired.length());
      this.obstacles.normal(ahead, this.normal);
      if (low) this.normal.setY(0).normalize();
      const near = clamp(1 - d / margin, 0, 1.5);
      if (c.mode === 'flee' && c.species.kind === 'fish') {
        // 岸に追い込まれても止まらず、面に沿って逃げる
        const into = Math.min(0, desired.dot(this.normal));
        desired.addScaledVector(this.normal, -into);
        if (desired.length() < speed * 0.3) desired.addScaledVector(c.velocity, 1).addScaledVector(this.normal, -Math.min(0, desired.dot(this.normal)));
        desired.addScaledVector(this.normal, speed * 0.7 * near).setLength(speed);
      } else desired.addScaledVector(this.normal, speed * 1.4 * near).clampLength(0, speed);
    }
  }

  /** 噛みついた勢いや、餌場へ寄る勢いで、水底や岩へ突っ込むときは、速さを保ったまま、向きを面に沿わせていく。ぶつかると、そこで急に止まって見える */
  private skim({ position, velocity, species, scale }: Creature, dt: number): void {
    const speed = velocity.length();
    const gap = Math.max(0, this.obstacles.distance(position.x, position.y, position.z) - (species.stance ?? 0.17) * scale);
    if (gap * C.skim > speed) return;
    this.obstacles.normal(position, this.normal);
    const into = -velocity.dot(this.normal) - gap * C.skim;
    if (into <= 0) return;
    velocity.addScaledVector(this.normal, into * (1 - Math.exp(-C.pullOut * dt)));
    // 面へまっすぐ向かっているときは、曲がりきれないので勢いも落ちる
    velocity.setLength(Math.max(velocity.length(), speed * 0.98));
  }

  /** 流れに運ばれて水域の端まで来たら、出ていく */
  private depart(c: Creature): void {
    if (c.flow.lengthSq() > 0 && this.area.washed(c.position.x, c.position.z)) this.leavers.push(c);
  }

  /** 種の暮らす高さを、その場所の水面と、水域の深さに合わせて測り直す */
  private levelled(height: number, x: number, z: number): number {
    return waterAt(x, z) - (waterLevel - height) * this.area.shoaling;
  }

  /** 岸から、水の深い方へ向かう水平な向き */
  private inward({ x, z }: Vector3, out: Vector3): Vector3 {
    const [cx, cz] = this.area.middle(x, z);
    return out.set(cx - x, 0, cz - z);
  }

  private contain(c: Creature): void {
    const { position, velocity } = c;
    this.area.fence(position);
    const radius = (c.species.stance ?? 0.17) * c.scale;
    const gap = this.obstacles.distance(position.x, position.y, position.z) - radius;
    if (gap < 0) {
      this.obstacles.normal(position, this.normal);
      position.addScaledVector(this.normal, -gap);
      const into = velocity.dot(this.normal);
      if (into < 0) velocity.addScaledVector(this.normal, -into);
    }
    const top = ceiling(c);
    if (position.y > top) {
      position.y = top;
      velocity.y = Math.min(0, velocity.y);
    }
    // 岩と岸と水面に挟まれて押し出しきれなければ、動く前に戻す
    if (gap < 0 && this.obstacles.distance(position.x, position.y, position.z) < 0) {
      position.copy(c.previousPosition);
      velocity.multiplyScalar(-0.3);
    }
  }

  /** 水底の生き物が、暮らす範囲の上の端まで来ているか */
  private offShore(c: Creature): boolean {
    const { x, z } = c.position;
    return floorHeight(x, z) > this.levelled(c.species.height[1], x, z) - 1;
  }

  /** 近くの仲間から水平に離れる向き。近いほど大きく、range より遠ければ 0 */
  private crowding(c: Creature, range: number): Vector3 {
    const out = this.ahead.set(0, 0, 0);
    for (const o of this.groups.get(c.species.id)!) {
      if (o === c || !o.alive) continue;
      const dx = c.position.x - o.position.x;
      const dz = c.position.z - o.position.z;
      if (Math.abs(dx) >= range || Math.abs(dz) >= range) continue;
      const d = Math.hypot(dx, dz);
      if (d >= range) continue;
      // ぴったり重なっていたら、それぞれの向いている方へ分かれる
      const push = 1 - d / range;
      out.x += d > 1e-3 ? (dx / d) * push : Math.sin(c.yaw);
      out.z += d > 1e-3 ? (dz / d) * push : Math.cos(c.yaw);
    }
    return out;
  }

  /** 水底を這い、天敵が来ると後ろ向きに跳ねて離れ、砂に潜ってやり過ごす。カニと虫は跳ねずに走り、石の陰に隠れる */
  private crawl(c: Creature, dt: number): void {
    const { species, position, velocity } = c;
    if (c.buryTime > 0) {
      c.buryTime -= dt;
      velocity.set(0, 0, 0);
      // まだ危ない相手がそばにいれば、出てこない
      if (c.buryTime <= 0 && c.mode === 'flee') c.buryTime = 1.5;
      return;
    }
    const { sideways, runs } = species;
    /** 進む向きに対する、体の向き */
    const aside = sideways ? (Math.PI / 2) * sideOf(c) : 0;
    const fromFloor = floorHeight(position.x, position.z);
    const ground = fromFloor + footing(c);
    const grounded = position.y <= ground + 0.02;
    if (c.mode === 'flee') {
      c.fleeTime -= dt;
      if (c.fleeTime <= 0 && grounded) {
        c.mode = 'wander';
        c.buryTime = this.between(...C.buryTime);
        this.events.buried?.(c);
        return;
      }
      if (grounded) {
        const away = this.offset.subVectors(position, c.threat).setY(0).normalize();
        // 仲間のいる方を避け、ばらばらに逃げる
        away.addScaledVector(this.crowding(c, C.territory), 0.8);
        if (this.offShore(c)) this.inward(position, away);
        away.normalize();
        velocity.copy(away).multiplyScalar(species.burst * c.speed);
        if (sideways || runs) c.yaw += shortestTurn(c.yaw, Math.atan2(away.x, away.z) + aside) * (1 - Math.exp(-12 * dt));
        else {
          velocity.y = 3.2;
          c.yaw = Math.atan2(-away.x, -away.z);
        }
      }
    } else if (c.mode === 'chase' && c.target) this.stalk(c, c.target);
    else if (grounded) {
      if (c.feast) {
        // 死骸の前で足を止め、そちらを向いて食べる
        const [dx, dz] = [c.feast.x - position.x, c.feast.z - position.z];
        const d = Math.hypot(dx, dz);
        const pace = d > 0.55 * c.scale + 0.2 ? species.cruise / d : 0;
        c.goal.set(dx * pace, 0, dz * pace);
        c.goalTime = 0.3;
        c.yaw += shortestTurn(c.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-4 * dt));
      } else if (c.goalTime <= 0) {
        // 近くに仲間がいれば離れる向きへ、いなければ気の向く方へ歩き出す
        // 繁殖可能なテナガエビ同士は近距離で押し合わない。逃走中の分散は維持。
        const courting = species.id === 'shrimp' && species.life && this.canBreed(c, species.life);
        const crowd = this.crowding(c, courting ? L.breedRange * 0.8 : C.territory);
        if (this.offShore(c)) this.inward(position, crowd);
        const heading = crowd.lengthSq() > 0.01 ? Math.atan2(crowd.x, crowd.z) : c.yaw - aside;
        const hungry = c.energy.belly < L.scavenge.until;
        const turn = hungry ? this.browse(c, heading) : heading + this.between(-1.2, 1.2);
        const pause = this.random() < stillness(this.sky, hungry ? 0.2 : F.idle) ? 0 : species.cruise;
        c.goal.set(Math.sin(turn) * pause, 0, Math.cos(turn) * pause);
        c.goalTime = this.between(1.5, 5);
      }
      velocity.x = damp(velocity.x, c.goal.x, 5, dt);
      velocity.z = damp(velocity.z, c.goal.z, 5, dt);
      // 死骸を食べる間は、横に歩く種もそちらを向く
      if (c.goal.lengthSq() > 0) c.yaw += shortestTurn(c.yaw, Math.atan2(c.goal.x, c.goal.z) + (c.feast ? 0 : aside)) * (1 - Math.exp(-4 * dt));
    }
    const { x: fromX, y: fromY, z: fromZ } = position;
    velocity.y -= 9 * dt;
    velocity.multiplyScalar(Math.exp(-(grounded ? 0 : 1.2) * dt));
    position.addScaledVector(velocity, dt);
    // 体の長さ1つ分は空ける。逃げている間も効かせる
    position.addScaledVector(this.crowding(c, c.scale * 1.3), Math.min(1, 6 * dt) * c.scale);
    // 水底では面に垂直に押し戻さない。斜面を少しずつ滑り落ち、全員が窪地に溜まってしまう
    this.area.fence(position);
    const gap = this.obstacles.solidDistance(position.x, position.y, position.z) - 0.17 * c.scale;
    if (gap < 0) {
      this.obstacles.normal(position, this.normal).setY(0).normalize();
      position.addScaledVector(this.normal, -gap);
      c.goalTime = 0;
    }
    // 岸の斜面は登らない
    let rise = floorHeight(position.x, position.z);
    if (rise > fromFloor && rise > this.levelled(species.height[1], position.x, position.z)) {
      rise = fromFloor;
      position.x = fromX;
      position.z = fromZ;
      c.goalTime = 0;
    }
    const floor = rise + footing(c);
    if (position.y < floor) {
      position.y = floor;
      velocity.y = 0;
    }
    // 岩の張り出しの下などで押し出しきれなければ、動く前に戻す
    if (this.obstacles.solidDistance(position.x, position.y, position.z) < 0) {
      position.set(fromX, fromY, fromZ);
      velocity.set(0, 0, 0);
      c.goalTime = 0;
    }
  }

  /** 水底を走って獲物を追い、追いつけば噛みつく */
  private stalk(c: Creature, target: Quarry): void {
    const { species, position, velocity } = c;
    const to = this.offset.subVectors(target.position, position);
    const d = to.length();
    if (!isExposed(target) || !fits(c, target as Creature) || c.lostTime >= C.giveUpTime || d > species.sight * 1.5) {
      c.mode = 'wander';
      c.target = null;
      c.hungerTime = this.between(...L.missRest);
      return;
    }
    if (d < c.scale * 0.45 + target.size * 0.02 + 0.12) {
      this.snap(c, target as Creature);
      c.goal.set(0, 0, 0);
      c.goalTime = 2;
      return;
    }
    c.yaw = Math.atan2(to.x, to.z);
    velocity.x = Math.sin(c.yaw) * species.burst * c.speed;
    velocity.z = Math.cos(c.yaw) * species.burst * c.speed;
  }

  /** 空から落ちている間は true。水面に着くと、波紋を立てる */
  private drop(c: Creature, dt: number): boolean {
    const { position, velocity } = c;
    const surface = waterAt(position.x, position.z);
    if (position.y <= surface + (velocity.y < 0 ? 0 : AFLOAT)) return false;
    velocity.y -= 14 * dt;
    position.addScaledVector(velocity, dt);
    if (position.y > surface) return true;
    position.y = surface;
    velocity.set(0, 0, 0);
    if (c.species.motion === 'surface') this.vibrations.emit(c, 'splash');
    this.events.ripple?.(position.x, position.z, 0.35);
    return false;
  }

  /** 出てくる時間帯が過ぎた虫を、水面から飛び立たせる。飛び去るところなら true */
  private leave(c: Creature, dt: number): boolean {
    const { species: { hours }, position, velocity } = c;
    if (!hours) return false;
    if (!c.leaving && !isHour(this.sky, hours) && this.random() < C.leaveRate * dt) c.leaving = true;
    if (!c.leaving) return false;
    velocity.set(Math.sin(c.yaw), 2.5, Math.cos(c.yaw));
    position.addScaledVector(velocity, dt);
    if (position.y > waterAt(position.x, position.z) + 8) c.alive = false;
    return true;
  }

  /** 岸から落ち、身をくねらせながら水底まで沈む。着いてからも、時々のたうつ */
  private sink(c: Creature, dt: number): void {
    const { species, position, velocity } = c;
    if (this.drop(c, dt)) return;
    // 水底や、岩と倒木の上の平らな所に着いたか
    const sunk = this.obstacles.distance(position.x, position.y, position.z) < footing(c) + 0.02 && this.obstacles.normal(position, this.normal).y > 0.7;
    if (c.goalTime <= 0) {
      c.goalTime = this.between(2, 6);
      c.yaw += this.between(-1.2, 1.2);
      const push = this.between(species.cruise, species.burst) * (sunk ? 0.5 : 1);
      velocity.x = Math.sin(c.yaw) * push;
      velocity.z = Math.cos(c.yaw) * push;
    }
    velocity.multiplyScalar(Math.exp(-0.9 * dt));
    velocity.y = sunk ? 0 : damp(velocity.y, -species.burst * 0.8, 3, dt);
    position.addScaledVector(velocity, dt).addScaledVector(c.flow, sunk ? 0 : dt);
    this.contain(c);
    this.depart(c);
  }

  /** 空から落ちてきて、水面を小刻みに滑る。逃げる種は、天敵から離れる向きへ続けて滑る */
  private skate(c: Creature, dt: number): void {
    const { species, position, velocity } = c;
    if (this.leave(c, dt) || this.drop(c, dt)) return;
    const fleeing = c.mode === 'flee';
    if (fleeing) {
      c.fleeTime -= dt;
      if (c.fleeTime <= 0) c.mode = 'wander';
      c.goalTime = Math.min(c.goalTime, 0.3);
    }
    if (c.goalTime <= 0) {
      c.goalTime = fleeing ? 0.3 : this.between(1.2, 4);
      c.yaw = fleeing ? Math.atan2(position.x - c.threat.x, position.z - c.threat.z) + this.between(-0.5, 0.5) : c.yaw + this.between(-1.8, 1.8);
      const push = fleeing ? species.burst : this.between(species.cruise, species.burst);
      velocity.set(Math.sin(c.yaw) * push, 0, Math.cos(c.yaw) * push);
      this.vibrations.emit(c, 'flutter');
      this.events.ripple?.(position.x, position.z, 0.1);
    }
    velocity.multiplyScalar(Math.exp(-1.6 * dt));
    const { x: fromX, z: fromZ } = position;
    position.addScaledVector(velocity, dt).addScaledVector(c.flow, dt);
    // 岸や中州には乗り上げない
    const rise = floorHeight(position.x, position.z);
    let surface = waterAt(position.x, position.z);
    if (rise > surface - 0.2 && rise > floorHeight(fromX, fromZ)) {
      position.x = fromX;
      position.z = fromZ;
      surface = waterAt(fromX, fromZ);
    }
    // 水面に沿って下る。滝では、流れに置いていかれて落ちる。沈んでいれば、浮かび上がる
    if (Math.abs(position.y - surface) <= AFLOAT) position.y = surface;
    else if (position.y < surface) position.y += 2 * dt;
    this.depart(c);
    // 水面から突き出た倒木や岩は、よけて滑る
    const gap = this.obstacles.solidDistance(position.x, position.y, position.z) - 0.17 * c.scale;
    if (gap < 0) {
      this.obstacles.normal(position, this.normal).setY(0).normalize();
      position.addScaledVector(this.normal, -gap);
      if (this.obstacles.solidDistance(position.x, position.y, position.z) < 0) {
        position.x = fromX;
        position.z = fromZ;
      }
    }
    // 岸に乗り上げそうなら、深い方へ向き直る
    if (floorHeight(position.x, position.z) > surface - 2.5 * this.area.shoaling) {
      this.inward(position, this.offset);
      c.yaw = Math.atan2(this.offset.x, this.offset.z);
      velocity.set(Math.sin(c.yaw) * species.burst, 0, Math.cos(c.yaw) * species.burst);
    }
  }

  private animate(c: Creature, dt: number): void {
    if (c.limbs) {
      const [x, z] = [c.position.x - c.previousPosition.x, c.position.z - c.previousPosition.z];
      stepLimbs(c.limbs, dt, {
        scale: c.scale, cruise: c.species.cruise * c.speed, speed: c.velocity.length(), above: this.heightOver(c),
        forward: x * Math.sin(c.yaw) + z * Math.cos(c.yaw), turn: shortestTurn(c.previousYaw, c.yaw),
      });
    }
    // 魚は、向きを変えるときも尾で水を押す。尾が横へ振れる速さの分だけ強める
    const sweep = c.species.kind === 'fish' ? (Math.abs(shortestTurn(c.previousYaw, c.yaw)) / dt) * c.scale * 0.5 : 0;
    const { cruise, burst, style } = c.species;
    // 飛び出すときは、速さが乗る前から強く尾を振る
    const speed = c.velocity.length();
    if (c.mode === 'flee' || (c.mode === 'wander' && speed < cruise * c.speed * 1.5)) c.gliding = false;
    const drive = speed + c.push * C.beat.lead;
    const { cruiseBeat: beat, beat: { rise, glide, hold } } = C;
    const effortOf = (v: number) => clamp(!style ? v / burst : v < cruise ? (beat * v) / cruise : beat + ((1 - beat) * (v - cruise)) / (burst - cruise), 0, 1);
    // ひと蹴りで飛び出す魚は、うねりを一つ大きく送ったら、ゆるく尾を振りながら滑る。身を翻すときは、また尾で水を押す
    const effort = Math.max(Math.min(effortOf(drive), c.gliding ? glide : 1), effortOf(sweep));
    c.swimEffort = damp(c.swimEffort, effort, style && effort > c.swimEffort ? rise : 6, dt);
    c.swimPhase += dt * MathUtils.lerp(4, 24, c.swimEffort) * c.scale ** -0.4;
    // 溜める、飛び出す、滑るの間も、同じ一つの波を送り続ける。止めたり別の形に差し替えたりすると、体が固まったまま動かされて見える
    const waiting = c.mode === 'chase' && c.windTime > 0;
    swing(c.swing, dt, {
      scale: c.scale, effort: c.swimEffort,
      // 歩く生き物の脚は、進む速さに合わせる
      knee: style ? beat : c.species.motion === 'swim' ? 0.35 : 1,
      haste: style && !waiting ? clamp((c.swimEffort - beat) / (1 - beat), 0, 1) : 0,
      kick: style && ((c.lunge !== null && c.lunge.wait <= 0 && c.lunge.since < 2 * dt) || (c.bite !== null && c.bite.time < 2 * dt && !waiting)),
      hold: waiting ? hold : undefined,
    });
  }

  // ---- 食べる ----

  /** プレイヤーに噛みつく。一口で満足して、しばらく離れる */
  private attack(c: Creature): void {
    c.mode = 'wander';
    c.target = null;
    // 狩りの前の行き先は、たいてい後ろにある。勢いが落ちてから、その場で選び直す
    c.goalTime = 0;
    c.hungerTime = this.between(...D.rest);
    closeOn(c, null);
    this.events.attacked?.(c);
    c.angry = false;
  }

  /** 獲物に噛みつく。体の大きさが近ければ、逃げられることもある */
  private snap(c: Creature, prey: Creature): void {
    c.mode = 'wander';
    c.target = null;
    // 狩りの前の行き先は、たいてい後ろにある。勢いが落ちてから、その場で選び直す
    c.goalTime = 0;
    c.hungerTime = restRatio(this.sky) * this.between(...L.mealRest);
    const slipped = this.random() >= biteChance(c.size, prey.size, prey.energy.health) && this.wound(prey, c.position, biteDamage(c.size, prey.size));
    closeOn(c, slipped ? null : prey);
    if (slipped) return;
    prey.alive = false;
    // 並外れて大きな個体も、ふつうの大人と同じだけ食べれば足りる
    c.energy = eat(c.energy, Math.min(c.size, c.species.size[1]), prey.size);
    this.vibrations.emit(c, 'bite');
    this.events.eaten?.(prey, c);
  }

  /** heading からあまり外れない向きのうち、好きな餌の多い方を選ぶ */
  private browse(c: Creature, heading: number): number {
    let turn = heading;
    let best = -Infinity;
    const menu = tasteOf(c);
    for (let i = 0; i < F.candidates; i++) {
      const offset = this.between(-2, 2);
      const x = c.position.x + Math.sin(heading + offset) * F.browse;
      const z = c.position.z + Math.cos(heading + offset) * F.browse;
      const score = this.larder.taste(menu, x, z) - Math.abs(offset) * 0.1;
      if (score <= best) continue;
      best = score;
      turn = heading + offset;
    }
    return turn;
  }

  /** 口の届く見えない餌を、好みと、残っている量に応じて食べ分ける */
  private graze(c: Creature, { graze, mature }: Life): void {
    const time = c.grazeTime;
    c.grazeTime = 0;
    // 水面の虫を食べる成魚には、繁殖に必要な量を確保しながら獲物を食べる余地を残す。
    const adult = c.species.kind === 'fish' && c.size >= mature;
    const limited = adult && surfaceFeeders.has(c.species);
    const room = limited ? 85 - c.energy.belly : Infinity;
    if (room <= 0) return;
    const rate = grazeRate(graze, c.size);
    if (rate === 0) return;
    const { position: { x, y, z }, species } = c;
    const cell = this.larder.cellOf(x, z);
    const floor = floorHeight(x, z);
    const afloat = y - floor >= Math.min(F.afloat, (waterAt(x, z) - floor) * F.afloatShare);
    const menu = tasteOf(c);
    const low = atBed(c);
    /** 流れの中では、水底からはがれて流されてくる虫を、泳ぎながら食べられる */
    const drifting = species.motion === 'swim' && c.flow.lengthSq() > F.drift ** 2;
    const share = (food: Food) => {
      const reached = food === 'plankton' ? afloat : low || (drifting && food === 'benthos');
      return reached && menu[food] ? menu[food] * this.larder.at(food, cell) : 0;
    };
    let sum = 0;
    for (const food of FOODS) sum += share(food);
    if (sum === 0) return;
    const amount = rate * time * (c.scrape ? CONFIG.feeding.scrape.mouthful : 1);
    const want = Math.min(amount, room) / sum;
    let got = 0;
    for (const food of FOODS) got += this.larder.graze(food, cell, want * share(food));
    c.energy = feed(c.energy, got);
  }

  /** 腹が膨れきっていなければ、近くの沈んだ死骸へ寄って食べる */
  private scavenge(c: Creature, dt: number): void {
    const { range, reach, rate, until } = L.scavenge;
    c.feast = null;
    if (c.energy.belly > until) return;
    for (const carcass of this.carcasses) {
      const { x, y, z } = carcass.position;
      const dx = x - c.position.x;
      const dz = z - c.position.z;
      const d = Math.hypot(dx, dz);
      if (d > range || y > floorHeight(x, z) + 0.6) continue;
      if (d < reach) {
        const got = Math.min(carcass.food, rate * dt);
        carcass.food -= got;
        c.energy = feed(c.energy, got);
        c.feast = carcass.position;
      } else if (c.goalTime < 1) {
        c.goal.set(dx / d, 0, dz / d).multiplyScalar(c.species.cruise);
        c.goalTime = 1;
      }
      return;
    }
  }

  // ---- 育つ・産む・死ぬ ----

  /** 腹が減り、満たされていれば育って産む。力尽きたら false */
  private live(c: Creature, dt: number): boolean {
    const { species } = c;
    const { life } = species;
    c.age += dt;
    if (!life || !c.growth) return true;
    const calm = c.mode === 'wander';
    c.energy = tick(c.energy, dt, { recovery: calm ? 1 : 0, hunger: life.hunger });
    if (calm) {
      // 石や砂の陰に隠れている間も、口元の餌は食べられる
      if (c.energy.belly < CONFIG.energy.cap && (c.grazeTime += dt) >= F.every) this.graze(c, life);
      if (species.motion === 'bottom' && !(c.buryTime > 0)) this.scavenge(c, dt);
    }
    if (isDead(c.energy)) {
      this.perish(c);
      return false;
    }
    resize(c, grow(c.size, c.growth, vigor(c.energy.belly), dt));
    if (c.becomes && c.size >= life.mature) this.metamorphose(c, c.becomes);
    c.breedTime -= dt;
    if (this.canBreed(c, life)) this.breed(c, life);
    return c.alive;
  }

  /** オタマジャクシがカエルになる。カエルが混み合っていれば、空くまで待つ */
  private metamorphose(c: Creature, into: Species): void {
    if (this.groups.get(into.id)!.length + this.expecting(into) >= stockOf(this.area, into).crowd) return;
    c.alive = false;
    const grown = createCreature(into, into.life!.birth, -1, c.position, this.random);
    grown.age = 0;
    grown.energy = c.energy;
    grown.yaw = grown.previousYaw = c.yaw;
    this.newborn.push(grown);
  }

  /** この更新で生まれた、その種の数 */
  private expecting(species: Species): number {
    return this.newborn.reduce((n, b) => n + Number(b.species === species), 0);
  }

  private canBreed(c: Creature, life: Life): boolean {
    const enough = grazeRate(life.graze, c.size) > life.hunger ? L.breedFull : L.breedAt;
    return life.brood > 0 && c.alive && c.size >= life.mature && c.breedTime <= 0 && c.energy.belly >= enough && c.mode === 'wander' && !(c.buryTime > 0);
  }

  /** 近くに相手がいれば、二匹とも栄養を使って子を産む */
  private breed(c: Creature, life: Life): void {
    const group = this.groups.get(c.species.id)!;
    /** 子の種。カエルなら、オタマジャクシ */
    const child = life.larva ? speciesOf(life.larva) : c.species;
    const full = (species: Species, share = 1) => this.groups.get(species.id)!.length + this.expecting(species) >= stockOf(this.area, species).crowd * share;
    // カエルが混み合っていても、オタマジャクシが少なければ産む。食べられる一方で、いなくなってしまうため
    if (full(child) || (child !== c.species && full(c.species) && full(child, 0.5))) return;
    const mate = group.find(
      (o) => o !== c && this.canBreed(o, life) && o.position.distanceToSquared(c.position) < (life.call ?? L.breedRange) ** 2,
    );
    if (!mate) return;
    const g = this.groupOf(c);
    if (g) {
      // 抽選を毎フレームやり直さないよう、不成立でも次の繁殖期まで待つ。
      if (this.random() > 1 / (1 + (g.count / g.initial / 0.55) ** 3)) {
        c.breedTime = mate.breedTime = life.rest;
        return;
      }
    }
    for (let i = 0; i < life.brood; i++) {
      const at = new Vector3(this.between(-0.6, 0.6), 0, this.between(-0.6, 0.6)).add(c.position);
      // 水域の端にいる親からは、外へはみ出さないように産む
      this.area.fence(at);
      // 歩みの遅い水底の子は、親元に溜まらないよう、仲間のいない砂の中から出てこさせる
      const { birth } = child.life!;
      const settles = child.motion === 'bottom' && this.findHome(child, birth / 10, null, 0, at, this.area.within(c.position.x, c.position.z));
      // 岩や岸の中には産まない。めり込むなら、親のいる所へ近づける
      for (let k = 0; k < 4 && this.obstacles.distance(at.x, at.y, at.z) < footing({ species: child, scale: birth / 10 }); k++) at.lerp(c.position, k < 3 ? 0.5 : 1);
      // 川面に勾配があると、親と同じ高さでも下流側の子は水面を越える。
      const surface = waterAt(at.x, at.z);
      if (at.y >= surface) {
        at.y = surface - 0.16 * (birth / 10);
        if (this.obstacles.distance(at.x, at.y, at.z) < footing({ species: child, scale: birth / 10 })) at.copy(c.position);
      }
      const baby = createCreature(child, birth, this.smallestSchool(child), at, this.random, child === c.species ? null : c.species);
      if (settles) baby.buryTime = this.between(1, 3);
      baby.age = 0;
      this.newborn.push(baby);
    }
    for (const parent of [c, mate]) {
      parent.breedTime = life.rest * this.between(0.8, 1.2);
      parent.energy = reproduce(parent.energy, life.cost);
    }
  }

  /** 食べられずに死んだ。死骸になって沈む */
  private perish(c: Creature): void {
    c.alive = false;
    const { species, quirk, position, yaw, scale, size } = c;
    const { time, foodPerCm } = L.carcass;
    this.carcasses.push({ species, quirk, position: position.clone(), yaw, scale, food: size * foodPerCm, time });
  }

  private sinkCarcasses(dt: number): void {
    for (let i = this.carcasses.length - 1; i >= 0; i--) {
      const carcass = this.carcasses[i]!;
      const { position, scale } = carcass;
      position.y = Math.max(floorHeight(position.x, position.z) + 0.12 * scale, position.y - L.carcass.sinkSpeed * dt);
      carcass.time -= dt;
      if (carcass.time <= 0 || carcass.food <= 0) this.carcasses.splice(i, 1);
    }
  }

  /** 死んだものと流出したものを片付け、生まれたものを加える */
  private renew(dt: number, visitor: Visitor): void {
    for (const c of this.leavers.splice(0)) {
      const at = this.creatures.indexOf(c);
      if (c.alive && at >= 0 && this.events.left?.(c)) {
        this.creatures.splice(at, 1);
        const g = this.groupOf(c);
        if (g) { g.visible--; g.count--; }
      }
      else c.alive = false;
    }
    for (let i = this.creatures.length - 1; i >= 0; i--) if (!this.creatures[i]!.alive) {
      const g = this.groupOf(this.creatures[i]!);
      if (g) { g.visible--; g.count--; }
      this.creatures.splice(i, 1);
    }
    for (const c of this.newborn.splice(0)) this.adopt(c);
    this.insectWait -= dt;
    if (this.insectWait > 0) return;
    for (const species of SPECIES) {
      if (!falls(species) || this.groups.get(species.id)!.length >= stockOf(this.area, species).population) continue;
      if (species.hours && !isHour(this.sky, species.hours)) continue;
      this.insectWait = C.insectInterval;
      this.settle(species, visitor);
    }
  }

  /** 大人を1匹、棲み家に置く。虫は空から落とす */
  private settle(species: Species, visitor: Visitor, resident?: { size: number; parent: Species | null; initial: boolean }): boolean {
    const size = resident?.size ?? adultSize(species, this.random(), species.size[0] / species.size[1]);
    const position = new Vector3();
    const falling = falls(species);
    // 群れる種は、群れの目指す所のそばから始める
    const index = this.smallestSchool(species);
    const school = this.schools.get(species.id)?.[index];
    const range = school && this.area.within(school.goal.x, school.goal.z, C.schoolSpan);
    // 幅120の入り江で55離すと、中央からはザリガニの適地が一つも残らない。
    const distance = this.area.id === 'pond' ? 45 : 55;
    const minDistance = falling ? 0 : resident && !resident.initial ? distance : C.startMinDistance;
    if (!this.findHome(species, size / 10, visitor.position, minDistance, position, range)) return false;
    if (falling) position.y += this.between(5, 9);
    const parents = SPECIES.filter((s) => s.life?.larva === species.id && stockOf(this.area, s).population > 0);
    const becomes = resident ? resident.parent : parents.length > 0 ? parents[Math.floor(this.random() * parents.length)]! : null;
    const c = createCreature(species, size, index, position, this.random, becomes);
    // 全員が一斉に狩りや子育てを始めないよう、ずらしておく
    c.hungerTime = this.random() * 3;
    c.breedTime = this.random() * (species.life?.rest ?? 0);
    this.creatures.push(c);
    return true;
  }

  private smallestSchool(species: Species): number {
    const { schools } = stockOf(this.area, species);
    if (schools === 0) return -1;
    const counts = new Array<number>(schools).fill(0);
    for (const c of this.creatures) if (c.alive && c.species === species) counts[c.school]!++;
    return counts.indexOf(Math.min(...counts));
  }

  private steerSchools(dt: number): void {
    for (const species of SPECIES) {
      for (const school of this.schools.get(species.id) ?? []) {
        const { members, goal } = school;
        if (!members.length) {
          school.time = 0;
          continue;
        }
        school.time -= dt;
        this.offset.set(0, 0, 0);
        for (const o of members) this.offset.addScaledVector(o.position, 1 / members.length);
        // 着いた餌場はすぐに食べ尽くすので、長居せずに次へ移る
        const arrived = this.offset.distanceToSquared(goal) < F.arrive ** 2;
        if (school.time > 0 && !arrived) continue;
        const center = this.ahead.copy(this.offset);
        const menu = tasteOf(members[0]!);
        this.findFood(species, members[0]!.scale, center, ({ x, z }) => this.larder.taste(menu, x, z), goal);
        school.time = this.between(10, 22);
        this.passTurn(members);
      }
    }
  }

  /** 行き先が変わったことを、群れの先頭から後ろへ順に気づかせる。全員が同時に曲がると、1つの物が回ったように見える */
  private passTurn(members: readonly Creature[]): void {
    const heading = this.offset.set(0, 0, 0);
    for (const o of members) heading.add(o.velocity).add(o.flow);
    if (heading.lengthSq() === 0) return;
    heading.normalize();
    let front = -Infinity;
    for (const o of members) front = Math.max(front, o.position.dot(heading));
    const { speed, stray } = C.flockWave;
    for (const o of members) {
      const behind = front - o.position.dot(heading);
      // 先頭の近くはばらつかせず、後ろほど気づく時がまちまちになる
      o.heedTime = behind / speed + o.quirk * stray * Math.min(1, behind / o.scale);
    }
  }

  /** 魚は適地を優先しつつ、仲間と同じ一点に集まりすぎないようにする */
  private findHome(species: Species, scale: number, from: Vector3 | null, minDistance: number, out: Vector3, range?: readonly [number, number]): boolean {
    const spot = new Vector3();
    let widest = -1;
    const tries = species.id === 'apex' ? 48 : species.kind === 'fish' ? 8 : species.schools > 0 ? 1 : 6;
    for (let i = 0; i < tries; i++) {
      if (!this.findSpot(species, scale, from, minDistance, spot, range)) continue;
      let gap = Infinity;
      for (const c of this.creatures) {
        if (c.alive && c.species === species) gap = Math.min(gap, c.position.distanceToSquared(spot));
      }
      if (species.id === 'apex' && offshore(spot, this.hidden) > 0.6) continue;
      if (species.kind === 'fish' || species.runs) gap = this.habitat(species, scale, spot) + 0.2 * Math.min(1, gap / 225);
      if (species.id === 'shrimp') {
        // 水草と石際、流れの緩い底を好む。仲間との間隔も保つ。
        const { x, y, z } = spot;
        const cover = this.hidden(x, y, z) || this.obstacles.solidDistance(x, y, z) < 2;
        const flow = this.current?.(x, y, z, this.offset).length() ?? 0;
        gap = Math.min(1, gap / 225) + (cover ? 0.35 : 0) + 0.3 / (1 + flow);
      }
      if (gap <= widest) continue;
      widest = gap;
      out.copy(spot);
    }
    return widest >= 0;
  }

  /** その種がいられる場所を探す。見つからなければ false */
  private findSpot(
    species: Species, scale: number, from: Vector3 | null, minDistance: number, out: Vector3, [near, far]: readonly [number, number] = [-0.475, 0.475],
  ): boolean {
    const clear = 1 + scale * 0.4;
    const shelf = this.area.id === 'lake' ? lakeShelf(species.id) : Infinity;
    for (let i = 0; i < 40; i++) {
      const [x, z] = this.area.place(this.between(-0.475, 0.475), this.between(near, far));
      const [floor, surface] = [floorHeight(x, z), waterAt(x, z)];
      if (i < 30 && surface - floor > shelf) continue;
      if (floor > surface - 3 * this.area.shoaling - clear || !settled(x, z)) continue;
      if (species.shallows && floor < this.levelled(species.shallows, x, z)) continue;
      if (from && Math.hypot(from.x - x, from.z - z) < minDistance) continue;
      if (falls(species) || species.rests?.at === 'surface') {
        // 水面から突き出た岩や倒木の上には落とさない
        if ([0, 2.5, 5].some((up) => this.obstacles.solidDistance(x, surface + up, z) < 0.6)) continue;
        return out.set(x, surface, z), true;
      }
      if (species.motion === 'bottom' || species.hugs) {
        if (species.kind !== 'fish' && floor > this.levelled(species.height[1], x, z) - 1) continue;
        const y = floor + footing({ species, scale });
        if (this.obstacles.solidDistance(x, y, z) < 0.5) continue;
        return out.set(x, y, z), true;
      }
      const { life } = species;
      const menu = life && grazeRate(life.graze, scale * 10) > 0 ? menuOf(life.graze, scale * 10, life.mature) : {};
      // プランクトンを追う群れは、昼は深く、夜は水面近くにいる
      const [bottom, top] = species.schools > 0 ? grazingDepth(this.sky, species.height) : species.height;
      const low = Math.max(this.levelled(bottom, x, z), floor + clear);
      let y = this.between(low, Math.max(low, this.levelled(top, x, z)));
      // 深い湖でも底を探る魚は水面からの距離でなく、底からの高さを基準にする
      switch (species.id) {
        case 'cherrysalmon': case 'fatminnow': case 'crucian': case 'barbel': case 'carp':
          y = floor + clear + this.random() * Math.min(4, (surface - floor) * 0.3);
          break;
        case 'dace': case 'ricefish': case 'halfbeak':
          y = surface - clear - this.random() * 3;
          break;
        case 'apex':
          y = surface - clear - this.random() * 5;
          break;
        default:
          // 水底の餌にも頼る魚は、その割合だけ、底の近くへ下りてくる
          if (this.random() < bedShare(menu)) y = Math.min(y, floor + clear + this.random() * Math.min(6, (surface - floor) * 0.4));
      }
      // 浅い所では、水面から測った高さが底より下になることがある
      y = Math.max(y, floor + clear);
      // 底から垂直に clear だけ離しても、斜面では面までの隔たりがそれより短い。浅い川では、底近くで暮らす種の居場所が
      // なくなるので、半分探しても見つからなければ、岩と流木からの隔たりだけを見る
      const gap = i < 20 ? this.obstacles.distance(x, y, z) : this.obstacles.solidDistance(x, y, z);
      if (y > surface - clear * 0.5 || gap < clear) continue;
      return out.set(x, y, z), true;
    }
    return false;
  }

  private between(min: number, max: number): number {
    return min + (max - min) * this.random();
  }
}
