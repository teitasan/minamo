import type { Limb, Rock, WeedKind, WeedPatch } from '../layout';
import { bow } from '../limb';
import { alongPath } from '../noise';
import { DROWNED, drownedAt, INFLOWS, ISLETS, LAKE_LEVEL, LAKE_SHORE, fromLake, lakeFloor, lakeInshore, marshAt, mouthAt, REEF, SHOAL, toLake, VALLEY } from './shape';

type Between = (min: number, max: number) => number;
type Point = readonly [x: number, y: number, z: number];

/** 岸から沖への向き */
function inward(x: number, z: number): readonly [x: number, z: number] {
  const [dx, dz] = [lakeInshore(x + 6, z) - lakeInshore(x - 6, z), lakeInshore(x, z + 6) - lakeInshore(x, z - 6)];
  const steep = Math.hypot(dx, dz) || 1;
  return [dx / steep, dz / steep];
}
/** 岸から沖へ歩き、深さが want になる所。なければ null */
function seek([x, z]: readonly [number, number], want: number): readonly [x: number, z: number] | null {
  const [dx, dz] = inward(x, z);
  for (let out = -4; out < 60; out += 1) {
    const [px, pz] = [x + dx * out, z + dz * out];
    if (LAKE_LEVEL - lakeFloor(px, pz) >= want) return [px, pz];
  }
  return null;
}

/** 湖の岩。尾根と浅根は岩の根、北の岸は山から崩れた石、沢の口は流れが運んだ石 */
export function lakeRocks(between: Between): Rock[] {
  const rocks: Rock[] = [];
  const put = (x: number, z: number, r: number, { sunk = 0.35, flat = 1, long = 1 } = {}) => {
    const radii = [r * long * between(0.9, 1.25), r * flat * between(0.75, 1.05), r * between(0.85, 1.1)] as const;
    // 斜面では、低い側が浮かないように据える
    const floors = [0, 1, 2, 3, 4, 5].map((k) => lakeFloor(x + Math.cos(k * 1.047) * r, z + Math.sin(k * 1.047) * r));
    const [low, high] = [Math.min(...floors), Math.max(...floors)];
    if (high - low > r * 2.6) return;
    rocks.push({ center: [x, Math.min(lakeFloor(x, z), low + radii[1] * 0.35) + radii[1] * (1 - 2 * sunk), z], radii, yaw: between(0, Math.PI * 2) });
  };
  // 浅根。大岩が寄り集まり、すき間が隠れ場になる
  for (const [dx, dz, r] of [[-3, -16, 7.5], [9, -5, 6], [-10, 4, 6.8], [3, 13, 8], [-6, 26, 5.2], [14, 18, 4.6], [-15, -10, 4.2], [12, -22, 5], [-2, -31, 4]] as const) put(SHOAL.x - dx, SHOAL.z + dz, r, { sunk: 0.36, flat: 0.85 });
  for (let i = 0; i < 22; i++) {
    const [angle, out] = [between(0, Math.PI * 2), between(0.5, 1.5)];
    put(SHOAL.x + Math.cos(angle) * SHOAL.wide * out, SHOAL.z + Math.sin(angle) * SHOAL.long * out, between(1, 3.4));
  }
  // 岬から続く尾根
  for (let i = 0; i < 20; i++) {
    const at = between(0, REEF.length - 1.001);
    const [[ax, az], [bx, bz]] = [REEF[Math.floor(at)]!, REEF[Math.floor(at) + 1]!];
    const t = at % 1;
    put(ax + (bx - ax) * t + between(-9, 9), az + (bz - az) * t + between(-9, 9), between(1.2, 4.2));
  }
  // 岸に沿う石。北の山ぎわほど大きい
  LAKE_SHORE.forEach(([x, z], i) => {
    if (i % 2 || marshAt(x, z) > 0.4 || mouthAt(x, z) > 0.2) return;
    const steep = toLake(x, z)[1] < -860 ? 1 : 0;
    const spot = seek([x, z], between(0.5, steep ? 12 : 5));
    if (spot && between(0, 1) < 0.45 + steep * 0.4) put(...spot, between(0.8, 2.4 + steep * 2.6));
  });
  // 沢の口
  for (const { x, z, dx, dz } of INFLOWS) {
    for (let i = 0; i < 9; i++) {
      const [s, t] = [between(-12, 14), between(3, 6.5) * (i % 2 ? 1 : -1)];
      put(x + dx * s - dz * t, z + dz * s + dx * t, between(0.7, 2.1), { sunk: 0.3, flat: 0.85 });
    }
  }
  // 谷筋に取り残された石
  for (let i = 0; i < 12; i++) {
    const at = between(0.8, VALLEY.length - 1.001);
    const [[ax, az], [bx, bz]] = [VALLEY[Math.floor(at)]!, VALLEY[Math.floor(at) + 1]!];
    const t = at % 1;
    put(ax + (bx - ax) * t + between(-14, 14), az + (bz - az) * t + between(-14, 14), between(0.9, 3), { sunk: 0.5 });
  }
  return rocks;
}

/** 湖の木。西には、水がたまる前の林が立ったまま沈んでいる */
export function lakeLimbs(between: Between): Limb[] {
  const limbs: Limb[] = [];
  const branch = (from: Point, turn: number, long: number, thick: number, rise: number) => {
    const [x, z] = [from[0] + Math.sin(turn) * long, from[2] + Math.cos(turn) * long];
    const y = Math.min(LAKE_LEVEL - 1.2, Math.max(lakeFloor(x, z) + thick, from[1] + long * rise));
    limbs.push(bow(from, [x, y, z], [thick, thick * 0.35], [between(-1, 1) * long * 0.08, between(-0.1, 0.5) * long * 0.1, between(-1, 1) * long * 0.08], 5, 'branch'));
  };
  const stands: (readonly [number, number])[] = [];
  for (let i = 0; i < 400 && stands.length < 17; i++) {
    const [x, z] = [DROWNED.x + between(-46, 52), DROWNED.z + between(-52, 52)];
    const floor = lakeFloor(x, z);
    const deep = LAKE_LEVEL - floor;
    if (deep < 7 || deep > 30 || drownedAt(x, z) < 0.35 || stands.some(([a, b]) => Math.hypot(a - x, b - z) < 11)) continue;
    stands.push([x, z]);
    const thick = between(1.1, 2.1);
    // 折れて水面の下で終わる幹と、水の上まで残った幹
    const tall = stands.length % 4 === 0 ? deep + between(4, 9) : deep * between(0.35, 0.85);
    const trunk = bow([x, floor - 0.6, z], [x + between(-1, 1) * tall * 0.12, floor + tall, z + between(-1, 1) * tall * 0.12], [thick, thick * 0.55], [between(-0.6, 0.6), 0, between(-0.6, 0.6)], 7, tall > 6 ? 'trunk' : 'stump');
    limbs.push(trunk);
    if (tall > 6) for (let k = 2; k < 7; k++) if (trunk.points[k]![1] < LAKE_LEVEL - 2) branch(trunk.points[k]!, between(0, 6.3), between(3, 8), thick * 0.3, between(-0.1, 0.6));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + between(-0.3, 0.3);
      const [rx, rz] = [x + Math.cos(a) * between(3.5, 6), z + Math.sin(a) * between(3.5, 6)];
      limbs.push(bow([x + Math.cos(a) * thick * 0.6, floor + 1.2, z + Math.sin(a) * thick * 0.6], [rx, lakeFloor(rx, rz) - 0.1, rz], [thick * 0.32, 0.14], [0, 0.6, 0], 5, 'root'));
    }
  }
  // 岸から倒れ込んだ木
  for (const at of [0.1, 0.27, 0.47, 0.84, 0.93]) {
    const [x, z] = LAKE_SHORE[Math.floor(at * LAKE_SHORE.length)]!;
    const [dx, dz] = inward(x, z);
    const long = between(24, 36);
    const thick = long * 0.032 + 0.3;
    const [ex, ez] = [x + dx * long + between(-6, 6), z + dz * long + between(-6, 6)];
    const root: Point = [x - dx * 5, Math.max(LAKE_LEVEL + 1.4, lakeFloor(x - dx * 5, z - dz * 5) + 0.4), z - dz * 5];
    const trunk = bow(root, [ex, Math.min(LAKE_LEVEL - 2, Math.max(lakeFloor(ex, ez) + thick + 1, LAKE_LEVEL - long * 0.45)), ez], [thick, thick * 0.4], [0, 1.4, 0], 9, 'trunk');
    limbs.push(trunk);
    const way = Math.atan2(ex - root[0], ez - root[2]);
    for (let k = 3; k <= 9; k++) if (trunk.points[k]![1] < LAKE_LEVEL - 1) branch(trunk.points[k]!, way + (k % 2 ? 1 : -1) * between(0.5, 1.1), long * between(0.14, 0.27), thick * 0.3, between(-0.15, 0.6));
  }
  // 沖へ流れて沈んだ丸太
  for (const [lx, lz, way, long] of [[-26, -740, 0.8, 20], [68, -770, 2.1, 17], [14, -590, 1.4, 15], [96, -660, 0.3, 14], [-52, -840, 2.6, 18]] as const) {
    const [[x, z], [ex, ez]] = [fromLake(lx, lz), fromLake(lx + Math.sin(way) * long, lz + Math.cos(way) * long)];
    limbs.push(bow([x, lakeFloor(x, z) + 0.4, z], [ex, lakeFloor(ex, ez) + between(0.6, 2.4), ez], [between(0.8, 1.3), 0.6], [0, between(-0.2, 0.3), 0], 6, 'trunk'));
  }
  return limbs;
}

/** 湖の水草。浅い方から、ヨシ、葉の広い沈水植物、セキショウモの順の帯。湿地はヨシ原になる */
export function lakeWeeds(between: Between): WeedPatch[] {
  const weeds: WeedPatch[] = [];
  const grow = (from: readonly [number, number], want: number, radius: number, kind: WeedKind) => {
    const spot = seek(from, want);
    // 口の谷筋は、通り道として空けておく
    if (spot && !(mouthAt(...spot) > 0.1 && alongPath(VALLEY, ...spot).gap < 13)) weeds.push({ x: spot[0], z: spot[1], radius, kind });
  };
  LAKE_SHORE.forEach((at, i) => {
    const [marsh, drowned, mouth] = [marshAt(...at), drownedAt(...at), mouthAt(...at)];
    if (toLake(...at)[1] < -868) {
      // 山ぎわは日が当たらず、棚もない
      if (i % 5 === 0) grow(at, between(5, 9), between(3, 4), 'ribbon');
      return;
    }
    if (marsh > 0.25 || i % 4 === 0) grow(at, between(1.2, 3), between(3.8, 5.6), 'reed');
    if (i % 3 === 1) grow(at, between(5, 9), between(3.8, 5.4), 'pondweed');
    if (i % 4 === 2) grow(at, between(8, 13), between(3.8, 5.2), drowned > 0.3 ? 'hornwort' : 'ribbon');
    if (mouth > 0.4 && i % 3 === 0) grow(at, between(2, 3.4), 4.4, 'reed');
  });
  // 湿地の奥へ、とぎれとぎれに続くヨシと水草
  for (let i = 0; i < 90 && weeds.length < 150; i++) {
    const [x, z] = fromLake(-8 + between(-60, 60), -552 + between(-34, 40));
    const deep = LAKE_LEVEL - lakeFloor(x, z);
    if (marshAt(x, z) < 0.3 || deep < 1 || weeds.some((w) => Math.hypot(w.x - x, w.z - z) < w.radius + 3.5)) continue;
    weeds.push({ x, z, radius: between(3.4, 5.4), kind: deep < 4 ? 'reed' : i % 3 ? 'pondweed' : 'hornwort' });
  }
  // 口の小島のまわり
  for (const [x, z, , long] of ISLETS) {
    weeds.push({ x: x + 5, z: z - long * 0.5, radius: 4, kind: 'reed' }, { x: x + 4.5, z: z + long * 0.5, radius: 4.2, kind: 'reed' });
  }
  // 浅根の頂に生える、流れのいらない草
  for (const [dx, dz] of [[-12, -22], [8, 4], [-4, 20], [16, 30]] as const) weeds.push({ x: SHOAL.x - dx, z: SHOAL.z + dz, radius: 4.4, kind: 'ribbon' });
  return weeds;
}
