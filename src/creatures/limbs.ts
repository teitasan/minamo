import { MathUtils } from 'three';
import { CONFIG } from '../config';
import type { SpeciesId } from './species';

const { clamp, damp, lerp, smoothstep } = MathUtils;
const W = CONFIG.limbs;

/** 種ごとの、足と尾の使い方（CONFIG.limbs.kinds） */
export interface LimbHabit {
  readonly walk: number;
  readonly stride: number;
  readonly duty: number;
  readonly reach: number;
  readonly top: number;
  readonly swerve: number;
}
/** 水底を歩き、離れると泳ぐ種だけにある */
export const limbsOf = (id: SpeciesId): LimbHabit | null => (W.kinds as Partial<Record<SpeciesId, LimbHabit>>)[id] ?? null;

/** カメ、イモリ、サンショウウオの、足と尾の動き。足は水底を進んだ長さだけ運び、水中では進む速さに合わせて掻く */
export interface Limbs {
  readonly habit: LimbHabit;
  /** 歩みの位相。1 でひと回り */
  step: number;
  /** 歩幅の割合（0〜1） */
  span: number;
  /** 水底から離れて、泳いでいる割合 */
  afloat: number;
  /** 掻く位相と、その速さ（毎秒ラジアン） */
  stroke: number;
  tempo: number;
  /** 込めている力（0〜1） */
  power: number;
  /** 水底から浮いて、遠くの行き先へ泳いでいる途中か */
  roams: boolean;
  /** 泳ぐか、水底にとどまるかを、次に変えるまでの秒数と、いまの区切りの長さ */
  bout: number;
  length: number;
  /** 水底に足をつけて止まっているか。流れの中でも、向きを変えずに踏ん張る */
  braced: boolean;
  /** 行きたい向きと、首を向けている量（どちらも -1〜1） */
  aim: number;
  gaze: number;
}
export const limbsFrom = (habit: LimbHabit, phase: number): Limbs => ({ habit, step: phase % 1, span: W.short, afloat: 0, stroke: phase * 2 * Math.PI, tempo: 0, power: 0, roams: false, bout: 0, length: 0, braced: false, aim: 0, gaze: 0 });

/** 描き手へ渡す形。歩幅と歩みの位相は、尾を振る深さとひれの位相の所に載せる */
export const gaitOf = ({ stroke, power, span, step, afloat }: Limbs) => ({ stance: { swimPhase: stroke, swimEffort: power, swimDepth: span, finPhase: step }, brake: afloat });

/** 遠くの行き先へ、泳いでいくか。水底で暮らす種（low）は、短く泳いでは底に降りて休む */
export function roam(l: Limbs, dt: number, far: boolean, low: boolean): boolean {
  if (!low) return (l.roams = far);
  if (l.habit.walk >= W.crawl) return (l.roams = false);
  l.bout -= dt;
  if (l.bout > 0) return l.roams;
  l.roams = far && !l.roams;
  // 毎回同じ長さにならないようにする
  const [least, most] = (l.roams ? W.dash : W.pause) as [number, number];
  l.length = l.bout = lerp(least, most, 0.5 + 0.5 * Math.sin(l.stroke * 1.7));
  return l.roams;
}
/** 泳ぎ終えて底に降り、足を止めている間か */
export const settling = ({ habit, roams, bout, length }: Limbs): boolean => !roams && habit.walk < W.crawl && bout > length * (1 - W.still);

export interface Going {
  /** 体長 / 10cm */
  readonly scale: number;
  /** ふだん泳ぐ速さと、いま水を切って進む速さ */
  readonly cruise: number;
  readonly speed: number;
  /** 腹が水底に着くまでの高さ */
  readonly above: number;
  /** この間に、水底に対して前へ進んだ長さと、向きを変えた角度 */
  readonly forward: number;
  readonly turn: number;
}

/** 水底の近くをゆっくり行く間は歩き、離れるか、歩いては出せない速さになると泳ぐ */
export function stepLimbs(l: Limbs, dt: number, { scale, cruise, speed, above, forward, turn }: Going): void {
  const { walk, stride, reach, top } = l.habit;
  /** 1秒に体長の何倍進むか */
  const pace = speed / scale;
  const [stroll, swim] = [(walk * cruise) / scale, cruise / scale];
  const up = Math.max(smoothstep(above / scale, ...W.lift), smoothstep(pace, stroll * W.rush[0], stroll * W.rush[1]));
  l.afloat = damp(l.afloat, up, up > l.afloat ? W.launch : W.land, dt);
  l.power = damp(l.power, Math.min(1, pace / lerp(stroll, swim, l.afloat)), W.gather, dt);
  // ゆっくりなほど小さな歩幅で歩く。その場で向きを変えるときも、足を踏み替える
  l.span = damp(l.span, lerp(W.short, 1, smoothstep(pace, 0, stroll)), 3, dt);
  const walked = forward / scale + Math.abs(turn) * W.arm;
  l.step = (l.step + ((1 - l.afloat) * walked) / (stride * l.span)) % 1;
  // 大きいほど、ゆっくり掻く
  const slow = scale ** 0.4;
  l.tempo = damp(l.tempo, 2 * Math.PI * clamp(pace / reach, W.idle / slow, top / slow), W.gather, dt);
  l.stroke += l.tempo * dt;
  l.gaze = damp(l.gaze, l.aim, W.look, dt);
}
