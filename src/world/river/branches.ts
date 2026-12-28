import { createCourse, MAIN, type Course } from './course';
import { nearOutlet, OUTLET } from './outlet';
import type { Bend, Plan, Turn } from './plan';

/**
 * 本流のほかの流れ。湖から出る川（outlet.ts）、湧き水の小川、用水路、排水路。
 * 作り方の規則は本流と同じで、細い流れは、幅と深さを設計図にじかに書く（plan.ts の Small）。
 * 位置は、それぞれの線に沿って上流から測った道のり s と、線からの隔たり n で表す
 */
type Near = ReturnType<Course['near']>;
export interface Branch {
  readonly course: Course;
  /** 線に沿った位置。遠ければ null */
  near(x: number, z: number): Near | null;
  /** 岸から作る陸の幅と、線からこの距離までの区画に形を及ぼす */
  readonly land: number;
  readonly far: number;
}

/** 線を囲む箱で、遠い所をすばやく除く */
function branch(course: Course, land: number, far: number): Branch {
  const { x: xs, z: zs } = course.LINE;
  const reach = far + 20;
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs) - reach, Math.max(...xs) + reach, Math.min(...zs) - reach, Math.max(...zs) + reach];
  return { course, land, far, near: (x, z) => (x < minX || x > maxX || z < minZ || z > maxZ ? null : course.near(x, z)) };
}

type SmallPlan = Pick<Plan, 'length' | 'pin' | 'base' | 'turns' | 'small' | 'boulders' | 'sway'> & { readonly water: number; readonly lag: number };
/** 細い流れの設計図。渓流や下流の性格は持たない */
const slight = ({ water, ...plan }: SmallPlan): Plan => ({
  ...plan, pooled: Infinity, ravineEnd: [-2, -1], midEnd: [1e6, 2e6], crooks: [{ at: 0, heading: 0 }, { at: 1, heading: 0 }], tamed: [-2, -1],
  mid: { width: 14, riffle: 2, water }, low: { width: 14, riffle: 2, water }, bar: 3, through: true, flares: [], steps: [], bulges: [], isles: [], logs: [],
});
const turn = (at: number, heading: number, drop: number, bend?: Bend['bend'], tight?: number): Turn => ({ at, heading, drop, pool: 0, ...(bend && { bend }), ...(tight && { tight }) });

/**
 * 小川。湧き水の溜まりから、石の瀬、草のかぶさる曲がり、ヨシの浅い口を経て、池の左岸へ注ぐ。
 * 口は指の深さほどしかなく、大人の魚は入りにくい。小さな魚の逃げ場になる
 */
const BROOK_LENGTH = 330;
export const BROOK = createCourse(slight({
  length: BROOK_LENGTH, pin: { at: BROOK_LENGTH, center: MAIN.pointAt(3514, 74), turned: false }, base: MAIN.levelAt(3514), sway: 0.16, water: 62, lag: 4,
  turns: [
    turn(0, -2.05, 0), turn(38, -2.5, 0.9), turn(74, -1.75, 1.1, [0.1, 0.8]), turn(106, -2.35, 0.9, [0.2, 1]),
    turn(152, -3.05, 0.5, [0.1, 0.9], 0.6), turn(206, -1.5, 0.4, [0.05, 0.85], 0.42), turn(238, -1.95, 0.4), turn(292, -1.2, 0.3, [0.35, 1]), turn(336, -1.45, 0),
  ],
  small: {
    walled: false,
    // 湧き水の溜まり、石の瀬、草のかぶさる曲がり、ヨシの口
    beds: [[0, 4.5, 2.8], [8, 10, 3.8], [17, 11.5, 4.3], [34, 5.4, 2], [62, 6.4, 1.7], [84, 4.8, 1.9], [112, 6, 1.8], [138, 5.6, 3.5], [172, 6.6, 3.1], [196, 5.2, 4], [226, 6.4, 2.6], [252, 5.6, 3], [280, 8, 1.7], [306, 12, 1.4], [330, 17, 2.4]],
  },
  boulders: [[42, 3, 1.5], [55, -3.4, 1.7], [66, 1.2, 1.2], [78, -3, 1.6], [94, 3.2, 1.8], [104, -1.6, 1.1], [118, 3.8, 1.5]],
}));

/** 用水路。池の右岸の水門から水を取り、田んぼの間を抜ける */
export const CANAL = createCourse(slight({
  length: 280, pin: { at: 0, center: MAIN.pointAt(3637, -78), turned: false }, base: 29.6, sway: 0.03, water: 190, lag: 4,
  turns: [turn(0, -1.5, 0), turn(52, -1.42, 0.1), turn(108, -0.62, 0.15, [0, 0.6]), turn(152, -1.6, 0.15, [0.35, 1]), turn(220, -1.5, 0), turn(286, -1.62, 0)],
  small: { walled: true, beds: [[0, 9, 7], [34, 6.4, 8], [70, 6, 8.2], [160, 5.8, 8], [280, 5.4, 7]] },
  boulders: [],
}));

/** 排水路。田んぼを出た水を、沼へ落とす */
export const DRAIN = createCourse(slight({
  length: 196, pin: { at: 0, center: [-101, 352], turned: false }, base: MAIN.levelAt(4050), sway: 0.05, water: 150, lag: 4,
  turns: [turn(0, 0.02, 0), turn(56, 0.1, 0.2), turn(112, 0.82, 0.2, [0.15, 0.8]), turn(168, 0.36, 0.2, [0.2, 1]), turn(212, 0.6, 0)],
  small: { walled: true, beds: [[0, 6, 2.6], [24, 6, 5.4], [48, 6.2, 6.4], [130, 6.8, 6.6], [172, 8, 5.6], [196, 13, 4.6]] },
  boulders: [],
}));

export const BRANCHES: readonly Branch[] = [
  { course: OUTLET, near: nearOutlet, land: 50, far: 150 },
  branch(BROOK, 46, 80), branch(CANAL, 42, 74), branch(DRAIN, 42, 74),
];

/** 岸から離れた長さ。水の中では負 */
export const beside = ({ halfAt }: Course, [s, n, past]: Near): number => {
  const out = Math.abs(n) - halfAt(s);
  return past > 0 ? Math.hypot(Math.max(0, out), past) : out;
};
