import { MathUtils } from 'three';
import { CONFIG } from '../config';

const { clamp, damp, lerp } = MathUtils;
const W = CONFIG.swing;

/** 尾の振り。見た目の波の進みと、振りの深さ */
export interface Swing {
  /** 波の位相と、その進む速さ（毎秒ラジアン） */
  phase: number;
  tempo: number;
  /** 振りの深さ。0 が微動、1 が全力の振り幅。惰性の間は負になり、-1 で体がまっすぐになる */
  depth: number;
  /** 背びれや胸びれの位相。尾とは別に動く */
  fin: number;
  /** 力を込めて振る残りの位相と、そのあと惰性で進む残りの秒数 */
  drive: number;
  coast: number;
  /** いまの蹴りの深さ */
  reach: number;
  /** 蹴ると伸び、惰性の間に落ちる速さと、そのならし */
  pace: number;
  mean: number;
}
export const swingFrom = (phase: number): Swing => ({ phase, tempo: 0, depth: 0, fin: phase, drive: 0, coast: 0, reach: 0, pace: 1, mean: 1 });

export interface Drive {
  /** 体長 / 10cm */
  readonly scale: number;
  /** 泳ぎの強さ（0〜1）と、これより強くても、ふだんの尾の振りを速めない境目 */
  readonly effort: number;
  readonly knee: number;
  /** 巡航をどれだけ超えて急いでいるか（0〜1） */
  readonly haste: number;
  /** 噛みつくときや飛び出すときに、いますぐ蹴る */
  readonly kick?: boolean;
  /** 止まって溜める間の、うねりの速さ */
  readonly hold?: number;
}

/**
 * 尾を振る。急ぐ魚は、数回力を込めて振り、そのあと惰性で進む。急ぐほど振る回数が増え、惰性が短くなる。
 * 惰性の間も尾は止まらない。水を押していないので、振れ幅が先に小さくなり、波もだんだんゆっくりになる
 */
export function swing(s: Swing, dt: number, { scale, effort, knee, haste, kick = false, hold }: Drive): void {
  // 大きい魚ほど、ゆっくり尾を振る
  const slow = scale ** 0.4;
  const hurried = haste > W.from;
  if (kick || (hurried && s.drive <= 0 && s.coast <= 0)) {
    // 毎回同じ拍子にならないように、長さを少しずつ変える
    const vary = 1 + W.vary * Math.sin(s.phase * 1.7);
    s.drive = Math.PI * lerp(...W.strokes, kick ? 0 : haste) * vary;
    s.coast = lerp(...W.coast, clamp(haste, 0, 1)) * slow * vary;
    s.reach = kick ? W.strike : W.deep;
  }
  const driving = s.drive > 0;
  const coasting = !driving && s.coast > 0;
  const calm = lerp(...W.calm, Math.min(effort, knee)) / slow;
  const tempo = hold ?? (driving ? W.burst / slow : calm);
  const depth = hold !== undefined ? effort : driving ? s.reach : coasting ? W.slack : effort;
  s.tempo = damp(s.tempo, tempo, (tempo > s.tempo ? W.gather : W.fade) / slow, dt);
  s.depth = damp(s.depth, depth, (depth > s.depth ? (driving ? W.gather : W.settle) : W.relax) / slow, dt);
  s.phase += dt * s.tempo;
  s.fin += (dt * W.fin) / Math.sqrt(slow);
  if (driving) s.drive -= dt * s.tempo;
  else if (coasting) s.coast -= dt;
  s.pace = damp(s.pace, driving ? 1 + W.surge : coasting ? 1 - W.surge : 1, W.fade / slow, dt);
  s.mean = damp(s.mean, s.pace, 1, dt);
}

/** 蹴ると伸び、惰性の間に落ちる速さ。ならすと 1 になる倍率 */
export const surgeOf = ({ pace, mean }: Swing): number => pace / mean;
