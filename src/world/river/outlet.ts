import { createCourse } from './course';
import type { Plan } from './plan';

/**
 * 湖から流れ出る川。湖の南東の浅い口から下り、中流の右の岸へ合流する。
 * 作り方の規則は本流と同じで、幅と水の量だけが小さい。位置は、この川の線に沿って湖から測った道のり s と、線からの隔たり n で表す。
 * 短いので、同じ曲がりは繰り返さない。湖からまっすぐ出て、ゆるく西へ回り、尾根の岩に当たって急に折れ、そのまま本流までまっすぐ走る。
 * 線は、本流に押されて下流へ向きを変え、本流の中でそろって終わる。最後の淵は、二つの流れがぶつかって掘る、合流点の深みになる
 */
const LENGTH = 555;

const PLAN: Plan = {
  length: LENGTH, pin: { at: 0, center: [148.7, -593], turned: false }, pooled: Infinity,
  // 渓流と下流の性格は持たない
  ravineEnd: [-2, -1], midEnd: [1e6, 2e6], tamed: [-2, -1],
  mid: { width: 46, riffle: 4.6, water: 620 }, low: { width: 46, riffle: 4.6, water: 620 },
  lag: 14, bar: 18, through: true,
  // 湖の水が集まる口と、本流へ開く合流点
  flares: [[0, 34, 0.5], [474, 34, 0.2]],
  turns: [
    { at: 24, heading: 0.45, drop: 1.4, pool: 0 },
    { at: 185, heading: -0.94, drop: 1.6, pool: 11, bend: [0.25, 1] },
    { at: 390, heading: 0.46, drop: 1.6, pool: 14, bend: [0.18, 0.58] },
    { at: LENGTH + 5, heading: -0.44, drop: 0, pool: 18, bend: [0.2, 1] },
  ],
  steps: [], bulges: [], isles: [],
  boulders: [
    [192, 6, 3], [208, -9, 2.4],
    // 折れる所の外側に、尾根から出た岩が並ぶ。流れはこれを崩せず、向きを変える
    [234, -21, 6], [246, -22.5, 8.5], [259, -24, 9.5], [272, -21.5, 7.5], [285, -20, 5], [262, -9, 2.6],
    [335, 9, 3.4], [398, -6, 2.8], [412, 7, 2.4],
  ],
  logs: [[128, 23, 26, -0.8]],
};
export const OUTLET = createCourse(PLAN);

/** 湖の水ぎわ。ここから先が、流れ出る川になる */
export const DOOR = 36;
/** 川の線が、本流の岸を横切る所。ここから先は本流とみなす */
export const JOINED = 468;
/** 合流点で、本流の右の岸が途切れる区間（本流の道のり） */
export const JOIN_SPAN = [1458, 1566] as const;

/** 川の線を囲む箱。遠い所を、すばやく除く */
const REACH = 170;
const { x: xs, z: zs } = OUTLET.LINE;
const BOX = { minX: Math.min(...xs) - REACH, maxX: Math.max(...xs) + REACH, minZ: Math.min(...zs) - REACH, maxZ: Math.max(...zs) + REACH } as const;
/** 流れ出る川に沿った位置。遠ければ null */
export const nearOutlet = (x: number, z: number): ReturnType<typeof OUTLET.near> | null =>
  x < BOX.minX || x > BOX.maxX || z < BOX.minZ || z > BOX.maxZ ? null : OUTLET.near(x, z);
