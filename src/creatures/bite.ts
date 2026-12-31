import { MathUtils } from 'three';
import { CONFIG } from '../config';
import { SHUT, type Gape } from './shoal';
import type { SpeciesId } from './species';

const { clamp, smoothstep } = MathUtils;
const B = CONFIG.feeding;

/** 獲物の食べ方。種ごとの値は CONFIG.feeding.habits にある */
export type Habit = Readonly<Record<keyof typeof B.plain, number>>;
const HABITS: Partial<Record<SpeciesId, Habit>> = B.habits;
export const habitOf = (id: SpeciesId): Habit => HABITS[id] ?? B.plain;

/** 食べている間の、体の動き。姿勢は、ふだんの姿勢に足す角度。体の位置は動かさない。見た目だけ前へ出すと、終わりに元の所へ引き戻されて見える */
export interface BitePose extends Gape {
  /** 尾で蹴る強さ */
  readonly kick: number;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
  readonly bend: number;
}
export const CALM: BitePose = { ...SHUT, kick: 0, yaw: 0, pitch: 0, roll: 0, bend: 0 };

/** from から rise 秒で立ち上がり、until から fall 秒で収まる */
const swell = (t: number, from: number, rise: number, until: number, fall: number): number =>
  smoothstep(t, from, from + rise) * (1 - smoothstep(t, until, until + fall));

/** 溜め始めてから、口が開ききるまでの時間。獲物に届くこれだけ前に、溜め始める */
export const leadOf = ({ coilTime, open }: Habit): number => coilTime + open;
/** 獲物に met 秒で届いたときに、口を閉じ始める時刻。すぐ届いても、開ききるまでは閉じない */
export const shutAt = (habit: Habit, met: number): number => Math.max(leadOf(habit), met) + habit.hold;
/** 口を閉じきって、えらから水を出し終えるまで */
const settled = ({ close }: Habit) => close + B.gillHold + B.gillFall;
/** 噛みつきが終わる時刻 */
export const biteEnds = (habit: Habit, shut: number): number => shut + settled(habit) + Math.max(habit.chews * B.chewTime, habit.shakes * B.shakeTime);

/**
 * 獲物を食べる動き。t は溜め始めてからの秒数、shut は口を閉じ始める時刻。
 * 体を溜めて飛び出し、口とのどを広げて水ごと吸い込み、閉じながらえらから水を逃がす。そのあとは、種ごとに噛む、首を振る。
 * side は、身をひねる向き（1 か -1）
 */
export function biteAt(habit: Habit, t: number, shut: number, side: number): BitePose {
  const { coilTime, coil, open, hold, close, brake, chews, shakes, shake } = habit;
  const lag = open * 0.4;
  const after = t - shut - close - B.gillHold;
  // 飲み込むまで、口とえらを小さく動かす
  const chewing = after > 0 && after < chews * B.chewTime ? Math.sin((after / B.chewTime) * Math.PI) ** 2 * (1 - (0.5 * after) / (chews * B.chewTime)) : 0;
  const chewed = after > B.chewTime * 0.35 && after < (chews + 0.35) * B.chewTime ? Math.sin((after / B.chewTime - 0.35) * Math.PI) ** 2 : 0;
  const shaking = t - shut - close * 0.6;
  const swing = shaking > 0 && shaking < shakes * B.shakeTime
    ? Math.sin((shaking / B.shakeTime) * Math.PI * 2) * Math.sin((shaking / (shakes * B.shakeTime)) * Math.PI) : 0;
  return {
    mouth: Math.max(swell(t, coilTime, open, shut, close), chewing * 0.4),
    throat: Math.max(swell(t, coilTime + lag, open, shut + lag, close * 1.8), chewing * 0.45),
    gill: Math.max(swell(t, shut + close * 0.2, close, shut + close + B.gillHold, B.gillFall), chewed * 0.4),
    brake: brake * swell(t, shut - hold, 0.07, shut + B.brakeTime, 0.3),
    coil: coil * side * swell(t, 0, coilTime * 0.75, coilTime * 0.9, 0.08),
    kick: swell(t, coilTime * 0.8, 0.05, shut, 0.22),
    yaw: shake * swing,
    pitch: 0,
    roll: shake * 0.6 * side * swing,
    bend: clamp(swing * shake * 3.2, -1, 1),
  };
}

/** 飛び出した魚が、うねりを半分送り出すまでの秒数。この間に速さが乗る。scale は体長 / 10cm。大きい魚ほどゆっくり */
export const springOf = (scale: number): number => B.spring * scale ** 0.3;
/** 溜めた深さのうち、まだ残っている割合。うねりが尾へ抜けるにつれて伸びる。t は飛び出してからの秒数 */
export function uncoilAt(t: number, scale: number): number {
  return 1 - smoothstep(t / springOf(scale), 0.4, 2.4);
}

/**
 * くわえた獲物を飲み込む進み具合。since は届いてからの秒数、ratio は食べる側に対する獲物の体長の割合。
 * drawn は口元まで、sunk はのどの奥までの割合。大きな獲物ほど、しばらく口からはみ出している
 */
export function swallowAt({ close }: Habit, since: number, ratio: number): { readonly drawn: number; readonly sunk: number } {
  const stuck = close + B.gulpTime * smoothstep(ratio, 0.12, 0.6);
  return { drawn: smoothstep(since, 0, B.suckTime), sunk: smoothstep(since, B.suckTime * 0.7 + stuck * 0.35, B.suckTime + stuck) };
}

/** 決まった順に並ぶ、0〜1 の数 */
const scatter = (n: number, salt: number) => {
  const x = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** 何回目のついばみの、どこまで進んだか（0〜1）。ついばんでいなければ null */
function peckOf(clock: number, quirk: number): { readonly part: number } | null {
  const beat = clock / B.peckEvery + quirk * 17;
  const turn = Math.floor(beat);
  if (scatter(turn, quirk) < 0.3) return null;
  const part = ((beat - turn) * B.peckEvery - scatter(turn, quirk + 3) * (B.peckEvery - B.peckTime)) / B.peckTime;
  return part < 0 || part > 1 ? null : { part };
}

/** ついばむときに、前へ出る速さ（時計の1秒あたり、体長に対する割合）。すっと出て、なだらかに元の速さへ戻る */
export function peckDart(clock: number, quirk: number): number {
  const { part } = peckOf(clock, quirk) ?? { part: 1 };
  return (B.peckReach / B.peckTime) * 12 * part * (1 - part) ** 2;
}

/**
 * 小さな餌を、時々ついばむ。clock は個体の時計、quirk は個体ごとの数。
 * 頭は振らない。振ると、体の長い魚ほど鼻先が大きく動き、元の所へ戻って見える
 */
export function peckAt(clock: number, quirk: number): BitePose {
  const peck = peckOf(clock, quirk);
  if (!peck) return CALM;
  const { part } = peck;
  return {
    ...CALM,
    mouth: 0.7 * swell(part, 0.2, 0.2, 0.48, 0.16), throat: 0.6 * swell(part, 0.28, 0.2, 0.55, 0.3), gill: 0.5 * swell(part, 0.55, 0.15, 0.72, 0.28),
    kick: 0.5 * swell(part, 0, 0.12, 0.3, 0.3),
  };
}

/**
 * 石の藻をはぎ取る、ひと削り。part は 0〜1、side は当てる側のあご。
 * 口を大きく開けて石に当て、頭を横へ振り抜く。このとき、銀色の脇腹が光る
 */
export function scrapeAt(part: number, side: number): BitePose {
  const press = swell(part, 0.18, 0.2, 0.62, 0.3);
  const sweep = smoothstep(part, 0.36, 0.72) - smoothstep(part, 0.72, 1);
  return {
    ...CALM,
    mouth: swell(part, 0.04, 0.28, 0.66, 0.16), throat: 0.35 * swell(part, 0.4, 0.2, 0.7, 0.2), gill: 0.35 * swell(part, 0.7, 0.12, 0.84, 0.15),
    brake: 0.7 * press, kick: 0.6 * swell(part, 0.3, 0.12, 0.6, 0.25),
    roll: side * 0.95 * press, yaw: side * (0.62 * sweep - 0.16 * press), pitch: -0.2 * press, bend: side * (0.85 * sweep - 0.25 * press),
  };
}

/** 水底に口を下ろし、泥や砂ごと吸い込んで、餌だけを選り分ける、ひと口。part は 0〜1 */
export function rootAt(part: number): BitePose {
  const press = swell(part, 0.08, 0.2, 0.4, 0.3);
  return {
    ...CALM,
    mouth: 0.85 * press, throat: 0.8 * swell(part, 0.22, 0.2, 0.6, 0.3), gill: 0.6 * swell(part, 0.55, 0.15, 0.75, 0.25),
    brake: 0.5 * press, pitch: -0.12 * press,
  };
}

/** エビが、小さなはさみで拾って口へ運ぶ動き。feast なら、長いはさみで死骸を支え、引きちぎって食べる */
export function nibbleAt(clock: number, quirk: number, feast: number): Gape {
  const tug = Math.max(0, Math.sin(clock * 5.2 + quirk * 40)) ** 3 * (0.6 + 0.4 * Math.sin(clock * 1.7 + quirk * 9));
  return { ...SHUT, mouth: 1, throat: feast, gill: feast * tug };
}
