import { CONFIG } from '../config';

const T = CONFIG.ecosystem.turn;

/** 魚の向きの変え方。speed は進む速さ、hold は向きを変えずに留まるか */
export interface Course {
  readonly speed: number;
  readonly hold: boolean;
}

/** 行きたい向きまでの角度と速さから、曲がりながら進む速さを決める */
export function courseOf(turn: number, speed: number, cruise: number): Course {
  const off = Math.abs(turn);
  if (off <= T.lead) return { speed, hold: false };
  // わずかに下がりたいだけなら、振り向かずに漂う
  if (speed < T.still * cruise) return { speed: Math.min(speed, T.drift), hold: true };
  const share = Math.min(1, (off - T.lead) / T.lead);
  return { speed: Math.max(speed, T.pace * cruise * share), hold: false };
}

/** 毎秒どれだけ向きを変えられるか（ラジアン）。体が長いほど、遅いほど、ゆっくり回る。速くても、体を曲げる速さより速くは回れない */
export const turnRate = (speed: number, cruise: number, scale: number): number =>
  Math.min(Math.max(speed, T.still * cruise) / (T.radius * scale), T.quick * scale ** -0.4);

/** 頭を振る勢い（毎秒ラジアン）。いきなり回り始めず、向き終わる前に緩む。turn は残りの角度、most は turnRate */
export function spinOf(spin: number, turn: number, most: number, scale: number, dt: number): number {
  const wanted = Math.max(-most, Math.min(most, turn * T.ease * scale ** -0.4));
  return wanted + (spin - wanted) * Math.exp(-T.heave * scale ** -0.4 * dt);
}

/** 上り下りするときに、体を傾けたい角度。level は水平に、rise は上へ進みたい速さ、most は傾きの限り */
export const tiltOf = (rise: number, level: number, most: number): number => Math.max(-most, Math.min(most, Math.atan2(rise, level)));

/** 傾きを変える勢い（毎秒ラジアン）。頭はすばやく上下へ向け、水平へはゆっくり戻す */
export const tipOf = (tip: number, tilt: number, wanted: number, most: number, scale: number, dt: number): number =>
  spinOf(tip, (wanted - tilt) * (Math.abs(wanted) < Math.abs(tilt) && wanted * tilt >= 0 ? T.settle : 1), most, scale, dt);

/** 遅くなるときに、毎秒どれだけ速さを落とすか。excess は余っている速さ。初めに大きく落ち、だんだん緩んで、止まる瞬間が見えない。体が大きいほど長く滑る */
export const ebbOf = (excess: number, scale: number): number => T.ebb * scale ** -0.25 * excess;

/** 行き先で止まるために、残りの距離 gap で出してよい速さ */
export const arrivalOf = (gap: number, scale: number, firm: boolean): number => ebbOf(gap, scale) * (firm ? T.firm : 1) * 0.4;

/** 水底へ下りるときの、頭を下げる角度の限り。above は、腹が着くまでの高さ。低くなるほど浅くして、鼻先からではなく腹から着く */
export const glideOf = (above: number, scale: number): number =>
  Math.min(T.climb[1]!, Math.asin(Math.min(1, (T.flare * Math.max(0, above)) / scale + T.touch)));

/** 体の横へ滑る勢いのうち、dt 秒後に残る割合。水は体の横を強く押すので、速いほど早く、進む向きが体の向きへ寄る */
export const slipLeft = (speed: number, scale: number, dt: number): number =>
  Math.exp(-(T.grip[0]! + (T.grip[1]! * speed) / scale) * dt);
