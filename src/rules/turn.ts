import { CONFIG } from '../config';
import { shortestTurn } from '../core/angles';

const T = CONFIG.ecosystem.turn;

/** 魚の向きの変わり方。yaw は泳ぎ出す向き、speed はその速さ、hold はその場に留まるか */
export interface Course {
  readonly yaw: number;
  readonly speed: number;
  readonly hold: boolean;
}

/** 行きたい向きと速さから、体の向きに沿って弧を描く泳ぎ方を決める */
export function courseOf(yaw: number, wanted: number, speed: number, cruise: number): Course {
  const turn = shortestTurn(yaw, wanted);
  const off = Math.abs(turn);
  if (off <= T.lead) return { yaw: wanted, speed, hold: false };
  // わずかに下がりたいだけなら、振り向かずに漂う
  if (speed < T.still * cruise) return { yaw: wanted, speed: Math.min(speed, T.drift), hold: true };
  const share = Math.min(1, (off - T.lead) / T.lead);
  return { yaw: yaw + Math.sign(turn) * T.lead, speed: Math.max(speed, T.pace * cruise * share), hold: false };
}

/** 毎秒どれだけ向きを変えられるか（ラジアン）。体が長いほど、遅いほど、ゆっくり回る */
export const turnRate = (speed: number, cruise: number, scale: number): number =>
  Math.max(speed, T.still * cruise) / (T.radius * scale);
