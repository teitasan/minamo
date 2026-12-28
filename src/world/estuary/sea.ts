import { mix, noise, smooth } from '../noise';
import { MAIN } from '../river/course';
import { LENGTH } from '../river/plan';

/**
 * 河口の先の、砂州と海。砂州は波が打ち上げた砂の堤で、川を塞ぎきっている。海へは出られず、水の上から見えるだけになる。
 * 大潮と時化のときに波が越えて、海の水が少し混じる
 */
/** 海の水面。川より低く、水は砂の中を抜けていく */
export const SEA_LEVEL = 26.7;
/** 川の水ぎわから、波打ち際までの幅 */
const BAR = 84;
/** 形を作る範囲。岸に沿う向きと、沖 */
const ALONG = 340;
const OFFING = 100;

const [endX, endZ] = MAIN.pointAt(LENGTH);
const way = MAIN.headingAt(LENGTH);
const ahead = [Math.sin(way), Math.cos(way)] as const;
const across = [Math.cos(way), -Math.sin(way)] as const;
/** 川の果てから沖へ b、岸に沿って n */
const axis = (x: number, z: number): readonly [b: number, n: number] => {
  const [dx, dz] = [x - endX, z - endZ];
  return [dx * ahead[0] + dz * ahead[1], dx * across[0] + dz * across[1]];
};
const spot = (b: number, n: number): readonly [x: number, z: number] => [endX + ahead[0] * b + across[0] * n, endZ + ahead[1] * b + across[1] * n];

/** 波打ち際から沖への隔たり。陸では負 */
export function seaInshore(x: number, z: number): number {
  const [b, n] = axis(x, z);
  return b - BAR + 13 * noise(n * 0.008, 1.5, 730) + 3 * noise(n * 0.05, 4.5, 731);
}

/** 海の底と、浜の高さ */
export function seaFloor(x: number, z: number): number {
  const d = seaInshore(x, z);
  if (d > 0) return SEA_LEVEL - 0.13 * d - 0.0009 * d * d;
  const land = -d;
  const n = axis(x, z)[1];
  // 川の前では低い砂の高まりのままで、水の上から海を見通せる。両脇へ離れるほど、草の生えた砂丘になる
  const dune = (1 + 0.9 * noise(n * 0.03, 7.5, 732) + (7 + 3 * noise(n * 0.02, 5.5, 732)) * smooth(70, 150, Math.abs(n))) * smooth(34, 66, land);
  return SEA_LEVEL + 2.2 * (1 - Math.exp(-land / 20)) + dune + 0.35 * noise(x * 0.09, z * 0.09, 733) * smooth(4, 30, land) + 14 * (1 - Math.exp(-Math.max(0, land - 88) / 14));
}

/** 海を描く範囲か */
export const bySea = (x: number, z: number, margin = 0): boolean => {
  const [b, n] = axis(x, z);
  return b > -20 - margin && b < BAR + OFFING + margin && Math.abs(n) < ALONG + margin;
};
/** 浜の砂が及ぶ割合。水の上と海の底で使う */
export const seaShare = (x: number, z: number): number => (bySea(x, z, 40) ? smooth(-26, 6, axis(x, z)[0]) : 0);

const corners = [[-20, -ALONG], [-20, ALONG], [BAR + OFFING, -ALONG], [BAR + OFFING, ALONG]].map(([b, n]) => spot(b!, n!));
const [xs, zs] = [corners.map(([x]) => x), corners.map(([, z]) => z)];
export const SEA_BOX = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) } as const;

/** 沖に、粗い水面を広げる長さ。描く区画の外側を、かすんで見えなくなる所まで埋める */
export const HORIZON = 280;
/** 海の開ける向き */
export const SEAWARD = ahead;
/** 地図で「海」と書く所 */
export const OFFING_AT = spot(BAR + 70, 0);

/** 砂州の上で、これより海の側へは行けない（川の水ぎわから） */
const FENCE = 11;
/** 砂州を越えようとしたら、川の側へ戻す */
export function heldBySand(position: { x: number; z: number }): void {
  const [b, n] = axis(position.x, position.z);
  if (b < FENCE || b > BAR + OFFING || Math.abs(n) > ALONG) return;
  [position.x, position.z] = spot(FENCE, n);
}
/** 浜の、波に洗われる明るさ（0〜1）。白く砕ける所 */
export const surfAt = (x: number, z: number): number => {
  const d = seaInshore(x, z);
  const n = axis(x, z)[1];
  const line = (at: number, wide: number, seed: number) => Math.exp(-(((d - at - 5 * noise(n * 0.03, seed, 734)) / wide) ** 2));
  return mix(0, 1, Math.max(line(1.5, 3.5, 1.5), 0.7 * line(17, 3.4, 5.5) * smooth(-0.3, 0.3, noise(n * 0.025, 9.5, 735)), 0.4 * line(38, 4, 8.5) * smooth(0, 0.4, noise(n * 0.02, 3.5, 736))));
};
