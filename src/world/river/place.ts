import { SLUICES, sluiceGap } from '../farm/shape';
import type { Limb, Rock, WeedKind, WeedPatch } from '../layout';
import { bow } from '../limb';
import { bendAt, halfAt, levelAt, MAIN, pondAt, poolAround, tideAt, upperAt, type Course } from './course';
import { BROOK, CANAL, DRAIN } from './branches';
import { DOOR, JOINED, JOIN_SPAN, OUTLET } from './outlet';
import { BOULDERS, BROAD, BROOK_SPAN, INTAKE_SPAN, LENGTH, LOGS, MARSH_SPAN, MOUTH_SPAN, MID_END, RAVINE_END, STEPS, TIDE, TURNS, UPPER_END } from './plan';

type Between = (min: number, max: number) => number;
type Point = readonly [x: number, y: number, z: number];

/** ほかの水とつながり、岸の途切れる所。右の岸は入り江の口と用水路と沼、左の岸は湖からの川と小川 */
const opens = (s: number, side: number): boolean => (side < 0 ? [MOUTH_SPAN, INTAKE_SPAN, MARSH_SPAN] : [JOIN_SPAN, BROOK_SPAN]).some(([from, to]) => s > from && s < to);
/** 上流から下流へ、間を少しずつ変えながら進む */
function* along(from: number, to: number, stride: number, between: Between): Generator<number> {
  for (let s = from + stride * between(0.2, 0.8); s < to; s += stride * between(0.6, 1.4)) yield s;
}

/** 川の底に岩を据える */
function rockLayer({ floorOf, pointAt }: Course, between: Between) {
  const rocks: Rock[] = [];
  const put = (s: number, n: number, r: number, { sunk = 0.32, flat = 1, rooted = false } = {}) => {
    const radii = [r * between(0.9, 1.35), r * flat * between(0.72, 1.05), r * between(0.85, 1.1)] as const;
    // 斜面では、低い側が浮かないように据える。石が留まれないほど急な所（滝の面など）には置かない。
    // rooted は、山から続く岩。急な岸にも食い込んでいる
    const around = [0, 1, 2, 3, 4, 5].map((k) => floorOf(s + Math.cos(k * 1.047) * r, n + Math.sin(k * 1.047) * r));
    const [low, high] = [Math.min(...around), Math.max(...around)];
    if (!rooted && high - low > r * 2.6) return;
    const bed = rooted ? low : Math.min(floorOf(s, n), low + radii[1] * 0.35);
    const [x, z] = pointAt(s, n);
    rocks.push({ center: [x, bed + radii[1] * (1 - 2 * sunk), z], radii, yaw: between(0, Math.PI * 2) });
  };
  return { rocks, put };
}

/** 川の岩。どれも、流れが運び、残した所に置く */
export function riverRocks(between: Between): Rock[] {
  const { rocks, put } = rockLayer(MAIN, between);
  for (const [s, n, r] of BOULDERS) put(s, n, r, { sunk: 0.4 });

  // 滝の縁に残った石と、早瀬に散らばる石。魚の通る道を、必ず一か所は空ける
  for (const { at: top, drop, run, skew } of STEPS) {
    const half = halfAt(top);
    const gate = between(-0.45, 0.45) * half;
    for (const side of [-1, 1]) put(top + skew * side * half * 0.9 + 1, side * half * 0.95, between(2, 3.6));
    if (run) {
      for (const s of along(top - 2, top + run + 6, 4.6, between)) {
        const n = between(-0.85, 0.85) * halfAt(s);
        if (Math.abs(n - gate) > 4.2) put(s, n, between(0.8, 2.7), { sunk: 0.28 });
      }
    } else {
      const count = drop < 4.6 ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const n = ((i + between(0.1, 0.9)) / count - 0.5) * 1.8 * half;
        if (Math.abs(n - gate) > 4.6) put(top + skew * n - between(0.5, 2.5), n, between(1, drop < 4.6 ? 2.5 : 1.8), { sunk: 0.36 });
      }
      // 滝が落とした石。滝つぼの出口に積もる
      const room = (STEPS.find((p) => p.at > top)?.at ?? poolAround(top + drop)[1]) - top - drop;
      for (let i = 0; i < Math.min(6, room / 9); i++) put(top + drop * 0.6 + room * between(0.35, 0.95), between(-0.8, 0.8) * half, between(0.9, 2.4));
    }
  }
  // 渓流の岸に沿う石と、淵に居座る大岩
  for (const s of along(6, RAVINE_END[0] + 60, 7.5, between)) {
    const side = between(0, 1) < 0.5 ? -1 : 1;
    put(s, side * halfAt(s) * between(0.82, 1.06), between(1, 3.1));
  }
  for (const [s, n, r] of [[36, -0.35, 3.6], [118, 0.55, 5.6], [134, -0.6, 4], [148, -0.1, 3], [250, 0.5, 2.6], [296, -0.45, 3], [352, -0.5, 4.8], [368, 0.45, 3.4], [548, -0.4, 4.6], [580, 0.5, 6], [592, 0.32, 3.4], [622, -0.5, 3.6], [646, 0.4, 3]] as const) {
    put(s, n * halfAt(s), r, { sunk: 0.3 });
  }

  // 瀬に散らばる石。大きな石の間に、小さな石が集まる
  for (const { at: turn } of TURNS) {
    if (turn < RAVINE_END[0] || turn > MID_END[0] + 100) continue;
    for (let i = 0; i < 20; i++) {
      const s = turn + between(-1, 1) * between(4, 62);
      put(s, between(-0.82, 0.82) * halfAt(s), between(0.7, 2.6), { sunk: 0.3 });
    }
  }
  // 上流は岩が多い。岸の足元には、谷の斜面から落ちた石が並ぶ
  for (const s of along(RAVINE_END[0] + 60, UPPER_END[1], 6.5, between)) {
    if (between(0, 1) > upperAt(s) + 0.15) continue;
    const side = between(0, 1) < 0.5 ? -1 : 1;
    if (between(0, 1) < 0.55 && !opens(s, side)) put(s, side * halfAt(s) * between(0.78, 1.04), between(1.6, 4.6));
    else put(s, between(-0.8, 0.8) * halfAt(s), between(0.9, 3.4), { sunk: 0.34 });
  }
  // 中流と下流の、ところどころの石。えぐれる側の岸の足元には、大きな石が残る
  for (const s of along(RAVINE_END[1], MID_END[0], 34, between)) if (pondAt(s) < 0.5) put(s, between(-0.7, 0.7) * halfAt(s), between(0.9, 3.2), { sunk: 0.4 });
  for (const s of along(RAVINE_END[1] + 40, TIDE.from - 130, 58, between)) {
    if (Math.abs(bendAt(s)) < 0.4 || opens(s, bendAt(s))) continue;
    put(s, Math.sign(bendAt(s)) * halfAt(s) * between(0.62, 0.86), between(1.8, 4.8), { sunk: 0.38 });
  }
  for (const s of along(MID_END[0], TIDE.from - 90, 95, between)) put(s, between(-0.6, 0.6) * halfAt(s), between(1, 3), { sunk: 0.5 });
  return rocks;
}

/** 湖から流れ出る川の岩。湖の砂れきは沖で沈むので、本流より石は少ない */
export function outletRocks(between: Between): Rock[] {
  const { rocks, put } = rockLayer(OUTLET, between);
  const { plan, halfAt, bendAt } = OUTLET;
  for (const [s, n, r] of plan.boulders) {
    // 岸に掛かる大岩は、足元から水面の近くまで立つ岩場になる
    const rooted = Math.abs(n) > halfAt(s) * 0.7;
    put(s, n, r, rooted ? { sunk: 0.27, flat: 1.4, rooted } : { sunk: 0.4 });
  }
  for (const { at: turn } of plan.turns) {
    if (turn < DOOR || turn > JOINED) continue;
    for (let i = 0; i < 13; i++) put(turn + between(-1, 1) * between(4, 38), between(-0.82, 0.82) * halfAt(turn), between(0.6, 2.1), { sunk: 0.3 });
  }
  for (const s of along(DOOR, JOINED, 24, between)) put(s, between(-0.7, 0.7) * halfAt(s), between(0.7, 2.2), { sunk: 0.4 });
  for (const s of along(DOOR + 20, JOINED - 10, 30, between)) {
    if (Math.abs(bendAt(s)) > 0.4) put(s, Math.sign(bendAt(s)) * halfAt(s) * between(0.62, 0.86), between(1.4, 3.2), { sunk: 0.38 });
  }
  return rocks;
}

/** 川に木を沈める */
function limbLayer({ floorOf, halfAt, levelAt, pointAt }: Course, between: Between) {
  const at = (s: number, n: number, up = 0): Point => {
    const [x, z] = pointAt(s, n);
    return [x, floorOf(s, n) + up, z];
  };
  const limbs: Limb[] = [];
  const wave = (length: number, k = 0.06): Point => [between(-1, 1) * length * k, between(-0.1, 1) * length * k, between(-1, 1) * length * k];
  /** 岸から倒れ込んだ木。沖の先まで、枝を付けたまま沈んでいる */
  const fell = (s: number, n: number, long: number, way: number, thick: number) => {
    const [ds, dn] = [Math.cos(way), Math.sin(way)];
    const side = Math.sign(n);
    const root = at(s - ds * 5, side * (halfAt(s) + 2.5), 0.6);
    const [es, en] = [s + ds * long, n + dn * long];
    const tip = at(es, en, thick * 0.9 + 1.2);
    const surface = levelAt(es) - 1.2;
    const trunk = bow(root, [tip[0], Math.min(tip[1], surface), tip[2]], [thick, thick * 0.38], [0, Math.min(3, long * 0.05), 0], 9, 'trunk');
    limbs.push(trunk);
    const size = Math.hypot(tip[0] - root[0], tip[2] - root[2]);
    const [ux, uz] = [(tip[0] - root[0]) / size, (tip[2] - root[2]) / size];
    for (let i = 3; i <= 9; i++) {
      const from = trunk.points[i]!;
      const turn = (i % 2 ? 1 : -1) * between(0.5, 1.1);
      const [wx, wz] = [ux * Math.cos(turn) - uz * Math.sin(turn), ux * Math.sin(turn) + uz * Math.cos(turn)];
      const reach = long * between(0.14, 0.27);
      const end: Point = [from[0] + wx * reach, Math.min(surface, from[1] + reach * between(-0.15, 0.7)), from[2] + wz * reach];
      const branch = bow(from, end, [thick * 0.3, 0.1], wave(reach, 0.09), 5, 'branch');
      limbs.push(branch);
      const fork = branch.points[2 + (i % 2)]!;
      limbs.push(bow(fork, [fork[0] + (wx * 0.8 - wz * 0.6) * reach * 0.5, Math.min(surface, fork[1] + reach * between(-0.1, 0.4)), fork[2] + (wz * 0.8 + wx * 0.6) * reach * 0.5], [thick * 0.17, 0.06], wave(reach * 0.5, 0.1), 4, 'branch'));
    }
    // 岸にむき出しになった根
    for (let i = 0; i < 5; i++) {
      const [rs, rn] = [s - ds * 5 + between(-6, 6), side * (halfAt(s) - between(1, 4))];
      const [x, , z] = at(rs, rn);
      limbs.push(bow([root[0] + between(-1, 1), root[1] - 0.2, root[2] + between(-1, 1)], [x, Math.max(floorOf(rs, rn) + 0.1, levelAt(s) - between(2, 6)), z], [between(0.28, 0.45), 0.08], [0, between(0.3, 1), 0], 5, 'root'));
    }
  };
  /** 底に沈んだ丸太。流れの向きに、だいたい揃う */
  const lay = (s: number, n: number, long: number, thick: number, way: number, lift: number) => {
    const end = at(s + Math.cos(way) * long, n + Math.sin(way) * long, thick * 0.5 + lift);
    limbs.push(bow(at(s, n, thick * 0.35), end, [thick, thick * 0.7], [0, between(-0.2, 0.3), 0], 6, 'trunk'));
  };
  return { limbs, at, fell, lay };
}

/** 川の倒木と流木 */
export function riverLimbs(between: Between): Limb[] {
  const { limbs, at, fell, lay } = limbLayer(MAIN, between);
  for (const [s, n, long, way] of LOGS) fell(s, n, long, way, long * 0.032 + 0.25);
  for (const s of along(RAVINE_END[1] + 60, TIDE.from - 150, 120, between)) {
    if (Math.abs(bendAt(s)) < 0.35) continue;
    lay(s, Math.sign(bendAt(s)) * halfAt(s) * between(0.05, 0.6), between(9, 19), between(0.5, 1.15), between(-0.5, 0.5), between(0.2, 2.6));
  }
  // 池に流れ込んで、底に沈んだ木
  for (const [s, n, long, way] of [[3318, 58, 22, 0.5], [3420, 40, 17, -0.9], [3486, -34, 24, 0.3], [3570, 12, 20, 1.2], [3655, -58, 18, -0.4], [3690, 30, 21, 0.2]] as const) {
    lay(s, n, long, between(0.8, 1.4), way, between(0.4, 3));
  }
  // 渓流に掛かった木。両岸の岩に支えられ、半分は水に浸かる
  for (const [s, slant] of [[158, 0.3], [262, -0.4], [612, 0.25]] as const) {
    const half = halfAt(s);
    const [a, b] = [at(s - slant * half, -half - 2.5), at(s + slant * half, half + 2.5)];
    const y = levelAt(s);
    limbs.push(bow([a[0], y + 2.4, a[2]], [b[0], y + 0.6, b[2]], [1.05, 0.6], [0, -1.2, 0], 7, 'trunk'));
  }
  return limbs;
}

/** 湖から流れ出る川の倒木と流木 */
export function outletLimbs(between: Between): Limb[] {
  const { limbs, fell, lay } = limbLayer(OUTLET, between);
  const { plan, bendAt, halfAt } = OUTLET;
  for (const [s, n, long, way] of plan.logs) fell(s, n, long, way, long * 0.032 + 0.25);
  for (const s of along(DOOR + 30, JOINED - 30, 90, between)) {
    if (Math.abs(bendAt(s)) > 0.35) lay(s, Math.sign(bendAt(s)) * halfAt(s) * between(0.05, 0.5), between(7, 12), between(0.4, 0.8), between(-0.5, 0.5), between(0.2, 1.4));
  }
  return limbs;
}

/** 川の水草。流れの緩い、日の届く深さに、深さの順の帯で茂る */
function weedLayer({ shareAt, bendAt, floorOf, halfAt, levelAt, pointAt }: Course, between: Between, [from, to, stride]: readonly [number, number, number], open: (s: number, side: number) => boolean): WeedPatch[] {
  const weeds: WeedPatch[] = [];
  /** 岸から真ん中へ向かって、深さが want になる所を探す */
  const seek = (s: number, side: number, want: number): number | null => {
    for (let n = halfAt(s); n > 4; n -= 1) if (levelAt(s) - floorOf(s, side * n) > want) return side * n;
    return null;
  };
  const grow = (s: number, side: number, want: number, radius: number, kind: WeedKind) => {
    const n = seek(s, side, want);
    if (n === null) return;
    const [x, z] = pointAt(s, n);
    if (open(s, side)) return;
    weeds.push({ x, z, radius, kind });
  };
  for (const s of along(from, to, stride, between)) {
    const [, mid, low] = shareAt(s);
    const bend = bendAt(s);
    // 曲がりの内側ほど流れが緩く、草が根を下ろせる
    const side = Math.abs(bend) > 0.25 && between(0, 1) < 0.72 ? -Math.sign(bend) : between(0, 1) < 0.5 ? -1 : 1;
    // 瀬には、流れに強いセキショウモだけ
    const calm = Math.abs(bend) > 0.35;
    if (!calm) {
      if (between(0, 1) < 0.5) grow(s, side, between(3, 6), between(3, 4.6), 'ribbon');
      continue;
    }
    const pick = between(0, 1);
    if (pick < 0.42) grow(s, side, between(5, 11), between(3.6, 5.6), 'ribbon');
    else if (pick < 0.75) grow(s, side, between(6, 12), between(3.4, 5), 'pondweed');
    else if (low > 0.5) grow(s, side, between(5, 9), between(3.2, 4.4), 'hornwort');
    if (between(0, 1) < mid * 0.22 + low * 0.55) grow(s + between(-6, 6), side, between(0.6, 2.4), between(3.4, 5.4), 'reed');
  }
  return weeds;
}
export const riverWeeds = (between: Between): WeedPatch[] => [
  ...weedLayer(MAIN, between, [RAVINE_END[1] + 40, BROAD.from + 40, 21], opens), ...basinWeeds(between),
  ...weedLayer(MAIN, between, [BROAD.to + 40, TIDE.from - 90, 21], opens), ...tideWeeds(between),
];

/** 池の水草。両岸に沿って、浅い方からヨシ、葉の広い沈水植物、セキショウモと、すむ深さの順に帯になる。流れの通らない側ほど濃い */
function basinWeeds(between: Between): WeedPatch[] {
  const { outAt, floorOf, pointAt } = MAIN;
  const weeds: WeedPatch[] = [];
  for (const side of [-1, 1]) {
    const thick = side < 0 ? 0.92 : 0.72;
    for (const [stride, low, high, small, large, kind] of [
      [9.5, 0.4, 2.6, 3.8, 5.8, 'reed'], [17, 5.4, 9, 3.6, 5, 'pondweed'], [21, 7, 14, 3.6, 5.4, 'ribbon'], [30, 6, 12, 3.2, 4.4, 'hornwort'],
    ] as const) {
      for (const s of along(BROAD.from + 40, BROAD.to - 40, stride, between)) {
        const [want, radius] = [between(low, high), between(small, large)];
        if (between(0, 1) > thick || opens(s, side)) continue;
        let n = side * halfAt(s);
        while (Math.abs(n) > 20 && (outAt(s, n) > 0 || levelAt(s) - floorOf(s, n) < want)) n -= side;
        if (Math.abs(n) <= 20) continue;
        const [x, z] = pointAt(s, n);
        weeds.push({ x, z, radius, kind });
      }
    }
  }
  return weeds;
}
/** 湖から流れ出る川の水草。増水が少なく水が澄んでいるので、本流より茂る */
export const outletWeeds = (between: Between): WeedPatch[] => weedLayer(OUTLET, between, [DOOR + 12, JOINED - 12, 11], () => false);

/** 河口の水草。干潟の高い所と岸はヨシ原になる。塩気のある泥には、沈水植物は少ない */
function tideWeeds(between: Between): WeedPatch[] {
  const { floorOf, pointAt } = MAIN;
  const weeds: WeedPatch[] = [];
  for (let i = 0; i < 900 && weeds.length < 120; i++) {
    const s = between(TIDE.from + 60, LENGTH - 90);
    const n = between(-1, 1) * halfAt(s);
    const deep = levelAt(s) - floorOf(s, n);
    if (tideAt(s) < 0.3 || deep < -1 || deep > 2.7) continue;
    const [x, z] = pointAt(s, n);
    const radius = between(3.6, 6);
    if (weeds.some((w) => Math.hypot(w.x - x, w.z - z) < (w.radius + radius) * 0.72)) continue;
    // 島と岸のまわりに固まり、開けた干潟には広がらない
    const shore = halfAt(s) - Math.abs(n);
    if (shore > 16 && deep > 1.2 && between(0, 1) < 0.85) continue;
    weeds.push({ x, z, radius, kind: 'reed' });
  }
  for (const s of along(TIDE.from + 40, LENGTH - 200, 44, between)) {
    for (let n = halfAt(s) - 4; n > 0; n -= 1) {
      if (levelAt(s) - floorOf(s, n) < between(5, 8)) continue;
      const [x, z] = pointAt(s, n);
      weeds.push({ x, z, radius: between(3.4, 5), kind: 'ribbon' });
      break;
    }
  }
  return weeds;
}

// ---- 小川 ----

/** 小川の口の奥の、石の並ぶ所 */
const SILL = 263;
/** 小川の岩。瀬に石が集まり、湧き水の溜まりを大きな石が囲む */
export function brookRocks(between: Between): Rock[] {
  const { rocks, put } = rockLayer(BROOK, between);
  for (const [s, n, r] of BROOK.plan.boulders) put(s, n, r, { sunk: 0.34 });
  for (const s of along(36, 126, 3.4, between)) put(s, between(-0.9, 0.9) * BROOK.halfAt(s), between(0.35, 1), { sunk: 0.34 });
  for (const s of along(126, 300, 17, between)) put(s, (between(0, 1) < 0.5 ? -1 : 1) * BROOK.halfAt(s) * between(0.6, 0.95), between(0.5, 1.2), { sunk: 0.42 });
  // 口を入った所に、石が横一列に残る。間は狭く、大人の魚の体は通らない
  const half = BROOK.halfAt(SILL);
  const count = Math.ceil((half * 2 + 2.4) / 2.85);
  for (let i = 0; i <= count; i++) {
    const n = (i - count / 2) * 2.85;
    const s = SILL + 1.1 * Math.sin(i * 2.3);
    const [x, z] = BROOK.pointAt(s, n);
    const tall = 1.6 + 0.25 * Math.sin(i * 4.1);
    rocks.push({ center: [x, Math.max(BROOK.floorOf(s, n), BROOK.levelAt(s) - 2.4) + tall * 0.62, z], radii: [1.02, tall, 1.02], yaw: i * 1.7 });
  }
  for (const [s, side, r] of [[2, -0.6, 2.2], [1, 0.55, 2.6], [11, 0.95, 1.9], [14, -0.98, 2.3], [24, 0.92, 1.6]] as const) put(s, side * BROOK.halfAt(s), r, { sunk: 0.34 });
  return rocks;
}
/** 小川に張り出した根と、落ちた枝 */
export function brookLimbs(between: Between): Limb[] {
  const { limbs, at, lay } = limbLayer(BROOK, between);
  for (const [s, side] of [[134, -1], [160, 1], [184, 1], [203, -1], [246, 1]] as const) {
    const half = BROOK.halfAt(s);
    const [x, , z] = at(s, side * (half + 1.4));
    // えぐられた岸から、水の中へ垂れる根
    for (let i = 0; i < 6; i++) {
      const [ex, ey, ez] = at(s + between(-6, 6), side * half * between(0.55, 0.9), 0.1);
      limbs.push(bow([x + between(-2, 2), BROOK.levelAt(s) + between(0.8, 1.7), z + between(-2, 2)], [ex, ey, ez], [between(0.2, 0.34), 0.07], [0, between(0.3, 0.9), 0], 5, 'root'));
    }
  }
  for (const [s, n, long, way] of [[20, 4, 7, 2.2], [150, -1, 8, 0.4], [214, 1.5, 7, -0.3], [268, -3, 9, 0.7]] as const) lay(s, n, long, between(0.28, 0.5), way, between(0.1, 0.8));
  return limbs;
}
/** 小川の草。口はヨシ、曲がりは流れになびくセキショウモ、湧き水の溜まりには葉の細かな草 */
export function brookWeeds(between: Between): WeedPatch[] {
  const weeds: WeedPatch[] = [];
  const grow = (s: number, n: number, radius: number, kind: WeedKind) => {
    const [x, z] = BROOK.pointAt(s, n * BROOK.halfAt(s));
    weeds.push({ x, z, radius, kind });
  };
  for (const s of along(286, 326, 7, between)) for (const side of [-1, 1]) grow(s, side * between(0.55, 0.95), between(2.4, 3.6), 'reed');
  for (const s of along(128, 262, 13, between)) grow(s, between(-0.5, 0.5), between(1.4, 2.2), 'ribbon');
  for (const [s, n] of [[8, 0.5], [17, -0.6], [25, 0.3]] as const) grow(s, n, 2.2, 'hornwort');
  return weeds;
}

// ---- 用水路と排水路 ----

/** 水路の両岸の土を留める、杭と横木。人が作った所なので、間を揃えて並べる */
export function ditchLimbs(): Limb[] {
  const limbs: Limb[] = [];
  const POST = 7.5;
  /** 水路の壁の傾き（course.ts の depthOf と揃える） */
  const WALL = 2.3;
  for (const [course, from, to] of [
    // 田へ分ける水口の所では、土留めが途切れる
    [CANAL, 22, 278], [DRAIN, 26, 172],
  ] as const) {
    const { floorOf, halfAt, levelAt, pointAt } = course;
    const open = (s: number, side: number) => {
      const spot = pointAt(s, side * halfAt(s));
      return SLUICES.some((sluice) => sluiceGap(...spot, sluice) < sluice[2] + 1.2);
    };
    for (const side of [-1, 1] as const) {
      // 土の壁の傾きに沿わせて、深いほど内側に置く
      const at = (s: number, up: number, out: number): Point => {
        const [x, z] = pointAt(s, side * (halfAt(s) - Math.max(0, -up) / WALL + out));
        return [x, levelAt(s) + up, z];
      };
      for (let s = from; s < to; s += POST) {
        if (open(s, side)) continue;
        const bed = floorOf(s, side * halfAt(s) * 0.4) - levelAt(s) - 0.4;
        limbs.push({ points: [at(s, bed, -0.75), at(s, bed / 2, -0.75), at(s, 1.5 + 0.35 * Math.sin(s * 7.3), -0.75)], radii: [0.42, 0.4, 0.36], kind: 'branch' });
      }
      for (let s = from; s < to; s += POST * 2) {
        const next = Math.min(to, s + POST * 2);
        // 水口に掛かる段は、水口の深さだけ空ける
        const gap = [s, (s + next) / 2, next].some((t) => open(t, side)) || open(s + POST / 2, side) || open(s + POST * 1.5, side);
        for (let up = 0.7; up > floorOf(s, 0) - levelAt(s) + 0.6; up -= 1.12) {
          if (gap && up > -4.4) continue;
          limbs.push({ points: [at(s - 0.3, up, 0.1), at((s + next) / 2, up, 0.1), at(next + 0.3, up, 0.1)], radii: [0.54, 0.6, 0.52], kind: 'branch' });
        }
      }
    }
  }
  // 池から水を取る水門。太い柱の間に、横板を落とし込んで水を加減する。下は開いていて、くぐれる
  const gate = (course: Course, s: number, boards: readonly number[]) => {
    const half = course.halfAt(s) + 0.3;
    const level = course.levelAt(s);
    const post = (n: number, ds: number, top: number, r: number) => {
      const [x, z] = course.pointAt(s + ds, n);
      limbs.push({ points: [[x, level - 9, z], [x, level - 2, z], [x, level + top, z]], radii: [r, r, r * 0.95], kind: 'trunk' });
    };
    const beam = (up: number, over: number, r: number, ds = 0) => {
      const ends = [-1, 0, 1].map((k): Point => {
        const [x, z] = course.pointAt(s + ds, k * (half + over));
        return [x, level + up, z];
      });
      limbs.push({ points: ends, radii: [r, r, r], kind: 'trunk' });
    };
    for (const side of [-1, 1]) {
      post(side * half, -0.8, 6.4, 0.75);
      post(side * half, 0.9, 6.2, 0.62);
    }
    beam(6.2, 2, 0.7);
    beam(3.4, 1.2, 0.42);
    for (const up of boards) beam(up, 0, 0.62);
  };
  gate(CANAL, 24, [1.7, 0.6, -0.5, -1.6]);
  gate(DRAIN, 164, [1.9, 0.8]);
  return limbs;
}
