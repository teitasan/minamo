import type { Shape } from './form';
import { gillGlsl } from './gill';
import { NOISE, num, SCALES } from './glsl';

/** うろこの大きさ。s = 0 での1枚の幅と、尾へ向かって小さくなる割合。遠目にも分かるよう、本物の約1.5倍にする */
export interface ScaleSize {
  readonly size: number;
  readonly shrink: number;
}

/**
 * 肌の絵で使う、体の作り。q は（s, 高さ, 側線からの道のり, 腹の真ん中からの道のり）。
 * 種ごとの relief（表面の高さ。長さの単位は体長）と silver（銀色に照り返す強さ）は、この後に続けて書く
 */
export const anatomy = ({ lip, eye, gill }: Shape, { size, shrink }: ScaleSize): string => /* glsl */ `
varying vec4 vAt;
varying float vLevel;
${NOISE}
${gillGlsl(gill)}
${SCALES}
float scaleSize(float s) { return ${num(size)} - ${num(shrink)} * s; }
vec2 lattice(vec4 q) { return vec2(-log(scaleSize(q.x)) / ${num(shrink)}, q.z / scaleSize(q.x)); }
/** 口の線からの高さ */
float overLip(vec4 q) { return q.y - ${num(lip.start)} + ${num(lip.fall)} * q.x; }
/** 口が続く所 */
float mouth(vec4 q) { return 1.0 - past(${num(lip.end)}, 0.004, q.x); }
/** 目の中心からの隔たり。1 が目の縁 */
float eyeGap(vec4 q) { return length(q.xy - vec2(${num(eye.s)}, ${num(eye.y)})) / ${num(eye.radius)}; }
`;

/** 表面の高さから、面の傾きと粗さと銀色の強さを絵にする。種ごとに float relief(vec4 q) と vec2 finish(vec4 q)（粗さ, 銀色）を先に書いておく */
export const RELIEF_MAIN = /* glsl */ `
void main() {
  vec4 q = vAt;
  // 高さ y は、体の周りをたどると一緒に変わる
  float fall = clamp(dFdy(vAt.y) / max(1e-6, abs(dFdy(vAt.z))), -1.0, 0.0);
  const float e = 0.0006;
  float here = relief(q);
  float back = relief(q + vec4(e, 0.0, 0.0, 0.0));
  float under = relief(q + vec4(0.0, fall * e, e, -e));
  vec2 slope = clamp(vec2(here - back, here - under) / e, -1.6, 1.6);
  vec3 normal = normalize(vec3(slope, 1.0));
  gl_FragColor = vec4(normal.xy * 0.5 + 0.5, clamp(finish(q), 0.0, 1.0));
}`;
