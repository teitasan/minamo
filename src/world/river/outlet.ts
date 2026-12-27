import { createCourse, MAIN } from './course';
import type { Plan } from './plan';

/**
 * 湖から流れ出る川。湖の南東の浅い口から、曲がりながら下り、中流の右の岸へ合流する。
 * 作り方の規則は本流と同じで、幅と水の量だけが小さい。位置は、この川の線に沿って湖から測った道のり s と、線からの隔たり n で表す
 */
const LENGTH = 480;
/** 合流する所。本流の道のりと、線の終わりを置く、本流の真ん中からの隔たり */
const JOIN = { s: 1500, n: -34 } as const;

const PLAN: Plan = {
  length: LENGTH, pin: { at: LENGTH, center: MAIN.pointAt(JOIN.s, JOIN.n), turned: false }, pooled: Infinity,
  // 渓流と下流の性格は持たない
  ravineEnd: [-2, -1], midEnd: [1e6, 2e6], tamed: [-2, -1],
  mid: { width: 46, riffle: 4.4, water: 620 }, low: { width: 46, riffle: 4.4, water: 620 },
  lag: 14, bar: 18, through: true,
  // 湖の水が集まる口と、本流へ開く合流点
  flares: [[0, 34, 0.5], [LENGTH, 42, 0.45]],
  turns: [
    { at: 24, heading: 0.45, drop: 0, pool: 0 },
    { at: 150, heading: -0.85, drop: 1.5, pool: 12 },
    { at: 290, heading: 1, drop: 1.6, pool: 14 },
    { at: 405, heading: -0.2, drop: 1.5, pool: 13 },
    { at: 540, heading: 0.8, drop: 0, pool: 11 },
  ],
  steps: [], bulges: [], isles: [],
  boulders: [[156, 5, 3.2], [170, -8, 2.6], [212, -13, 4.4], [298, -5, 3.4], [310, 8, 2.4], [352, 12, 4], [418, 4, 2.8]],
  logs: [[226, -23, 27, 0.85], [338, 23, 24, -0.75]],
};
export const OUTLET = createCourse(PLAN);

/** 湖の水ぎわ。ここから先が、流れ出る川になる */
export const DOOR = 36;
/** 合流点で、本流の右の岸が途切れる区間（本流の道のり） */
export const JOIN_SPAN = [JOIN.s - 48, JOIN.s + 44] as const;
/** 川の線が、本流の岸を横切る所 */
export const JOINED = LENGTH - 22;

/** 川の線を囲む箱。遠い所を、すばやく除く */
const REACH = 170;
const { x: xs, z: zs } = OUTLET.LINE;
const BOX = { minX: Math.min(...xs) - REACH, maxX: Math.max(...xs) + REACH, minZ: Math.min(...zs) - REACH, maxZ: Math.max(...zs) + REACH } as const;
/** 流れ出る川に沿った位置。遠ければ null */
export const nearOutlet = (x: number, z: number): ReturnType<typeof OUTLET.near> | null =>
  x < BOX.minX || x > BOX.maxX || z < BOX.minZ || z > BOX.maxZ ? null : OUTLET.near(x, z);
