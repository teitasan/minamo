import { CONFIG } from '../config';

/** 自分から見た相手。rival は噛みついても逃げられることがある。 */
export type Relation = 'prey' | 'predator' | 'rival';

export function relationTo(selfSize: number, otherSize: number): Relation {
  const ratio = CONFIG.size.swallowRatio;
  if (selfSize >= otherSize * ratio) return 'prey';
  if (otherSize >= selfSize * ratio) return 'predator';
  return 'rival';
}
