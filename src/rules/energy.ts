import { CONFIG } from '../config';

/** 活力ゲージ。max は空腹と耐久、current はスタミナ。max が 0 で死亡。 */
export interface Energy {
  readonly max: number;
  readonly current: number;
  readonly exhausted: boolean;
}

const E = CONFIG.energy;

export const fullEnergy = (): Energy => ({ max: E.cap, current: E.cap, exhausted: false });

export const isDead = (e: Energy): boolean => e.max <= 0;

function settle(max: number, current: number, exhausted: boolean): Energy {
  const m = Math.min(E.cap, Math.max(0, max));
  const c = Math.min(m, Math.max(0, current));
  // 目安を固定値にすると、最大値がそれを下回ったとき息切れが解けなくなる
  const release = Math.min(E.exhaustionRelease, m * E.exhaustionReleaseRatio);
  return { max: m, current: c, exhausted: c <= 0 || (exhausted && c < release) };
}

/** 時間経過。spend は毎秒の消費で、0 なら回復する。recovery は回復の速さの倍率、hunger は最大値が減る速さ。 */
export function tick(e: Energy, dt: number, { spend = 0, recovery = 1, hunger = E.hungerPerSecond as number } = {}): Energy {
  const change = spend > 0 ? -spend : E.recoverPerSecond * recovery;
  return settle(e.max - hunger * dt, e.current + change * dt, e.exhausted);
}

/** 噛みつきなど、一度きりの消費。 */
export const spend = (e: Energy, amount: number): Energy =>
  settle(e.max, e.current - amount, e.exhausted);

export const hurt = (e: Energy, damage: number): Energy =>
  settle(e.max - damage, e.current, e.exhausted);

/** 最大値を戻す */
export const feed = (e: Energy, amount: number): Energy =>
  settle(e.max + amount, e.current, e.exhausted);

/** 獲物を食べる。power が大きいほど、体に対して小さな獲物では戻りが少ない */
export const eat = (e: Energy, selfSize: number, preySize: number, power = 1): Energy =>
  feed(e, E.mealRestore * (preySize / selfSize) ** power);
