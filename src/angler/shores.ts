import { MathUtils } from 'three';
import { CONFIG } from '../config';
import type { Area } from '../world/areas';
import { LAKE_LEVEL, LAKE_SHORE, lakeInshore } from '../world/lake/shape';
import { MARSH_LEVEL, MARSH_SHORE, marshInshore } from '../world/marsh/shape';
import { riverAt } from '../world/river/map';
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
  const here = riverAt(x, z);
  if (!here) return [];
  const shores: Shore[] = [];
  const { halfAt, levelAt, pointAt, poolAround, plan } = here.course;
  const [top, bottom] = poolAround(here.s);
  for (const side of [-1, 1]) {
    for (const way of [-1, 1]) {
      const at = clamp(here.s + way * between(26, 36), top + 3, Math.min(plan.length, bottom) - 3);
      const surface = levelAt(at);
      // 真ん中から外へ歩き、水から上がった所に立つ
      for (let out = halfAt(at) * 0.4; out < halfAt(at) * 1.3; out += 0.5) {
        const foot = pointAt(at, side * out);
        if (floorHeight(...foot) < surface + 1) continue;
        // 遠浅の岸では、竿先が水に届かない
        const tip = pointAt(at, side * (out - ROD));
        // 川がふくらんだ池では、向こう岸からは届かない
        const near = Math.hypot(foot[0] - x, foot[1] - z) < CONFIG.angling.minLine + 26;
        if (floorHeight(...tip) < surface - 0.5 && (near || halfAt(at) < 70)) shores.push({ foot, tip });
        break;
      }
    }
  }
  return shores;
}

/** 囲まれた水の岸 */
interface Rim {
  readonly shore: readonly (readonly [x: number, z: number])[];
  readonly level: number;
  inshore(x: number, z: number): number;
}
/** 湖と沼の岸。沖は広く、岸から遠い所には投げ込めない */
function rimShores({ shore, level, inshore }: Rim, x: number, z: number, between: Between): Shore[] {
  const shores: Shore[] = [];
  for (const [sx, sz] of shore) {
    if (Math.hypot(sx - x, sz - z) > CONFIG.angling.minLine + 26 || between(0, 1) < 0.5) continue;
    const [dx, dz] = [inshore(sx + 6, sz) - inshore(sx - 6, sz), inshore(sx, sz + 6) - inshore(sx, sz - 6)];
    const steep = Math.hypot(dx, dz) || 1;
    const place = (out: number) => [sx - (dx / steep) * out, sz - (dz / steep) * out] as const;
    for (let out = -6; out < 14; out += 0.5) {
      if (floorHeight(...place(out)) < level + 1) continue;
      if (floorHeight(...place(out - ROD)) < level - 0.5) shores.push({ foot: place(out), tip: place(out - ROD) });
      break;
    }
  }
  return shores;
}

const LAKE_RIM: Rim = { shore: LAKE_SHORE, level: LAKE_LEVEL, inshore: lakeInshore };
const MARSH_RIM: Rim = { shore: MARSH_SHORE, level: MARSH_LEVEL, inshore: marshInshore };

export function shoresNear({ zone }: Area, x: number, z: number, between: Between): Shore[] {
  // 小川と田んぼは狭く、釣り人は来ない
  if (zone === 'brook' || zone === 'farm') return [];
  if (zone === 'pond') return pondShores(x, z, between);
  return zone === 'lake' ? rimShores(LAKE_RIM, x, z, between) : zone === 'marsh' ? rimShores(MARSH_RIM, x, z, between) : riverShores(x, z, between);
}
