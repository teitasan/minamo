import { MathUtils, type Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import { list, point, SPECKS, tailFlex } from '../numaebi/skin';
import type { ShellPlan } from '../shell/plan';
import { ARM, buildCrayfish, EYE, HINGE, KNUCKLE, LIFTS, LIMB, PIVOTS, SHINS } from './form';

/** ニホンザリガニの色と動き。赤くない茶褐色で、育った雄だけが、大きなはさみを装う */

const is = (part: number) => `(abs(rig.x - ${num(part)}) < 0.5)`;

interface Joints {
  /** 腹の7つの継ぎ目 */
  readonly pivots: readonly Vector3[];
  /** はさみ脚の、肩、ひじ、手首 */
  readonly arm: readonly Vector3[];
  /** 動く指の関節と、開く軸 */
  readonly knuckle: Vector3;
  readonly hinge: Vector3;
  /** 歩く脚の、ひざの先の節と、持ち上げる軸 */
  readonly shins: readonly Vector3[];
  readonly lifts: readonly Vector3[];
  /** 装っていない個体の、はさみの大きさ */
  readonly small: number;
  /** 死骸を押さえるとき、手首を内へ曲げる角度。はさみの長い種ほど小さくしないと、左右が交差する */
  readonly clasp: number;
}
/** ザリガニの動き。アメリカザリガニも使う */
export const crayfishMotion = ({ pivots, arm, knuckle, hinge, shins, lifts, small, clasp }: Joints) => /* glsl */ `
${tailFlex(pivots)}
const vec3 SHOULDER = ${point(arm[0]!)}, ELBOW = ${point(arm[1]!)}, WRIST = ${point(arm[2]!)}, KNUCKLE = ${point(knuckle)}, HINGE = ${point(hinge)};
const vec3 SHINS[4] = ${list(shins)};
const vec3 LIFTS[4] = ${list(lifts)};
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float side = sign(rig.w);
  // 左右を裏返すときの、点の向きと軸の向き
  vec3 flip = vec3(side, 1, 1), turned = vec3(1, side, side);
  float walk = smoothstep(0.015, 0.06, move.y) * (1.0 - smoothstep(0.22, 0.5, move.y));
  float burst = smoothstep(0.2, 0.7, move.y);
  // 尾を打つたびに、腹が開いて閉じる
  float curl = burst * (0.62 + 0.34 * sin(move.x));
  const vec3 Y = vec3(0, 1, 0), X = vec3(1, 0, 0);
  if (${is(LIMB.tail)} || ${is(LIMB.flesh)}) flex(p, n, rig.y, curl, move);
  else if (${is(LIMB.fan)}) {
    // 打つときは、扇をいっぱいに開く
    hinge(p, n, base, Y, -rig.w * (0.1 * burst + 0.012 * sin(move.x * 0.3)));
    flex(p, n, 7.0, curl, move);
  } else if (${is(LIMB.paddle)}) {
    hinge(p, n, base, X, sin(move.x * 1.1 + rig.y * 0.9) * (0.08 + 0.2 * walk) - 0.4 * burst);
    flex(p, n, rig.y, curl, move);
  } else if (${is(LIMB.stylet)}) p = base + (p - base) * smoothstep(0.0, 1.0, look.x);
  else if (${is(LIMB.leg)}) {
    int order = int(rig.y + 0.5);
    // 左右の脚を、前後で少しずつずらして運ぶ。前へ振る間だけ、足先が浮く
    float beat = move.x * 2.4 + rig.y * 1.9 + step(0.0, side) * 3.1416;
    float swing = cos(beat) * 0.2 * walk + 0.012 * sin(move.x * 0.31 + rig.y * 2.0 + side);
    float lift = max(0.0, sin(beat)) * 0.18 * walk + burst * 0.3 * rig.z;
    // 前の2対は先が小さなはさみで、餌をつまんでは、はさみ脚の腕の下をくぐらせて、口の下へ折りたたむ
    float carry = order < 2 ? feed.x * smoothstep(-0.5, 0.7, sin(move.x * 1.3 + rig.y * 3.1416 + side * 0.7854)) : 0.0;
    float shin = carry * smoothstep(0.44, 0.56, rig.z);
    hinge(p, n, SHINS[order] * flip, LIFTS[order] * turned, -2.12 * shin);
    hinge(p, n, SHINS[order] * flip, Y, side * (order == 0 ? 0.86 : 1.11) * shin);
    // 運ぶ途中で足先が底をこすらないように、ひざを上げる
    hinge(p, n, base, LIFTS[order] * turned, lift - (order == 0 ? 0.68 : 0.35) * carry + 0.56 * sin(3.1416 * carry));
    hinge(p, n, base, Y, side * (swing - burst * (0.5 + 0.2 * rig.y) - (order == 0 ? 0.05 : 0.72) * carry));
  } else if (${is(LIMB.mouth)}) {
    // 太い顎脚は、いつも少し動き、食べるときは左右交互に送り込む
    hinge(p, n, base, X, (0.035 * sin(move.x * 0.7 + side * 1.2) + feed.x * 0.12 * sin(move.x * 2.6 + side * 1.6)) * rig.z);
    hinge(p, n, base, Y, side * (0.02 + 0.1 * feed.x * (0.5 + 0.5 * sin(move.x * 2.6 + side))) * rig.z);
  } else if (${is(LIMB.arm)} || ${is(LIMB.hand)} || ${is(LIMB.thumb)}) {
    float idle = sin(move.x * 0.23 + side * 1.3);
    // 片方のはさみで死骸を押さえ、もう片方は添えるだけ
    float hold = feed.y * (side < 0.0 ? 1.0 : 0.4), pull = hold * feed.z;
    if (!${is(LIMB.arm)}) {
      // 雌や若い個体のはさみは、小さい
      float size = mix(${num(small)}, 1.0, look.x);
      p = WRIST * flip + (p - WRIST * flip) * size;
      float open = 0.07 + 0.06 * sin(move.x * 0.17 + side * 2.0) + 0.2 * hold * (1.0 - 0.7 * feed.z);
      if (${is(LIMB.thumb)}) hinge(p, n, (WRIST + (KNUCKLE - WRIST) * size) * flip, HINGE * turned, -open * (1.0 - 0.8 * burst));
      hinge(p, n, WRIST * flip, Y, side * (0.32 * burst + 0.04 * idle - (${num(clasp)} - 0.1 * look.x) * hold - 0.12 * pull));
    }
    // 跳ねるときは、ひじと肩を伸ばして前へそろえる
    if (!${is(LIMB.arm)} || rig.y > 0.5) hinge(p, n, ELBOW * flip, Y, side * (0.14 * burst - 0.03 * idle - 0.12 * hold));
    hinge(p, n, SHOULDER * flip, X, -0.06 * burst - 0.008 * idle - 0.1 * pull);
    hinge(p, n, SHOULDER * flip, Y, -side * (0.52 * burst + 0.025 * idle + 0.03 * walk * sin(move.x * 1.2 + side)));
  } else if (${is(LIMB.feeler)}) {
    float v = rig.z;
    // 触角はいつも探るように揺れ、後ろへ跳ねると前へなびく
    float slow = sin(move.x * 0.27 + side * 1.9 + rig.y), quick = sin(move.x * 0.71 + rig.y * 2.0 - v * 2.0 + side);
    hinge(p, n, base, X, (0.06 * slow + 0.03 * quick) * v);
    hinge(p, n, base, Y, side * (0.09 * slow + 0.04 * quick) * v - side * burst * v * mix(1.7, 0.3, min(1.0, rig.y)) + move.z * 0.2 * v);
  }
  // 引きちぎるたびに、脚を踏ん張ったまま体ごと後ろへ下がる
  p.z -= 0.03 * feed.y * feed.z * (${is(LIMB.leg)} ? 1.0 - rig.z : 1.0);
}`;

const SURFACE = /* glsl */ `
${SPECKS}
/** 殻の地の色。level は背が 0、下の縁が 1 */
vec3 shellColor(vec3 at, float level, float dress) {
  float broad = cloud(vec2(at.z * 15.0 + 4.0, at.y * 16.0 + at.x * 9.0)), fine_ = cloud(vec2(at.z * 70.0, at.y * 70.0 + at.x * 60.0));
  float tone = level + (broad - 0.5) * 0.45;
  vec3 plain = mix(${rgb(0x42280f)}, ${rgb(0x623d17)}, smoothstep(0.05, 0.45, tone));
  plain = mix(plain, ${rgb(0x835a28)}, smoothstep(0.5, 1.0, tone));
  vec3 deep = mix(${rgb(0x30190a)}, ${rgb(0x4e2911)}, smoothstep(0.05, 0.5, tone));
  deep = mix(deep, ${rgb(0x72441d)}, smoothstep(0.55, 1.0, tone));
  return mix(plain, deep, dress * 0.8) * mix(0.8, 1.18, fine_);
}
/** 殻の表の、細かいくぼみ。暗い粒と、そのふちの淡い照り */
float pits(vec3 at, vec2 plate) { return specks(vec2(at.z * 150.0, plate.x * 90.0), 0.2); }
/** 下を向いた面ほど 1。管の u から求める */
float beneath(vec2 plate) { return smoothstep(0.15, -0.6, sin(plate.x * 6.2832)); }
vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z;
  float level = abs(plate.x * 2.0 - 1.0);
  vec3 pale = ${rgb(0x9fa79c)}, cream = ${rgb(0xc9bf9e)}, brown = ${rgb(0x5c4527)};
  if (part(rig, ${num(LIMB.eye)})) {
    vec3 d = normalize((at - vec3(${num(EYE.x)} * sign(at.x), ${num(EYE.y)}, ${num(EYE.z)})) * vec3(sign(at.x), 1.0, 1.0));
    float r = acos(clamp(dot(d, normalize(vec3(0.75, 0.2, 0.62))), -1.0, 1.0));
    vec3 ring = mix(${rgb(0x0c0909)}, ${rgb(0x8d7547)}, smoothstep(1.2, 1.28, r));
    return vec4(mix(ring, ${rgb(0x4d4630)}, smoothstep(1.42, 1.6, r)), 1.0);
  }
  if (part(rig, ${num(LIMB.leg)})) {
    float place = rig.z * 4.0;
    float knee = ridge(place - floor(place + 0.5), 0.1) * step(0.5, place) * step(place, 3.4);
    vec3 color = mix(${rgb(0x8f7444)}, ${rgb(0x6a5230)}, cloud(vec2(rig.z * 24.0, rig.y * 7.0 + plate.x * 4.0)));
    // 付け根ほど青みを帯びて淡く、足先は橙がかる
    color = mix(color, pale, (1.0 - smoothstep(0.1, 0.45, rig.z)) * 0.55);
    color = mix(color, ${rgb(0xb07a3e)}, smoothstep(0.78, 0.95, rig.z) * 0.75);
    // 節の表に、細かい褐色の点が散る
    color = mix(color, ${rgb(0x33220f)}, specks(vec2(rig.z * 52.0, plate.x * 13.0 + rig.y * 5.0), 0.3) * 0.75 * smoothstep(0.08, 0.25, rig.z) * (1.0 - smoothstep(0.8, 0.95, rig.z)));
    return vec4(mix(color, ${rgb(0xa8925f)}, knee * 0.35), 1.0);
  }
  if (part(rig, ${num(LIMB.arm)}) || part(rig, ${num(LIMB.hand)}) || part(rig, ${num(LIMB.thumb)})) {
    float under = beneath(plate);
    float mottle = cloud(vec2(at.z * 42.0 + at.x * 25.0, plate.x * 9.0));
    if (part(rig, ${num(LIMB.arm)})) {
      vec3 color = shellColor(at, 0.2 + 0.5 * mottle, dress);
      // 腕の下は青灰色で、ひじに近いほど褐色になる
      color = mix(color, pale, under * (rig.y < 0.5 ? 0.85 : 0.5));
      if (rig.y < 0.5) color = mix(color, pale, (1.0 - smoothstep(0.3, 0.75, rig.z)) * 0.6);
      float end = rig.z > 1.5 ? 1.0 : 0.0;
      color = mix(color, ${rgb(0xc08a48)}, end * 0.7 + (1.0 - end) * smoothstep(0.9, 1.0, rig.z) * 0.6);
      return vec4(color * (1.0 - 0.45 * (1.0 - end) * ridge(rig.z - (rig.y < 0.5 ? 0.32 : 0.04), 0.035)), 1.0);
    }
    float t = rig.z;
    vec3 color = mix(${rgb(0x5a4122)}, ${rgb(0x7f5528)}, smoothstep(0.25, 0.75, mottle));
    color = mix(color, ${rgb(0x4b2f1b)}, dress * 0.45 * (1.0 - smoothstep(0.5, 0.8, t)));
    // 指の先へ橙がかり、裏は黄土色
    color = mix(color, ${rgb(0xa5632c)}, smoothstep(0.42, 0.9, t) * 0.75);
    color = mix(color, ${rgb(0xb58a50)}, under * 0.75);
    color = mix(color, ${rgb(0xcfb47c)}, specks(vec2(t * 24.0, plate.x * 17.0 + rig.x), 0.17) * 0.24 * (1.0 - smoothstep(0.75, 0.9, t)));
    // 噛み合わせの縁は、淡い歯が並ぶ
    float inner = part(rig, ${num(LIMB.hand)}) ? ridge(plate.x - 0.5, 0.075) * step(0.53, t) : max(ridge(plate.x, 0.085), ridge(plate.x - 1.0, 0.085)) * step(0.5, t);
    color = mix(color, ${rgb(0xdcc698)}, inner * 0.8);
    color *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.06, t)) * step(rig.x, 4.5);
    return vec4(mix(color, ${rgb(0xe0b273)}, smoothstep(0.93, 0.99, t)), 1.0);
  }
  if (part(rig, ${num(LIMB.feeler)})) {
    // 細かい節ごとの縞
    float ring = sin(rig.z * 330.0) * (1.0 - smoothstep(0.003, 0.009, fwidth(rig.z)));
    return vec4(mix(${rgb(0x5d4a2c)}, ${rgb(0x9a8658)}, smoothstep(0.0, 0.8, rig.z)) * (0.88 + 0.2 * ring), 1.0);
  }
  if (part(rig, ${num(LIMB.fan)})) {
    float v = rig.z;
    vec3 color = shellColor(at, 0.35, dress);
    float across = abs(abs(plate.x - 0.5) * 2.0 - 0.5) * 2.0;
    color = mix(color, ${rgb(0x8c6233)}, 0.45 * step(0.5, abs(rig.w)) + 0.2);
    color *= 1.0 - 0.14 * smoothstep(0.3, 0.8, abs(sin(plate.x * 40.0))) * smoothstep(0.1, 0.4, v) * step(0.5, abs(rig.w));
    // 真ん中の板も、先の近くに横の継ぎ目がある
    color *= 1.0 - 0.35 * ridge(v - 0.62, 0.012) * step(abs(rig.w), 0.5);
    // 外の板には、横に一本の継ぎ目。真ん中の筋は、どの板にもある
    color *= 1.0 - 0.45 * ridge(v - 0.68, 0.014) * step(1.5, abs(rig.w)) - 0.3 * ridge(across, 0.07) * step(0.5, abs(rig.w));
    color = mix(color, ${rgb(0xb79a68)}, beneath(plate) * 0.5);
    // 縁は淡い毛で縁取られる
    float rim = max(smoothstep(0.87, 0.94, v), smoothstep(0.9, 0.98, across) * smoothstep(0.35, 0.6, v) * 0.8);
    return vec4(mix(color, ${rgb(0xd6bd86)}, rim * 0.85 * step(rig.y, 0.5)), 1.0);
  }
  if (part(rig, ${num(LIMB.paddle)}) || part(rig, ${num(LIMB.stylet)})) return vec4(mix(pale, cream, 0.3 + 0.4 * rig.z) * 0.86, 1.0);
  if (part(rig, ${num(LIMB.hip)})) {
    // 脚の付け根は青みを帯びた灰白色で、節の継ぎ目だけ暗い
    float gap = ridge(rig.z - 0.52, 0.045) + (1.0 - smoothstep(0.02, 0.14, rig.z));
    vec3 color = mix(cream, pale, smoothstep(0.1, 0.7, rig.z)) * mix(0.86, 1.08, cloud(at.xz * 60.0));
    return vec4(mix(color, ${rgb(0x5b5540)}, min(1.0, gap) * 0.75), 1.0);
  }
  if (part(rig, ${num(LIMB.mouth)})) {
    vec3 color = mix(pale, ${rgb(0x7d6d47)}, smoothstep(0.3, 0.9, rig.z) * 0.7 + 0.15 * cloud(at.xz * 70.0));
    // 内側の縁に、短い毛が並ぶ
    float hair = ridge(plate.x - 0.5, 0.14) * cloud(vec2(rig.z * 60.0, plate.x * 9.0));
    color = mix(color, ${rgb(0x5a4a2c)}, hair * 0.6);
    return vec4(color * (1.0 - 0.4 * ridge(fract(rig.z * 3.0) - 0.04, 0.05)), 1.0);
  }
  if (part(rig, ${num(LIMB.stalk)})) {
    vec3 color = mix(${rgb(0x5d5638)}, pale, beneath(plate) * 0.6);
    color *= 1.0 - 0.45 * (1.0 - rig.y) * ridge(fract(rig.z * 3.0 + 0.5) - 0.5, 0.07);
    return vec4(mix(color, ${rgb(0x9a8250)}, rig.y * 0.65), 1.0);
  }
  if (part(rig, ${num(LIMB.flesh)})) {
    float rise = sin(plate.x * 6.2832);
    float at_ = rig.z;
    if (at_ < 0.2) {
      // 口のまわりと、触角の付け根のあいだ。奥ほど陰になる
      return vec4(mix(${rgb(0x4a452f)}, pale, smoothstep(0.13, 0.2, at_) * smoothstep(0.1, -0.5, rise)) * mix(0.75, 1.1, cloud(at.xy * 60.0)), 1.0);
    }
    if (rig.y < 0.45) {
      // 胸の板。真ん中の溝と、脚ごとの継ぎ目が陰になる
      vec3 color = mix(cream, pale, smoothstep(0.02, 0.07, abs(at.x))) * mix(0.8, 1.05, cloud(at.xz * 50.0));
      color *= 1.0 - 0.45 * ridge(fract((at_ - 0.262) * 18.2) - 0.5, 0.16) * smoothstep(0.24, 0.27, at_);
      return vec4(color * (1.0 - 0.4 * ridge(at.x, 0.004)), 1.0);
    }
    // 腹は灰色の薄い膜で、節の継ぎ目に白い板が横に渡る
    vec3 skin = mix(${rgb(0x7f7a62)}, ${rgb(0x9b9278)}, cloud(at.xz * vec2(30.0, 60.0)));
    float bar = ridge(fract(rig.y) - 0.52, 0.12);
    vec3 color = mix(skin, ${rgb(0xcdc7ae)}, bar * 0.85);
    color *= 1.0 - 0.35 * ridge(fract(rig.y) - 0.8, 0.08);
    // 腸が、膜を透けて見える
    return vec4(color * (1.0 - 0.3 * ridge(at.x, 0.007) * (1.0 - bar)) * smoothstep(0.4, -0.2, rise), 1.0);
  }
  if (part(rig, ${num(LIMB.trunk)})) {
    vec3 color = shellColor(at, level, dress);
    // 下の縁は、青灰色にあせる
    color = mix(color, pale, smoothstep(0.8, 0.98, level) * 0.45);
    float dots = pits(at, plate);
    color = mix(color, ${rgb(0xa58f5c)}, dots * 0.1);
    color *= 1.0 - 0.45 * ridge(rig.y, 0.004) - 0.18 * ridge(rig.y - 0.006, 0.012);
    // 背の後ろ半分に、縦に2本の浅い溝。心臓の上の細長い区画を分ける
    color *= 1.0 - 0.3 * ridge(abs(at.x) - 0.017 - 1.6 * (s - 0.44) * (s - 0.44), 0.0022) * step(0.0, rig.y) * step(0.0, at.y);
    // 額角の縁と、目のくぼみの縁は淡い
    float brim = (1.0 - smoothstep(0.003, 0.0085, rig.z)) * (1.0 - smoothstep(0.35, 0.6, level));
    color = mix(color, ${rgb(0x9a7f4a)}, brim * 0.6);
    color = mix(color, ${rgb(0xc98d4c)}, (1.0 - smoothstep(0.004, 0.02, s)) * 0.8);
    // 腹との継ぎ目は、暗く沈む
    color *= 1.0 - 0.5 * smoothstep(0.511, 0.518, s);
    return vec4(color * (gl_FrontFacing ? 1.0 : 0.5), 1.0);
  }
  // 腹節。前の縁は前の節の陰になり、後ろの縁は細く淡い。側板は明るい茶色
  float rear = rig.z;
  vec3 color = shellColor(at, level * 0.7, dress);
  color = mix(color, ${rgb(0x855a2b)}, smoothstep(0.6, 0.85, level) * 0.7);
  color = mix(color, ${rgb(0x33251a)}, ridge(rear - 0.66, 0.16) * 0.4 * (1.0 - smoothstep(0.45, 0.7, level)));
  color *= mix(0.42, 1.0, smoothstep(0.02, 0.3, rear));
  color = mix(color, ${rgb(0xb3975f)}, smoothstep(0.94, 0.98, rear) * 0.24);
  color = mix(color, ${rgb(0xc2a266)}, smoothstep(0.93, 0.99, level) * 0.6);
  return vec4(mix(color, ${rgb(0xa58f5c)}, pits(at, plate) * 0.12) * (gl_FrontFacing ? 1.0 : 0.6), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(LIMB.eye)})) return vec2(0.1, 0.0);
  if (part(rig, ${num(LIMB.fan)}) || part(rig, ${num(LIMB.paddle)})) return vec2(0.42, 0.35);
  if (part(rig, ${num(LIMB.flesh)}) || part(rig, ${num(LIMB.hip)})) return vec2(0.4, 0.1);
  return vec2(0.42, 0.04);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  float s = 0.5 - at.z;
  if (part(rig, ${num(LIMB.trunk)})) return -0.0016 * ridge(rig.y, 0.005) + 0.0012 * (1.0 - smoothstep(0.003, 0.009, rig.z)) * step(s, 0.1);
  if (part(rig, ${num(LIMB.tail)})) return -0.0012 * ridge(rig.z - 0.32, 0.05);
  if (part(rig, ${num(LIMB.hand)}) || part(rig, ${num(LIMB.thumb)})) return 0.0006 * specks(vec2(rig.z * 24.0, plate.x * 17.0 + rig.x), 0.17);
  if (part(rig, ${num(LIMB.arm)})) return 0.0014 * (cloud(vec2(at.z * 60.0, plate.x * 14.0)) - 0.5);
  if (part(rig, ${num(LIMB.fan)})) return 0.0006 * sin(plate.x * 80.0) * smoothstep(0.1, 0.4, rig.z) * step(0.5, abs(rig.w)) - 0.001 * ridge(rig.z - 0.68, 0.014) * step(1.5, abs(rig.w));
  if (part(rig, ${num(LIMB.flesh)}) && rig.y > 0.45) return 0.004 * ridge(fract(rig.y) - 0.52, 0.12);
  return 0.0;
}`;

const { smoothstep } = MathUtils;

export const NIHONZARIGANI: ShellPlan = {
  key: 'nihonzarigani',
  build: buildCrayfish,
  motion: crayfishMotion({ pivots: PIVOTS, arm: ARM, knuckle: KNUCKLE, hinge: HINGE, shins: SHINS, lifts: LIFTS, small: 0.76, clasp: 0.92 }),
  surface: SURFACE,
  look(size, quirk) {
    const male = quirk < 0.45;
    return { dress: male ? smoothstep(size, 4.6, 5.6) : 0, tone: 0.88 + 0.24 * ((quirk * 7.31) % 1) };
  },
};
