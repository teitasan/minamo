import { CONFIG } from '../config';

const { habits: H, lift } = CONFIG.day;

/** ある時刻の空。どれも時刻（0〜1。0 が真夜中、0.5 が正午）だけで決まる */
export interface Sky {
  /** 太陽の高さ（-1〜1）。0 が地平線 */
  readonly altitude: number;
  /** 明るさ。昼が 1、夜が 0 */
  readonly light: number;
  /** 薄暗さ。朝夕に 1 へ近づき、昼と夜は 0 */
  readonly twilight: number;
}

const smooth = (x: number, low: number, high: number) => {
  const t = Math.min(1, Math.max(0, (x - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

export function skyAt(time: number): Sky {
  // lift の分だけ、昼を夜より長くする
  const altitude = (Math.sin((time - 0.25) * Math.PI * 2) + lift) / (1 + lift);
  const light = smooth(altitude, -0.38, 0.48);
  return { altitude, light, twilight: 4 * light * (1 - light) };
}

export const DAYTIME: Sky = { altitude: 1, light: 1, twilight: 0 };

/** 一日のうちの時間帯。twilight は朝夕の薄暗い時間 */
export type Hours = 'day' | 'twilight' | 'night';
export function isHour({ light, twilight }: Sky, hours: Hours): boolean {
  if (hours === 'twilight') return twilight > 0.35;
  return hours === 'day' ? light > 0.6 : light < 0.25;
}

/** 魚を食べる魚が、普段よりどれだけ早い空腹で狩りを始めるか（活力の最大値の差）。朝夕は早く、昼は少し、夜は大きく控える */
export const huntingMood = ({ light, twilight }: Sky): number =>
  H.duskHunt * twilight - (1 - twilight) * (H.dayCalm * light + H.nightRest * (1 - light));

/** 食べた後や逃げられた後の、次の狩りまでの休みの割合。朝夕は休まず狩り続ける */
export const restRatio = ({ twilight }: Sky): number => 1 - H.duskFrenzy * twilight;

/** 狩りをする魚の見える距離の割合。薄暗い朝夕に一番伸び、夜に落ちる */
export const predatorSight = ({ light, twilight }: Sky): number =>
  1 + H.duskSight * twilight - H.nightBlind * (1 - light) * (1 - twilight);

/** 相手に気づく距離の割合。薄暗くなると、狩る側より先に落ちる */
export const wariness = ({ light }: Sky): number => 1 - H.unwary * (1 - light);

/** プランクトンを食べる魚の、普段の泳ぐ速さの割合。暗くなるほど遅い */
export const dayPace = ({ light }: Sky): number => 1 - H.nightSlow * (1 - light);

/** 狩りをする魚が、うろつく速さの割合。朝夕に一番動き回り、夜は休む */
export const prowl = ({ light, twilight }: Sky): number => 1 + H.duskProwl * twilight - H.nightSlow * (1 - light) * (1 - twilight);

/** 群れのまとまりの強さ（0〜1） */
export const cohesion = ({ light }: Sky): number => 1 - H.scatter * (1 - light);

/** プランクトンを追う魚がいる高さの範囲。昼は深く、夜は水面近く */
export function grazingDepth({ light }: Sky, [low, high]: readonly [number, number]): [number, number] {
  const shift = (high - low) * H.rise;
  return [low + shift * (1 - light), high - shift * light];
}

/** 水底の生き物が、歩き出さずに立ち止まる割合 */
export const stillness = ({ light }: Sky, base: number): number => Math.min(0.95, base + H.dayStill * light - H.nightRoam * (1 - light));
