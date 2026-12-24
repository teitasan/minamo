import { CONFIG } from '../config';

const A = CONFIG.angling;

/** 引き合いの最中の、糸のかかり具合 */
export interface Strain {
  /** 釣り人が引いていて、糸が張っているか */
  readonly taut: boolean;
  /** 糸と逆へ泳いでいる度合い（0〜1）。泳いでいなければ 0 */
  readonly against: number;
  readonly dash: boolean;
  /** 岩や流木に触れているか */
  readonly rubbing: boolean;
}

/** 糸が毎秒どれだけ傷むか。緩んでいる間は傷まない */
export function wearRate({ taut, against, dash, rubbing }: Strain): number {
  if (!taut) return 0;
  return Math.max(0, against) * (dash ? A.dashWear : A.swimWear) + (rubbing ? A.rubWear : 0);
}

/** 首振りの途中。side は最後に曲げた側、time はそれからの秒数 */
export interface Shake {
  readonly side: number;
  readonly time: number;
}

export const noShake: Shake = { side: 0, time: 0 };

/** A/D を切り返したら hit。速すぎる連打と、遅い切り返しは数えない */
export function shake({ side, time }: Shake, steer: number, dt: number): { next: Shake; hit: boolean } {
  const passed = time + dt;
  if (steer === 0 || steer === side) return { next: { side, time: passed }, hit: false };
  const [min, max] = A.shakeGap;
  // 速すぎる切り返しは、間隔が足りるまで待たせる
  if (side !== 0 && passed < min) return { next: { side, time: passed }, hit: false };
  return { next: { side: steer, time: 0 }, hit: side !== 0 && passed <= max };
}
