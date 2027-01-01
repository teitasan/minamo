import { CONFIG } from '../../config';
import { num, rgb } from '../fish/glsl';
import { PIECE } from '../kusagame/form';
import { scuteLines, turtleMotion, turtleSkin } from '../kusagame/skin';
import type { ShellPlan } from '../shell/plan';
import { buildWanigame, PEAKS, WANIGAME_SHAPE as SHAPE } from './form';

/** ワニガメの色。装いは藻をかぶった褐色で、装わなければ、黒ずんだ灰褐色 */

const { head, shell } = SHAPE;
const floats = (list: readonly number[]) => `float[${list.length}](${list.map(num).join()})`;

const SURFACE = /* glsl */ `
${turtleSkin(SHAPE)}
${scuteLines(SHAPE, {
  spine: [[0, 0.075], [0.1, 0.09], [0.2, 0.078], [0.3, 0.092], [0.4, 0.078], [0.5, 0.09], [0.6, 0.072], [0.7, 0.08], [0.78, 0.055], [0.9, 0.07], [1, 0.08]],
  spines: [0.2, 0.395, 0.59, 0.775], ribs: [[0.3, 0.3], [0.495, 0.505], [0.685, 0.705]], margin: 0.044,
})}
const float SPINE_PEAK[5] = ${floats(PEAKS.spine.map(([at]) => at))};
const float RIB_PEAK[4] = ${floats(PEAKS.rib.map(([at]) => at))};
/** 突起の頂からの隔たりと向き。頂から放射状に走る筋に使う */
vec2 fromPeak(vec3 at, Scute c) {
  int i = int(c.order + 0.5);
  vec2 peak = c.kind < 0.5 ? vec2(0.0, SPINE_PEAK[min(i, 4)]) : vec2(${num(PEAKS.aside)} * ${num(shell.half(0.5))}, RIB_PEAK[min(i, 3)]);
  vec2 d = vec2(abs(at.x) - peak.x, FRONT - at.z - peak.y * LONG);
  return vec2(length(d), atan(d.x, -d.y));
}
/** 頂から広がる筋。頂の近くと縁甲板には出さない */
float rays(vec3 at, Scute c) {
  if (c.kind > 1.5) return 0.0;
  vec2 d = fromPeak(at, c);
  float line = sin(d.y * 17.0 + 4.0 * cloud(at.zx * 26.0));
  return smoothstep(0.1, 0.95, line) * smoothstep(0.008, 0.03, d.x);
}
vec3 algae(vec3 color, vec3 at, float share) {
  float film = smoothstep(0.42, 0.68, cloud(at.zx * 13.0 + at.y * 9.0 + 3.0) * 0.7 + 0.3 * cloud(spread(at) * 70.0));
  return mix(color, mix(${rgb(0x2f3a1c)}, ${rgb(0x66703a)}, cloud(spread(at) * 95.0)), film * share);
}
vec3 shellColor(vec3 at, vec2 plate, float depth, float dress) {
  Scute c = scuteAt(at, plate, depth);
  float broad = cloud(at.zx * 11.0), fine = cloud(at.zx * vec2(80.0, 66.0) + at.y * 50.0);
  float tone = smoothstep(0.22, 0.78, broad * 0.5 + fine * 0.5);
  vec3 color = mix(mix(${rgb(0x120d0a)}, ${rgb(0x453222)}, tone), mix(${rgb(0x28140a)}, ${rgb(0x84491c)}, tone), dress);
  color *= mix(0.62, 1.1, smoothstep(0.001, 0.02, c.gap));
  color *= 1.0 - 0.3 * rays(at, c) * calm(at, 0.012);
  color *= 1.0 - 0.1 * rings(at, c.gap) * calm(at, 0.0035);
  color = algae(color, at, mix(0.12, 0.42, dress));
  // 突起の頂は、すれて明るい
  if (c.kind < 1.5) color = mix(color, mix(${rgb(0x75644e)}, ${rgb(0xc29150)}, dress), 0.75 * (1.0 - smoothstep(0.004, 0.03, fromPeak(at, c).x)));
  color = mix(color, mix(${rgb(0x5a5142)}, ${rgb(0x8f774c)}, dress), 0.5 * (1.0 - smoothstep(0.002, 0.012, (1.0 - plate.y) * depth)));
  return mix(color, color * 0.4, 1.0 - smoothstep(0.0008, 0.0028, c.gap));
}
/** 体の皮。背の側は暗く、腹の側と付け根は黄褐色 */
vec3 hideColor(vec3 at, float pale, float dress) {
  float fine = cloud(spread(at) * 110.0), broad = cloud(spread(at) * 22.0);
  vec3 dark = mix(mix(${rgb(0x1f1712)}, ${rgb(0x4f3f30)}, broad), mix(${rgb(0x3a2413)}, ${rgb(0x7d5529)}, broad), dress);
  vec3 light = mix(mix(${rgb(0x66543f)}, ${rgb(0xa08a66)}, broad), mix(${rgb(0x8f6a36)}, ${rgb(0xcf9f5a)}, broad), dress);
  vec3 color = mix(dark, light, pale) * mix(0.78, 1.18, fine);
  return mix(color, ${rgb(0x1a140e)}, smoothstep(0.6, 0.78, cloud(spread(at) * 46.0 + 8.0)) * 0.45);
}
/** 大小のいぼの盛り上がり。0 が溝、1 が頂。網目にそろわないよう、升目をゆがめてから間引く */
float warts(vec3 at) {
  vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * spread(at) * 88.0 + 30.0;
  q += (vec2(cloud(q * 0.23), cloud(q * 0.23 + 9.0)) - 0.5) * 5.0;
  vec2 c = cells(q, 971.0);
  return smoothstep(0.05, 0.75, c.x) * smoothstep(0.3, 0.75, c.y);
}
/** 頭の上の、浅い溝で分かれた大きな板 */
float slabs(vec3 at) { return smoothstep(0.0, 0.1, cells(vec2(at.x * 19.0 + 0.5, at.z * 17.0) + (cloud(at.zx * 40.0) - 0.5) * 0.7 + 20.0, 971.0).x); }
/** 頭の後ろの首に寄る、太い横じわ */
float creases(vec3 at) {
  float s = 0.5 - at.z;
  return past(0.265, 0.02, s) * smoothstep(0.25, 1.0, sin(s * 330.0 + 7.0 * cloud(vec2(s * 34.0, at.y * 26.0 + abs(at.x) * 20.0)) + 2.0 * sin(at.y * 40.0))) * calm(at, 0.008);
}
float mouthLine(vec4 rig, vec2 plate, float s) {
  if (rig.x < ${num(PIECE.head - 0.5)} || rig.x > ${num(PIECE.jaw + 0.5)}) return 0.0;
  return (1.0 - smoothstep(0.008, 0.024, min(plate.x, 1.0 - plate.x))) * past(${num(head.mouth[0])}, 0.002, s) * (1.0 - past(${num(head.mouth[1])}, 0.004, s));
}
/** くちばしの角質。1 で角、0 で皮。口の線に沿って後ろへ細く続く */
float hornAt(vec3 at, vec4 rig) {
  float s = 0.5 - at.z;
  if (piece(rig, ${num(PIECE.jaw)})) return (1.0 - smoothstep(0.03, 0.05, s + 0.7 * max(0.0, -0.045 - at.y))) + 0.8 * past(-0.062, 0.006, at.y) * (1.0 - smoothstep(0.12, 0.17, s));
  float high = mix(0.02, -0.03, smoothstep(0.02, 0.13, s));
  return (1.0 - past(high, 0.007, at.y)) * (1.0 - smoothstep(0.13, 0.18, s));
}
vec3 headColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z, fine = cloud(spread(at) * 130.0);
  float low = smoothstep(0.0, -0.075, at.y);
  vec3 color = hideColor(at, 0.12 + 0.5 * low, dress);
  // 頭の大きな鱗と、まわりのいぼ
  float crown = smoothstep(0.044, 0.064, at.y) * smoothstep(0.08, 0.12, s);
  color *= mix(0.72, 1.18, cloud(at.zx * vec2(38.0, 52.0) + 6.0));
  color *= 1.0 - 0.5 * (1.0 - slabs(at)) * crown * calm(at, 0.01);
  color *= mix(1.0, mix(0.72, 1.28, warts(at)), smoothstep(0.06, 0.14, s) * (1.0 - crown) * calm(at, 0.009));
  // 目の後ろの、淡い斑
  color = mix(color, mix(${rgb(0x7d705a)}, ${rgb(0xb8965c)}, dress), 0.5 * smoothstep(0.55, 0.72, cloud(vec2(s * 26.0, at.y * 34.0) + 2.0)) * past(0.07, 0.02, s) * (1.0 - low));
  // 角質には、口の線に沿う赤褐色の筋と、縁の暗い縦すじが入る
  float horn = clamp(hornAt(at, rig), 0.0, 1.0);
  float grain = sin(at.y * 420.0 + s * 160.0 + 9.0 * cloud(vec2(s * 40.0, at.y * 55.0)));
  vec3 beak = mix(mix(${rgb(0x6d6250)}, ${rgb(0xb0a283)}, fine), mix(${rgb(0x8e7140)}, ${rgb(0xdcbb7c)}, fine), dress);
  beak = mix(beak, ${rgb(0x6e3f24)}, smoothstep(0.1, 0.9, grain) * 0.6 * cloud(vec2(s * 30.0, at.y * 60.0)) * calm(at, 0.007));
  beak *= mix(0.62, 1.12, cloud(vec2(s * 75.0, at.y * 60.0 + abs(at.x) * 50.0)));
  color = mix(color, beak, horn * 0.85);
  // 上を向いた、筒の先のような鼻の穴
  float hole = length(vec2(abs(at.x) - 0.0068, at.y - 0.031) * vec2(1.0, 0.85));
  color = mix(color, ${rgb(0x0b0806)}, (1.0 - smoothstep(0.0034, 0.005, hole)) * (1.0 - step(0.012, s)));
  return color * (1.0 - 0.8 * mouthLine(rig, plate, s));
}
vec3 bellyColor(vec3 at, vec2 plate, float dress) {
  vec2 c = plateAt(at);
  float broad = cloud(at.xz * 15.0), fine = cloud(at.xz * 110.0);
  vec3 color = mix(mix(${rgb(0x6b614d)}, ${rgb(0x9f9172)}, broad), mix(${rgb(0x8a7445)}, ${rgb(0xcdb277)}, broad), dress) * mix(0.84, 1.14, fine);
  color = mix(color, ${rgb(0x3f3524)}, smoothstep(0.52, 0.74, cloud(at.zx * 24.0 + 4.0)) * 0.55);
  color *= mix(0.8, 1.1, warts(at) * calm(at, 0.009));
  return mix(color, color * 0.42, 1.0 - smoothstep(0.0008, 0.0026, c.x)) * mix(1.0, 0.6, smoothstep(0.8, 0.95, plate.y));
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.shell)})) return vec4(shellColor(at, plate, tint.x, dress), 1.0);
  if (piece(rig, ${num(PIECE.lip)})) {
    float inn = (1.0 - rig.z) * tint.x;
    vec3 color = hideColor(at, 0.62, dress) * mix(0.55, 1.0, smoothstep(0.0006, 0.003, rimScute(at, plate.x, inn).gap));
    return vec4(color * mix(0.4, 1.0, smoothstep(0.08, 0.045, inn)), 1.0);
  }
  if (piece(rig, ${num(PIECE.belly)})) return vec4(bellyColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 g = gaze(at);
    // 暗い虹彩に、瞳から星形に広がる黄色い斑
    float star = smoothstep(0.1, 0.8, cos(atan(g.y, g.x) * 8.0)) * smoothstep(0.42, 0.55, g.z) * (1.0 - smoothstep(0.85, 1.05, g.z));
    vec3 iris = mix(${rgb(0x2a1b0e)}, ${rgb(0xc99a44)}, star * 0.9);
    return vec4(mix(${rgb(0x040404)}, iris, smoothstep(0.34, 0.42, g.z)), 1.0);
  }
  if (piece(rig, ${num(PIECE.lure)})) return vec4(mix(${rgb(0x8d2f28)}, ${rgb(0xe88a78)}, smoothstep(0.0, 0.7, rig.z) * mix(0.75, 1.0, noise(vec2(rig.z * 26.0, 2.0)))), 1.0);
  if (piece(rig, ${num(PIECE.mouth)})) {
    // 口の中は、泥にまぎれる黒ずんだまだら
    float mottle = cloud(at.xz * 62.0);
    vec3 flesh = mix(${rgb(0x120c0a)}, ${rgb(0x55382f)}, smoothstep(0.35, 0.7, mottle)) * mix(1.0, 0.35, smoothstep(0.4, 1.0, fract(min(rig.z, 1.999))));
    float brim = max(smoothstep(0.38, 0.47, abs(plate.x - 0.5)), 1.0 - smoothstep(0.05, 0.13, plate.y));
    return vec4(mix(flesh, mix(${rgb(0x6d6455)}, ${rgb(0x9c875c)}, dress), brim), 1.0);
  }
  if (piece(rig, ${num(PIECE.claw)})) return vec4(mix(${rgb(0x15110d)}, ${rgb(0x6d5e45)}, plate.y), 1.0);
  // 皮の色は、部位ごとに呼ばず、ここで1回だけ求める。何度も書くと GPU で急に重くなる
  bool leg = piece(rig, ${num(PIECE.leg)}), neck = piece(rig, ${num(PIECE.neck)}) || piece(rig, ${num(PIECE.collar)});
  bool skull = piece(rig, ${num(PIECE.head)}) || piece(rig, ${num(PIECE.jaw)}), lid = piece(rig, ${num(PIECE.lid)});
  if (skull) return vec4(headColor(at, rig, plate, dress), 1.0);
  float pale = 0.62;
  if (lid) pale = 0.45;
  else if (neck) pale = 0.12 + 0.6 * smoothstep(0.0, -0.075, at.y);
  else if (leg) pale = max(0.7 * smoothstep(0.9, 0.1, tint.z), 0.55 * (1.0 - smoothstep(-0.6, 0.4, tint.y))) + 0.12;
  else if (piece(rig, ${num(PIECE.tail)})) pale = 0.12 + 0.5 * smoothstep(0.1, -0.6, sin(plate.x * 6.2832));
  vec3 hide = hideColor(at, pale, dress);
  if (lid) return vec4(hide * mix(1.0, 0.55, smoothstep(0.75, 1.0, plate.y)), 1.0);
  if (neck) {
    hide *= mix(1.0, mix(0.74, 1.26, warts(at)), calm(at, 0.009));
    return vec4(hide * (1.0 - 0.4 * creases(at)), 1.0);
  }
  if (leg) {
    vec2 c = legCells(tint, plate);
    hide *= mix(0.82, 1.16, c.y) * mix(0.78, 1.24, warts(at)) * (1.0 - 0.28 * (1.0 - smoothstep(0.05, 0.3, c.x)) * calm(at, 0.008));
    return vec4(hide * mix(0.72, 1.0, max(digit(tint), 1.0 - smoothstep(2.1, 2.5, tint.z))), 1.0);
  }
  if (piece(rig, ${num(PIECE.tail)})) {
    float band = abs(fract(rig.z * 26.0) - 0.5) * 2.0;
    return vec4(hide * (1.0 - 0.35 * smoothstep(0.7, 1.0, band) * calm(at, 0.02)), 1.0);
  }
  float wrinkle = smoothstep(0.3, 1.0, sin(plate.x * 130.0 + 8.0 * noise(plate * vec2(16.0, 6.0))));
  hide *= mix(0.7, 1.2, warts(at));
  return vec4(hide * (1.0 - 0.18 * wrinkle * calm(at, 0.007)) * (piece(rig, ${num(PIECE.body)}) ? mix(0.5, 1.0, smoothstep(0.0, 0.5, plate.y)) : 1.0), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.08, 0.0);
  if (piece(rig, ${num(PIECE.lure)})) return vec2(0.25, 0.4);
  if (piece(rig, ${num(PIECE.mouth)})) return vec2(0.82, 0.05);
  return vec2(rig.x < ${num(PIECE.bridge + 0.5)} ? 0.74 : 0.76, 0.02);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.shell)})) {
    Scute c = scuteAt(at, plate, vTint.x);
    return -0.0022 * (1.0 - smoothstep(0.0, 0.004, c.gap)) - 0.0016 * rays(at, c) * calm(at, 0.012) + 0.0002 * rings(at, c.gap) * calm(at, 0.0035) + 0.0022 * (cloud(at.zx * 48.0) - 0.5);
  }
  if (piece(rig, ${num(PIECE.belly)})) { vec2 c = plateAt(at); return -0.0012 * (1.0 - smoothstep(0.0, 0.003, c.x)) + 0.0008 * (cloud(at.xz * 50.0) - 0.5); }
  if (piece(rig, ${num(PIECE.leg)})) return (0.0013 * smoothstep(0.0, 0.5, legCells(vTint, plate).x) + 0.0014 * warts(at)) * calm(at, 0.009);
  if (piece(rig, ${num(PIECE.neck)}) || piece(rig, ${num(PIECE.collar)}) || piece(rig, ${num(PIECE.head)}) || piece(rig, ${num(PIECE.jaw)})) {
    float s = 0.5 - at.z;
    return (0.0022 * warts(at) * (1.0 - 0.8 * smoothstep(0.044, 0.064, at.y) * step(s, 0.29)) * smoothstep(0.07, 0.15, s) - 0.0022 * creases(at) + 0.002 * slabs(at) * smoothstep(0.044, 0.064, at.y) * smoothstep(0.08, 0.12, s)) * calm(at, 0.009) + 0.0032 * (cloud(spread(at) * 42.0) - 0.5) * smoothstep(0.03, 0.1, s);
  }
  if (piece(rig, ${num(PIECE.eye)}) || piece(rig, ${num(PIECE.mouth)}) || piece(rig, ${num(PIECE.lure)})) return 0.0;
  return 0.0016 * warts(at) * calm(at, 0.009) + 0.0012 * (cloud(spread(at) * 60.0) - 0.5);
}`;

export const WANIGAME: ShellPlan = {
  key: 'wanigame',
  build: buildWanigame,
  // 頭が大きく、甲羅の中へは引き込めない
  motion: turtleMotion(SHAPE, { habit: CONFIG.limbs.kinds.alligatorsnapper, tuck: 0.07, strike: 0.11, drop: 0.01, gape: 0.85, flutter: 0, lift: [0.3, 0.1], ambush: 0.62 }),
  surface: SURFACE,
  wet: [0.1, 0.42],
  // 藻のかぶり方と地の色は、個体ごとに違う
  look: (_, quirk) => ({ dress: 0.25 + 0.75 * ((quirk * 3.17) % 1), tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
