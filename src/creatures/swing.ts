import { MathUtils } from 'three';
import { CONFIG } from '../config';

const { clamp, damp, lerp, smoothstep } = MathUtils;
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
  /** 噛みつきや飛び出しで蹴る残りの位相と、そのあと惰性で進む残りの秒数 */
  drive: number;
  coast: number;
}
export const swingFrom = (phase: number): Swing => ({ phase, tempo: 0, depth: 0, fin: phase, drive: 0, coast: 0 });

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
 * 尾を振る。急ぐ間は、力を込めて振り続ける。噛みつきと飛び出しでは、ひと蹴りして、そのあと惰性で進む。
 * 惰性の間も尾は止まらない。水を押していないので、振れ幅が先に小さくなり、波もだんだんゆっくりになる
 */
export function swing(s: Swing, dt: number, { scale, effort, knee, haste, kick = false, hold }: Drive): void {
  // 大きい魚ほど、ゆっくり尾を振る
  const slow = scale ** 0.4;
  if (kick) {
    // 毎回同じ拍子にならないように、長さを少しずつ変える
    const vary = 1 + W.vary * Math.sin(s.phase * 1.7);
    s.drive = Math.PI * W.strokes * vary;
    s.coast = lerp(...W.coast, clamp(haste, 0, 1)) * slow * vary;
  }
  const driving = s.drive > 0;
  const coasting = !driving && s.coast > 0;
  /** 力の込め具合（0〜1） */
  const force = driving ? 1 : coasting ? 0 : smoothstep(haste, ...W.from);
  const calm = lerp(...W.calm, Math.min(effort, knee));
  const tempo = hold ?? lerp(calm, W.burst, force) / slow;
  const depth = hold !== undefined ? effort : driving ? W.strike : coasting ? W.slack : lerp(effort, W.deep, force);
  s.tempo = damp(s.tempo, tempo, (tempo > s.tempo ? W.gather : W.fade) / slow, dt);
  s.depth = damp(s.depth, depth, (depth > s.depth ? lerp(W.settle, W.gather, force) : W.relax) / slow, dt);
  s.phase += dt * s.tempo;
  s.fin += (dt * W.fin) / Math.sqrt(slow);
  if (driving) s.drive -= dt * s.tempo;
  else if (coasting) s.coast -= dt;
}
