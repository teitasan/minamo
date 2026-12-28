import { createCourse, MAIN } from './course';
import type { Plan } from './plan';

/**
 * 湖から流れ出る川。湖の南西の浅い口から下り、上流の終わりの左の岸へ合流する。
 * 作り方の規則は本流と同じで、幅と水の量だけが小さい。位置は、この川の線に沿って湖から測った道のり s と、線からの隔たり n で表す。
 * 湖を出たばかりの川らしく、小さな曲がりが不ぞろいに続く（釧路川の源流にならう）。途中で一度、尾根の岩に当たって急に折れる。
 * 線は、本流に押されて下流へ向きを変え、本流の中でそろって終わる。最後の淵は、二つの流れがぶつかって掘る、合流点の深みになる
 */
const LENGTH = 700;
/** 線の終わりを合わせる、本流の道のりと、線からの隔たり */
const MEET = { s: 1790, n: 16 } as const;

const PLAN: Plan = {
  length: LENGTH, pin: { at: LENGTH, center: MAIN.pointAt(MEET.s, MEET.n), turned: false }, pooled: Infinity, base: MAIN.levelAt(MEET.s),
  // 渓流と下流の性格は持たない
  ravineEnd: [-2, -1], midEnd: [1e6, 2e6], crooks: [{ at: 0, heading: 0 }, { at: 1, heading: 0 }], tamed: [-2, -1], sway: 0.05,
  mid: { width: 46, riffle: 4.6, water: 620 }, low: { width: 46, riffle: 4.6, water: 620 },
  lag: 14, bar: 18, through: true,
  // 湖の水が集まる口と、本流へ開く合流点
  flares: [[0, 34, 0.5], [LENGTH - 81, 34, 0.2]],
  turns: [
    { at: 24, heading: -0.42, drop: 1.4, pool: 0 },
    { at: 158, heading: -1.12, drop: 1.4, pool: 11, bend: [0.3, 1], tight: 0.6 },
    { at: 292, heading: -0.1, drop: 1.2, pool: 13, bend: [0.05, 0.8], tight: 0.42 },
    { at: 486, heading: -0.98, drop: 1.6, pool: 14, bend: [0.4, 0.88] },
    { at: LENGTH + 5, heading: MAIN.headingAt(MEET.s), drop: 0, pool: 18, bend: [0.22, 1] },
  ],
  steps: [], bulges: [], isles: [],
  boulders: [
    [112, 7, 3], [214, -9, 2.6], [232, 6, 2.4],
    // 折れる所の外側に、尾根から出た岩が並ぶ。流れはこれを崩せず、向きを変える
    [392, 20, 5.5], [404, 22, 8], [417, 23.5, 9.5], [430, 21.5, 7.5], [443, 20, 5], [420, 9, 2.6],
    [520, -9, 3.4], [545, 6, 2.8], [562, -7, 2.4],
  ],
  logs: [[238, -23, 26, 0.8]],
};
export const OUTLET = createCourse(PLAN);

/** 湖の水ぎわ。ここから先が、流れ出る川になる */
export const DOOR = 36;
/** 川の線が、本流の岸を横切る所。ここから先は本流とみなす */
export const JOINED = 612;
/** 合流点で、本流の左の岸が途切れる区間（本流の道のり） */
export const JOIN_SPAN = [1672, 1782] as const;

/** 川の線を囲む箱。遠い所を、すばやく除く */
const REACH = 170;
const { x: xs, z: zs } = OUTLET.LINE;
const BOX = { minX: Math.min(...xs) - REACH, maxX: Math.max(...xs) + REACH, minZ: Math.min(...zs) - REACH, maxZ: Math.max(...zs) + REACH } as const;
/** 流れ出る川に沿った位置。遠ければ null */
export const nearOutlet = (x: number, z: number): ReturnType<typeof OUTLET.near> | null =>
  x < BOX.minX || x > BOX.maxX || z < BOX.minZ || z > BOX.maxZ ? null : OUTLET.near(x, z);
