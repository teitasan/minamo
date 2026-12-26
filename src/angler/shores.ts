import { MathUtils } from 'three';
import { CONFIG } from '../config';
import type { Area } from '../world/areas';
import { LAKE_LEVEL, LAKE_SHORE, lakeInshore } from '../world/lake/shape';
import { halfAt, levelAt, pointAt, poolAround } from '../world/river/course';
import { spotOf } from '../world/river/map';
import { LENGTH } from '../world/river/plan';
import { floorHeight } from '../world/terrain';

const { clamp } = MathUtils;
const { waterLevel } = CONFIG.world;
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

/** 川幅は糸の長さに足りないので、上流か下流へ離れた岸に立つ。滝の向こうには立たない */
function riverShores(x: number, z: number, between: Between): Shore[] {
  const here = spotOf(x, z);
  if (!here) return [];
  const shores: Shore[] = [];
  const [top, bottom] = poolAround(here[0]);
  for (const side of [-1, 1]) {
    for (const way of [-1, 1]) {
      const at = clamp(here[0] + way * between(26, 36), top + 3, Math.min(LENGTH, bottom) - 3);
      const surface = levelAt(at);
      // 真ん中から外へ歩き、水から上がった所に立つ
      for (let out = halfAt(at) * 0.4; out < halfAt(at) * 1.3; out += 0.5) {
        const foot = pointAt(at, side * out);
        if (floorHeight(...foot) < surface + 1) continue;
        // 遠浅の岸では、竿先が水に届かない
        const tip = pointAt(at, side * (out - ROD));
        if (floorHeight(...tip) < surface - 0.5) shores.push({ foot, tip });
        break;
      }
    }
  }
  return shores;
}

/** 湖の岸。沖は広く、岸から遠い所には投げ込めない */
function lakeShores(x: number, z: number, between: Between): Shore[] {
  const shores: Shore[] = [];
  for (const [sx, sz] of LAKE_SHORE) {
    if (Math.hypot(sx - x, sz - z) > CONFIG.angling.minLine + 26 || between(0, 1) < 0.5) continue;
    const [dx, dz] = [lakeInshore(sx + 6, sz) - lakeInshore(sx - 6, sz), lakeInshore(sx, sz + 6) - lakeInshore(sx, sz - 6)];
    const steep = Math.hypot(dx, dz) || 1;
    const place = (out: number) => [sx - (dx / steep) * out, sz - (dz / steep) * out] as const;
    for (let out = -6; out < 14; out += 0.5) {
      if (floorHeight(...place(out)) < LAKE_LEVEL + 1) continue;
      if (floorHeight(...place(out - ROD)) < LAKE_LEVEL - 0.5) shores.push({ foot: place(out), tip: place(out - ROD) });
      break;
    }
  }
  return shores;
}

export const shoresNear = (area: Area, x: number, z: number, between: Between): Shore[] =>
  area.id === 'pond' ? pondShores(x, z, between) : area.id === 'lake' ? lakeShores(x, z, between) : riverShores(x, z, between);
