import { MathUtils } from 'three';
import { CONFIG } from '../../config';
import { shortestTurn } from '../../core/angles';
import { shutAt, strikeAt, type StrikePose } from './strike';

const { clamp, damp, lerp } = MathUtils;
const S = CONFIG.strike;

/** その瞬間の様子 */
export interface Behaviour {
  readonly yaw: number;
  /** 泳ぎの強さ。0（漂う）〜1（全力） */
  readonly effort: number;
  /** 体長 / 10cm。大きいほどゆっくり尾を振る */
  readonly scale: number;
  /** これまでに噛みついた回数。増えたら、噛みつく動きを始める */
  readonly strikes: number;
  /** まだ獲物に届いておらず、口を開けている */
  readonly striking: boolean;
  /** 噛みつくために飛び出している。息切れ中は、その場で口だけを開ける */
  readonly lunging: boolean;
  readonly braking: boolean;
  readonly dead: boolean;
}

const LONGEST = CONFIG.bite.lungeTime;
/** 噛みつく動きがすっかり終わった後の時刻 */
const OVER = 100;

/** 泳ぎの波のほかに付ける、体とひれの表情。見た目だけで、動きや判定には影響しない */
export class BassMotion {
  /** 体の曲がり。左へ曲がるとき正 */
  bend = 0;
  /** 口の開き（0〜1） */
  mouth = 0;
  /** のどの底の下がり（0〜1） */
  throat = 0;
  /** ひれの張り。0 で畳み、1 で立てる */
  spread = 0.6;
  /** 胸びれを漕ぐ位相 */
  beat = 0;
  /** えらの開き（0〜1） */
  gill = 0;
  /** 噛みつくときの尾の蹴り。泳ぎの波に足す位相と、強さ（0〜1） */
  stroke = 0;
  kick = 0;
  /** 口へ吸い込む水と、えらから出る水の勢い（0〜1） */
  intake = 0;
  outflow = 0;
  private breath = 0;
  private yaw: number | null = null;
  private strikes: number | null = null;
  private time = OVER;
  private power = 1;
  /** 口を閉じ始める時刻。まだ獲物に届いていなければ null */
  private shut: number | null = 0;

  update(dt: number, now: Behaviour): void {
    if (dt <= 0) return;
    const { yaw, effort, braking, dead } = now;
    const rate = this.yaw === null ? 0 : shortestTurn(this.yaw, yaw) / dt;
    this.yaw = yaw;
    this.bend = damp(this.bend, dead ? 0 : clamp(rate * 0.3, -1, 1), 7, dt);

    const strike = this.follow(dt, now);
    this.kick = damp(this.kick, strike.kick * this.power, 40, dt);
    this.stroke += dt * S.beat * this.kick * now.scale ** -0.4;

    // ふだんは口で水を吸い、少し遅れてえらから出す。激しく泳ぐほど速い
    this.breath += dt * (3.2 + effort * 5);
    const inhale = 0.5 + 0.5 * Math.sin(this.breath);
    const exhale = 0.5 + 0.5 * Math.sin(this.breath - 1.7);
    // 吸い込む間はえらを閉じ切る。開いていると、後ろからも水が入って吸う力が逃げる
    const sealed = Math.max(strike.mouth, strike.throat) * (1 - strike.gill);
    const mouth = dead ? 0.42 : lerp(0.03 + 0.1 * inhale, 1, strike.mouth);
    const gill = dead ? 0.06 : lerp((0.03 + 0.2 * exhale) * (1 - sealed), 1, strike.gill);
    const before = this.mouth + this.throat;
    this.mouth = damp(this.mouth, mouth, strike.mouth > 0 || this.mouth > 0.2 ? 60 : 9, dt);
    this.throat = damp(this.throat, strike.throat, 50, dt);
    this.gill = damp(this.gill, gill, strike.gill > 0 || strike.mouth > 0 ? 45 : 9, dt);
    // 口とのどが広がる勢いで水が入る
    this.intake = strike.mouth > 0 ? clamp((this.mouth + this.throat - before) / dt / 14, 0, 1) : 0;
    this.outflow = strike.gill;

    // 急ぐときは畳み、止まるときは立てる。噛みつくときは、畳んで飛び出してから張って止まる
    const turning = Math.min(1, Math.abs(rate) * 0.22);
    const relaxed = braking ? 1 : clamp(0.68 - effort * 0.66 + turning * 0.5, 0, 1);
    const spread = dead ? 0.15 : Math.max(relaxed * (1 - strike.kick), strike.brake);
    this.spread = damp(this.spread, spread, strike.kick + strike.brake > 0 ? 22 : 8, dt);
    this.beat += dt * (dead ? 0 : braking ? 9 : 5.2);
  }

  /** 噛みつく動きを進める */
  private follow(dt: number, { strikes, striking, lunging, dead }: Behaviour): StrikePose {
    if (strikes !== this.strikes) {
      // 初めて見たときの回数は、済んだ分として扱う
      if (this.strikes !== null) {
        this.time = 0;
        this.shut = null;
        this.power = lunging ? 1 : S.weakKick;
      }
      this.strikes = strikes;
    }
    this.time += dt;
    if (!striking && this.shut === null) this.shut = shutAt(this.time);
    if (dead) this.time = OVER;
    return strikeAt(this.time, this.shut ?? shutAt(LONGEST));
  }
}
