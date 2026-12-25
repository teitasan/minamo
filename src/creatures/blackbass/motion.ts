import { MathUtils } from 'three';
import { shortestTurn } from '../../core/angles';

const { clamp, damp } = MathUtils;

/** その瞬間の様子 */
export interface Behaviour {
  readonly yaw: number;
  /** 泳ぎの強さ。0（漂う）〜1（全力） */
  readonly effort: number;
  /** 噛みつこうと飛び出している */
  readonly striking: boolean;
  readonly braking: boolean;
  readonly dead: boolean;
}

/** 泳ぎの波のほかに付ける、体とひれの表情。見た目だけで、動きや判定には影響しない */
export class BassMotion {
  /** 体の曲がり。左へ曲がるとき正 */
  bend = 0;
  /** 口の開き（0〜1） */
  mouth = 0;
  /** ひれの張り。0 で畳み、1 で立てる */
  spread = 0.6;
  /** 胸びれを漕ぐ位相 */
  beat = 0;
  /** えらの開き（0〜1） */
  gill = 0;
  private breath = 0;
  private yaw: number | null = null;

  update(dt: number, { yaw, effort, striking, braking, dead }: Behaviour): void {
    if (dt <= 0) return;
    const rate = this.yaw === null ? 0 : shortestTurn(this.yaw, yaw) / dt;
    this.yaw = yaw;
    this.bend = damp(this.bend, dead ? 0 : clamp(rate * 0.3, -1, 1), 7, dt);

    // 口で水を吸い、少し遅れてえらから出す。激しく泳ぐほど速い
    this.breath += dt * (3.2 + effort * 5);
    const inhale = 0.5 + 0.5 * Math.sin(this.breath);
    const exhale = 0.5 + 0.5 * Math.sin(this.breath - 1.7);
    const mouth = dead ? 0.42 : striking ? 1 : 0.03 + 0.1 * inhale;
    // 開くのも閉じるのも一瞬
    this.mouth = damp(this.mouth, mouth, striking ? 32 : this.mouth > 0.2 ? 24 : 9, dt);
    this.gill = damp(this.gill, dead ? 0.15 : 0.08 + 0.5 * exhale, 9, dt);

    // 急ぐときは畳み、止まるときと襲うときは立てる
    const turning = Math.min(1, Math.abs(rate) * 0.22);
    const spread = dead ? 0.15 : striking || braking ? 1 : clamp(0.68 - effort * 0.66 + turning * 0.5, 0, 1);
    this.spread = damp(this.spread, spread, 8, dt);
    this.beat += dt * (dead ? 0 : braking ? 9 : 5.2);
  }
}
