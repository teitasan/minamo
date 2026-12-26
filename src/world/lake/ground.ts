import { alongPath, clamp01, fbm, noise, smooth } from '../noise';
import type { Ground } from '../pond/ground';
import { cliffAt, drownedAt, INFLOWS, lakeInshore, LAKE_LEVEL, LAKE_SPRINGS, marshAt, mouthAt, REEF, SHOAL, VALLEY } from './shape';

/** 湖の底の質。岸ぎわは波に洗われた砂れき、尾根と浅根は岩、湿地と沈んだ林は泥と落ち葉、沖の深みは細かな泥 */
export function lakeGround(x: number, z: number, floor: number, slope: number): Ground {
  const d = lakeInshore(x, z);
  const deep = LAKE_LEVEL - floor;
  const patch = fbm(x * 0.12, z * 0.12, 3, 120);
  const fine = noise(x * 0.5, z * 0.5, 123);
  const [marsh, drowned, mouth] = [marshAt(x, z), drownedAt(x, z), mouthAt(x, z)];

  const reef = Math.max(smooth(14, 5, alongPath(REEF, x, z).gap + patch * 5), smooth(1.35, 0.6, Math.hypot((x - SHOAL.x) / SHOAL.wide, (z - SHOAL.z) / SHOAL.long) + patch * 0.35));
  const rock = clamp01(reef * smooth(-0.15, 0.35, patch) * 0.85 + smooth(1.3, 2.2, slope) * 0.7 + cliffAt(x, z) * smooth(46, 26, d) * smooth(-0.3, 0.2, patch) * 0.7);
  let fan = 0;
  for (const { x: ox, z: oz } of INFLOWS) fan = Math.max(fan, smooth(34, 18, Math.hypot(x - ox, z - oz) + patch * 7));
  let spring = 0;
  for (const [sx, sz, r] of LAKE_SPRINGS) spring = Math.max(spring, smooth(3.4, 1.4, Math.hypot(x - sx, z - sz) / r + patch * 0.5));

  const wash = smooth(14, 2, Math.abs(d) + patch * 4) * (1 - marsh) * 0.6;
  const thread = smooth(13, 4, alongPath(VALLEY, x, z).gap + patch * 5) * smooth(30, 14, deep);
  const gravel = clamp01(fan * 1.1 + reef * 0.75 + wash + thread * 0.35 + fine * 0.18) * (1 - rock) * (1 - spring) * (1 - marsh * 0.8);
  const sandy = clamp01(spring * 1.3 + mouth * 0.75 + smooth(26, 8, deep) * smooth(-0.4, 0.3, patch) * 0.8) * (1 - drowned * 0.6) * (1 - marsh * 0.7);
  const sand = sandy * (1 - rock - gravel);
  const calm = (1 - spring) * (1 - mouth * 0.7);
  return {
    sand, gravel, rock, mud: Math.max(0, 1 - rock - gravel - sand),
    litter: clamp01((0.12 + drowned * 0.6 + marsh * 0.4 + smooth(26, 48, deep) * 0.12 + patch * 0.6) * calm * (1 - rock) * (1 - gravel * 0.7)),
    algae: clamp01((smooth(28, 6, deep) * 0.7 + fine * 0.3 + patch * 0.45) * calm),
  };
}
