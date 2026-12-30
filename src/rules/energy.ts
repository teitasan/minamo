import { CONFIG } from '../config';
import { feed, type Vitals } from './vitals';

/** NPCの食事量は従来通り体長比に比例。HPとスタミナは食事で直接回復しない。 */
export const eat = (body: Vitals, selfSize: number, preySize: number): Vitals =>
  feed(body, CONFIG.energy.mealRestore * (preySize / selfSize));

/** 繁殖に使う栄養は満腹度から差し引く。 */
export const reproduce = (body: Vitals, cost: number): Vitals =>
  feed(body, -cost);
