import { MathUtils, type Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { LIMB, NUMA, type Shrimp } from './form';

/** ヌマエビの色と動き。ふだんは透けた体に細かい褐色の点が散り、装うと、卵を抱えた暗い色の雌になる */

export const point = ({ x, y, z }: Vector3) => `vec3(${[x, y, z].map(num).join()})`;
export const list = (points: readonly Vector3[]) => `vec3[${points.length}](${points.map(point).join()})`;
const is = (part: number) => `(abs(rig.x - ${num(part)}) < 0.5)`;

/** 尾の長い甲殻類の、腹の曲げ方。pivots は頭の側から7つの継ぎ目 */
export const tailFlex = (pivots: readonly Vector3[]) => /* glsl */ `
const vec3 PIVOTS[7] = ${list(pivots)};
/** 跳ねるときに、節ごとに折れ曲がる角度 */
const float CURL[7] = float[7](0.12, 0.26, 0.46, 0.52, 0.5, 0.42, 0.3);
/** 腹の節を、尾の側から順に曲げる。node は何番目の節か */
void flex(inout vec3 p, inout vec3 n, float node, float curl, vec3 move) {
  for (int k = 6; k >= 0; k--) {
    float share = smoothstep(float(k) + 0.25, float(k) + 0.75, node);
    if (share <= 0.0) continue;
    hinge(p, n, PIVOTS[k], vec3(0, 1, 0), -move.z * 0.085 * share);
    hinge(p, n, PIVOTS[k], vec3(1, 0, 0), -(CURL[k] * curl + 0.008 * sin(move.x * 0.4 - float(k))) * share);
  }
}`;

/** 小さなエビの動き。スジエビも使う */
export const shrimpMotion = ({ pivots, elbows, wrists, claws, arm }: Shrimp) => /* glsl */ `
${tailFlex(pivots)}
const vec3 ELBOWS[${elbows.length}] = ${list(elbows)};
const vec3 WRISTS[${wrists.length}] = ${list(wrists)};
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float side = sign(rig.w);
  vec3 flip = vec3(side, 1, 1);
  float walk = smoothstep(0.015, 0.06, move.y) * (1.0 - smoothstep(0.22, 0.5, move.y));
  float burst = smoothstep(0.2, 0.7, move.y);
  // 尾を打つたびに、腹が開いて閉じる
  float curl = burst * (0.68 + 0.32 * sin(move.x));
  const vec3 Y = vec3(0, 1, 0), X = vec3(1, 0, 0), Z = vec3(0, 0, 1);
  if (${is(LIMB.tail)} || ${is(LIMB.flesh)}) flex(p, n, rig.y, curl, move);
  else if (${is(LIMB.eggs)}) {
    // 卵を抱えていなければ、体の中へ縮める
    p = base + (p - base) * smoothstep(0.0, 1.0, look.x);
    flex(p, n, rig.y, curl, move);
  } else if (${is(LIMB.fan)}) {
    hinge(p, n, base, Y, -rig.w * (0.16 * burst + 0.02 * sin(move.x * 0.3)));
    flex(p, n, 7.0, curl, move);
  } else if (${is(LIMB.paddle)}) {
    // 泳ぐ脚は、後ろから前へ順に波打つ
    float beat = sin(move.x * 1.5 + rig.y * 0.9) * (0.1 + 0.3 * walk);
    hinge(p, n, base, X, beat - 0.5 * burst);
    flex(p, n, rig.y, curl, move);
  } else if (${is(LIMB.leg)}) {
    // 左右の脚を、前後で少しずつずらして運ぶ。前へ振る間だけ、足先が浮く
    float beat = move.x * 3.0 + rig.y * 2.1 + step(0.0, side) * 3.1416;
    float swing = side * cos(beat) * 0.2 * walk + 0.02 * sin(move.x * 0.31 + rig.y * 2.0 + side);
    float lift = max(0.0, sin(beat)) * 0.2 * walk;
    hinge(p, n, base, Z, side * (lift + 0.25 * burst * rig.z));
    hinge(p, n, base, Y, swing - side * burst * (0.5 + 0.35 * rig.y));
  } else if (${is(LIMB.palp)} || ${is(LIMB.brush)}) {
    int order = int(rig.y + 0.5);
    float v = ${is(LIMB.brush)} ? 1.0 : rig.z;
    if (order < ${claws}) {
      // 4本のはさみ脚が、順に底をつまんでは口へ運ぶ。ふだんは、たまに先を持ち上げるだけ
      float turn = move.x * 2.1 + rig.y * 3.1416 + side * 0.7854;
      float idle = pow(0.5 + 0.5 * sin(move.x * 0.55 + rig.y * 2.3 + side * 1.4), 3.0) * 0.16;
      float carry = mix(idle, smoothstep(-0.65, 0.65, sin(turn)), feed.x) * (1.0 - burst);
      hinge(p, n, WRISTS[order] * flip, X, 2.0 * carry * smoothstep(0.62, 0.72, v));
      hinge(p, n, ELBOWS[order] * flip, X, (0.6 * carry - 0.9 * burst) * smoothstep(0.28, 0.38, v));
      hinge(p, n, base, X, -0.85 * carry + 0.15 * burst);
      hinge(p, n, base, Y, side * (0.06 * sin(move.x * 0.53 + side) - 0.3 * carry + feed.x * 0.12 * sin(move.x * 0.37 + rig.y)));
    } else {
      // 顎脚は、届いた餌を細かく送り込む
      hinge(p, n, base, X, (0.05 * sin(move.x * 0.9 + side * 1.2) + feed.x * 0.13 * sin(move.x * 2.9 + side * 1.6)) * v);
      hinge(p, n, base, Y, side * 0.1 * feed.x * sin(move.x * 2.3) * v);
    }
  } ${arm.length ? /* glsl */ `else if (${is(LIMB.arm)}) {
    const vec3 ARM[5] = ${list(arm)};
    float idle = sin(move.x * 0.23 + side * 1.3);
    if (rig.y > 4.5) hinge(p, n, ARM[3] * flip, Y, -side * (0.1 + 0.08 * sin(move.x * 0.17 + side * 2.0)) * (1.0 - 0.7 * burst));
    float wrist = smoothstep(1.93, 2.07, rig.y), elbow = smoothstep(0.93, 1.07, rig.y);
    // 大きな餌は、両方のはさみ脚を口の前へ折り曲げて支え、手前へ引く
    float hold = feed.y, pull = hold * feed.z;
    // 跳ねるときは、手首、ひじ、肩を伸ばして前へそろえる
    hinge(p, n, ARM[2] * flip, Y, side * wrist * (0.42 * burst + 0.07 * idle - 0.46 * hold - 0.09 * pull));
    hinge(p, n, ARM[1] * flip, Y, side * elbow * (0.62 * burst - 0.05 * idle - 0.05 * hold));
    hinge(p, n, base, X, -0.05 * burst - 0.012 * idle + 0.12 * hold - 0.14 * pull);
    hinge(p, n, base, Y, -side * (0.86 * burst + 0.05 * idle + 0.03 * walk * sin(move.x * 1.5 + side)));
  } ` : ''}else if (${is(LIMB.feeler)}) {
    float v = rig.z;
    // 触角はいつも探るように揺れ、後ろへ跳ねると前へなびく
    float slow = sin(move.x * 0.27 + side * 1.9 + rig.y), quick = sin(move.x * 0.71 + rig.y * 2.0 - v * 2.0 + side);
    hinge(p, n, base, X, (0.07 * slow + 0.03 * quick) * v);
    hinge(p, n, base, Y, side * (0.09 * slow + 0.04 * quick) * v - side * burst * v * mix(1.9, 0.5, min(1.0, rig.y)) + move.z * 0.2 * v);
  }
  // 引きちぎるたびに、脚を踏ん張ったまま体ごと後ろへ下がる
  p.z -= 0.035 * feed.y * feed.z * (${is(LIMB.leg)} ? 1.0 - rig.z : 1.0);
}`;

/** 部位の見分けと、細かい色の粒 */
export const SPECKS = /* glsl */ `bool part(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 細かい色の粒。遠くで細かくなりすぎたら平均の濃さにする */
float specks(vec2 p, float size) {
  vec2 cell = floor(p);
  float grow = size * (0.2 + hash(cell + 3.1));
  // 升目の縁で切れない範囲で、並びをできるだけ崩す
  vec2 centre = cell + 0.5 + (vec2(hash(cell), hash(cell + 7.7)) - 0.5) * (0.96 - 2.0 * grow);
  float blur = max(0.06, max(fwidth(p.x), fwidth(p.y)));
  float dot_ = 1.0 - smoothstep(grow - blur, grow + blur, length(p - centre));
  return mix(dot_, 1.6 * size * size, smoothstep(0.35, 0.9, blur));
}`;

/** 小さなエビの、部位ごとの色 */
interface Paint {
  /** 脚の地の色、脚に散る粒の色、関節の色と、その濃さ */
  readonly limb: number;
  readonly fleck: number;
  readonly knee: number;
  readonly joint: number;
  /** 触角、尾の扇、内臓、身の色 */
  readonly feeler: number;
  readonly fan: number;
  readonly organ: number;
  readonly flesh: number;
  /** 装ったときに、脚や身や扇へ混ぜる色 */
  readonly deep: number;
  /** 虹彩の縁の色 */
  readonly iris: number;
  /** 殻の色と濃さ。vec4 shellTone(vec3 at, vec4 rig, vec2 plate, float level, float dress) と、尾の扇の模様 vec4 fanTone(vec4 color, vec4 rig, vec2 plate, float dress) を書いた GLSL。level は背が 0、下の縁が 1 */
  readonly markings: string;
}

/** 小さなエビの表面。スジエビも使う */
export const shrimpSurface = ({ eye }: Shrimp, { limb, fleck, knee, joint, feeler, fan, organ, flesh, deep, iris, markings }: Paint) => /* glsl */ `
${SPECKS}
/** 頭胸甲の中の、胃や肝臓のかたまり。腹の側にはない */
float organs(vec3 at, vec2 plate) {
  float s = 0.5 - at.z, rise = sin(plate.x * 6.2832);
  float round_ = length(vec2((s - 0.285) / 0.085, (rise - 0.2) / 0.75)) + (cloud(vec2(s * 45.0, rise * 3.0 + sign(at.x) * 4.0)) - 0.5) * 0.35;
  return (1.0 - smoothstep(0.55, 1.05, round_)) * smoothstep(-0.4, -0.1, rise);
}
/** 互い違いに詰まった卵。一粒の中での位置と、粒ごとの乱数 */
vec3 eggAt(float v, float around) {
  vec2 grid = vec2(v * 26.0, around * 20.0);
  grid.y += 0.5 * mod(floor(grid.x), 2.0);
  return vec3(fract(grid) - 0.5, hash(vec2(floor(grid.x), mod(floor(grid.y), 20.0))));
}
${markings}
/** 殻の内側の身。背に沿って暗い腸が通り、腹の側には節ごとの継ぎ目がある */
vec4 fleshTone(vec3 at, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z, rise = sin(plate.x * 6.2832);
  vec3 color = mix(${rgb(flesh)}, ${rgb(flesh)} * 0.72, smoothstep(-0.7, 0.5, rise));
  color = mix(color, ${rgb(deep)}, dress * 0.65) * mix(0.88, 1.08, cloud(vec2(s * 40.0, rise * 6.0)));
  float gut = smoothstep(0.93, 0.985, rise) * past(0.32, 0.03, s) * (1.0 - past(0.8, 0.03, s));
  color = mix(color, ${rgb(0x3a2f1c)}, gut * 0.75);
  float inner = organs(at, plate);
  color = mix(color, ${rgb(organ)}, inner * 0.9);
  // 腹の下は、節ごとの細い板と、そのあいだの薄い膜。胸の下は、真ん中へ狭まる板
  float under = smoothstep(-0.25, -0.75, rise);
  float seam = rig.y > 0.4 ? ridge(fract(rig.y) - 0.5, 0.08) : ridge(fract((s - 0.012) * 29.4) - 0.5, 0.1) * smoothstep(0.215, 0.24, s);
  color *= (1.0 + 0.3 * under) * (1.0 - 0.4 * seam * under);
  color = mix(color, color * 1.18 + 0.03, ridge(fract(rig.y) - 0.62, 0.07) * step(0.4, rig.y) * under);
  color *= 1.0 - 0.3 * ridge(at.x, 0.0035) * under * step(rig.y, 0.45) * smoothstep(0.215, 0.24, s);
  return vec4(color, inner > 0.4 || gut > 0.5 ? 1.0 : 0.75);
}
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  float level = abs(plate.x * 2.0 - 1.0);
  if (part(rig, ${num(LIMB.eye)})) {
    vec3 d = normalize((at - vec3(${num(eye.x)} * sign(at.x), ${num(eye.y)}, ${num(eye.z)})) * vec3(sign(at.x), 1.0, 1.0));
    float r = acos(clamp(dot(d, normalize(vec3(0.86, 0.06, 0.38))), -1.0, 1.0));
    vec3 color = mix(${rgb(0x0e0b09)}, ${rgb(iris)} * 0.6, smoothstep(0.95, 1.15, r));
    color = mix(color, ${rgb(iris)}, smoothstep(1.15, 1.4, r));
    return vec4(mix(color, ${rgb(limb)} * 0.7, smoothstep(1.8, 2.1, r)), 1.0);
  }
  if (part(rig, ${num(LIMB.leg)}) || part(rig, ${num(LIMB.palp)}) || part(rig, ${num(LIMB.arm)})) {
    // 透けた脚に、関節だけ色が付く
    bool walker = part(rig, ${num(LIMB.leg)}), hand = part(rig, ${num(LIMB.arm)});
    float place = min(4.0, rig.z * (walker || hand ? 4.0 : 3.0));
    float bent = ridge(place - floor(place + 0.5), hand ? 0.07 : 0.12) * step(0.5, place) * step(place, walker ? 3.4 : 2.6);
    float turn = plate.x * 6.2832;
    vec3 color = ${rgb(limb)} * mix(0.86, 1.1, cloud(vec2(rig.z * 26.0, rig.y * 7.0 + rig.w)));
    color = mix(color, ${rgb(fleck)}, specks(vec2(rig.z * (hand ? 60.0 : 34.0), plate.x * 5.0 + rig.y * 3.0), 0.3) * 0.7);
    color = mix(color, ${rgb(deep)}, dress * 0.4);
    float tip = walker || hand ? smoothstep(3.7, 4.0, place) * 0.5 : 0.0;
    return vec4(mix(color, ${rgb(knee)}, max(bent, tip) * ${num(joint)}), hand || bent > 0.4 ? 1.0 : 0.75);
  }
  if (part(rig, ${num(LIMB.brush)})) {
    // 毛の束。細い筋のあいだは透ける
    float hair = 0.5 + 0.5 * cos(plate.x * 44.0);
    return vec4(mix(${rgb(0x8f7c50)}, ${rgb(0xd8cda4)}, rig.z), hair > mix(0.2, 0.72, rig.z) ? 0.75 : 0.0);
  }
  if (part(rig, ${num(LIMB.eggs)})) {
    // 一粒ずつの卵。色は粒ごとに少し違う
    vec3 grain = eggAt(rig.z, plate.x);
    vec3 color = mix(${rgb(0x4a3b14)}, ${rgb(0x7d6a30)}, grain.z);
    return vec4(mix(color, ${rgb(0x1a1408)}, smoothstep(0.34, 0.56, length(grain.xy))), 1.0);
  }
  if (part(rig, ${num(LIMB.feeler)})) return vec4(mix(${rgb(feeler)}, ${rgb(0xcdc194)}, smoothstep(0.1, 0.9, rig.z) * 0.7) * (0.86 + 0.14 * sin(rig.z * 260.0) * (1.0 - smoothstep(0.004, 0.012, fwidth(rig.z)))), 1.0);
  if (part(rig, ${num(LIMB.paddle)})) {
    // 泳ぐ脚は淡く透け、真ん中の筋と、付け根の斑だけが濃い
    vec3 color = mix(${rgb(limb)}, ${rgb(fleck)}, 0.5 * ridge(plate.x - 0.5, 0.16) * (1.0 - 0.7 * rig.z) + 0.5 * ridge(rig.z - 0.2, 0.09));
    return vec4(mix(color, ${rgb(deep)}, dress * 0.35), 0.75);
  }
  if (part(rig, ${num(LIMB.scale)})) {
    float rim = smoothstep(0.7, 0.95, level);
    return vec4(mix(${rgb(limb)}, ${rgb(fleck)}, rim * 0.35 + specks(plate * vec2(7.0, 22.0), 0.22) * 0.6), 0.5);
  }
  if (part(rig, ${num(LIMB.fan)})) {
    float v = rig.z;
    float vein = ridge(plate.x - 0.5, 0.05) + 0.3 * ridge(fract(plate.x * 9.0) - 0.5, 0.16) * min(1.0, abs(rig.w));
    vec3 color = mix(${rgb(fan)}, ${rgb(fan)} * 0.62, vein * 0.55);
    color = mix(color, ${rgb(deep)}, dress * mix(0.85, 0.15, smoothstep(0.0, 0.6, v)));
    return fanTone(vec4(color, abs(rig.w) < 0.5 ? 1.0 : 0.75), rig, plate, dress);
  }
  if (part(rig, ${num(LIMB.beak)})) {
    float s = 0.5 - at.z;
    vec3 color = mix(${rgb(limb)}, ${rgb(fleck)}, smoothstep(0.35, 0.9, sin(plate.x * 6.2832)) * 0.55 + specks(vec2(s * 130.0, plate.x * 4.0), 0.26) * 0.5);
    return vec4(mix(color, ${rgb(deep)}, dress * 0.45), 1.0);
  }
  if (part(rig, ${num(LIMB.stalk)})) {
    // 触角の付け根。3つの節の継ぎ目に、暗い輪が入る。脚の付け根（rig.y が 1）は無地
    vec3 color = mix(${rgb(limb)}, ${rgb(fleck)}, (specks(vec2(rig.z * 22.0, plate.x * 9.0), 0.26) * 0.7 + 0.4 * ridge(fract(rig.z * 3.0) - 0.5, 0.1)) * (1.0 - rig.y));
    color *= mix(1.0, 0.72 + 0.4 * smoothstep(0.0, 0.5, plate.y), rig.y);
    return vec4(mix(color, ${rgb(deep)}, dress * 0.35), 1.0);
  }
  if (part(rig, ${num(LIMB.flesh)})) return fleshTone(at, rig, plate, dress);
  vec4 color = shellTone(at, rig, plate, level, dress);
  // 腹節の前の縁は、前の節の陰になる
  if (part(rig, ${num(LIMB.tail)})) color.rgb *= mix(0.68, 1.0, smoothstep(0.0, 0.26, rig.z));
  // 殻の内側は、体の陰になる
  color.rgb *= gl_FrontFacing ? 1.0 : 0.55;
  return color;
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(LIMB.eye)})) return vec2(0.12, 0.0);
  if (part(rig, ${num(LIMB.eggs)})) return vec2(0.3, 0.2);
  if (part(rig, ${num(LIMB.arm)})) return vec2(0.45, 0.2);
  if (part(rig, ${num(LIMB.paddle)}) || rig.x > 10.5) return vec2(0.45, 0.3);
  if (rig.x > 3.5) return vec2(0.45, 0.6);
  return vec2(0.34, 0.3);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  float s = 0.5 - at.z;
  if (part(rig, ${num(LIMB.eggs)})) {
    vec2 q = eggAt(rig.z, plate.x).xy;
    return 0.003 * sqrt(max(0.0, 1.0 - 3.4 * dot(q, q)));
  }
  if (part(rig, ${num(LIMB.fan)})) return 0.0012 * ridge(plate.x - 0.5, 0.06) + 0.0005 * ridge(fract(plate.x * 9.0) - 0.5, 0.2);
  return 0.0004 * (cloud(vec2(s * 90.0, plate.x * 40.0)) - 0.5);
}`;

const { smoothstep } = MathUtils;

export const NUMAEBI: ShellPlan = {
  key: 'numaebi',
  build: NUMA.build,
  motion: shrimpMotion(NUMA),
  surface: shrimpSurface(NUMA, {
    limb: 0xa9a27c, fleck: 0x3f3322, knee: 0xd2a05a, joint: 0.35, feeler: 0x8a5f30, fan: 0xb3ac86, organ: 0x4a3216, flesh: 0xc8c29c, deep: 0x3f3318, iris: 0x4c4636,
    markings: /* glsl */ `
vec4 shellTone(vec3 at, vec4 rig, vec2 plate, float level, float dress) {
  float s = 0.5 - at.z;
  float broad = cloud(vec2(s * 14.0, at.y * 18.0 + sign(at.x) * 3.0));
  float tone = level + (broad - 0.5) * 0.3;
  // 背は褐色を帯び、横と下は水のように淡い
  vec3 pale = mix(${rgb(0x7a6c42)}, ${rgb(0xb4ad86)}, smoothstep(0.1, 0.42, tone));
  pale = mix(pale, ${rgb(0xd3cfb0)}, smoothstep(0.45, 0.95, tone));
  vec3 dark = mix(${rgb(0x33280f)}, ${rgb(0x5f5229)}, smoothstep(0.1, 0.6, tone));
  dark = mix(dark, ${rgb(0x9a8a55)}, smoothstep(0.6, 1.0, tone));
  vec3 color = mix(pale, dark, dress * 0.9);
  // 全身に散る、墨色とさび色の細かい点。点の所は透けない
  float around = (level + 0.12 * sign(at.x)) * 36.0;
  float ink = specks(vec2(s * 165.0, around), 0.29), rust = specks(vec2(s * 88.0 + 3.3, around * 0.55 + 5.1), 0.25);
  color = mix(color, ${rgb(0x2c2419)}, ink * 0.78);
  color = mix(color, ${rgb(0x6e3516)}, rust * 0.75);
  // 背の真ん中の淡い筋。装った雌では、はっきりする
  float back = ridge(at.x, mix(0.0045, 0.0065, dress)) * (1.0 - smoothstep(0.1, 0.2, level));
  color = mix(color, ${rgb(0xe0cb92)}, back * mix(0.5, 0.95, dress));
  if (rig.x > 0.5) {
    // 節の後ろの縁に、淡い橙の帯。側板の下には、さび色の斑
    color = mix(color, ${rgb(0xdcaa62)}, smoothstep(0.86, 0.95, rig.z) * mix(0.7, 0.1, level));
    color = mix(color, ${rgb(0x5a2c15)}, ridge(length(vec2((rig.z - 0.6) * 1.2, (level - 0.86) * 1.6)), 0.17) * 0.55 * step(rig.y, 5.5));
  }
  float solid = max(max(ink, rust), 1.0 - smoothstep(0.2, 0.36, tone));
  // 卵を抱えた腹は、側板を透けて卵が見える
  float brood = dress * step(0.5, rig.x) * step(rig.y, 4.5) * smoothstep(0.6, 0.7, level) * (1.0 - max(ink, rust));
  return vec4(color, brood > 0.5 || max(solid, dress) < 0.5 ? 0.5 : dress > 0.5 ? 1.0 : 0.75);
}
vec4 fanTone(vec4 color, vec4 rig, vec2 plate, float dress) {
  color.rgb = mix(color.rgb, ${rgb(0x3f3322)}, specks(vec2(plate.x * 6.0 + rig.w * 3.0, rig.z * 20.0), 0.3) * 0.7);
  // 先は暗くにじむ
  color.rgb = mix(color.rgb, ${rgb(0x4a3a20)}, smoothstep(0.72, 0.9, rig.z) * (1.0 - smoothstep(0.93, 0.99, rig.z)) * 0.55);
  return color;
}`,
  }),
  look(size, quirk) {
    // 育った雌の一部が、卵を抱える
    const mother = quirk < 0.35;
    return { dress: mother ? smoothstep(size, 1.9, 2.3) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
