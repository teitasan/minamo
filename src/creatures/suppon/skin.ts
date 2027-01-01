import { CONFIG } from '../../config';
import { num, rgb } from '../fish/glsl';
import { buildTurtle, PIECE } from '../kusagame/form';
import { turtleMotion, turtleSkin } from '../kusagame/skin';
import type { ShellPlan } from '../shell/plan';
import { SUPPON_SHAPE as SHAPE } from './form';

/** スッポンの色。装いは砂に似た明るいオリーブ褐色で、装わなければ、暗い泥色 */

const { head, belly, shell } = SHAPE;

const SURFACE = /* glsl */ `
${turtleSkin(SHAPE)}
/** 背の皮の色。大小のむらに、淡い粒と暗いしみが散る */
vec3 sandColor(vec3 at, float dress) {
  float broad = cloud(at.zx * 9.0 + 2.0), middle = cloud(at.zx * 34.0), fine = cloud(spread(at) * 120.0);
  float tone = broad * 0.52 + middle * 0.28 + fine * 0.2;
  vec3 sand = mix(${rgb(0x4d4422)}, ${rgb(0x92834b)}, smoothstep(0.2, 0.8, tone));
  vec3 mud = mix(${rgb(0x2a261a)}, ${rgb(0x575037)}, smoothstep(0.28, 0.72, tone));
  return mix(mud, sand, dress);
}
/** 腹の側の、白っぽい皮 */
vec3 paleColor(vec3 at) {
  float broad = cloud(at.xz * 16.0), fine = cloud(spread(at) * 110.0);
  vec3 color = mix(${rgb(0xd6cfb4)}, ${rgb(0xf6f0dc)}, 0.5 * broad + 0.5 * fine);
  // 血の色が、うすく透ける
  return mix(color, ${rgb(0xe9b9a4)}, smoothstep(0.5, 0.75, cloud(at.zx * 22.0 + 6.0)) * 0.4) * 1.12;
}
/** 骨のある真ん中（1）と、柔らかい縁（0）。後ろほど縁が広い */
float bonyAt(vec3 at) {
  vec2 d = vec2(at.x / 0.2, (at.z + 0.115) / 0.235);
  return 1.0 - smoothstep(0.88, 1.06, length(d));
}
/** 甲羅の皮を通して見える、左右8本の肋骨の筋 */
float ribs(vec3 at) {
  float f = (${num(shell.front)} - at.z) / 0.52 + 0.24 * at.x * at.x * 8.0;
  float line = abs(fract(f * 9.0) - 0.5) * 2.0;
  return smoothstep(0.55, 1.0, line) * bonyAt(at) * smoothstep(0.02, 0.05, abs(at.x));
}
/** 細かい縦の列に並ぶ、低い粒 */
float grains(vec3 at) {
  vec2 c = cells(vec2(at.x * 110.0, at.z * 62.0) + 40.0, 97.0);
  return smoothstep(0.1, 0.5, c.x) * step(0.35, c.y);
}
vec3 shellColor(vec3 at, vec2 plate, float depth, float dress) {
  vec3 color = sandColor(at, dress);
  float bony = bonyAt(at), rim = (1.0 - plate.y) * depth;
  color *= mix(0.9, 1.06, bony);
  color *= 1.0 - 0.12 * ribs(at);
  // 骨の縁に沿う、浅いくぼみ
  color *= 1.0 - 0.2 * ridge(bony - 0.45, 0.3);
  // 淡い粒と、輪郭のぼけた暗いしみ
  color = mix(color, color * 1.45, grains(at) * 0.4 * calm(at, 0.008));
  color = mix(color, color * 0.6, smoothstep(0.6, 0.72, cloud(at.zx * 21.0 + 5.0)) * 0.6);
  color = mix(color, mix(${rgb(0x6d6442)}, ${rgb(0xb8a86c)}, dress), smoothstep(0.62, 0.9, noise(mat2(0.8, 0.6, -0.6, 0.8) * at.zx * 120.0 + 2.0 * cloud(at.xz * 60.0))) * 0.35 * calm(at, 0.007));
  // 柔らかい縁の端は、うすく淡い
  return mix(color, mix(${rgb(0x8a7f5a)}, ${rgb(0xc9b97e)}, dress), 1.0 - smoothstep(0.003, 0.011, rim + 0.004 * noise(vec2(plate.x * 90.0, 1.0))));
}
vec3 lipColor(vec3 at, float inn) {
  vec3 color = paleColor(at);
  // 縁の裏は青みを帯び、細かい血管が放射状に走る
  color = mix(color, ${rgb(0xb9c0b4)}, 0.55);
  color *= 1.0 - 0.1 * smoothstep(0.55, 0.75, noise(vec2(atan(at.x, at.z + 0.165) * 40.0, inn * 60.0)));
  color = mix(color, ${rgb(0x8d8458)}, 1.0 - smoothstep(0.002, 0.012, inn));
  return color * mix(0.72, 1.0, smoothstep(0.125, 0.07, inn));
}
vec3 bellyColor(vec3 at) {
  float x = abs(at.x), f = (${num(belly.front)} - at.z) / ${num(belly.front - belly.back)};
  vec3 color = paleColor(at);
  // 皮の下の腹甲が、左右に2つずつ灰色に透ける
  float wobble = (cloud(at.xz * 26.0) - 0.5) * 0.5;
  float front = length((vec2(x, f) - vec2(0.082, 0.42)) / vec2(0.062, 0.115)) + wobble;
  float rear = length((vec2(x, f) - vec2(0.062, 0.72)) / vec2(0.05, 0.1)) + wobble;
  float bone = 1.0 - smoothstep(0.82, 1.1, min(front, rear));
  color = mix(color, mix(${rgb(0x8f949a)}, ${rgb(0xb7b4b4)}, cloud(at.zx * 50.0)), bone * 0.72);
  color *= 1.0 - 0.14 * ridge(x, 0.004) * smoothstep(0.15, 0.3, f);
  // 前の縁の皮の、浅いしわ
  color *= 1.0 - 0.1 * smoothstep(0.3, 1.0, sin(f * 150.0 + 6.0 * cloud(at.xz * 20.0))) * (1.0 - smoothstep(0.08, 0.22, f)) * calm(at, 0.006);
  return color;
}
/** 閉じた口の、唇の合わせ目 */
float mouthLine(vec4 rig, vec2 plate, float s) {
  if (rig.x < ${num(PIECE.head - 0.5)} || rig.x > ${num(PIECE.jaw + 0.5)}) return 0.0;
  return (1.0 - smoothstep(0.008, 0.024, min(plate.x, 1.0 - plate.x))) * past(${num(head.mouth[0])}, 0.002, s) * (1.0 - past(${num(head.mouth[1])}, 0.003, s));
}
vec3 headColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z, fine = cloud(spread(at) * 150.0);
  vec3 top = sandColor(at, dress) * 0.96;
  float low = smoothstep(0.004, -0.02, at.y - 0.012 * smoothstep(0.1, 0.2, s) + 0.012 * (cloud(spread(at) * 40.0) - 0.5));
  vec3 color = mix(top, paleColor(at) * mix(0.72, 0.94, dress), low * 0.88);
  // 目から放射状に延びる、細い黒い筋
  vec2 d = vec2(s - ${num(SHAPE.eye.s)}, at.y - ${num(SHAPE.eye.y)});
  float ray = min(abs(d.y - 0.12 * d.x), min(abs(d.y + 0.75 * d.x) , abs(d.y - 0.3 * d.x - 0.006)) + 0.0004);
  float streak = (1.0 - smoothstep(0.0007, 0.0018, ray)) * past(0.0125, 0.002, length(d)) * (1.0 - smoothstep(0.03, 0.05, length(d))) * smoothstep(0.014, 0.022, abs(at.x));
  color = mix(color, ${rgb(0x231f12)}, streak * 0.75 * smoothstep(0.35, 0.5, noise(d * 170.0) + 0.25));
  // 頭の上の、小さな黒い点
  color = mix(color, color * 0.45, smoothstep(0.66, 0.86, noise(mat2(0.8, 0.6, -0.6, 0.8) * at.zx * 260.0)) * (1.0 - low) * past(0.045, 0.01, s) * 0.7 * calm(at, 0.004));
  // 唇は肉厚で、淡い斑が並ぶ
  float lip = ridge(at.y - ${num(head.lips(0.06))}, 0.0085) * past(0.028, 0.004, s) * (1.0 - past(0.1, 0.012, s));
  float dots = smoothstep(0.35, 0.7, noise(vec2(s * 300.0, at.y * 220.0)));
  color = mix(color, mix(sandColor(at, dress) * 0.8, ${rgb(0xe3d59a)}, dots), lip * 0.6);
  // のどに散る、淡い粒と暗い網
  float throat = low * past(0.05, 0.02, s) * (1.0 - past(0.24, 0.05, s));
  color = mix(color, ${rgb(0x8c8258)}, smoothstep(0.5, 0.68, cloud(vec2(s * 85.0, at.x * 95.0 + at.y * 50.0))) * throat * 0.42);
  // 鼻の管は、先の面に穴が2つ開く
  float hole = length(vec2(abs(at.x) - 0.0036, at.y - ${num(head.axis(0))}));
  color = mix(color, ${rgb(0x120e0a)}, (1.0 - smoothstep(0.0021, 0.003, hole)) * (1.0 - step(0.0045, s)));
  return color * mix(0.86, 1.1, fine) * (1.0 - 0.75 * mouthLine(rig, plate, s));
}
vec3 legColor(vec3 at, vec3 tint, vec2 plate, float dress) {
  float palm = 1.0 - smoothstep(-0.7, 0.5, tint.y + 0.5 * (cloud(spread(at) * 30.0) - 0.5));
  vec3 back = sandColor(at, dress) * mix(0.86, 1.12, cloud(spread(at) * 90.0));
  vec3 color = mix(back, paleColor(at) * mix(0.85, 0.98, dress), palm * 0.85);
  // 上腕の前に並ぶ、三日月形の大きなしわ
  float fold = abs(fract(tint.z * 3.4 + 0.35 * tint.x * tint.x) - 0.5) * 2.0;
  color *= 1.0 - 0.3 * smoothstep(0.8, 1.0, fold) * smoothstep(0.6, 0.9, tint.z) * (1.0 - smoothstep(1.7, 2.0, tint.z)) * (1.0 - palm);
  // 水かきは黄色みを帯びて薄く、指に沿って濃い
  float web = smoothstep(2.0, 2.5, tint.z) * (1.0 - digit(tint));
  color = mix(color, mix(${rgb(0x8c7c46)}, ${rgb(0xcdb870)}, dress), web * 0.6);
  color = mix(color, ${rgb(0xdccb8e)}, smoothstep(2.82, 2.97, tint.z) * 0.6);
  return color;
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.shell)})) return vec4(shellColor(at, plate, tint.x, dress), 1.0);
  if (piece(rig, ${num(PIECE.lip)})) return vec4(lipColor(at, (1.0 - rig.z) * tint.x), 1.0);
  if (piece(rig, ${num(PIECE.belly)})) return vec4(bellyColor(at), 1.0);
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 g = gaze(at);
    // 淡い黄色の虹彩に、小さな丸い瞳
    vec3 iris = mix(${rgb(0xe2cf78)}, ${rgb(0x8d7434)}, smoothstep(0.5, 1.05, g.z));
    iris = mix(iris, ${rgb(0x2a2110)}, max(ridge(g.y, 0.09) * 0.2, smoothstep(0.92, 1.12, g.z)));
    return vec4(mix(${rgb(0x050505)}, iris, smoothstep(0.36, 0.43, g.z)), 1.0);
  }
  if (piece(rig, ${num(PIECE.lid)})) return vec4(sandColor(at, dress) * mix(1.12, 0.6, smoothstep(0.7, 1.0, plate.y)), 1.0);
  if (piece(rig, ${num(PIECE.mouth)})) {
    vec3 flesh = mix(${rgb(0xd8a897)}, ${rgb(0x6b302b)}, smoothstep(0.25, 1.0, fract(min(rig.z, 1.999)))) * mix(0.85, 1.1, cloud(at.xz * 160.0));
    float brim = max(smoothstep(0.38, 0.47, abs(plate.x - 0.5)), 1.0 - smoothstep(0.06, 0.14, plate.y));
    return vec4(mix(flesh, ${rgb(0xb3a672)}, brim), 1.0);
  }
  if (rig.x > ${num(PIECE.collar - 0.5)} && rig.x < ${num(PIECE.jaw + 0.5)}) return vec4(headColor(at, rig, plate, dress) * (1.0 - 0.12 * smoothstep(0.2, 1.0, folds(at)) * calm(at, 0.006)), 1.0);
  if (piece(rig, ${num(PIECE.claw)})) return vec4(mix(${rgb(0x9b8c62)}, ${rgb(0xe8deba)}, plate.y), 1.0);
  if (piece(rig, ${num(PIECE.leg)})) return vec4(legColor(at, tint, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.tail)})) return vec4(mix(sandColor(at, dress) * 0.8, paleColor(at), smoothstep(0.3, -0.5, sin(plate.x * 6.2832))), 1.0);
  // 腹から縁の裏へ続く皮は、脚と首のまわりの上のほうだけ背の色で、縦に浅いしわが寄る
  vec3 skin = mix(paleColor(at), sandColor(at, dress), smoothstep(-0.034, -0.002, at.y + 0.016 * (cloud(spread(at) * 36.0) - 0.5)) * 0.85 * smoothstep(-0.34, -0.27, at.z));
  return vec4(skin * mix(0.72, 1.0, plate.y) * (1.0 - 0.12 * smoothstep(0.3, 1.0, sin(plate.x * 90.0 + 6.0 * noise(plate * 6.0))) * calm(at, 0.006)), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.08, 0.0);
  if (piece(rig, ${num(PIECE.shell)}) || piece(rig, ${num(PIECE.lip)})) return vec2(0.5, 0.18 * (1.0 - bonyAt(at)));
  if (piece(rig, ${num(PIECE.leg)})) return vec2(0.52, 0.35 * smoothstep(2.0, 2.6, vTint.z));
  return vec2(0.52, 0.06);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.shell)})) return 0.0007 * grains(at) * calm(at, 0.008) - 0.0009 * ribs(at) + 0.0022 * smoothstep(0.1, 0.9, bonyAt(at)) + 0.0006 * cloud(at.zx * 70.0);
  if (piece(rig, ${num(PIECE.leg)})) {
    float fold = abs(fract(vTint.z * 3.4 + 0.35 * vTint.x * vTint.x) - 0.5) * 2.0;
    return -0.0016 * smoothstep(0.75, 1.0, fold) * smoothstep(0.6, 0.9, vTint.z) * (1.0 - smoothstep(1.7, 2.0, vTint.z)) + 0.0007 * cloud(spread(at) * 90.0) * calm(at, 0.006);
  }
  if (piece(rig, ${num(PIECE.neck)}) || piece(rig, ${num(PIECE.collar)})) return 0.0006 * folds(at) * calm(at, 0.006);
  if (piece(rig, ${num(PIECE.eye)}) || piece(rig, ${num(PIECE.mouth)})) return 0.0;
  return 0.0007 * (cloud(spread(at) * 120.0) - 0.5) * calm(at, 0.005);
}`;

export const SUPPON: ShellPlan = {
  key: 'suppon',
  build: (mold, level) => buildTurtle(mold, level, SHAPE),
  motion: turtleMotion(SHAPE, { habit: CONFIG.limbs.kinds.softshell, swing: 0.8, tuck: 0.28, strike: 0.13, drop: 0.004, gape: 0.6, flutter: 0.015, lift: [-0.06, -0.16] }),
  surface: SURFACE,
  // すむ所の底の色に合わせて、明るい砂色から泥色まである
  look: (_, quirk) => ({ dress: 0.35 + 0.65 * ((quirk * 3.17) % 1), tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
