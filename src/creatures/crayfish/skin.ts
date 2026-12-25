import { MathUtils } from 'three';
import { num, rgb } from '../fish/glsl';
import { LIMB } from '../nihonzarigani/form';
import { crayfishMotion } from '../nihonzarigani/skin';
import { SPECKS } from '../numaebi/skin';
import type { ShellPlan } from '../shell/plan';
import { ARM, buildCrayfish, EYE, HINGE, KNUCKLE, LIFTS, PIVOTS, SHINS, WRAP } from './form';

/** アメリカザリガニの色と動き。若いうちは緑がかった褐色で、育つと背の黒ずんだ深い赤になり、はさみに鮮やかな赤い粒が並ぶ */

const SURFACE = /* glsl */ `
${SPECKS}
/** 殻から立つ細かい粒。0 から 1 の丸い盛り上がり。遠くで細かくなりすぎたら消す */
float grains(vec2 p, float most) {
  vec2 cell = floor(p);
  float size = mix(0.14, 0.28, hash(cell + 8.7));
  vec2 d = fract(p) - 0.5 - (vec2(hash(cell), hash(cell + 4.5)) - 0.5) * (0.96 - 2.0 * size);
  float round_ = max(0.0, 1.0 - dot(d, d) / (size * size));
  return step(hash(cell + 2.2), most) * round_ * round_ * (1.0 - smoothstep(0.3, 0.8, max(fwidth(p.x), fwidth(p.y))));
}
/** 殻の地の色。level は背が 0、下の縁が 1 */
vec3 shellColor(vec3 at, float level, float dress) {
  float broad = cloud(vec2(at.z * 14.0 + 4.0, at.y * 15.0 + at.x * 9.0)), fine_ = cloud(vec2(at.z * 75.0, at.y * 70.0 + at.x * 60.0));
  float tone = level + (broad - 0.5) * 0.55;
  // 若い個体は、緑がかった褐色に暗い雲形
  vec3 plain = mix(${rgb(0x2f2c18)}, ${rgb(0x5d5530)}, smoothstep(0.05, 0.5, tone));
  plain = mix(plain, ${rgb(0x8b7c4a)}, smoothstep(0.5, 1.0, tone));
  vec3 deep = mix(${rgb(0x5e0a06)}, ${rgb(0xa21406)}, smoothstep(0.0, 0.42, tone));
  deep = mix(deep, ${rgb(0xce2a0c)}, smoothstep(0.4, 0.95, tone));
  return mix(plain, deep, dress) * mix(0.78, 1.2, fine_);
}
/** 頭胸甲の粒の並び。頸溝の後ろと頬に多く、額角と背の真ん中にはない */
float granules(vec3 at, vec3 tint, vec4 rig) {
  float arc = (tint.g - 0.5) * ${num(2 * WRAP * 0.115)};
  float most = mix(0.42, 0.72, smoothstep(0.0, 0.03, rig.y));
  float bare = smoothstep(0.008, 0.02, abs(rig.y)) * smoothstep(0.012, 0.03, rig.z) * smoothstep(0.012, 0.045, abs(arc)) * (1.0 - smoothstep(0.215, 0.25, abs(arc)));
  // 升目が殻の向きにそろって見えないように、傾けてから崩す
  vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * vec2(at.z, arc) * 98.0;
  p += (vec2(noise(p * 0.45), noise(p * 0.45 + 19.0)) - 0.5) * 1.5;
  return grains(p + 31.0, most) * bare;
}
/** 頸溝の後ろの背で、左右の溝がほとんど1本に寄る。この種の目印 */
float seam(vec3 at) {
  float s = 0.5 - at.z, middle_ = (s - 0.42) / 0.09;
  return ridge(abs(at.x) - 0.0016 - 0.016 * middle_ * middle_ * middle_ * middle_, 0.0021) * step(0.0, at.y) * (1.0 - smoothstep(0.02, 0.035, abs(at.x)));
}
/** 下を向いた面ほど 1。管の u から求める */
float beneath(vec2 plate) { return smoothstep(0.15, -0.6, sin(plate.x * 6.2832)); }
/** 縁に並ぶ毛。across は毛の本数を掛けた位置、v は根元から先。遠くでは、短い帯にまとめる */
float hairs(float across, float v) {
  float lash = mix(abs(fract(across) - 0.5) * 2.0, 0.5, smoothstep(0.25, 0.6, fwidth(across)));
  return step(v * mix(0.92, 1.12, hash(vec2(floor(across), 3.0))), 1.0 - lash * 0.85);
}
/** 立体の粒と棘なら 1 */
float knob(vec3 tint) { return 1.0 - tint.r; }

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  float s = 0.5 - at.z;
  float level = abs(plate.x * 2.0 - 1.0);
  vec3 pale = mix(${rgb(0xa39c78)}, ${rgb(0xc98a62)}, dress), cream = mix(${rgb(0xc9bf96)}, ${rgb(0xdca676)}, dress);
  vec3 red = mix(${rgb(0x7d6a38)}, ${rgb(0xcc200a)}, dress), dark = mix(${rgb(0x2c2915)}, ${rgb(0x360608)}, dress), bright = mix(${rgb(0xb0813f)}, ${rgb(0xfa3a10)}, dress);
  if (part(rig, ${num(LIMB.eye)})) {
    vec3 d = normalize((at - vec3(${num(EYE.x)} * sign(at.x), ${num(EYE.y)}, ${num(EYE.z)})) * vec3(sign(at.x), 1.0, 1.0));
    float r = acos(clamp(dot(d, normalize(vec3(0.82, 0.18, 0.54))), -1.0, 1.0));
    // 黒い目のふちを、灰褐色の柄がまぶたのように囲む
    vec3 ring = mix(${rgb(0x08070a)}, ${rgb(0x2a2422)}, smoothstep(0.55, 1.15, r));
    ring = mix(ring, ${rgb(0x9a8464)}, smoothstep(1.24, 1.3, r));
    return vec4(mix(ring, mix(dark, red, 0.35), smoothstep(1.42, 1.6, r)), 1.0);
  }
  if (part(rig, ${num(LIMB.leg)})) {
    float place = rig.z * 4.0;
    float knee = ridge(place - floor(place + 0.5), 0.1) * step(0.5, place) * step(place, 3.4);
    float blot = cloud(vec2(rig.z * 20.0, rig.y * 7.0 + plate.x * 4.0));
    // 上の面は黒ずみ、下の面は明るい赤橙
    vec3 color = mix(mix(red, bright, 0.25), mix(dark, red, 0.35), smoothstep(-0.2, 0.7, sin(plate.x * 6.2832) + (blot - 0.5) * 1.4) * 0.85);
    color = mix(color, pale, (1.0 - smoothstep(0.02, 0.16, rig.z)) * 0.35);
    color = mix(color, mix(bright, cream, 0.2), knee * 0.4);
    // 足先は暗く、短い毛で毛羽立つ
    color = mix(color, ${rgb(0x4a2f1c)}, smoothstep(0.93, 1.0, rig.z) * 0.6);
    return vec4(color * mix(0.85, 1.12, cloud(vec2(rig.z * 70.0, plate.x * 22.0))), 1.0);
  }
  if (part(rig, ${num(LIMB.arm)}) || part(rig, ${num(LIMB.hand)}) || part(rig, ${num(LIMB.thumb)})) {
    float under = beneath(plate);
    float mottle = cloud(vec2(at.z * 38.0 + at.x * 25.0, plate.x * 9.0));
    bool palm = !part(rig, ${num(LIMB.arm)});
    float t = palm ? rig.z : 0.0;
    // 甲は青黒さの混じる暗い赤、裏は明るい赤
    vec3 back = mix(dark, mix(${rgb(0x4a4526)}, ${rgb(0x8e0f0a)}, dress), smoothstep(0.15, 0.6, mottle));
    back = mix(back, ${rgb(0x241a2c)}, dress * 0.35 * smoothstep(0.5, 0.3, mottle));
    vec3 color = mix(back, mix(red, bright, 0.3 + 0.4 * mottle), under * 0.9);
    if (!palm) {
      // 肩に近いほど淡い橙になる
      if (rig.y < 0.5) color = mix(color, mix(red, pale, 0.45), (1.0 - smoothstep(0.12, 0.5, rig.z)) * 0.75);
      color = mix(color, mix(bright, cream, 0.3), smoothstep(0.93, 0.985, rig.z) * 0.75);
      color *= 1.0 - 0.5 * ridge(rig.z - (rig.y < 0.5 ? 0.3 : 0.05), 0.028);
    } else {
      // 指は先へ赤くなり、いちばん先は角のような橙
      color = mix(color, mix(red, dark, 0.3), smoothstep(0.42, 0.8, t) * 0.7 * (1.0 - under));
      color = mix(color, ${rgb(0xd8763a)}, smoothstep(0.945, 0.985, t) * 0.85);
      // 噛み合わせの縁は、淡い歯が並ぶ
      float inner = part(rig, ${num(LIMB.hand)}) ? ridge(plate.x - 0.5, 0.06) : ridge(plate.x, 0.065) + ridge(plate.x - 1.0, 0.065);
      color = mix(color, mix(cream, bright, 0.25), min(1.0, inner) * smoothstep(0.5, 0.56, t) * 0.5);
      // 指の背の筋の両脇に、くぼみの列
      float line_ = abs(plate.x - 0.25);
      color *= 1.0 - 0.35 * ridge(line_ - 0.06, 0.016) * smoothstep(0.5, 0.6, t) * (1.0 - smoothstep(0.85, 0.95, t));
      color *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.05, t)) * step(rig.x, ${num(LIMB.hand + 0.5)});
    }
    // 粒と棘は鮮やかな赤。根元に暗い輪、棘の先は淡い橙
    float high = tint.g;
    vec3 stud = mix(mix(dark, bright, 0.35), bright, smoothstep(0.0, 0.45, high));
    stud = mix(stud, mix(bright, ${rgb(0xffb27a)}, 0.6), smoothstep(0.7, 1.0, high) * mix(0.35, 0.8, tint.b));
    return vec4(mix(color, stud, knob(tint)), 1.0);
  }
  if (part(rig, ${num(LIMB.feeler)})) {
    // 細かい節ごとの縞
    float ring = sin(rig.z * 420.0) * (1.0 - smoothstep(0.002, 0.007, fwidth(rig.z)));
    vec3 color = mix(mix(${rgb(0x5d4a2c)}, ${rgb(0x7a2a18)}, dress), mix(${rgb(0x9a8658)}, ${rgb(0xa8683c)}, dress), smoothstep(0.0, 0.7, rig.z));
    return vec4(color * (0.88 + 0.2 * ring), 1.0);
  }
  if (part(rig, ${num(LIMB.fan)})) {
    float v = rig.z, side = abs(rig.w);
    if (rig.y > 1.5) {
      // 縁の毛。根元は密で、先ほどまばらに切り抜く
      return vec4(mix(${rgb(0x5e3a20)}, ${rgb(0xa87848)}, v), hairs(plate.x * 58.0, v));
    }
    vec3 color = mix(shellColor(at, 0.25, dress), dark, 0.25);
    float across = abs(abs(plate.x - 0.5) * 2.0 - 0.5) * 2.0;
    // 縁へ向かって赤く明るむ
    color = mix(color, red, smoothstep(0.45, 0.95, max(v, across * smoothstep(0.2, 0.5, v))) * 0.7);
    color *= 1.0 - 0.16 * smoothstep(0.3, 0.8, abs(sin(plate.x * 46.0))) * smoothstep(0.1, 0.4, v) * step(0.5, side);
    // 真ん中の板は、先の近くの横の継ぎ目と、その両端の小さな棘
    color *= 1.0 - 0.45 * ridge(v - 0.6, 0.012) * step(side, 0.5);
    // 外の板には、横に一本の継ぎ目。真ん中の筋は、どの板にもある
    color *= 1.0 - 0.5 * ridge(v - 0.66, 0.012) * step(1.5, side);
    color = mix(color, red, 0.5 * ridge(across, 0.06) * step(0.5, side) * smoothstep(0.02, 0.2, v));
    return vec4(mix(color, mix(red, pale, 0.4), beneath(plate) * 0.45), 1.0);
  }
  if (part(rig, ${num(LIMB.paddle)}) || part(rig, ${num(LIMB.stylet)})) return vec4(mix(mix(pale, red, 0.35), cream, 0.3 + 0.4 * rig.z) * 0.86, 1.0);
  if (part(rig, ${num(LIMB.hip)})) {
    // 脚の付け根は淡い橙で、節の継ぎ目だけ暗い
    float gap = ridge(rig.z - 0.52, 0.045) + (1.0 - smoothstep(0.02, 0.14, rig.z));
    vec3 color = mix(cream, mix(red, bright, 0.3), smoothstep(0.15, 1.0, rig.z) * 0.7) * mix(0.82, 1.1, cloud(at.xz * 60.0));
    return vec4(mix(color, dark, min(1.0, gap) * 0.7), 1.0);
  }
  if (part(rig, ${num(LIMB.mouth)})) {
    if (rig.y > 0.5) {
      return vec4(mix(${rgb(0x4e3420)}, ${rgb(0x8f6a40)}, plate.x), hairs(plate.y * 46.0, plate.x));
    }
    vec3 color = mix(mix(pale, red, 0.3), mix(dark, red, 0.55), smoothstep(0.1, 0.7, rig.z + 0.4 * (cloud(at.xz * 60.0) - 0.5)));
    return vec4(color * (1.0 - 0.4 * ridge(fract(rig.z * 3.0) - 0.04, 0.05)), 1.0);
  }
  if (part(rig, ${num(LIMB.stalk)})) {
    // 触角の外の板は、内の縁に淡い毛が付く
    if (rig.y > 1.5) return vec4(mix(mix(dark, red, 0.38), mix(red, cream, 0.2), smoothstep(0.75, 1.0, plate.x) * 0.6), 1.0);
    vec3 color = mix(mix(dark, red, 0.6), mix(red, pale, 0.4), beneath(plate) * 0.7) * mix(0.82, 1.15, cloud(at.xz * 70.0));
    return vec4(mix(color, mix(red, cream, 0.35), rig.y * 0.12), 1.0);
  }
  if (part(rig, ${num(LIMB.flesh)})) {
    float rise = sin(plate.x * 6.2832);
    float at_ = rig.z;
    // 口のまわりと、触角の付け根のあいだ。奥ほど陰になる
    if (at_ < 0.2) return vec4(mix(mix(dark, red, 0.45), pale, smoothstep(0.13, 0.2, at_) * smoothstep(0.1, -0.5, rise) * 0.8) * mix(0.7, 1.1, cloud(at.xy * 60.0)), 1.0);
    if (rig.y < 0.45) {
      // 胸の板。真ん中の溝と、脚ごとの継ぎ目が陰になる
      vec3 color = mix(cream, mix(pale, red, 0.35), smoothstep(0.02, 0.07, abs(at.x))) * mix(0.75, 1.05, cloud(at.xz * 50.0));
      color *= 1.0 - 0.45 * ridge(fract((at_ - 0.272) * 18.6) - 0.5, 0.16) * smoothstep(0.24, 0.27, at_);
      return vec4(color * (1.0 - 0.4 * ridge(at.x, 0.004)), 1.0);
    }
    // 腹は薄い膜で、節の継ぎ目に硬い板が横に渡る
    vec3 skin = mix(mix(${rgb(0x7f7a5c)}, ${rgb(0x8a5a44)}, dress), mix(${rgb(0x9b9278)}, ${rgb(0xb07a5c)}, dress), cloud(at.xz * vec2(30.0, 60.0)));
    float bar = ridge(fract(rig.y) - 0.52, 0.12);
    vec3 color = mix(skin, mix(cream, red, 0.35), bar * 0.85);
    color *= 1.0 - 0.35 * ridge(fract(rig.y) - 0.8, 0.08);
    // 腸が、膜を透けて見える
    return vec4(color * (1.0 - 0.3 * ridge(at.x, 0.007) * (1.0 - bar)) * smoothstep(0.4, -0.2, rise), 1.0);
  }
  if (part(rig, ${num(LIMB.trunk)})) {
    float turn = abs(tint.g - 0.5) * 2.0;
    vec3 color = shellColor(at, turn * 0.95, dress);
    // 頸溝の前は、頬に赤い斑
    color = mix(color, red, 0.35 * smoothstep(0.45, 0.75, cloud(at.zy * 22.0 + 5.0)) * step(rig.y, 0.0) * smoothstep(0.2, 0.45, turn));
    color = mix(color, mix(red, pale, 0.5), smoothstep(0.82, 0.98, turn) * 0.55);
    float dome = granules(at, tint, rig);
    color = mix(color, mix(red, ${rgb(0xe08a5a)}, 0.35 + 0.25 * dress), smoothstep(0.1, 0.8, dome) * 0.6);
    color *= 1.0 - 0.6 * ridge(rig.y, 0.0045);
    color = mix(color, mix(red, pale, 0.35), 0.3 * ridge(rig.y - 0.0125, 0.0035));
    color *= 1.0 - 0.5 * seam(at) * smoothstep(0.004, 0.02, rig.y);
    // 額角の縁と、目のくぼみの縁は、赤く縁取られる
    float brim = (1.0 - smoothstep(0.0035, 0.0095, rig.z)) * (1.0 - smoothstep(0.42, 0.6, turn));
    color = mix(color, mix(red, bright, 0.4), brim * 0.75);
    color = mix(color, bright, (1.0 - smoothstep(0.004, 0.02, s)) * 0.6);
    // 腹との継ぎ目は、暗く沈む
    color *= 1.0 - 0.45 * smoothstep(0.504, 0.512, s);
    color = mix(color, mix(red, bright, 0.5), knob(tint) * smoothstep(0.1, 0.8, tint.g));
    return vec4(color * (gl_FrontFacing ? 1.0 : 0.45), 1.0);
  }
  // 腹節。背は黒ずみ、後ろの縁に赤い帯。前の縁は前の節の陰になり、側板は赤い
  float rear = rig.z;
  vec3 color = shellColor(at, level * 0.75, dress);
  float saddle = (1.0 - smoothstep(0.018, 0.034, abs(at.x) - 0.024 * rear)) * step(0.0, at.y);
  color = mix(color, dark, saddle * 0.75 + 0.1);
  color = mix(color, mix(red, dark, 0.15), smoothstep(0.55, 0.85, level) * 0.65);
  color *= mix(0.35, 1.0, smoothstep(0.02, 0.3, rear));
  color = mix(color, mix(red, bright, 0.25), smoothstep(0.76, 0.86, rear) * mix(0.75, 0.45, saddle));
  color = mix(color, mix(red, pale, 0.45), smoothstep(0.94, 0.99, level) * 0.55);
  // 細かいくぼみ
  color *= 1.0 - 0.22 * specks(vec2(at.z * 130.0, plate.x * 80.0), 0.2) * smoothstep(0.35, 0.5, rear);
  return vec4(color * (gl_FrontFacing ? 1.0 : 0.6), 1.0);
}
vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (part(rig, ${num(LIMB.eye)})) return vec2(0.08, 0.0);
  if (part(rig, ${num(LIMB.fan)}) || part(rig, ${num(LIMB.paddle)})) return vec2(0.38, 0.35);
  if (part(rig, ${num(LIMB.flesh)}) || part(rig, ${num(LIMB.hip)})) return vec2(0.4, 0.1);
  if (part(rig, ${num(LIMB.hand)}) || part(rig, ${num(LIMB.thumb)})) return vec2(0.36, 0.03);
  return vec2(0.46, 0.04);
}
float relief(vec3 at, vec4 rig, vec2 plate) {
  float s = 0.5 - at.z;
  // 粒の位置は、殻に沿った角度 vTint.g で決まる
  if (part(rig, ${num(LIMB.trunk)})) return vTint.r < 0.5 ? 0.0 : 0.0021 * granules(at, vTint, rig) - 0.0016 * ridge(rig.y, 0.005) - 0.0011 * seam(at) * smoothstep(0.004, 0.02, rig.y);
  if (part(rig, ${num(LIMB.tail)})) return -0.0012 * ridge(rig.z - 0.36, 0.05) + 0.0009 * smoothstep(0.74, 0.8, rig.z);
  if (part(rig, ${num(LIMB.hand)}) || part(rig, ${num(LIMB.thumb)})) {
    float finger = smoothstep(0.5, 0.6, rig.z) * (1.0 - smoothstep(0.88, 0.96, rig.z));
    return vTint.r < 0.5 ? 0.0 : finger * (0.0016 * ridge(plate.x - 0.25, 0.035) - 0.001 * ridge(abs(plate.x - 0.25) - 0.06, 0.016)) + 0.0008 * (cloud(vec2(rig.z * 60.0, plate.x * 22.0)) - 0.5);
  }
  if (part(rig, ${num(LIMB.arm)})) return vTint.r < 0.5 ? 0.0 : 0.0014 * (cloud(vec2(at.z * 60.0, plate.x * 14.0)) - 0.5);
  if (part(rig, ${num(LIMB.fan)}) && rig.y < 0.5) return 0.0007 * sin(plate.x * 92.0) * smoothstep(0.1, 0.4, rig.z) * step(0.5, abs(rig.w)) - 0.001 * ridge(rig.z - 0.66, 0.014) * step(1.5, abs(rig.w)) - 0.001 * ridge(rig.z - 0.6, 0.014) * step(abs(rig.w), 0.5);
  if (part(rig, ${num(LIMB.flesh)}) && rig.y > 0.45) return 0.004 * ridge(fract(rig.y) - 0.52, 0.12);
  if (part(rig, ${num(LIMB.stalk)})) return 0.001 * (cloud(at.xz * 90.0) - 0.5);
  return 0.0;
}`;

const { smoothstep } = MathUtils;

export const CRAYFISH: ShellPlan = {
  key: 'crayfish',
  build: buildCrayfish,
  motion: crayfishMotion({ pivots: PIVOTS, arm: ARM, knuckle: KNUCKLE, hinge: HINGE, shins: SHINS, lifts: LIFTS, small: 0.7, clasp: 0.3 }),
  surface: SURFACE,
  // 平たい背が空を映して灰色に見えないように、つやを少し抑える
  wet: [0.14, 0.34],
  // 育つほど赤くなり、はさみも大きくなる。赤みの強さは、個体ごとに少し違う
  look: (size, quirk) => ({ dress: smoothstep(size, 3.5, 8) * (0.82 + 0.18 * ((quirk * 5.17) % 1)), tone: 0.9 + 0.22 * ((quirk * 7.31) % 1) }),
};
