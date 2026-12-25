import { CONFIG } from '../config';
import { relationTo } from './size';

const B = CONFIG.bite;

/** 弱り具合を見込んだ、相手の体長。活力の最大値（gauge）が weakBelow を切ると、そのぶん小さな相手とみなす */
const toughness = (size: number, gauge: number): number => size * Math.min(1, Math.max(0, gauge / B.weakBelow));

/** 噛みつきが届く距離。長さは体の中心どうし */
export const biteReach = (scale: number, otherScale: number): number => B.range * scale ** B.rangeGrowth + otherScale * 0.35;

/** 噛みついた相手を食べられる確率。体格の比で決まり、相手の活力の最大値が減るほど上がる */
export function biteChance(selfSize: number, otherSize: number, gauge: number = CONFIG.energy.cap): number {
  const size = toughness(otherSize, gauge);
  if (relationTo(selfSize, size) === 'prey') return 1;
  return Math.max(0, (selfSize / size - B.escapeRatio) / (CONFIG.size.swallowRatio - B.escapeRatio));
}

/** 噛みついて逃げられたときに、相手の活力の最大値を削る量。相手が大きいほど小さい */
export const biteDamage = (selfSize: number, otherSize: number): number =>
  B.damage * (selfSize / otherSize) ** B.damagePower;
