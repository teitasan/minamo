import { CONFIG } from '../config';
import { pointAt, slanted } from '../world/river/course';
import { inFarm } from '../world/farm/shape';
import { inLake } from '../world/lake/shape';
import { inMarsh } from '../world/marsh/shape';
import { riverAt, spotOf } from '../world/river/map';
import { STEPS } from '../world/river/plan';

const { riffle: [SHALLOW, DEEP], fallReach } = CONFIG.sound;
const FALLS = STEPS.filter(({ run }) => run === 0);
const HIGHEST = Math.max(...FALLS.map(({ drop }) => drop));

export interface Place {
  readonly riffle: number;
  readonly fall: number;
  /** いちばんよく聞こえる滝の場所 */
  readonly source: readonly [x: number, z: number];
}
const STILL: Place = { riffle: 0, fall: 0, source: [0, 0] };

/** 川の中の場所が、瀬か淵か、滝の音がどれだけ届くか */
export function placeAt(x: number, z: number): Place {
  const [spot, near] = [spotOf(x, z), riverAt(x, z)];
  if (!spot || !near || inLake(x, z) || inMarsh(x, z) || inFarm(x, z)) return STILL;
  const [s, n] = spot;
  const water = near.course.levelAt(near.s) - near.course.floorOf(near.s, 0);
  const riffle = Math.min(1, Math.max(0, (DEEP - water) / (DEEP - SHALLOW)));
  let [fall, at] = [0, 0];
  for (const step of FALLS) {
    // 大きな滝ほど、強く響く
    const loud = Math.sqrt(step.drop / HIGHEST) * Math.exp(-Math.abs(slanted(s, n) - step.at) / fallReach);
    if (loud > fall) [fall, at] = [loud, step.at];
  }
  return { riffle, fall, source: fall > 0 ? pointAt(at) : STILL.source };
}
