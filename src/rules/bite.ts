import { CONFIG } from '../config';
import { relationTo } from './size';

const B = CONFIG.bite;

/** 噛みついた相手を食べられる確率。傷ついた相手には上がるが、大きすぎる相手には効かない */
export function biteChance(selfSize: number, otherSize: number, wounded: boolean): number {
  if (relationTo(selfSize, otherSize) === 'prey') return 1;
  const chance = (selfSize / otherSize - B.escapeRatio) / (CONFIG.size.swallowRatio - B.escapeRatio);
  if (chance <= 0) return 0;
  return Math.min(1, chance + (wounded ? B.woundBonus : 0));
}
