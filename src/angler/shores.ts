import { MathUtils } from 'three';
import { CONFIG } from '../config';
import type { Area } from '../world/areas';
import { floorHeight, riverCenter } from '../world/terrain';

const { clamp } = MathUtils;
const { waterLevel } = CONFIG.world;
const R = CONFIG.river;
/** 釣り人の立つ所から竿先まで */
const ROD = CONFIG.angling.rodReach;

/** 立てる岸。足元と竿先の、水平な位置 */
export interface Shore {
  readonly foot: readonly [x: number, z: number];
  readonly tip: readonly [x: number, z: number];
}

type Between = (min: number, max: number) => number;

/** 池の四方の岸。岸の線は入り組んでいるので、真ん中から外へ歩き、水から上がった所に立つ */
function pondShores(x: number, z: number, between: Between): Shore[] {
  const along = (v: number) => clamp(v + between(-8, 8), -30, 30);
  return ([[1, 0, z], [-1, 0, z], [0, 1, x], [0, -1, x]] as const).flatMap(([east, south, at]) => {
    const side = along(at);
    const place = (out: number) => [east * out + Math.abs(south) * side, south * out + Math.abs(east) * side] as const;
    for (let out = 36; out < 62; out += 0.5) {
      if (floorHeight(...place(out)) >= waterLevel + 1) return [{ foot: place(out), tip: place(out - ROD) }];
    }
    return [];
  });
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
