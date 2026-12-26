import { MathUtils, type Vector3 } from 'three';
import { shortestTurn } from '../core/angles';

/** 首の位置。ここから前は硬い頭なので曲げない。鼻先からの割合 */
export const NECK = 0.15;
export const REACH = 1 - NECK;
/** 隣り合う節どうしの、向きの差の限り */
const MOST = 0.9;
/** 前の節の向きをなぞり終えるまでに進む長さ（体長に対する割合） */
const LAG = 0.3;
/** 進んでいないときに、まっすぐへ戻る速さ（毎秒） */
const SETTLE = 0.8;

/** 体の前から後ろへの向き。mid は首と尾の中ほど、tail は尾の先 */
export interface Course {
  readonly head: number;
  readonly mid: number;
  readonly tail: number;
}
/** 首から後ろの、頭に対する向き a d + b d²（d は首で 0、尾で 1）。左右と上下で一組ずつ */
export type Arch = readonly [yawA: number, yawB: number, pitchA: number, pitchB: number];
export const STRAIGHT: Arch = [0, 0, 0, 0];

/** 頭の通った向きを、胴と尾が、進んだ長さだけ遅れてなぞる。左右の向きは一周の境目をまたいでも続けて数える */
export class Trail {
  private head: number;
  private mid: number;
  private tail: number;
  constructor(angle: number) {
    this.head = this.mid = this.tail = angle;
  }
  /** travelled は、進んだ長さ / 体長 */
  follow(angle: number, travelled: number, dt: number): Course {
    this.head += shortestTurn(this.head, angle);
    const share = 1 - Math.exp(-travelled / LAG - SETTLE * dt);
    this.tail += (this.mid - this.tail) * share;
    this.mid += (this.head - this.mid) * share;
    // その場で大きく回ったときは、曲がりきった所から引っぱられる
    this.mid = MathUtils.clamp(this.mid, this.head - MOST, this.head + MOST);
    this.tail = MathUtils.clamp(this.tail, this.mid - MOST, this.mid + MOST);
    return { head: this.head, mid: this.mid, tail: this.tail };
  }
}

/** 背骨のしなやかさ。左右と上下のそれぞれで、0 は体ごと向きを変え、1 は頭の通った跡を胴と尾がそのままなぞる */
export type Supple = readonly [side: number, rise: number];
export const STIFF: Supple = [0, 0];

/** 中ほどと尾の先の向きが、mid と tail になる曲線 */
export function archOf(yaw: Course, pitch: Course, [side, rise]: Supple): Arch {
  const curve = ({ head, mid, tail }: Course, supple: number) => {
    const [m, t] = [(mid - head) * supple, (tail - head) * supple];
    return [4 * m - t, 2 * t - 4 * m] as const;
  };
  return [...curve(yaw, side), ...curve(pitch, rise)];
}

/** 積分に使う点と重み。GLSL の側と同じ */
const GAUSS = [[0.1127, 0.2778], [0.5, 0.4444], [0.8873, 0.2778]] as const;
/** 頭から見た、背骨の上の点。along は体の真ん中から前への長さ / 体長。頭の向きが +Z、長さは 1 */
export function spineOf([yawA, yawB, pitchA, pitchB]: Arch, along: number, out: Vector3): Vector3 {
  const d = Math.max(0, (0.5 - along - NECK) / REACH);
  out.set(0, 0, along + d * REACH);
  for (const [at, weight] of GAUSS) {
    const s = d * at;
    const [yaw, pitch] = [s * (yawA + yawB * s), s * (pitchA + pitchB * s)];
    const step = d * weight * REACH;
    out.x -= Math.sin(yaw) * Math.cos(pitch) * step;
    out.y -= Math.sin(pitch) * step;
    out.z -= Math.cos(yaw) * Math.cos(pitch) * step;
  }
  return out;
}

/** 水底に沿わせる、上下の向き。heights は、鼻先、首、胴の中ほど、尾の先の真下の水底の高さ / 体長 */
export function courseOnFloor([nose, neck, mid, tail]: readonly [number, number, number, number], supple: number): Course {
  const slope = (rise: number, run: number) => MathUtils.clamp(Math.atan(rise / run), -MOST, MOST);
  // 硬い魚ほど、頭だけを起伏に合わせず、体全体の傾きに寄せる
  const head = MathUtils.lerp(Math.atan(nose - tail), slope(nose - neck, NECK), supple * 0.6);
  // 胴の前半分と後ろ半分の平均の傾きが、水底の傾きになるようにする
  const [front, rear] = [slope(neck - mid, REACH / 2) - head, slope(mid - tail, REACH / 2) - head];
  return { head, mid: head + 1.25 * front + 0.25 * rear, tail: head + 2 * (rear - front) };
}
