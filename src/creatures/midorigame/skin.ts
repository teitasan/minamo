import { MathUtils } from 'three';
import { CONFIG } from '../../config';
import { num, rgb } from '../fish/glsl';
import { buildTurtle, PIECE } from '../kusagame/form';
import { scuteLines, turtleMotion, turtleSkin } from '../kusagame/skin';
import type { ShellPlan } from '../shell/plan';
import { MIDORIGAME_SHAPE as SHAPE } from './form';

/** ミドリガメの色。装いは鮮やかな緑と黄色で、装わなければ、黒ずんだ大きな雄 */

const { smoothstep } = MathUtils;
const { head, belly } = SHAPE;

const SURFACE = /* glsl */ `
${turtleSkin(SHAPE)}
${scuteLines(SHAPE, {
  spine: [[0, 0.05], [0.07, 0.092], [0.2, 0.078], [0.3, 0.103], [0.395, 0.078], [0.5, 0.105], [0.605, 0.076], [0.7, 0.096], [0.79, 0.055], [0.92, 0.098], [1, 0.1]],
  spines: [0.2, 0.395, 0.605, 0.79], ribs: [[0.3, 0.28], [0.5, 0.5], [0.7, 0.73]], margin: 0.043,
})}
/** 中心 centre、幅 wide の筋 */
float stripe(float x, float centre, float wide) { return 1.0 - smoothstep(wide, wide * 1.5, abs(x - centre)); }

vec3 shellColor(vec3 at, vec2 plate, float depth, float dress) {
  Scute c = scuteAt(at, plate, depth);
  float broad = cloud(at.zx * 14.0 + 3.0), fine = cloud(at.zx * vec2(80.0, 65.0) + at.y * 50.0);
  vec3 green = mix(${rgb(0x2b3513)}, ${rgb(0x5f6c2a)}, smoothstep(0.25, 0.75, broad * 0.55 + fine * 0.45));
  vec3 dull = mix(${rgb(0x1b1a13)}, ${rgb(0x45402c)}, smoothstep(0.25, 0.75, broad * 0.55 + fine * 0.45));
  vec3 color = mix(dull, green, dress);
  vec3 yellow = mix(${rgb(0xc78f2c)}, ${rgb(0xe9cf62)}, cloud(at.zx * 60.0));
  vec3 dark = ${rgb(0x14170b)};
  // 筋は、板ごとに少しずつ違う向きへ揺れる
  vec2 q = c.spot;
  float seed = hash(vec2(c.order, c.kind + sign(at.x) * 0.3));
  float sway = (noise(vec2(q.x * 3.0 + seed * 9.0, q.y * 2.5 + sign(at.x) * 4.0)) - 0.5);
  float gold = 0.0, black = 0.0;
  if (c.kind > 1.5) {
    // 縁甲板は、真ん中の黄色い帯を黒が挟む
    float off = abs(q.y - 0.5 + sway * 0.1);
    gold = stripe(off, 0.0, 0.085) + 0.6 * stripe(off, 0.3, 0.028);
    black = stripe(off, 0.17, 0.06);
  } else if (c.kind > 0.5) {
    // 肋甲板は、上下に通る太い帯と、それに沿う細い筋
    float off = abs(q.y - 0.46 + sway * 0.3 + 0.1 * sin(q.x * 3.0 + seed * 6.0));
    gold = stripe(off, 0.0, 0.05 + 0.035 * q.x) + 0.7 * stripe(off, 0.21, 0.02) + 0.5 * stripe(off, 0.36, 0.017);
    black = stripe(off, 0.125, 0.045) + 0.7 * stripe(off, 0.285, 0.03);
    gold *= smoothstep(0.02, 0.14, q.x) * (0.55 + 0.45 * smoothstep(0.35, 0.5, noise(vec2(q.x * 5.0, off * 9.0 + seed * 7.0))));
  } else {
    // 椎甲板は、前後に流れる筋
    float off = q.x + sway * 0.34;
    gold = stripe(off, 0.26, 0.05) + 0.75 * stripe(off, 0.56, 0.035) + 0.5 * stripe(off, 0.8, 0.028);
    black = stripe(off, 0.41, 0.055) + 0.7 * stripe(off, 0.68, 0.04);
    gold *= smoothstep(0.36, 0.5, noise(vec2(off * 6.0, q.y * 2.6 + seed * 9.0)));
  }
  color = mix(color, dark, min(1.0, black) * mix(0.45, 0.72, dress));
  color = mix(color, yellow, min(1.0, gold) * mix(0.12, 0.86, dress));
  color *= 1.0 - 0.13 * rings(at, c.gap) * calm(at, 0.0035);
  // 継ぎ目は細く暗い。縁の端は黄色い
  color = mix(color, dark, (1.0 - smoothstep(0.0009, 0.0024, c.gap)) * 0.85);
  float rim = (1.0 - plate.y) * depth;
  return mix(color, yellow, (1.0 - smoothstep(0.002, 0.004, rim)) * mix(0.3, 0.8, dress));
}
vec3 yolk(vec3 at, float dress) {
  float broad = cloud(at.xz * 24.0), fine = cloud(at.zx * 110.0);
  // 下からは水面を背にして見られるので、陰に沈まないよう明るめにする
  return mix(mix(${rgb(0xc08a2c)}, ${rgb(0xd9ab50)}, broad), mix(${rgb(0xeca930)}, ${rgb(0xffdc72)}, broad), dress) * mix(0.9, 1.08, fine) * 1.25;
}
/** 縁甲板の裏は、継ぎ目ごとに黒い丸い斑が並ぶ */
vec3 underColor(vec3 at, float cell, float inn, float dress) {
  vec3 color = yolk(at, dress);
  vec2 d = vec2((cell - floor(cell + 0.5)) * 0.058, inn - 0.021);
  float round_ = length(d * vec2(1.0, 0.92)) + (cloud(at.xz * 90.0) - 0.5) * 0.005;
  float blot = 1.0 - smoothstep(0.0135, 0.0165, round_);
  float core = 1.0 - smoothstep(0.005, 0.0085, round_);
  color = mix(color, ${rgb(0x16150e)}, blot * (1.0 - 0.45 * core * dress));
  return mix(color, color * 0.55, (1.0 - smoothstep(0.0006, 0.002, abs(cell - floor(cell + 0.5)) * 0.058)) * 0.7);
}
/** 腹甲の、板ごとの黒い斑。輪になって、中が少し抜ける。x は輪、y は中 */
vec2 eyespots(vec3 at) {
  const vec2 CENTRES[6] = vec2[6](vec2(0.034, 0.075), vec2(0.078, 0.185), vec2(0.086, 0.345), vec2(0.096, 0.54), vec2(0.082, 0.755), vec2(0.042, 0.915));
  const vec2 SIZES[6] = vec2[6](vec2(0.017, 0.022), vec2(0.026, 0.017), vec2(0.03, 0.022), vec2(0.034, 0.03), vec2(0.026, 0.032), vec2(0.02, 0.022));
  float f = (${num(belly.front)} - at.z) / ${num(belly.front - belly.back)};
  float best = 9.0;
  for (int i = 0; i < 6; i++) {
    vec2 d = vec2(abs(at.x) - CENTRES[i].x, (f - CENTRES[i].y) * ${num(belly.front - belly.back)}) / SIZES[i];
    // 斑は左右で少し違う
    d *= 1.0 + 0.22 * (hash(vec2(float(i), sign(at.x))) - 0.5);
    best = min(best, length(d) + (cloud(at.xz * 46.0 + float(i) * 3.0) - 0.5) * 0.75);
  }
  return vec2(1.0 - smoothstep(0.92, 1.06, best), 1.0 - smoothstep(0.36, 0.56, best));
}
vec3 bellyColor(vec3 at, vec2 plate, float dress) {
  vec2 c = plateAt(at), spots = eyespots(at);
  vec3 color = yolk(at, dress);
  color = mix(color, ${rgb(0x1b1a10)}, spots.x * (0.95 - 0.62 * spots.y * dress));
  color *= 1.0 - 0.1 * rings(at, c.x) * calm(at, 0.0035);
  return mix(color, ${rgb(0x5a3f16)}, (1.0 - smoothstep(0.0007, 0.0022, c.x)) * 0.8);
}

/** 頭と首の芯から見た向き。真上が 0、真下が π */
float turnAt(vec3 at) {
  float s = 0.5 - at.z;
  float axis = mix(${num(head.axis(0.1))}, ${num(head.axis(0.36))}, smoothstep(0.15, 0.36, s));
  return atan(abs(at.x) * 0.82, at.y - axis);
}
/** 緑の地に走る、黄色い縦縞。x は縞、y は目の後ろの赤い斑 */
vec2 bands(vec3 at) {
  float s = 0.5 - at.z, turn = turnAt(at), back = smoothstep(0.04, 0.15, s);
  float wave = (noise(vec2(s * 30.0, turn * 3.0)) - 0.5) * 0.09;
  float t = turn + wave;
  float gold = 0.0;
  // 頭の上の細い筋
  gold = max(gold, stripe(t, 0.32, 0.028) * past(0.03, 0.01, s) * 0.8);
  gold = max(gold, stripe(t, 0.72, 0.03) * past(0.012, 0.006, s) * 0.8);
  // 目の後ろの赤い斑は、首では黄色い筋に変わる
  gold = max(gold, stripe(t, mix(1.12, 1.18, back), 0.05) * past(0.125, 0.006, s));
  // 目の下から首へ下る、いちばん太い帯
  gold = max(gold, stripe(t, mix(1.38, 1.98, smoothstep(0.03, 0.115, s)), mix(0.06, 0.13, smoothstep(0.045, 0.08, s)) - 0.04 * smoothstep(0.12, 0.2, s)) * past(0.044, 0.003, s));
  gold = max(gold, stripe(t, mix(1.42, 1.58, back), 0.03) * past(0.055, 0.005, s));
  // 口角の下と、あごの下で二股に分かれる帯
  gold = max(gold, stripe(t, mix(1.95, 2.42, smoothstep(0.01, 0.1, s)), 0.07) * past(0.012, 0.004, s));
  gold = max(gold, stripe(t, 3.1416 - 0.42 * smoothstep(0.035, 0.1, s), mix(0.16, 0.085, smoothstep(0.03, 0.07, s))));
  gold = max(gold, stripe(t, 3.1416, 0.05) * past(0.085, 0.01, s));
  // 帯の間の、かすかな細い筋
  gold = max(gold, 0.45 * stripe(abs(fract(t * 3.2 + 0.2) - 0.5), 0.0, 0.055) * past(0.05, 0.01, s));
  vec2 d = vec2(s - 0.088, (turn - 1.1 + 0.6 * (s - 0.088)) * 0.045) / vec2(0.034, 0.0092 + 0.05 * max(0.0, s - 0.07) * step(s, 0.122));
  return vec2(gold, 1.0 - smoothstep(0.84, 1.0, length(d)));
}
vec3 greenAt(vec3 at, float dress) {
  float broad = cloud(spread(at) * 30.0), fine = cloud(spread(at) * 130.0);
  return mix(mix(${rgb(0x1a1b14)}, ${rgb(0x3e3d2d)}, broad), mix(${rgb(0x24391a)}, ${rgb(0x4f6d2c)}, broad), dress) * mix(0.82, 1.14, fine);
}
vec3 goldAt(vec3 at, float dress) {
  float low = smoothstep(0.0, -0.04, at.y);
  return mix(mix(${rgb(0x7b7651)}, ${rgb(0xa9a279)}, low), mix(${rgb(0xdfd24c)}, ${rgb(0xf3e692)}, low), dress);
}
/** 閉じた口の、唇の合わせ目 */
float mouthLine(vec4 rig, vec2 plate, float s) {
  if (rig.x < ${num(PIECE.head - 0.5)} || rig.x > ${num(PIECE.jaw + 0.5)}) return 0.0;
  return (1.0 - smoothstep(0.008, 0.022, min(plate.x, 1.0 - plate.x))) * past(${num(head.mouth[0])}, 0.002, s) * (1.0 - past(${num(head.mouth[1])}, 0.003, s));
}
vec3 headColor(vec3 at, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z;
  vec2 b = bands(at);
  vec3 color = greenAt(at, dress);
  color = mix(color, color * 0.45, smoothstep(0.02, 0.3, b.x) * 0.8);
  color = mix(color, goldAt(at, dress), smoothstep(0.35, 0.8, b.x) * mix(0.5, 0.96, dress));
  vec3 red = mix(${rgb(0x5f2a1e)}, mix(${rgb(0xc41f14)}, ${rgb(0xf0442a)}, cloud(spread(at) * 90.0)), dress);
  color = mix(color, red, b.y);
  color = mix(color, ${rgb(0x0c0d08)}, (1.0 - smoothstep(0.0013, 0.0024, length(vec2(abs(at.x) - 0.0042, at.y - 0.0045)))) * (1.0 - step(0.011, s)));
  return color * (1.0 - 0.75 * mouthLine(rig, plate, s));
}
/** 脚の付け根と、甲羅の奥の皮。白っぽく、しわに沿って細かい粒が並ぶ */
vec3 softColor(vec3 at, float dress) {
  float fine = cloud(spread(at) * 120.0);
  vec3 cream = mix(${rgb(0xb9ae83)}, ${rgb(0xefe6c2)}, 0.5 * cloud(spread(at) * 34.0) + 0.5 * fine);
  return cream * mix(0.7, 1.05, dress);
}
vec3 legColor(vec3 at, vec3 tint, vec2 plate, float dress) {
  vec2 c = legCells(tint, plate);
  float palm = 1.0 - smoothstep(-0.6, 0.4, tint.y);
  vec3 color = greenAt(at, dress) * mix(0.8, 1.16, c.y);
  color *= 1.0 - 0.38 * (1.0 - smoothstep(0.05, 0.2, c.x)) * calm(at, 0.008);
  // 縞は、付け根から指先へ通る。裏側では細く淡い
  float off = tint.x + (noise(vec2(tint.z * 3.0, tint.x * 2.0)) - 0.5) * 0.1;
  float gold = max(stripe(off, -0.62, 0.085), max(stripe(off, -0.08, 0.075), stripe(off, 0.52, 0.06)));
  gold = max(gold, 0.55 * max(stripe(off, -0.34, 0.028), max(stripe(off, 0.24, 0.028), stripe(off, 0.8, 0.03))));
  gold *= smoothstep(0.35, 0.8, tint.z) * mix(1.0, 0.75, palm);
  color = mix(color, color * 0.55, smoothstep(0.02, 0.3, gold) * 0.7);
  color = mix(color, goldAt(at, dress), smoothstep(0.35, 0.8, gold) * mix(0.4, 0.95, dress));
  // 水かきは、指より淡く黄ばむ
  float web = smoothstep(2.1, 2.5, tint.z) * (1.0 - digit(tint));
  color = mix(color, mix(${rgb(0x4d4a36)}, ${rgb(0x8d9148)}, dress), web * 0.55);
  return mix(softColor(at, dress), color, smoothstep(0.25, 0.75, tint.z - 0.35 * palm + 0.2 * (cloud(spread(at) * 40.0) - 0.5)));
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.shell)})) return vec4(shellColor(at, plate, tint.x, dress), 1.0);
  if (piece(rig, ${num(PIECE.lip)})) {
    float inn = (1.0 - rig.z) * tint.x;
    vec3 color = mix(underColor(at, plate.x * 12.0, inn, dress), softColor(at, dress) * 0.7, smoothstep(0.044, 0.05, inn));
    return vec4(color * mix(0.5, 1.0, smoothstep(0.075, 0.045, inn)), 1.0);
  }
  if (piece(rig, ${num(PIECE.belly)})) return vec4(bellyColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.bridge)})) {
    // 橋には、前後に長い不ぞろいな黒い斑が並ぶ
    float wave = (cloud(vec2(at.z * 60.0, at.y * 90.0)) - 0.5) * 0.9;
    float blot = max(1.0 - smoothstep(0.8, 1.0, length((plate - vec2(0.26, 0.66)) / vec2(0.21, 0.15)) + wave), 1.0 - smoothstep(0.8, 1.0, length((plate - vec2(0.72, 0.5)) / vec2(0.17, 0.27)) + wave));
    vec3 color = mix(yolk(at, dress), ${rgb(0x1b1a10)}, blot * 0.9);
    return vec4(mix(color, ${rgb(0x5a3f16)}, (1.0 - smoothstep(0.004, 0.012, abs(plate.x - 0.5))) * 0.7), 1.0);
  }
  if (piece(rig, ${num(PIECE.eye)})) {
    vec3 g = gaze(at);
    // 黄緑の虹彩を、瞳を通る黒い筋が横切る
    vec3 iris = mix(${rgb(0xd2d553)}, ${rgb(0x7d8f2c)}, smoothstep(0.45, 1.0, g.z));
    iris = mix(iris, ${rgb(0x10120a)}, 1.0 - smoothstep(0.1, 0.19, abs(g.y)));
    iris = mix(iris * mix(0.6, 1.0, dress), ${rgb(0x12150b)}, smoothstep(0.88, 1.1, g.z));
    return vec4(mix(${rgb(0x050505)}, iris, smoothstep(0.34, 0.4, g.z)), 1.0);
  }
  if (piece(rig, ${num(PIECE.lid)})) return vec4(mix(greenAt(at, dress), goldAt(at, dress), 0.45 * stripe(plate.y, 0.55, 0.1)) * mix(1.0, 0.6, smoothstep(0.75, 1.0, plate.y)), 1.0);
  if (piece(rig, ${num(PIECE.mouth)})) {
    vec3 flesh = mix(${rgb(0xc99a86)}, ${rgb(0x5b2a26)}, smoothstep(0.25, 1.0, fract(min(rig.z, 1.999)))) * mix(0.85, 1.1, cloud(at.xz * 160.0));
    float brim = max(smoothstep(0.36, 0.46, abs(plate.x - 0.5)), 1.0 - smoothstep(0.1, 0.2, plate.y));
    return vec4(mix(flesh, mix(${rgb(0x3c3a2a)}, ${rgb(0x7f8a44)}, dress), brim), 1.0);
  }
  if (piece(rig, ${num(PIECE.head)}) || piece(rig, ${num(PIECE.jaw)})) return vec4(headColor(at, rig, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.neck)}) || piece(rig, ${num(PIECE.collar)})) {
    // 襟の奥は、縞が消えて白っぽい皮になる
    vec3 color = headColor(at, rig, plate, dress);
    if (piece(rig, ${num(PIECE.collar)})) color = mix(softColor(at, dress) * 0.9, color, smoothstep(0.3, 0.75, plate.y));
    return vec4(color * (1.0 - 0.14 * smoothstep(0.2, 1.0, folds(at)) * calm(at, 0.006)), 1.0);
  }
  if (piece(rig, ${num(PIECE.claw)})) return vec4(mix(${rgb(0x3a3322)}, ${rgb(0xa79a72)}, plate.y), 1.0);
  if (piece(rig, ${num(PIECE.leg)})) return vec4(legColor(at, tint, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.tail)})) {
    float turn = plate.x * 6.2832;
    float gold = max(stripe(abs(cos(turn)), 0.62, 0.09), stripe(sin(turn), -1.0, 0.12)) * smoothstep(0.15, 0.4, plate.y);
    return vec4(mix(greenAt(at, dress), goldAt(at, dress), gold * mix(0.4, 0.9, dress)), 1.0);
  }
  return vec4(softColor(at, dress) * mix(0.45, 1.0, smoothstep(0.0, 0.5, plate.y)), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.08, 0.0);
  if (rig.x < ${num(PIECE.bridge + 0.5)}) return vec2(0.46, 0.0);
  if (piece(rig, ${num(PIECE.mouth)})) return vec2(0.3, 0.2);
  return vec2(0.55, 0.05);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.shell)})) {
    Scute c = scuteAt(at, plate, vTint.x);
    // 若い個体に残る、板ごとの細かい縦じわ
    float wrinkle = noise(vec2(at.z * 330.0, at.x * 34.0));
    return -0.0014 * (1.0 - smoothstep(0.0, 0.003, c.gap)) + 0.0004 * rings(at, c.gap) * calm(at, 0.0035) + 0.0006 * wrinkle * calm(at, 0.004) * step(0.5, c.kind);
  }
  if (piece(rig, ${num(PIECE.belly)})) return -0.0012 * (1.0 - smoothstep(0.0, 0.003, plateAt(at).x));
  if (piece(rig, ${num(PIECE.lip)})) return -0.0012 * (1.0 - smoothstep(0.0, 0.003, rimScute(at, plate.x, (1.0 - rig.z) * vTint.x).gap));
  if (piece(rig, ${num(PIECE.leg)})) return 0.0015 * smoothstep(0.0, 0.3, legCells(vTint, plate).x) * calm(at, 0.008);
  if (piece(rig, ${num(PIECE.neck)}) || piece(rig, ${num(PIECE.collar)})) return 0.0006 * folds(at) * calm(at, 0.006);
  if (piece(rig, ${num(PIECE.eye)}) || piece(rig, ${num(PIECE.mouth)})) return 0.0;
  return 0.0006 * (cloud(spread(at) * 130.0) - 0.5) * calm(at, 0.005);
}`;

export const MIDORIGAME: ShellPlan = {
  key: 'midorigame',
  build: (mold, level) => buildTurtle(mold, level, SHAPE),
  motion: turtleMotion(SHAPE, { habit: CONFIG.limbs.kinds.slider, tuck: 0.257, strike: 0.075, drop: 0.016, gape: 0.62, flutter: 0, lift: [0.3, 0.1] }),
  surface: SURFACE,
  // 若いほど鮮やかで、大きな雄には黒ずむものがいる
  look: (size, quirk) => ({ dress: 1 - smoothstep(size, 9, 25) * (quirk < 0.35 ? 1 : 0.3), tone: 0.92 + 0.18 * ((quirk * 7.31) % 1) }),
};
