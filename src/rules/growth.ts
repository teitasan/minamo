import { CONFIG } from '../config';

/** S字の育ち方。はじめはゆっくり、途中で速くなり、limit に近づくほど緩やかになる */
export interface Growth {
  /** 体長の上限（cm）。届くことはない */
  readonly limit: number;
  /** 育つ速さの係数。growthTo で決める */
  readonly pace: number;
}

const progress = (size: number, limit: number) => Math.log(size / (limit - size));

/** 満腹のまま seconds 秒かけて from から to まで育つ曲線。to は limit より小さいこと */
export function growthTo(limit: number, from: number, to: number, seconds: number): Growth {
  return { limit, pace: (progress(to, limit) - progress(from, limit)) / seconds };
}

/** 生き物の育つ速さの割合（0〜1）。活力の最大値が多いほど速く、空腹なら止まる。プレイヤーは vitals.ts の thrive */
export function vigor(maxEnergy: number): number {
  const { fedAt } = CONFIG.growth;
  return Math.max(0, (maxEnergy - fedAt) / (CONFIG.energy.cap - fedAt));
}

/** dt 秒後の体長。share は、満腹のときを 1 とした育つ速さの割合 */
export function grow(size: number, { limit, pace }: Growth, share: number, dt: number): number {
  if (size >= limit) return size;
  return size + pace * size * (1 - size / limit) * share * dt;
}
