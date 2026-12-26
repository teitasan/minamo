import { MathUtils } from 'three';
import { CONFIG } from '../../config';
import { shortestTurn } from '../../core/angles';
import { archOf, STRAIGHT, Trail, type Arch, type Supple } from '../arch';
import { shutAt, strikeAt, type StrikePose } from './strike';

const { clamp, damp, lerp } = MathUtils;
const S = CONFIG.strike;

/** その瞬間の様子 */
export interface Behaviour {
  readonly yaw: number;
  readonly pitch: number;
  /** 旋回で体を傾けている角度 */
  readonly roll: number;
  /** 進む速さ。1 = 10cm */
  readonly speed: number;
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
  /** 岸にいる間だけ、着地後の秒数と上下の速さを渡す */
  readonly shore?: { groundedTime: number; vertical: number };
}

/** 着地で頭と尾を寄せ、蹴った反動で逆にしなり、落ちる前にもう一度振り戻す */
function shoreCurl({ groundedTime, vertical }: NonNullable<Behaviour['shore']>, scale: number): number {
  const { rest, height, curl } = CONFIG.swim.flop;
  if (groundedTime > 0) {
    const t = groundedTime / rest;
    const gather = MathUtils.smoothstep(t, 0, 0.85) * (1 - MathUtils.smoothstep(t, 1, 1.65));
    // 止まっていても、横たわったまま時々小さく身を縮める
    const beat = groundedTime * 8 / Math.sqrt(scale);
    const twitch = Math.max(0, Math.sin(beat + 0.55 * Math.sin(beat * 0.6))) ** 6;
    return curl * lerp(0.09 + 0.42 * twitch, 1, gather);
  }
  const launch = Math.sqrt(2 * CONFIG.swim.gravity * height * scale);
  const flight = clamp((1 - vertical / launch) / 2, 0, 1);
  return curl * Math.cos(flight * Math.PI * 3) * (1 - flight);
}

/** 背骨のしなやかさ。体高があるので、上下にはあまり曲がらない */
const SUPPLE: Supple = [0.65, 0.2];

const LONGEST = CONFIG.bite.lungeTime;
/** 噛みつく動きがすっかり終わった後の時刻 */
const OVER = 100;

/** 泳ぎの波のほかに付ける、体とひれの表情。見た目だけで、動きや判定には影響しない */
export class BassMotion {
  /** 頭の通った道に沿う、胴と尾の曲がり */
  arch: Arch = STRAIGHT;
  /** 体の曲がり。左へ曲がるとき正 */
  bend = 0;
  /** 岸で身をくねらせるときの背骨の曲率 */
  curl = 0;
  /** 横たわるときは、当たり判定の半径と体の半幅の差だけ地面に近づける */
  settle = 0;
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
  private trails: readonly [side: Trail, rise: Trail] | null = null;
  /** 泳いでいる間は 1。岸で横たわるときと力尽きたときは、道をなぞるのをやめる */
  private supple = 1;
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
    this.bend = damp(this.bend, dead || now.shore ? 0 : clamp(rate * 0.3, -1, 1) * (1 - SUPPLE[0]), 7, dt);
    this.trace(dt, now);
    this.curl = damp(this.curl, now.shore && !dead ? shoreCurl(now.shore, now.scale) : 0, 38, dt);
    this.settle = damp(this.settle, now.shore && now.shore.groundedTime > 0 ? 0.09 : 0, 24, dt);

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

  /** 頭の通った向きを、胴と尾になぞらせる */
  private trace(dt: number, { yaw, pitch, roll, speed, scale, dead, shore }: Behaviour): void {
    this.trails ??= [new Trail(yaw), new Trail(pitch)];
    const swum = (speed * dt) / scale;
    const [side, rise] = [this.trails[0].follow(yaw, swum, dt), this.trails[1].follow(pitch, swum, dt)];
    this.supple = damp(this.supple, dead || shore ? 0 : 1, 9, dt);
    // 真上や真下を向くほど、左右の向きの違いは体の曲がりにならない
    const level = Math.cos(pitch);
    const [cos, sin] = [Math.cos(roll), Math.sin(roll)];
    // 体を傾けていても尾が通り道に残るように、体から見た左右と上下に直す
    const seen = (part: 'mid' | 'tail') => {
      const [x, y] = [(side[part] - side.head) * level, rise[part] - rise.head];
      return [x * cos + y * sin, y * cos - x * sin] as const;
    };
    const [mid, tail] = [seen('mid'), seen('tail')];
    this.arch = archOf({ head: 0, mid: mid[0], tail: tail[0] }, { head: 0, mid: mid[1], tail: tail[1] }, [SUPPLE[0] * this.supple, SUPPLE[1] * this.supple]);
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
