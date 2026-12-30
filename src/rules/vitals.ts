import { CONFIG } from '../config';

/**
 * プレイヤーとNPCに共通する体力・満腹度・スタミナ。
 * どれかが減っても、残りの上限は変えない。空腹や傷で動きを鈍らせると、狩れずにさらに弱る悪循環になる
 */
export interface Vitals {
  /** 体力。噛まれるか飢えると減り、0 で死ぬ */
  readonly health: number;
  /** 満腹度。時間とともに減る */
  readonly belly: number;
  readonly stamina: number;
  /** 息切れ。スタミナを使い切ってから、少し戻るまで */
  readonly exhausted: boolean;
}

const E = CONFIG.energy;
const V = CONFIG.vitals;

export const fullVitals = (): Vitals => ({ health: E.cap, belly: E.cap, stamina: E.cap, exhausted: false });

export const isDead = (v: Vitals): boolean => v.health <= 0;

const within = (value: number): number => Math.min(E.cap, Math.max(0, value));

function breathe(v: Vitals, change: number, belly = v.belly, health = v.health): Vitals {
  const stamina = within(v.stamina + change);
  return { health, belly, stamina, exhausted: stamina <= 0 || (v.exhausted && stamina < E.exhaustionRelease) };
}

/** 育つ速さと、傷の治る速さの割合（0〜1）。満腹なほど速く、腹が減るにつれてなめらかに落ちる。境目は作らない */
export const thrive = (belly: number): number => (belly / E.cap) ** V.thrivePower;

/** 時間経過。spend は毎秒のスタミナの消費で、0 なら回復する。recovery はスタミナの、healing は傷の戻る速さの倍率、hunger は腹の減る速さ */
export function tick(v: Vitals, dt: number, { spend = 0, recovery = 1, healing = 1, hunger = E.hungerPerSecond as number } = {}): Vitals {
  const belly = within(v.belly - hunger * dt);
  const mend = belly <= 0 ? -E.cap / V.starveTime : v.health >= E.cap ? 0 : V.healPerSecond * thrive(belly) * healing;
  const change = spend > 0 ? -spend : E.recoverPerSecond * recovery;
  return breathe(v, change * dt, belly, within(v.health + mend * dt));
}

/** 噛みつきなど、一度きりのスタミナの消費 */
export const spend = (v: Vitals, amount: number): Vitals => breathe(v, -amount);

export const hurt = (v: Vitals, damage: number): Vitals => ({ ...v, health: within(v.health - damage) });

/** 獲物の食べごたえ。体に対して小さな獲物では、ほとんど腹が膨れない */
export const fillOf = (selfSize: number, preySize: number): number =>
  E.mealRestore * Math.min(V.largestMeal, preySize / selfSize) ** E.mealPower;

export const feed = (v: Vitals, amount: number): Vitals => ({ ...v, belly: within(v.belly + amount) });
