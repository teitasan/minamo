import { mix, smooth } from '../noise';
import { halfAt, levelAt, pointAt } from './course';
import { OXBOW } from './plan';

/** 三日月湖。川の流れが届かない、静かな水 */

const { at, gap, radius, width, mouth } = OXBOW;
const middle = pointAt(at, -(halfAt(at) + radius + gap));
const [sx, sz] = pointAt(at);
/** 輪の真ん中から、川を見る向き */
const toRiver = Math.atan2(sz - middle[1], sx - middle[0]);
/** 輪の切れ目の半分と、その端で深くなりきる所（ラジアン） */
const [OPEN, FULL] = [0.62, 1.1];
/** 水の高さ。口のある所の川と同じ */
export const OXBOW_LEVEL = levelAt(mouth);

const point = (turn: number, r: number): readonly [x: number, z: number] => [middle[0] + Math.cos(toRiver + turn) * r, middle[1] + Math.sin(toRiver + turn) * r];
const [from, to] = [point(0.72, radius), pointAt(mouth, -halfAt(at) * 0.8)];
const [ex, ez] = [to[0] - from[0], to[1] - from[1]];

/** これより遠ければ、三日月湖に関わりがない */
export const oxbowGap = (x: number, z: number): number => Math.hypot(x - middle[0], z - middle[1]) - radius - width;

/** 深さ。負なら陸で、離れるほど高い */
export function oxbowDepth(x: number, z: number): number {
  const [dx, dz] = [x - middle[0], z - middle[1]];
  const turn = Math.atan2(dz, dx) - toRiver;
  const open = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
  const plug = smooth(OPEN, FULL, open);
  const side = (Math.hypot(dx, dz) - radius - 5 * plug) / (width * mix(0.35, 1, plug));
  const ring = plug > 0 ? (side < 1 && side > -1 ? 15.8 * plug * (1 - side * side) : 26 * (1 - Math.abs(side))) - 0.8 - 14 * (1 - smooth(OPEN, OPEN + 0.12, open)) : -40;
  // 下流側の口
  const v = Math.min(1, Math.max(0, ((x - from[0]) * ex + (z - from[1]) * ez) / (ex * ex + ez * ez)));
  const away = Math.hypot(x - from[0] - ex * v, z - from[1] - ez * v) / 11;
  const inlet = away < 1 ? 5.5 * (1 - away * away) : 13 * (1 - away);
  return Math.max(ring, inlet);
}

/** 三日月湖の中の場所。p と q は 0〜1 */
export const oxbowSpot = (p: number, q: number): readonly [x: number, z: number] =>
  point(mix(FULL, Math.PI * 2 - FULL, p), radius + 5 + (q - 0.5) * 1.4 * width);
