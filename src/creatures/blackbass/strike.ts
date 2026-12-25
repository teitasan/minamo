import { MathUtils } from 'three';
import { CONFIG } from '../../config';

const { smoothstep } = MathUtils;
const S = CONFIG.strike;

/** 噛みつきのある瞬間の体。どれも 0〜1 */
export interface StrikePose {
  /** 尾の蹴り */
  readonly kick: number;
  readonly mouth: number;
  /** のどの底の下がり */
  readonly throat: number;
  readonly gill: number;
  /** ひれを張って止まる強さ */
  readonly brake: number;
}

/** from から rise 秒で立ち上がり、until から fall 秒で収まる */
const swell = (t: number, from: number, rise: number, until: number, fall: number): number =>
  smoothstep(t, from, from + rise) * (1 - smoothstep(t, until, until + fall));

/** 獲物に届いた時刻から、口を閉じ始める時刻を決める。すぐ届いても、開ききるまでは閉じない */
export const shutAt = (met: number): number => Math.max(S.openTime + S.hold, met + S.hold);

/**
 * 吸い込み型の捕食の時間割。t は噛みつき始めてからの秒数、shut は口を閉じ始める時刻。
 * 尾で蹴って近づき、えらを閉じたまま口とのどを広げて水ごと吸い込み、口を閉じながらえらを開いて水だけを逃がす。
 */
export function strikeAt(t: number, shut: number): StrikePose {
  return {
    kick: swell(t, 0, 0.04, Math.max(S.kickTime, shut - S.hold), S.kickFade),
    mouth: swell(t, 0, S.openTime, shut, S.shutTime),
    throat: swell(t, S.throatLag, S.openTime, shut + S.throatLag, S.throatFall),
    gill: swell(t, shut + S.gillLag, S.gillTime, shut + S.gillLag + S.gillTime + S.gillHold, S.gillFall),
    brake: swell(t, shut, 0.08, shut + S.brakeTime, 0.25),
  };
}
