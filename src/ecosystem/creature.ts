import { MathUtils, Vector3 } from 'three';
import { CONFIG } from '../config';
import type { Species } from '../creatures/species';
import { fullVitals, type Vitals } from '../rules/vitals';
import { growthTo, type Growth } from '../rules/growth';
import type { Bite, Scrape } from './feeding';

const G = CONFIG.growth;

export type Mode = 'wander' | 'chase' | 'flee';

/** 追われる相手。生き物とプレイヤーの両方 */
export interface Quarry {
  readonly position: Vector3;
  readonly velocity: Vector3;
  /** 体長（cm） */
  readonly size: number;
  readonly alive: boolean;
  /** 砂に潜っている残り時間。潜っている間は狙われない */
  readonly buryTime?: number;
}

/** 狙って食べられる状態か */
export const isExposed = (q: Quarry): boolean => q.alive && !(q.buryTime! > 0);

export interface Creature extends Quarry {
  readonly species: Species;
  /** 個体ごとに決まる 0〜1 の数。雌雄や色の濃さなど、見た目の違いだけに使う */
  readonly quirk: number;
  /** 体長（cm）。変えるときは resize を使う */
  size: number;
  /** 体長 / 10cm */
  scale: number;
  /** 種の速さに対する倍率。小さいうちは遅い */
  speed: number;
  /** 育ち方。育たない種は null */
  readonly growth: Growth | null;
  /** 体力・満腹度・スタミナはそれぞれ独立 */
  energy: Vitals;
  /** 生まれてからの秒数。最初からいるものは Infinity */
  age: number;
  /** 次に産めるまでの時間 */
  breedTime: number;
  /** 育つと別の種になる子の、親の種。オタマジャクシだけにある */
  readonly becomes: Species | null;
  /** 群れの番号。単独なら -1 */
  readonly school: number;
  readonly position: Vector3;
  /** 水に対する速度。流れに運ばれる分は含まない */
  readonly velocity: Vector3;
  /** いる場所の水の流れ。周りを見るときに測り直す */
  readonly flow: Vector3;
  yaw: number;
  pitch: number;
  /** 描画で前後の更新の間を補うための、直前の姿勢 */
  readonly previousPosition: Vector3;
  previousYaw: number;
  previousPitch: number;
  alive: boolean;
  buryTime: number;
  mode: Mode;
  /** 向かう場所 */
  readonly goal: Vector3;
  goalTime: number;
  target: Quarry | null;
  /** 追っている相手を見失ってからの時間 */
  lostTime: number;
  /** 追跡で適地を離れた負担。視界を失った時間とは別に積算する */
  excursion: number;
  readonly pursuitStart: Vector3;
  /** 追っている相手が今見えているか */
  sighted: boolean;
  readonly lastSeen: Vector3;
  /** 襲いかかる前に構えている残り時間 */
  windTime: number;
  readonly threat: Vector3;
  /** 次に周りを見るまでの時間。毎回見ないことで、反応の遅れにもなる */
  senseTime: number;
  fleeTime: number;
  /** 食べた後や、逃げられた後に、次の狩りまで休む時間 */
  hungerTime: number;
  /** 傷ついて遅くなっている残り時間と、その間の速さの割合 */
  woundTime: number;
  limp: number;
  /** プレイヤーに噛まれたことがあるか */
  bitten: boolean;
  /** 噛まれて怒り、プレイヤーを追っている。噛み返すか、見失うまで続く */
  angry: boolean;
  /** 獲物に噛みつく動き。していなければ null */
  bite: Bite | null;
  /** 石の藻を削る、または水底を探る動き。していなければ null。scrapeWait は、次に行くまでの時間 */
  scrape: Scrape | null;
  scrapeWait: number;
  /** プランクトンをついばむ間合いを決める時計 */
  peckClock: number;
  /** 次に息をしに上がるまでの時間、水面で息をしている時間、足を止めている残り時間 */
  breathTime: number;
  airTime: number;
  restTime: number;
  /** 次に跳ぶまでの時間と、水面から跳び上がっている間か */
  leapTime: number;
  aloft: boolean;
  /** 落ちてくる時間帯が過ぎ、水面から飛び去るところか */
  leaving: boolean;
  /** 見えない餌を前に食べてからの時間 */
  grazeTime: number;
  /** 食べている死骸の場所。食べていなければ null */
  feast: Vector3 | null;
  /** 尾びれの動き */
  swimPhase: number;
  swimEffort: number;
}

/**
 * 大人の体長を、0〜1 の数から決める。least は、種のふつうの最大に対する下限の割合。
 * 大物になる種では、2乗して小さいほうへ寄せ、多くはふつうの大きさ、大物はまれにする
 */
export const adultSize = ({ size: [, max], giant }: Species, roll: number, least: number): number =>
  giant ? MathUtils.lerp(max * least, giant, roll ** 2) : max * MathUtils.lerp(least, 1, roll);

/** 体長を変え、それに合わせて速さも変える */
export function resize(c: Pick<Creature, 'species' | 'size' | 'scale' | 'speed'>, size: number): void {
  const [min, max] = c.species.size;
  c.size = size;
  c.scale = size / 10;
  c.speed = Math.min(G.maxSpeed, (size / ((min + max) / 2)) ** G.speedGrowth);
}

export function createCreature(
  species: Species,
  size: number,
  school: number,
  position: Vector3,
  random: () => number,
  becomes: Species | null = null,
): Creature {
  const yaw = random() * Math.PI * 2;
  const { life } = species;
  const adult = adultSize(species, random(), G.adult);
  const c: Creature = {
    // 乱数を余分に使うと暮らしの結果まで変わるので、育つ大きさの端数から作る
    species, quirk: (adult * 1000) % 1, size: 0, scale: 0, speed: 1, becomes, school,
    growth: life && growthTo(adult, life.birth, life.mature, life.matureTime),
    energy: fullVitals(), age: Infinity, breedTime: 0,
    position: position.clone(),
    velocity: new Vector3(),
    flow: new Vector3(),
    yaw, pitch: 0,
    previousPosition: position.clone(), previousYaw: yaw, previousPitch: 0,
    alive: true,
    buryTime: 0,
    mode: 'wander',
    goal: position.clone(), goalTime: 0,
    target: null, lostTime: 0, excursion: 0, pursuitStart: position.clone(), sighted: false, lastSeen: new Vector3(), windTime: 0,
    threat: new Vector3(),
    senseTime: random() * 0.2,
    fleeTime: 0,
    hungerTime: 0,
    woundTime: 0, limp: 1, bitten: false, angry: false,
    bite: null, scrape: null, scrapeWait: 0, peckClock: 0, grazeTime: 0, feast: null,
    // 全員がそろって上がらないよう、ずらしておく
    breathTime: (species.breath ?? 0) * ((adult * 100) % 1), airTime: 0, restTime: 0,
    leapTime: (species.leaps ?? 0) * (0.5 + ((adult * 10) % 1)), aloft: false, leaving: false,
    swimPhase: random() * 10, swimEffort: 0,
  };
  resize(c, size);
  return c;
}

/** 水底に着いたときの、水底から体の真ん中までの高さ */
export const footing = ({ species: { stance = 0.12 }, scale }: Pick<Creature, 'species' | 'scale'>): number => stance * scale;
