import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** ワカサギの色と模様。透けるような淡い黄褐色の背と、銀の体側。その境を、青紫に光る筋が走る。季節や雌雄で色は変わらない */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.135, 0.01, q.x) * past(0.04, 0.01, q.y);
  return max(past(0.005, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁 */
float cheekEdge(float y) { float d = y + 0.006; return 0.126 - (d > 0.0 ? 7.0 : 9.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.836, 0.866, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.88, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1700.0))); }
/** 背と体側の境。青紫に光る筋の芯 */
float seam(vec4 q) { return q.y - 0.027 + 0.026 * smoothstep(0.42, 0.86, q.x); }
/** 皮の下に散る、細かな黒い点。背に多く、鼻先にも並ぶ */
float freckles(vec4 q) {
  vec2 p = q.xz * vec2(230.0, 260.0);
  vec2 cell = floor(p);
  vec2 off = vec2(hash(cell), hash(cell + 7.0)) * 0.6 + 0.2;
  float seen = step(0.45, hash(cell + 3.0));
  return seen * (1.0 - smoothstep(0.1, 0.3, length(fract(p) - off)));
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.05, q.w)) * (1.0 - smoothstep(0.18, 0.36, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00042 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  float gill = gillGap(q);
  h -= 0.0008 * ridge(gill - 0.0025, 0.003) * (1.0 - past(0.045, 0.01, q.y));
  h -= 0.0004 * ridge(q.x - cheekEdge(q.y), 0.0026) * (1.0 - past(0.026, 0.008, q.y)) * past(-0.04, 0.008, q.y) * headBone(q);
  float lip = overLip(q);
  h -= 0.0016 * ridge(lip, 0.0018) * mouth(q);
  h -= 0.0005 * ridge(lip - 0.0065, 0.0016) * mouth(q) * past(0.01, 0.005, q.x);
  h -= 0.0014 * (ridge(length(q.xy - vec2(0.032, 0.0145)), 0.0024) + ridge(length(q.xy - vec2(0.039, 0.0175)), 0.0022));
  h -= 0.0005 * ridge(eyeGap(q) - 1.18, 0.08);
  return h + (1.0 - on) * 0.0002 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。背は透けて鈍く、体側は鏡のように返す */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.34, mix(0.42, 0.24, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.2, 0.36, vLevel) * (1.0 - 0.35 * smoothstep(0.8, 0.98, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.05, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.8 + 0.2 * plate.z) + cover * 0.95));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  // えらの縁の陰は、のどの側では淡い
  float shade = 1.0 - mix(0.16, 0.36, smoothstep(0.015, 0.05, q.w)) * ridge(gillGap(q) - 0.003, 0.0034) * (1.0 - past(0.045, 0.012, q.y));
  shade *= 1.0 - 0.2 * ridge(q.x - cheekEdge(q.y), 0.0026) * (1.0 - past(0.026, 0.008, q.y)) * past(-0.04, 0.008, q.y) * headBone(q);
  shade *= 1.0 - 0.62 * ridge(overLip(q), 0.002) * mouth(q);
  shade *= 1.0 - 0.7 * (ridge(length(q.xy - vec2(0.032, 0.0145)), 0.0023) + ridge(length(q.xy - vec2(0.039, 0.0175)), 0.0021));
  return shade * mix(0.5, 1.0, smoothstep(0.92, 1.22, eyeGap(q)));
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xd3d8d6)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこの重なり。写真では、後ろの縁が三日月形に淡く光る */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.98 + (plate.z - 0.5) * 0.08) * mix(1.0 - 0.2 * deep, 1.07, smoothstep(0.24, 0.7, plate.x)) * mix(1.0 - 0.32 * deep, 1.0, smoothstep(0.0, 0.17, plate.y));
  return mix(1.0, tone, scaled(q));
}
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 44.0, q.z * 56.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.05 + (mottle - 0.5) * 0.03;
  // 背は、身の色が透ける黄みの褐色。真ん中の線だけ濃い
  vec3 color = mix(${rgb(0x565236)}, ${rgb(0x8d8a63)}, smoothstep(0.0, 0.17, level));
  color = mix(color, ${rgb(0xa9aa8d)}, smoothstep(0.12, 0.27, level));
  float freckle = freckles(q) * (1.0 - smoothstep(0.2, 0.34, level));
  color = mix(color, ${rgb(0x2f2d20)}, freckle * 0.5);
  float side = past(-0.001, 0.005, -seam(q));
  color = mix(color, ${rgb(0xdbe3e6)}, side);
  color = mix(color, ${rgb(0xf0f4f4)}, smoothstep(0.4, 0.6, level));
  color = mix(color, ${rgb(0xfaf9f4)}, smoothstep(0.7, 0.9, level));
  // 体側の上の縁を、青紫に光る筋が尾まで走る。すぐ上は暗く締まる
  float run = past(0.17, 0.03, q.x) * (1.0 - past(0.85, 0.02, q.x));
  // 一枚ずつのうろこで照りがちがい、尾へ向かって紫に寄る
  vec4 plate = scales(lattice(q));
  float glint = mix(1.0, 0.55 + 0.75 * plate.z, scaled(q)) * smoothstep(0.1, 0.6, plate.x + 0.35);
  color = mix(color, ${rgb(0x55586a)}, ridge(seam(q) - 0.005, 0.0036) * run * 0.55);
  color = mix(color, mix(${rgb(0x86a6f2)}, ${rgb(0xb09ae6)}, smoothstep(0.35, 0.8, q.x)), min(1.0, ridge(seam(q) + 0.002, 0.0046) * run * glint));
  // その下は、いちばん明るい銀。うすい桃色が差す
  color = mix(color, ${rgb(0xfdfbff)}, ridge(seam(q) + 0.0125, 0.0065) * run * 0.8);
  color = mix(color, ${rgb(0xefd9ea)}, ridge(seam(q) + 0.022, 0.008) * run * glint * 0.45);
  color *= netting(q, 1.0 - smoothstep(0.55, 0.85, level) * 0.6);
  // 頭の上は透けた飴色で、えらぶたは銀の板
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, mix(${rgb(0x6f6748)}, ${rgb(0xa29a76)}, mottle), head * (1.0 - smoothstep(0.24, 0.4, vLevel)) * 0.8);
  color = mix(color, ${rgb(0xe9eef0)}, head * smoothstep(0.36, 0.5, vLevel) * past(0.04, 0.015, q.x) * 0.75);
  color = mix(color, ${rgb(0xe4cfd6)}, head * ridge(length((q.xy - vec2(0.14, -0.012)) * vec2(1.0, 0.7)), 0.018) * 0.4);
  // 口先とあごの先は、細かな点で薄黒い
  float snout = 1.0 - smoothstep(0.004, 0.036, q.x);
  color = mix(color, ${rgb(0x7d765a)}, snout * 0.55);
  color = mix(color, ${rgb(0x2f2d20)}, freckles(q) * snout * 0.5);
  color = mix(color, rootColor(q), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at * vec2(at.x > 0.0 ? 0.92 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  // 虹彩は銀。上の縁だけ暗い
  vec3 iris = mix(${rgb(0xe0e6e6)}, ${rgb(0xfbfcf6)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0x5f6258)}, smoothstep(0.45, 0.98, sin(angle)) * 0.75);
  vec3 color = mix(${rgb(0xe6dfb8)}, iris, smoothstep(0.59, 0.64, r));
  color = mix(vec3(0.003), color, smoothstep(0.54, 0.58, r));
  return mix(color, ${rgb(0x585c58)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isFat = step(5.5, kind);
  // どのひれも、ほとんど透けた薄い膜。尾びれの縁だけ、うっすら黒ずむ
  vec3 web = mix(${rgb(0xe6e8de)}, ${rgb(0xd2cfb4)}, isTail);
  vec3 bone = mix(${rgb(0xbabca8)}, ${rgb(0x9e9a7c)}, isTail);
  float rim = isTail * smoothstep(0.6, 1.0, v);
  web = mix(web, ${rgb(0x6d6a58)}, rim * 0.5);
  bone = mix(bone, ${rgb(0x5c5946)}, rim * 0.5);
  float film = mix(0.3, 0.42, isTail);
  vec4 color = vec4(mix(web, bone, ray), max(film, ray * 0.62));
  return mix(color, vec4(mix(${rgb(0x9c9977)}, ${rgb(0xc6c4ab)}, v), 0.8), isFat);
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.3 * cos(6.2832 * (glance * 1.0 + vec3(0.12, 0.34, 0.6))); }`;

export const WAKASAGI: FishPlan = {
  key: 'wakasagi',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.84, eye: 1.3, grown: [0.3, 1], deepen: 0, anal: [1, 1], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.4, gleam: 0.22 },
  scales: { size: 0.0158, shrink: 0.005 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  look: (_, quirk) => ({ dress: 0, tone: 0.94 + 0.12 * ((quirk * 7.31) % 1) }),
};
