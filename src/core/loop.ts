/** 更新の間隔（秒） */
export const STEP = 1 / 60;
/** タブが裏に回った後などに、まとめて進めすぎないための上限 */
const MAX_FRAME = 0.1;

export interface Frame {
  /** 前の描画からの秒数 */
  readonly dt: number;
  /** 直前の更新と最新の更新の間のどこを描くか（0〜1） */
  readonly alpha: number;
}

export interface FixedLoop {
  /** 毎フレーム、時刻（ミリ秒）を渡す */
  (now: number): Frame;
  /** 止めている間に呼び、再開時に時間が飛ばないようにする */
  skip(now: number): void;
}

/** 描画の間隔にかかわらず、一定の間隔で update を呼ぶ */
export function createFixedLoop(update: (dt: number) => void): FixedLoop {
  let last: number | undefined;
  let pending = 0;
  const run = (now: number): Frame => {
    const dt = Math.min(MAX_FRAME, Math.max(0, now - (last ?? now)) / 1000);
    last = now;
    pending += dt;
    while (pending >= STEP) {
      update(STEP);
      pending -= STEP;
    }
    return { dt, alpha: pending / STEP };
  };
  return Object.assign(run, { skip: (now: number) => void (last = now) });
}
