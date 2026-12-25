import { MathUtils } from 'three';
import { num, rgb } from '../fish/glsl';
import { LUMPS } from '../otamajakushi/skin';
import type { ShellPlan } from '../shell/plan';
import { BAND, buildWorm } from './form';

/** ミミズの色と動き。フトミミズの仲間で、装い（dress）は育ち具合。育つと、淡い環帯がはっきりする */

const MOTION = /* glsl */ `
/** 体の向き。x は左右、y は上下。d は体の真ん中からの距離で、頭が正。波は頭から尾へ伝わる */
vec2 headingAt(float d, vec3 move) {
  float writhe = smoothstep(0.08, 0.7, move.y), ends = 0.6 + 1.2 * abs(d);
  float beat = move.x * 0.3;
  // 水底では、ゆるい S 字のまま、わずかに形を変える
  float rest = 0.95 * cos(d * 7.4 + 0.5 + 0.35 * sin(beat * 0.7)) + 0.22 * sin(d * 4.0 + beat);
  float lash = 1.35 * ends * sin(d * 8.2 + beat) + 0.5 * sin(d * 3.0 + beat * 0.6);
  return vec2(mix(rest, lash, writhe) + move.z * 1.1 * d, 0.85 * writhe * ends * sin(d * 6.4 + beat + 1.9));
}
/** 節の伸び縮み。正なら伸びて細くなる。波が頭から尾へ伝わり、水底では体ごともゆっくり伸び縮みする */
float stretchAt(float d, vec3 move) {
  return mix(0.12, 0.2, move.y) * sin(d * 11.0 + move.x * 0.42) + 0.09 * (1.0 - smoothstep(0.1, 0.5, move.y)) * sin(move.x * 0.21);
}
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  const float STEPS = 12.0;
  float d = p.z;
  vec3 spot = vec3(0.0);
  vec2 lean;
  for (float i = 0.5; i < STEPS; i++) {
    float at = d * i / STEPS;
    lean = headingAt(at, move);
    spot += vec3(sin(lean.x) * cos(lean.y), sin(lean.y), cos(lean.x) * cos(lean.y)) * (1.0 + stretchAt(at, move)) * d / STEPS;
  }
  // 弱い動きのときは水底にいるので、下へは潜らず、上へだけ持ち上がる
  float lying = 1.0 - smoothstep(0.5, 0.8, move.y);
  spot.y = mix(spot.y, 0.5 * (spot.y + sqrt(spot.y * spot.y + 0.0004)) - 0.01, lying);
  lean = headingAt(d, move);
  p = vec3(p.xy / sqrt(1.0 + stretchAt(d, move)), 0.0);
  hinge(p, n, vec3(0.0), vec3(1, 0, 0), -lean.y);
  hinge(p, n, vec3(0.0), vec3(0, 1, 0), lean.x);
  p += spot;
}`;

const SURFACE = LUMPS + /* glsl */ `
/** 節の中の位置（0〜1）と、1画素が節より粗くなったら消える割合 */
vec2 segmentAt(vec4 rig) { return vec2(fract(rig.y), 1.0 - smoothstep(0.25, 0.7, fwidth(rig.y))); }
/** 環帯。溝も剛毛もない、つながった帯 */
float band(vec4 rig) { return past(${num(BAND[0])}, 0.06, rig.y) * (1.0 - past(${num(BAND[1])}, 0.06, rig.y)); }
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  float s = rig.z, turn = plate.x * 6.2832, rise = sin(turn);
  vec2 joint = segmentAt(rig);
  float clear = band(rig) * dress;
  float broad = lumps(at * vec3(60.0, 60.0, 22.0)), fine_ = lumps(at * vec3(150.0, 150.0, 80.0));
  float tone = rise + (broad - 0.5) * 0.35;
  // 背は赤紫がかった褐色で、腹へ向かって淡い肉色になる。頭の側が濃く、尾の側はくすむ
  vec3 back = mix(${rgb(0x4e1720)}, ${rgb(0x5c2a24)}, smoothstep(0.3, 0.9, s));
  vec3 flank = mix(${rgb(0xa04a40)}, ${rgb(0x9a5c46)}, smoothstep(0.3, 0.9, s));
  vec3 under = mix(${rgb(0xf2ad9a)}, ${rgb(0xe4aa90)}, smoothstep(0.25, 0.8, s));
  vec3 color = mix(flank, back, smoothstep(0.0, 0.75, tone));
  color = mix(color, under, smoothstep(0.15, -0.5, tone));
  color *= mix(0.86, 1.14, fine_);
  // 背の真ん中の血管と、腹に透ける土の詰まった腸、腹の真ん中の赤い血管
  color = mix(color, ${rgb(0x2a0f14)}, ridge(cos(turn), 0.07) * step(0.0, rise) * 0.7);
  float soil = smoothstep(0.24, 0.34, s) * smoothstep(-0.3, -0.85, rise) * smoothstep(0.35, 0.65, noise(vec2(s * 34.0, 3.0)) * 0.6 + 0.4 * broad);
  color = mix(color, ${rgb(0x86604e)}, soil * 0.5);
  color = mix(color, ${rgb(0xa03a30)}, ridge(cos(turn), 0.075) * step(rise, 0.0) * 0.55 * smoothstep(0.03, 0.08, s));
  // 節の境目の溝と、真ん中をぐるりと囲む剛毛の点
  float groove = ridge(min(joint.x, 1.0 - joint.x), 0.11) * joint.y;
  color *= 1.0 - 0.34 * groove;
  float bristles = ridge(joint.x - 0.5, 0.09) * smoothstep(0.25, 0.6, 0.5 + 0.5 * cos(plate.x * 6.2832 * 40.0)) * joint.y * (1.0 - smoothstep(0.2, 0.55, fwidth(plate.x) * 40.0));
  color = mix(color, ${rgb(0xf0d2b0)}, bristles * mix(0.45, 0.1, smoothstep(-0.7, 0.2, rise)) * (1.0 - clear) * step(1.0, rig.y));
  // 環帯。若いうちは、わずかに淡いだけ
  vec3 cuff = mix(${rgb(0xf2c09c)}, ${rgb(0xbf7450)}, smoothstep(-0.5, 0.85, tone)) * mix(0.92, 1.08, fine_) * (1.0 - 0.1 * groove) * (1.0 - 0.3 * smoothstep(1.3, 1.5, abs(rig.y - 14.5)));
  color = mix(color, cuff, band(rig) * mix(0.12, 0.96, dress));
  // 腹側の小さな孔。環帯の真ん中に雌の孔、2節後ろの左右に雄の孔。前寄りに、色の違う丸い斑が並ぶ
  vec2 low = vec2((plate.x - 0.75) * 6.2832, rig.y);
  color = mix(color, ${rgb(0x8a4a38)}, dress * (1.0 - smoothstep(0.6, 1.0, length((low - vec2(0.0, 13.5)) / vec2(0.09, 0.2)))));
  float pores = 1.0 - smoothstep(0.5, 1.0, length((vec2(abs(low.x), low.y) - vec2(0.62, 17.5)) / vec2(0.2, 0.38)));
  color = mix(color, ${rgb(0xf2d8bc)}, dress * pores * 0.8);
  color = mix(color, ${rgb(0x9a4a34)}, dress * (1.0 - smoothstep(0.55, 1.0, length((vec2(abs(low.x), low.y) - vec2(0.45, 7.5)) / vec2(0.17, 0.32)))) * 0.75);
  // 頭の先の下に開く口と、尾の先の肛門
  color = mix(color, ${rgb(0x5a1c1a)}, (1.0 - smoothstep(0.002, 0.0045, length(vec2(s - 0.0125 - 40.0 * at.x * at.x, at.x * 0.35)))) * step(rise, -0.2) * 0.8);
  color = mix(color, ${rgb(0x3a1a16)}, smoothstep(0.997, 0.9995, s) * 0.7);
  // ぬれた肌の虹色の照り。背の肩に沿って、青緑から紫へ移る
  float sheen = ridge(abs(cos(turn)) - 0.52, 0.2) * step(0.0, rise) * smoothstep(0.35, 0.75, lumps(at * vec3(70.0, 70.0, 30.0)) + 0.12) * (1.0 - clear);
  vec3 hue = mix(${rgb(0x3fa08c)}, ${rgb(0x6a62c0)}, smoothstep(0.38, 0.66, abs(cos(turn)) + 0.12 * (broad - 0.5)));
  color = mix(color, hue, sheen * 0.24);
  return vec4(color, 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) { return vec2(mix(0.24, 0.28, band(rig)), 0.1); }
float relief(vec3 at, vec4 rig, vec2 plate) {
  vec2 joint = segmentAt(rig);
  return 0.0013 * (0.5 - 0.5 * cos(joint.x * 6.2832)) * joint.y * (1.0 - band(rig)) + 0.0004 * lumps(at * 130.0) * calm(at, 0.008);
}`;

const { smoothstep } = MathUtils;

export const MIMIZU: ShellPlan = {
  key: 'mimizu',
  build: buildWorm,
  motion: MOTION,
  surface: SURFACE,
  look: (size, quirk) => ({ dress: smoothstep(size, 5.2, 7), tone: 0.88 + 0.24 * ((quirk * 7.31) % 1) }),
};
