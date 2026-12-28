import { CONFIG } from '../../config';
import { clamp01, fbm, mix, noise, smooth, smoothMin } from '../noise';
import { MOUTH_SPAN, RIVER, type Bend, type Plan, type Turn } from './plan';

/**
 * 設計図（plan.ts）から、川の形を導く。
 * 線を引く → 段と瀬で水面を下げる → 渓流は落ち込みが、中流から下は曲がりが底を掘り、次の瀬へ積む → 流れる水の量は同じなので、浅い所ほど速い
 */

const { waterLevel } = CONFIG.world;
const { fallFlow, runFlow, stillest } = CONFIG.river;
/** 道のりに沿った表の刻み */
const DS = 0.5;
type Table = Float32Array;
/** 水の中の、岸の一番急な傾き */
const STEEPEST = 2.4;

/** 淵の一番深い所が、曲がりの真ん中より前にずれる割合。流れに押されて下流へずれる分（plan の lag）は、別に足す */
const EARLY = 0.08;
const HEAD = 1.3;
/** 池の岸で、入り江の口の前として空けておく区間 */
const MOUTH_CLEAR = [MOUTH_SPAN[0] - 30, MOUTH_SPAN[1] + 30] as const;
/**
 * 瀬から次の瀬まで（t は 0〜1）の、淵の掘れ方（0〜1）。平らな底も、せり上がる土手も作らない。
 * 瀬を下った流れが頭を急に掘り、一番深い所を過ぎると力が抜けて、運んだ砂れきを次の瀬の頂まで長くゆるく積む
 */
const scour = (t: number, peak: number): number => (t / peak) ** HEAD * ((1 - t) / (1 - peak)) ** ((HEAD * (1 - peak)) / peak);
/** 曲がりの切り替わりから次までの進み（0〜1）を、曲がる範囲の中での進みに直す。まっすぐな所では 0 か 1 */
const turning = (t: number, { bend: [from, to] = [0, 1], tight = 0.5 }: Bend): number => {
  const u = clamp01((t - from) / (to - from));
  return tight === 0.5 ? u : u ** (Math.log(0.5) / Math.log(tight));
};
/** 変わり目をつないだ、流れの向き */
function headingOf(bends: readonly Bend[], s: number): number {
  let i = 0;
  while (i < bends.length - 2 && s >= bends[i + 1]!.at) i++;
  const [a, b] = [bends[i]!, bends[i + 1]!];
  return mix(a.heading, b.heading, (1 - Math.cos(Math.PI * turning(clamp01((s - a.at) / (b.at - a.at)), b))) / 2);
}

/** 設計図から、一本の川を作る。道のり s は、その川の線に沿って上流から測る */
export function createCourse(plan: Plan) {
  const { length: LENGTH, ravineEnd: RAVINE_END, midEnd: MID_END, turns: TURNS, steps: STEPS, bulges: BULGES, isles: ISLES, boulders: BOULDERS, logs: LOGS, mid: MID, low: LOW, upper: UPPER, broad: BROAD, tide: TIDE, small: SMALL } = plan;
  /** 段の終わり。ここより上流では、段の傾きと泡を考える */
  const STEPS_END = STEPS.reduce((end, { at, run }) => Math.max(end, at + run + 60), RAVINE_END[1]);
  /** 渓流の段 */
  const FALLING = STEPS.filter((p) => p.at < RAVINE_END[1]);
  const COUNT = LENGTH / DS + 1;

  const table = (at: (s: number) => number): Table => Float32Array.from({ length: COUNT }, (_, i) => at(i * DS));
  /** 表の値を、間もなめらかに読む */
  function read(values: Table, s: number): number {
    const at = Math.min(COUNT - 1.001, Math.max(0, s / DS));
    const i = Math.floor(at);
    return values[i]! + (values[i + 1]! - values[i]!) * (at - i);
  }

  /** その場所の、渓流、中流、下流らしさ。足すと 1 */
  function shareAt(s: number): readonly [ravine: number, mid: number, low: number] {
    const [out, down] = [smooth(...RAVINE_END, s), smooth(...MID_END, s)];
    return [1 - out, out * (1 - down), down];
  }

  /** 中流のうち、上流らしさ（0〜1）。谷は狭く、岸は岩がち */
  const upperAt = (s: number): number => (UPPER ? smooth(...RAVINE_END, s) * (1 - smooth(...UPPER.end, s)) : 0);
  /** 川がふくらんだ池らしさ（0〜1）。入口からは徐々に、出口では急に変わる */
  const broadAt = (s: number): number => (BROAD ? smooth(BROAD.from - 20, BROAD.from + 225, s) ** 0.85 * smooth(BROAD.to, BROAD.to - 105, s) ** 0.7 : 0);
  /** 池の岸の、棚と深みの作りが及ぶ割合 */
  const pondAt = (s: number): number => (BROAD ? smooth(BROAD.from - 10, BROAD.from + 70, s) * smooth(BROAD.to + 6, BROAD.to - 40, s) : 0);
  /** 池を抜ける流れの筋の、線からの隔たり。入り江のない左の岸へ寄る */
  const threadAt = (s: number): number => (BROAD ? 26 * Math.sin(Math.PI * clamp01((s - BROAD.from) / (BROAD.to - BROAD.from))) + 7 * noise(s * 0.012, 2.5, 709) : 0);
  /** 池の岸が、岬になって沖へ出る長さ。入り江のある右の岸では、口の前を避ける */
  function capeAt(s: number, side: number): number {
    const { from, to, half } = BROAD!;
    const free = side > 0 ? 1 : Math.max(smooth(MOUTH_CLEAR[0], MOUTH_CLEAR[0] - 60, s), smooth(MOUTH_CLEAR[1], MOUTH_CLEAR[1] + 60, s));
    const lump = 0.5 + 0.5 * noise(s * 0.0125 + (side > 0 ? 3.3 : 0.7), side * 4.5, 717);
    return half * free * smooth(from + 40, from + 150, s) * smooth(to - 30, to - 110, s) * (0.52 * lump ** 1.6 + 0.05 * noise(s * 0.06, side * 2.5, 718));
  }
  /** 岬の先から dry だけ入った所の、水面からの高さ。草の生えた低い土地 */
  const capeTop = (dry: number): number => 2.4 * (1 - Math.exp(-dry * 0.09));
  /** 水ぎわから、陸の側への隔たり。水の中では負。岬の先からは、そこを岸として測る */
  const outAt = (s: number, n: number): number => Math.abs(n) - halfAt(s) + (pondAt(s) > 0 ? capeAt(s, Math.sign(n)) : 0);
  /** 河口らしさ（0〜1） */
  const tideAt = (s: number): number => (TIDE ? smooth(TIDE.from, TIDE.to, s) : 0);
  /** 小川と水路の、書かれた幅（which 1）と深さ（which 2） */
  function bedAt(s: number, which: 1 | 2): number {
    const { beds } = SMALL!;
    let i = 0;
    while (i < beds.length - 2 && s >= beds[i + 1]![0]) i++;
    const [a, b] = [beds[i]!, beds[i + 1]!];
    return mix(a[which], b[which], smooth(a[0], b[0], s));
  }
  /** 中流の値を、上流と混ぜる */
  const ofMid = (key: 'width' | 'riffle' | 'water', s: number): number => (UPPER ? mix(MID[key], UPPER[key], upperAt(s)) : MID[key]);

  const turnBefore = (s: number): number => {
    let i = 0;
    while (i < TURNS.length - 2 && s >= TURNS[i + 1]!.at) i++;
    return i;
  };

  // ---- 線 ----

  /** 流れの向き。変わり目の間をなめらかに振れ、岸の石や根に当たる分だけ、細かく揺れる */
  const course = (s: number): number =>
    mix(headingOf(plan.crooks, s), headingOf(TURNS, s), smooth(...plan.tamed, s)) + plan.sway * (noise(s * 0.011, 1.5, 707) + 0.5 * noise(s * 0.03, 4.5, 708));
  /** 線を置く基準の所。ここでの向きが facing になる */
  const { at: PIN, center } = plan.pin;
  const facing = plan.pin.turned ? course(PIN) : 0;
  /** 線の上の位置と向き */
  const line = (() => {
    const [xs, zs, ways] = [new Float64Array(COUNT), new Float64Array(COUNT), new Float64Array(COUNT)];
    let [x, z] = [0, 0];
    for (let i = 0; i < COUNT; i++) {
      const way = course(i * DS) - facing;
      [xs[i], zs[i], ways[i]] = [x, z, way];
      x += Math.sin(way) * DS;
      z += Math.cos(way) * DS;
    }
    const m = PIN / DS;
    const [dx, dz] = [center[0] - xs[m]!, center[1] - zs[m]!];
    return { x: xs.map((v) => v + dx), z: zs.map((v) => v + dz), way: ways };
  })();
  const LINE = { ...line, step: DS, count: COUNT } as const;

  const along = (values: Float64Array, s: number): number => {
    const at = Math.min(COUNT - 1.001, Math.max(0, s / DS));
    const i = Math.floor(at);
    return values[i]! + (values[i + 1]! - values[i]!) * (at - i);
  };
  /** 流れの向き。0 が +Z、増えるほど +X へ向く */
  const headingAt = (s: number): number => along(line.way, s);
  /** 川の線に沿った場所の、世界での位置 */
  function pointAt(s: number, n = 0): readonly [x: number, z: number] {
    const way = headingAt(s);
    return [along(line.x, s) + Math.cos(way) * n, along(line.z, s) - Math.sin(way) * n];
  }

  // ---- 曲がりと幅 ----

  /** 前の瀬から次の瀬までの、どこにいるか（0〜1）。瀬の頂は、曲がりの切り替わりより少し下流になる */
  function between(s: number): readonly [from: Turn, to: Turn, t: number] {
    const at = Math.max(TURNS[0]!.at, s - plan.lag);
    const i = turnBefore(at);
    const [a, b] = [TURNS[i]!, TURNS[i + 1]!];
    return [a, b, clamp01((at - a.at) / (b.at - a.at))];
  }
  /** 曲がりの強さ（-1〜1）。符号は、えぐれる側（左が正） */
  function bendAt(s: number): number {
    const [a, b, t] = between(s);
    // わずかに向きを変えるだけの所では、岸はえぐれず、砂州もできない
    return Math.sin(Math.PI * turning(t, b)) * (b.heading > a.heading ? -1 : 1) * smooth(0.12, 0.7, Math.abs(b.heading - a.heading)) * (1 - pondAt(s));
  }

  /** 渓流の段が、川を横切る傾き。段と段の間は、なめらかに移る */
  const skews = table((s) => {
    const next = STEPS.findIndex((p) => p.at > s);
    if (next === 0) return STEPS[0]!.skew;
    if (next < 0) return 0;
    const [a, b] = [STEPS[next - 1]!, STEPS[next]!];
    return mix(a.skew, b.skew, smooth(a.at + 4, b.at - 4, s));
  });
  /** 段の傾きと、縁の岩のでこぼこに沿って測り直した道のり */
  const slanted = (s: number, n: number): number =>
    s < STEPS_END ? s - read(skews, s) * n + 2.2 * noise(n * 0.17, s * 0.02, 704) + 0.7 * noise(n * 0.6, s * 0.03, 705) : s;

  const halves = table((s) => {
    if (SMALL) return bedAt(s, 1) * (SMALL.walled ? 1 : 1 + 0.16 * noise(s * 0.045, 7.5, 701) + 0.07 * noise(s * 0.16, 2.5, 701));
    const [r, m, l] = shareAt(s);
    const ravine = BULGES.reduce((w, [at, reach, more]) => w + more * Math.exp(-(((s - at) / reach) ** 2)), 15) + 2.4 * noise(s * 0.045, 3.5, 700);
    const isle = ISLES.reduce((w, [at, , long]) => w + (1 - pondAt(at)) * 0.42 * Math.exp(-(((s - at) / (long * 1.25)) ** 2)), 1);
    const wide = (m * ofMid('width', s) + l * LOW.width) * 0.5 * mix(1.08, 1, Math.abs(bendAt(s))) * (1 + 0.12 * noise(s * 0.008, 7.5, 701));
    const flare = plan.flares.reduce((w, [at, reach, more]) => w + more * Math.exp(-(((s - at) / reach) ** 2)), 1);
    const river = r * ravine + wide * isle * flare;
    if (!BROAD) return river;
    // 池の岸は、岬と入り江で出入りする。出口は、両岸の岩に挟まれる
    const pond = BROAD.half * (1 + 0.1 * noise(s * 0.014, 5.5, 710) + 0.05 * noise(s * 0.04, 1.5, 711));
    const inland = mix(river * (1 - (1 - BROAD.gate / (LOW.width / 2)) * Math.exp(-(((s - BROAD.to) / 34) ** 2))), pond, broadAt(s));
    // 河口は、砂州にせき止められて広がる
    return mix(inland, (TIDE?.half ?? 0) * (1 + 0.09 * noise(s * 0.011, 3.5, 721) + 0.04 * noise(s * 0.035, 6.5, 721)) * mix(1, 0.5, smooth(LENGTH - 190, LENGTH, s) ** 1.6), tideAt(s));
  });
  /** 川幅の半分 */
  const halfAt = (s: number): number => read(halves, s);

  // ---- 水面 ----

  /** 滝の水が、落ちながら前へ進む長さ。これより急だと、底の斜面より水面が下になる */
  const lengthOf = (drop: number, run: number): number => run || drop / 2.25;
  const fallen = (t: number): number => mix(clamp01(t), smooth(0, 1, t), 0.4);
  const total = STEPS.reduce((sum, p) => sum + p.drop, 0) + TURNS.filter((t) => t.at < plan.pooled).reduce((sum, t) => sum + t.drop, 0);
  const levels = table((s) => {
    let level = (plan.base ?? waterLevel) + total;
    for (const { at, drop, run } of STEPS) level -= drop * (run ? smooth(0, 1, (s - at) / run) : fallen((s - at) / lengthOf(drop, run)));
    // 瀬の頂までは淵の水が平らに溜まり、頂を越えてから、底と一緒に下る
    for (const { at, drop } of TURNS) level -= drop * smooth(-0.12, 0.85, (s - at - plan.lag) / MID.width);
    return level;
  });
  const levelAt = (s: number, n = 0): number => read(levels, slanted(s, n));
  /** 段に沿って測った道のりでの、水面の高さ */
  const levelAlong = (t: number): number => read(levels, t);
  /** slanted の逆。段に沿って測った道のりが t になる、線の上の道のり */
  function straight(t: number, n: number): number {
    let s = t;
    for (let k = 0; k < 6; k++) s += t - slanted(s, n);
    return s;
  }

  /** 滝の中にいる割合（0〜1）と、早瀬の中にいる割合 */
  const share = (falls: boolean) => table((s) => STEPS.reduce((most, { at, drop, run }) => {
    if ((run === 0) !== falls) return most;
    const end = at + lengthOf(drop, run);
    const ease = falls ? 1.5 : 7;
    return Math.max(most, smooth(at - ease, at + ease * 0.3, s) * smooth(end + ease, end - ease * 0.3, s));
  }, 0));
  const [fallShare, runShare] = [share(true), share(false)];
  const fallAt = (s: number, n: number): number => (s < STEPS_END ? read(fallShare, slanted(s, n)) : 0);

  /** 水の白さ（0〜1）。滝と早瀬で泡立ち、落ち込んだ先へしばらく残る */
  function foamAt(s: number, n: number): number {
    if (s > STEPS_END) return 0;
    const t = slanted(s, n);
    let foam = 0;
    for (const { at, drop, run } of STEPS) {
      const end = at + lengthOf(drop, run);
      if (t < at - 2 || t > end + 30) continue;
      const power = Math.min(1, 0.35 + drop / (run ? 14 : 9));
      foam = Math.max(foam, t < end ? (run ? power * 0.75 * smooth(at - 2, at + 5, t) : smooth(at - 1, at + 1, t)) : power * Math.exp((end - t) / (run ? 5 : 3 + drop * 0.6)));
    }
    return foam;
  }

  /** 跳ばないと越えられない滝の、縁と落ち口の道のり、落差 */
  const FALLS = STEPS.filter((p) => !p.run).map(({ at, drop }) => ({ from: at, to: at + lengthOf(drop, 0), drop }));

  /** 跳ばないと越えられない段に挟まれた、行き来できる範囲 */
  function poolAround(s: number): readonly [from: number, to: number] {
    let [from, to] = [0, LENGTH];
    for (const { at, drop, run } of STEPS) {
      if (run) continue;
      if (at + lengthOf(drop, run) / 2 <= s) from = at + lengthOf(drop, run);
      else return [from, at];
    }
    return [from, to];
  }

  /** 段のでこぼこをならした水面。岸の高さの基準 */
  const valley = table((s) => {
    let sum = 0;
    for (let k = -8; k <= 8; k++) sum += read(levels, s + k * 5);
    return sum / 17;
  });

  // ---- 深さ ----

  /** 渓流の、一番深い筋の深さ。滝は落ちた所を掘り、次の段へ向かって浅くなる */
  const ravineDepth = table((s) => {
    let i = FALLING.length - 1;
    while (i >= 0 && FALLING[i]!.at > s) i--;
    const [from, to] = [FALLING[i], FALLING[i + 1]?.at ?? RAVINE_END[1] + 60];
    const [LIP, RUN] = [3, 4.6];
    if (!from) return mix(10, LIP, smooth(to - 34, to, s));
    const { at, drop, run } = from;
    const end = at + lengthOf(drop, run);
    if (s < end) return run ? mix(LIP, RUN + 0.8 * Math.sin(s * 0.4), smooth(at, at + 14, s)) : mix(LIP, 2.4, (s - at) / (end - at));
    const room = to - end;
    const dug = run ? Math.min(11, 5 + room * 0.12) : Math.min(8 + drop * 1.1, 3 + room * 0.42);
    const start = run ? RUN : 2.4;
    const down = smooth(end, end + (dug - start) / (run ? 0.6 : 1.35), s);
    const up = smooth(end + room * 0.42, to, s);
    return mix(mix(start, dug, down), LIP, up ** 0.85);
  });

  /** 岩壁に挟まれた廊下などの、とくに深い所 */
  const deeper = table((s) => BULGES.reduce((d, [at, reach, , more]) => d + more * Math.exp(-(((s - at) / reach) ** 4)), 0));

  /** 一番深い筋の深さ */
  function deepest(s: number): number {
    if (SMALL) return bedAt(s, 2);
    const [r, m, l] = shareAt(s);
    const [, { pool, bend: [from, to] = [0, 1], tight = 0.5 }, t] = between(s);
    const dug = scour(t, Math.min(0.72, mix(from, to, tight) - EARLY));
    return r * (read(ravineDepth, s) + read(deeper, s)) + m * mix(ofMid('riffle', s), pool, dug) + l * mix(LOW.riffle, pool, dug);
  }

  /**
   * 川がふくらんだ池の深さ。入口では、運ばれた砂れきが扇の形に積もり、その先で急に深くなる。
   * 岸には日の届く棚があり、出口へ向かって、じょうごのように浅くなって集まる
   */
  function pondDepth(s: number, n: number, half: number): number {
    const { from, to } = BROAD!;
    const side = n < 0 ? 0 : 40;
    // 入り江の口の前は岸がないので、棚を作らず、口の底からそのまま沖へ続ける
    const open = n < 0 ? smooth(MOUTH_SPAN[0] - 14, MOUTH_SPAN[0] + 12, s) * smooth(MOUTH_SPAN[1] + 14, MOUTH_SPAN[1] - 12, s) : 0;
    const shore = Math.max(0, half - Math.abs(n) - capeAt(s, Math.sign(n))) + 6 * open;
    const edge = shore + 4 * noise(s * 0.05, n * 0.05, 712);
    const shelf = (13 + 11 * noise(s * 0.017, 8.5 + side, 713)) * (1 - open);
    const thread = Math.exp(-(((n - threadAt(s)) / 30) ** 2));
    const hole = Math.exp(-(((s - mix(from, to, 0.56)) / 88) ** 2) - ((n - 8) / 48) ** 2);
    let depth = mix(6.5 * clamp01(shore / 9) ** 0.8, 23 + 5 * thread + 13 * hole + 3 * fbm(s * 0.02, n * 0.02, 3, 714), smooth(shelf, shelf + mix(30, 19, open), edge));
    // 砂れきの扇。流れの筋に沿って、沖へ張り出す
    const front = from + 128 + 34 * thread + 16 * noise(n * 0.045, 3.5, 715) + 6 * noise(n * 0.14, 6.5, 715);
    const fan = 5.2 + 2.6 * thread + 1.4 * noise(s * 0.05, n * 0.07, 716) + 0.62 * Math.max(0, s - front);
    depth = smoothMin(depth, fan, 2.5);
    return smoothMin(depth, 8.5 + 0.17 * Math.max(0, to - s) + 0.05 * Math.abs(n), 4);
  }

  /**
   * 河口の深さ。川の筋は左岸に寄って残り、右岸の側は、潮の引く筋が細く刻む浅い干潟になる。
   * 果ての砂州へ向かって、底がゆるく上がる
   */
  function tideDepth(s: number, n: number, half: number): number {
    const shore = half - Math.abs(n);
    const thread = 46 + 16 * Math.sin((s - TIDE!.from) / 120) + 5 * noise(s * 0.02, 1.5, 722);
    const channel = 15 * Math.exp(-(((n - thread) / 27) ** 2)) * (1 - 0.4 * smooth(LENGTH - 280, LENGTH - 100, s));
    // 干潟を刻む筋。川の筋へ向かって集まる
    const rill = -34 + 26 * Math.sin(s / 58) + 9 * noise(s * 0.05, 4.5, 723);
    const creek = 3.4 * Math.exp(-(((n - rill) / 7) ** 2)) + 2.6 * Math.exp(-(((n + 84 + 14 * Math.sin(s / 41)) / 6) ** 2));
    const flat = 3.1 + 1.5 * fbm(s * 0.022, n * 0.026, 3, 724);
    return (flat + channel + creek) * clamp01(shore / 12) ** 0.7;
  }

  /** 深さ。水の中だけで使う。左右の岸の作りも、曲がりから決まる */
  function depthOf(s0: number, n: number, half: number): number {
    const [r] = shareAt(s0);
    // 瀬は、流れを斜めに横切る。渓流では、段の傾きに沿う
    const s = Math.min(LENGTH, Math.max(0, r === 1 ? slanted(s0, n) : mix(s0 + 0.5 * n * Math.max(-1, Math.min(1, (headingAt(s0) + facing) / 0.6)), slanted(s0, n), r)));
    const bend = bendAt(s) * (1 - r);
    const lopsided = smooth(0.08, 0.85, Math.abs(bend));
    /** 岸から岸まで -1〜1。正が、えぐれる側 */
    const m = (n * (bend >= 0 ? 1 : -1)) / half;
    const deep = 0.6 * lopsided;
    const lowest = deepest(s);
    let shape: number;
    // えぐれる側は切り立つ。ただし、崩れずに立っていられる傾きまで
    if (m > deep) shape = 1 - ((m - deep) / (1 - deep)) ** Math.max(1.3, Math.min(mix(mix(2.4, 3.4, r), 4, lopsided), (STEEPEST * half * (1 - deep)) / lowest));
    else {
      const u = (deep - m) / (1 + deep);
      shape = mix(1 - u ** mix(2.4, 3.4, r), (1 - u) ** 1.5 * (1 + 1.5 * u), lopsided);
    }
    let depth = lowest * shape;
    const pond = pondAt(s0);
    if (pond > 0) depth = mix(depth, pondDepth(s0, n, half), pond);
    // 掘った水路の底は平らで、両側に土留めが立つ
    if (SMALL?.walled) return Math.max(0.1, Math.min(lowest + 0.35 * noise(s0 * 0.12, n * 0.25, 702), (half - Math.abs(n)) * 2.3));
    const tide = tideAt(s0);
    if (tide > 0) depth = mix(depth, tideDepth(s0, n, half), tide);
    depth += fbm(s0 * 0.05, n * 0.06, 3, 702) * (1 - 0.8 * tide) * (SMALL ? 0.32 : 1) * (mix(1, 2.6, lopsided) + r * 0.6 + upperAt(s0) * 0.5) * shape * (1 - 0.8 * fallAt(s0, n));
    for (const [at, side, R] of BOULDERS) {
      const [ds, dn] = [s0 - at, n - side];
      if (Math.abs(ds) > R * 6 || Math.abs(dn) > R * 5) continue;
      const gap = Math.hypot(ds, dn) / R;
      depth += R * 0.42 * Math.exp(-(((gap - 1.15) / 0.55) ** 2)) * (ds > 0 ? 0.7 : 1);
      if (ds > 0) depth -= R * 0.3 * Math.exp(-((dn / (R * 0.8)) ** 2) - ((ds - R * 2.6) / (R * 1.3)) ** 2);
    }
    // 倒木の下を掘る深さは、川の大きさに見合う
    const under = 4 * Math.min(1, half / 45);
    for (const [at, side, long, way] of LOGS) {
      if (Math.abs(s0 - at) > 80) continue;
      const [es, en] = [Math.cos(way), Math.sin(way)];
      const u = Math.min(long, Math.max(long * 0.25, (s0 - at) * es + (n - side) * en));
      depth += under * Math.exp(-((Math.hypot(s0 - at - es * u, n - side - en * u) / 6) ** 2));
    }
    // 川の両端では、底が上がって行き止まりになる
    if (TIDE && s0 > LENGTH - 220) {
      // 砂州の内側の浜。水ぎわは、寄せた砂で出入りする
      const beach = LENGTH - 26 - s0 + 20 * noise(n * 0.021, 5.5, 725) + 5 * noise(n * 0.07, 2.5, 725) - 0.0016 * n * n;
      depth = Math.min(depth, beach * (beach > 0 ? 0.11 : 0.05));
    } else depth = Math.max(0.15, plan.through ? depth : depth * smooth(0, 16, s0) * (TIDE ? 1 : smooth(LENGTH, LENGTH - 40, s0)));
    // 小川の始まりは、湧き水の溜まりの岸になる
    if (SMALL) depth = Math.max(0.15, depth * smooth(-2, 9, s0));
    for (const [at, side, long, wide, high] of ISLES) if (Math.abs(s0 - at) < long * 2) depth -= high * Math.exp(-((((s0 - at) / long) ** 2 + ((n - side) / wide) ** 2) ** 1.6));
    const dry = pond > 0 ? capeAt(s0, Math.sign(n)) - (half - Math.abs(n)) : 0;
    if (dry > 0) depth = -capeTop(dry) - 0.35 * noise(s0 * 0.09, n * 0.09, 719) * Math.min(1, dry * 0.15);
    return depth;
  }

  /** 水ぎわから out だけ離れた陸の、水面からの高さ。跳んで乗り上げても、滑り落ちて水に戻れるよう、奥は必ず登りにする */
  function bankOf(s: number, n: number, out: number): number {
    if (SMALL) {
      const uneven = fbm(s * 0.05 + 9, n * 0.07, 3, 703);
      // 水路は、畦と同じ高さの縁に土手が続く。小川は、草のかぶさる低い岸
      return SMALL.walled ? Math.min(2.7, out * 2.3) + 1.05 * Math.max(0, out - 8 + uneven * 2) : 2.3 * (1 - Math.exp(-out / 1.4)) + 0.12 * out + 1.0 * Math.max(0, out - 5 + uneven * 4);
    }
    const [r, m, l] = shareAt(s);
    const bend = bendAt(s);
    const rough = fbm(s * 0.03 + 9, n * 0.05, 3, 703);
    const cliff = Math.min(60, 1.5 + out * 1.5 + rough * Math.min(7, out * 0.6));
    const cut = 9 * (1 - Math.exp(-out / 3)) + 0.9 * Math.max(0, out - 5 + rough * 4);
    const levee = 6 * (1 - Math.exp(-out / 4)) + 0.8 * Math.max(0, out - 9 + rough * 6);
    /** 土手の上。跳んでも届かない高さで、なだらかな平地になる */
    const plain = 25 + rough * 3 + out * 0.06;
    // 上流は、谷の斜面がそのまま水に落ちる
    const slope = Math.min(48, 1.2 + out * 1.05 + rough * Math.min(7, out * 0.5));
    const up = upperAt(s);
    // 池の岸は低く、草地がゆるく上がってから土手になる
    const meadow = 0.8 * (1 - Math.exp(-out / 2)) + 0.16 * out + 1.15 * Math.max(0, out - 11 - rough * 7);
    const steep = smoothMin(mix(m * mix(cut, slope, up) + l * levee, (m + l) * meadow, pondAt(s)), mix((m + l) * plain, 48, up * (1 - l)), 5);
    // 曲がりの内側は、砂州がゆるく続く
    const wide = mix(plan.bar, 13, up) + rough * 12;
    const bar = smoothMin(0.3 + out * 0.075 + 0.9 * Math.max(0, out - wide), mix(plain, 48, up), 5);
    const inner = n * bend < 0 ? smooth(0.08, 0.5, Math.abs(bend)) : 0;
    const tide = tideAt(s);
    // 河口の岸は、低いヨシ原と砂浜。奥で土手になる
    const beach = tide > 0 ? 0.5 * (1 - Math.exp(-out / 3)) + 0.05 * out + 19 * (1 - Math.exp(-Math.max(0, out - 26 - rough * 14) / 19)) : 0;
    return r * cliff + (1 - r) * mix(mix(steep / Math.max(1e-3, m + l), bar, inner), beach, tide);
  }

  /** 内側の砂州らしさ（0〜1）。水ぎわから out だけ離れた陸で使う */
  const barAt = (s: number, n: number, out: number): number =>
    n * bendAt(s) < 0 ? (1 - shareAt(s)[0]) * smooth(0.2, 0.55, Math.abs(bendAt(s))) * smooth(mix(plan.bar, 13, upperAt(s)) + 10, mix(plan.bar, 13, upperAt(s)) - 2, out) : 0;

  /** 水底と岸の高さ。beyond は、川の端より先へはみ出した長さ */
  function floorOf(s: number, n: number, beyond = 0): number {
    const half = halfAt(s);
    const out = Math.abs(n) - half;
    const level = levelAt(s, n);
    const floor = out <= 0 ? level - depthOf(s, n, half) : mix(level, read(valley, s), smooth(2, 16, out)) + bankOf(s, n, out) + (pondAt(s) > 0 ? capeTop(capeAt(s, Math.sign(n))) : 0);
    // 川の果ては砂州になる。先の形は sea.ts が決める
    if (TIDE && beyond > 0 && s > LENGTH / 2) return Math.max(floor, level + 0.4 * noise(n * 0.06, beyond * 0.06, 706) * Math.min(1, beyond * 0.1) + 1.4 + 0.075 * beyond + 1.1 * Math.max(0, beyond - 12));
    // 川の端より先は、なだらかな山になる
    return beyond > 0 ? Math.max(floor, level + smoothMin(1 + beyond * 1.6, 17 + beyond * 0.35 + 6 * noise(n * 0.05, beyond * 0.05, 706), 8)) : floor;
  }

  // ---- 流れ ----

  /** 断面の平均の深さ */
  const means = table((s) => {
    const half = halfAt(s);
    let sum = 0;
    if ((s / DS) % 4 !== 0) return 0;
    for (let k = 0; k < 24; k++) sum += Math.max(0, depthOf(s, ((k + 0.5) / 12 - 1) * half, half));
    return Math.max(0.5, sum / 24);
  });
  for (let i = 0; i < COUNT; i++) {
    const k = i - (i % 4);
    if (i !== k) means[i] = mix(means[k]!, means[Math.min(COUNT - 1, k + 4)]!, (i - k) / 4);
  }
  const meanDepthAt = (s: number): number => read(means, s);

  /** 水面の、平均の速さ。渓流の淵は、滝や早瀬のほかは緩い */
  const speeds = table((s) => {
    const [r, m, l] = shareAt(s);
    const area = 2 * halfAt(s) * read(means, s);
    const calm = r * Math.min(4.2, 420 / area) + (m * ofMid('water', s) + l * LOW.water) / area;
    const fast = Math.max(read(runShare, s) * runFlow, read(fallShare, s) * fallFlow);
    return Math.max(stillest, mix(calm, Math.max(calm, fast), Math.min(1, fast / runFlow))) * (SMALL ? smooth(0, 14, s) * (SMALL.walled ? smooth(LENGTH, LENGTH - 80, s) : 1) : smooth(4, 40, s) * smooth(LENGTH - (TIDE ? 90 : 6), LENGTH - (TIDE ? 420 : 60), s));
  });
  /** その場所の深さでの、水面の流れの速さ */
  function speedAt(s: number, n: number, depth: number): number {
    if (depth <= 0) return 0;
    const fall = fallAt(s, n);
    const pond = pondAt(s);
    // 池では、流れは片側の筋に集まり、反対側と岸の近くは静かになる
    const v = read(speeds, slanted(s, n)) * (pond > 0 ? mix(1, 0.12 + 2 * Math.exp(-(((n - threadAt(s)) / 36) ** 2)), broadAt(s)) : 1);
    return v * Math.min(1.5, (depth / meanDepthAt(s)) ** 0.67) * mix(1, 1 / Math.min(1.5, (depth / meanDepthAt(s)) ** 0.67), fall);
  }

  /** 線に一番近い所の、道のりと隔たりと、川の端より先へはみ出した長さ。from から to までの、線の点の番号の中で探す */
  function near(x: number, z: number, from = 0, to = COUNT - 1): readonly [s: number, n: number, beyond: number] {
    const closest = (first: number, last: number, stride: number): number => {
      let [best, gap] = [first, Infinity];
      for (let i = first; i <= last; i += stride) {
        const d = (LINE.x[i]! - x) ** 2 + (LINE.z[i]! - z) ** 2;
        if (d < gap) [best, gap] = [i, d];
      }
      return best;
    };
    const at = closest(from, to, 8);
    const spot = closest(Math.max(0, at - 8), Math.min(COUNT - 1, at + 8), 1);
    const way = LINE.way[spot]!;
    const [dx, dz] = [x - LINE.x[spot]!, z - LINE.z[spot]!];
    const s = spot * DS + dx * Math.sin(way) + dz * Math.cos(way);
    return [Math.min(LENGTH, Math.max(0, s)), dx * Math.cos(way) - dz * Math.sin(way), Math.max(0, -s, s - LENGTH)];
  }

  return {
    plan, LINE, FALLS, near, shareAt, upperAt, pondAt, tideAt, outAt, headingAt, pointAt, bendAt, slanted, straight, halfAt, levelAt, levelAlong,
    fallAt, foamAt, poolAround, barAt, floorOf, meanDepthAt, speedAt,
  };
}
export type Course = ReturnType<typeof createCourse>;

/** 本流。ただ「川」と言えば、これを指す */
export const MAIN = createCourse(RIVER);
export const {
  LINE, FALLS, shareAt, upperAt, pondAt, tideAt, outAt, headingAt, pointAt, bendAt, slanted, straight, halfAt, levelAt, levelAlong,
  fallAt, foamAt, poolAround, barAt, floorOf, speedAt,
} = MAIN;
