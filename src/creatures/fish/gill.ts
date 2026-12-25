import { MathUtils } from 'three';
import { num } from './glsl';

const { clamp } = MathUtils;

/**
 * えらの後ろの縁。s が一番後ろへ張り出す所、y がその高さ、above が上側の曲がり。
 * 下側は、のどの真ん中の apex へ向かって V 字に切れ込み、先は round だけ丸い。reach は、腹の真ん中から y の高さまでの道のり
 */
export interface Gill {
  readonly s: number;
  readonly y: number;
  readonly above: number;
  readonly apex: number;
  readonly reach: number;
  readonly round: number;
}

export function gillEdge(gill: Gill) {
  const deep = gill.s - gill.apex;
  return {
    /** えらの縁から前への隔たり。後ろ側は負。belly は腹の真ん中からの道のり */
    inside(s: number, y: number, belly: number): number {
      const [up, down] = [Math.max(0, y - gill.y), Math.max(0, 1 - Math.hypot(belly, gill.round) / gill.reach)];
      const lean = (2 * deep * down) / gill.reach;
      return (gill.s - gill.above * up ** 2 - deep * down ** 2 - s) / Math.hypot(1, lean);
    },
    /** 位置 s で、えらの縁が腹の真ん中からどれだけ離れているか */
    at(s: number): number {
      const past = s - gill.apex;
      // 切れ込みの先の前後で、なめらかに 0 へ近づける
      return gill.reach * (1 - Math.sqrt(1 - clamp((past + Math.hypot(past, 0.02)) / 2 / deep, 0, 1)));
    },
  };
}

/** 同じ線を、肌の絵の中でも使えるようにする。q は（s, 高さ, 側線からの道のり, 腹の真ん中からの道のり） */
export const gillGlsl = (gill: Gill): string => /* glsl */ `const float GILL_DEEP = ${num(gill.s - gill.apex)};
/** えらの縁から後ろへの隔たり。のどでは V 字に切れ込む */
float gillGap(vec4 q) {
  float up = max(0.0, q.y - ${num(gill.y)}), down = max(0.0, 1.0 - length(vec2(q.w, ${num(gill.round)})) / ${num(gill.reach)});
  float lean = 2.0 * GILL_DEEP * down / ${num(gill.reach)};
  return (q.x - ${num(gill.s)} + ${num(gill.above)} * up * up + GILL_DEEP * down * down) / sqrt(1.0 + lean * lean);
}
float gillAt(float s) { float x = s - ${num(gill.apex)}; return ${num(gill.reach)} * (1.0 - sqrt(1.0 - clamp(0.5 * (x + length(vec2(x, 0.02))) / GILL_DEEP, 0.0, 1.0))); }`;
