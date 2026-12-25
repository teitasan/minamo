import { MathUtils } from 'three';
import { CONFIG } from '../config';
import type { Area } from '../world/areas';
import { floorHeight, riverCenter } from '../world/terrain';

const { clamp } = MathUtils;
const { width, waterLevel } = CONFIG.world;
const R = CONFIG.river;
const REACH = CONFIG.angling.tipReach;
/** 釣り人の立つ所から竿先まで */
const ROD = width / 2 - 1 - REACH;

/** 立てる岸。足元と竿先の、水平な位置 */
export interface Shore {
  readonly foot: readonly [x: number, z: number];
  readonly tip: readonly [x: number, z: number];
}

type Between = (min: number, max: number) => number;

function pondShores(x: number, z: number, between: Between): Shore[] {
  const along = (v: number) => clamp(v + between(-8, 8), -30, 30);
  const foot = REACH + ROD;
  const [east, west, south, north] = [along(z), along(z), along(x), along(x)];
  return [
    { tip: [REACH, east], foot: [foot, east] },
    { tip: [-REACH, west], foot: [-foot, west] },
    { tip: [south, REACH], foot: [south, foot] },
    { tip: [north, -REACH], foot: [north, -foot] },
  ];
}

/** 川幅は糸の長さに足りないので、上流か下流へ離れた岸に立つ */
function riverShores(z: number, between: Between): Shore[] {
  const shores: Shore[] = [];
  for (const side of [-1, 1]) {
    for (const way of [-1, 1]) {
      const at = clamp(z + way * between(26, 36), -R.length * 0.42, R.length * 0.42);
      const center = riverCenter(at);
      // 真ん中から外へ歩き、水から上がった所に立つ
      for (let out = R.half * 0.4; out < R.half * 1.05; out += 0.5) {
        const x = center + side * out;
        if (floorHeight(x, at) < waterLevel + 1) continue;
        shores.push({ foot: [x, at], tip: [x - side * ROD, at] });
        break;
      }
    }
  }
  return shores;
}

export const shoresNear = (area: Area, x: number, z: number, between: Between): Shore[] =>
  area.id === 'pond' ? pondShores(x, z, between) : riverShores(z, between);
