import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { DORSAL_BASE, SHAPE, TAIL_ROOT } from './form';

/** アユの色と模様。ふだんは、オリーブ色のなめらかな背と銀の腹。縄張りをもつ夏の姿では、黄色が全身に強く出る */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.15, 0.012, q.x) * past(0.05, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを、ほぼまっすぐ下りる */
float cheekEdge(float y) { float d = y + 0.004; return 0.136 - (d > 0.0 ? 4.0 : 8.0) * d * d; }
/** えらぶたの骨の継ぎ目。上の丸い板と、下の細い板を分ける */
float coverSeam(vec4 q) { return q.x < cheekEdge(q.y) ? 1.0 : q.y + 0.026 + 0.42 * (q.x - 0.14); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。背の濃さと腹の白さは少し残し、色の切れ目を作らない */
float tailRoot(vec4 q) { return smoothstep(0.812, 0.856, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1500.0))); }
/** 下唇の縁は、あごの真ん中では消える。真下から見ると、左右のあごがひと続きに白い */
float besideChin(vec4 q) { return smoothstep(0.008, 0.018, q.w); }
/** 厚い唇。口の線の上は細い帯、下は幅の広い帯で、口角へ向かって細る */
float upperLip(vec4 q) { float lip = overLip(q); return past(0.0008, 0.0008, lip) * (1.0 - past(mix(0.0075, 0.0055, q.x / 0.1), 0.0012, lip)) * (1.0 - past(0.104, 0.004, q.x)); }
float lowerLip(vec4 q) { float lip = -overLip(q); return past(0.0008, 0.0008, lip) * (1.0 - past(0.0125, 0.002, lip) * besideChin(q)) * (1.0 - past(0.1, 0.006, q.x)); }
/** 胸の後ろの黄色い斑。縦に長く、側線をまたぐ */
float badge(vec4 q, float at, float wide, float tall) {
  float ragged = (cloud(q.xy * 190.0) - 0.5) * 0.5;
  vec2 d = (q.xy - vec2(at + 0.08 * (q.y - 0.02), 0.021)) / vec2(wide, tall);
  return 1.0 - smoothstep(0.62, 1.2, length(pow(abs(d), vec2(1.3))) + ragged);
}
/** 腹の側に透ける、筋肉の節。くの字の細い筋 */
float ribs(vec4 q) {
  float line = sin((q.x + 0.4 * abs(q.y + 0.03)) * 560.0 + cloud(q.xy * 24.0) * 5.0);
  return smoothstep(0.55, 1.0, line) * past(0.23, 0.03, q.x) * (1.0 - past(0.68, 0.05, q.x)) * smoothstep(0.58, 0.72, vLevel) * (1.0 - smoothstep(0.88, 0.97, vLevel));
}
/** えらの縁は、のどの側では薄い膜になり、陰も淡い */
float beside(vec4 q) { return mix(0.3, 1.0, smoothstep(0.015, 0.06, q.w)); }
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float h = (1.0 - tailRoot(q)) * on * 0.00009 * plate.x * smoothstep(0.0, 0.25, plate.y);
  h += on * 0.00025 * ridge(q.z, 0.0014);
  h -= on * 0.00007 * ribs(q);
  float gill = gillGap(q);
  h -= 0.0008 * ridge(gill - 0.003, 0.003) * (1.0 - past(0.055, 0.01, q.y)) * beside(q);
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0006 * ridge(cheek, 0.003) * (1.0 - past(0.04, 0.01, q.y)) * past(-0.045, 0.008, q.y) * headBone(q);
  h -= 0.0003 * ridge(coverSeam(q), 0.0024) * headBone(q);
  // 唇は、口の線をはさんで盛り上がる
  h -= 0.0022 * ridge(overLip(q), 0.0018) * mouth(q);
  h += 0.0009 * (upperLip(q) + lowerLip(q));
  // 下あごの左右の骨の間の溝
  h -= 0.0012 * ridge(q.w - 0.0055 - 0.1 * q.x, 0.0022) * past(0.03, 0.012, q.x) * (1.0 - past(0.1, 0.012, q.x));
  h -= 0.002 * (ridge(length(q.xy - vec2(0.036, 0.019)), 0.0028) + ridge(length(q.xy - vec2(0.044, 0.023)), 0.0026));
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  return h + (1.0 - on) * 0.0002 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  float rough = mix(0.36, 0.31, on);
  float flank = smoothstep(0.24, 0.5, vLevel) * (1.0 - 0.6 * smoothstep(0.55, 0.9, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.09, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - 0.7 * tailRoot(q)) * flank * (on * 0.85 + cover * 0.8));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.45 * ridge(gillGap(q) - 0.0035, 0.004) * (1.0 - past(0.055, 0.012, q.y)) * beside(q);
  shade *= 1.0 - 0.32 * ridge(q.x - cheekEdge(q.y), 0.003) * (1.0 - past(0.04, 0.012, q.y)) * past(-0.045, 0.008, q.y) * headBone(q);
  shade *= 1.0 - 0.2 * ridge(coverSeam(q), 0.0022) * headBone(q);
  shade *= 1.0 - 0.3 * ridge(-overLip(q) - 0.0145, 0.0018) * besideChin(q) * past(0.012, 0.006, q.x) * (1.0 - past(0.1, 0.01, q.x));
  shade *= 1.0 - 0.3 * ridge(q.w - 0.0055 - 0.1 * q.x, 0.002) * past(0.03, 0.012, q.x) * (1.0 - past(0.1, 0.012, q.x));
  shade *= 1.0 - 0.75 * (ridge(length(q.xy - vec2(0.036, 0.019)), 0.0026) + ridge(length(q.xy - vec2(0.044, 0.023)), 0.0024));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xd9d3a0)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** 細かいうろこの濃淡。背でだけ、点を打ったように見える */
float stipple(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = mix(1.0 - 0.2 * deep, 1.0 + 0.1 * deep, smoothstep(0.05, 0.5, plate.y)) * (1.0 + (plate.z - 0.5) * 0.08 * deep);
  return mix(1.0, tone, scaled(q));
}
/** 背びれの条の根元に並ぶ、白い点と黒い地 */
vec3 beads(vec4 q, vec3 color) {
  float u = (q.x - ${num(DORSAL_BASE.from)}) / ${num(DORSAL_BASE.to - DORSAL_BASE.from)};
  float dot_ = smoothstep(0.24, 0.42, abs(fract(u * ${num(DORSAL_BASE.rays - 1)}) - 0.5));
  float strip = (1.0 - smoothstep(0.0008, 0.003, vLevel)) * past(-0.03, 0.03, u) * (1.0 - past(1.0, 0.04, u));
  return mix(color, mix(${rgb(0x2b2a1c)}, ${rgb(0xaaa88e)}, dot_), strip * 0.75);
}
/** 顔。唇は白く厚く、口の合わせ目は暗い赤 */
vec3 mouthed(vec4 q, vec3 color, vec3 upper, vec3 lower) {
  color = mix(color, upper, upperLip(q) * 0.9);
  color = mix(color, lower, lowerLip(q) * 0.92);
  return mix(color, ${rgb(0x4a1a18)}, ridge(overLip(q), 0.0017) * mouth(q) * 0.92);
}
/** ふだんの色。背はオリーブ、体側は淡い金を帯びた銀、腹は白。境はなめらかに移る */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 10.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.05 + (mottle - 0.5) * 0.03;
  vec3 color = mix(${rgb(0x4d482a)}, ${rgb(0x736b42)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xb3a87e)}, smoothstep(0.18, 0.38, level));
  color = mix(color, ${rgb(0xe0d6bf)}, smoothstep(0.36, 0.56, level));
  color = mix(color, ${rgb(0xfffaf2)}, smoothstep(0.52, 0.84, level));
  // 側線の細い明るい線と、その下にうっすら差す桃色
  color = mix(color, ${rgb(0xf0cdb4)}, ridge(q.y + 0.014, 0.016) * past(0.24, 0.05, q.x) * 0.45);
  color = mix(color, ${rgb(0xe9e7d2)}, ridge(q.z, 0.0012) * scaled(q) * 0.4);
  color = mix(color, ${rgb(0xffffff)}, ribs(q) * 0.2);
  color *= stipple(q, 1.0 - smoothstep(0.22, 0.5, level) * 0.85);
  color = mix(color, ${rgb(0xffdf48)}, badge(q, 0.277, 0.018, 0.035) * 0.92);
  color = beads(q, color);
  float head = headBone(q) * (1.0 - scaled(q));
  // 頭の上は濃いオリーブ、頬とえらぶたは金を帯びた銀
  color = mix(color, ${rgb(0x4d4d30)}, head * (1.0 - smoothstep(0.2, 0.42, vLevel)) * 0.75);
  color = mix(color, ${rgb(0xe6dcc0)}, head * smoothstep(0.38, 0.55, vLevel) * (1.0 - smoothstep(0.76, 0.9, vLevel)) * past(0.095, 0.02, q.x) * 0.6);
  color = mix(color, ${rgb(0xfaf2dc)}, head * ridge(length((q.xy - vec2(0.163, -0.002)) * vec2(1.0, 0.75)), 0.017) * 0.55);
  color = mix(color, ${rgb(0xe6c950)}, head * ridge(length((q.xy - vec2(0.112, 0.014)) * vec2(1.4, 0.7)), 0.013) * 0.5);
  color = mix(color, ${rgb(0x4f4c33)}, head * ridge(length((q.xy - vec2(0.07, -0.009)) * vec2(0.55, 1.0)), 0.0075) * 0.5);
  color = mouthed(q, color, ${rgb(0xe6d9a4)}, ${rgb(0xfffaf4)});
  color = mix(color, rootColor(q), tailRoot(q) * 0.6);
  return underEye(q, color * shadeAt(q));
}
/** 縄張りをもつ夏の姿。背は濃く、体側とほおに金色が広がり、胸の斑は大きく鮮やか */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 10.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x2f2a14)}, ${rgb(0x574d22)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xb89440)}, smoothstep(0.18, 0.38, level));
  color = mix(color, ${rgb(0xf2d082)}, smoothstep(0.36, 0.58, level));
  color = mix(color, ${rgb(0xfdf6e2)}, smoothstep(0.54, 0.84, level));
  color = mix(color, ${rgb(0xefe8bf)}, ridge(q.z, 0.0012) * scaled(q) * 0.35);
  color = mix(color, ${rgb(0xffffff)}, ribs(q) * 0.25);
  color *= stipple(q, 1.0 - smoothstep(0.24, 0.52, level) * 0.8);
  color = mix(color, ${rgb(0xffca08)}, badge(q, 0.262, 0.027, 0.041) * 0.96);
  color = beads(q, color);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x35321c)}, head * (1.0 - smoothstep(0.2, 0.42, vLevel)) * 0.8);
  // ほおの後ろと、えらぶたの上側が金色に光る
  float cheek = ridge(length((q.xy - vec2(0.112, 0.012)) * vec2(1.3, 0.62)), 0.016);
  float cover = ridge(length((q.xy - vec2(0.166, 0.012)) * vec2(0.9, 0.8)), 0.022);
  color = mix(color, ${rgb(0xf8e6b0)}, head * smoothstep(0.38, 0.55, vLevel) * (1.0 - smoothstep(0.76, 0.9, vLevel)) * past(0.09, 0.02, q.x) * 0.6);
  color = mix(color, ${rgb(0xf2c81e)}, head * max(cheek * 0.9, cover * 0.75));
  color = mix(color, ${rgb(0x3b3820)}, head * ridge(length((q.xy - vec2(0.07, -0.009)) * vec2(0.55, 1.0)), 0.0075) * 0.5);
  color = mouthed(q, color, ${rgb(0xeed36a)}, ${rgb(0xfaf6ec)});
  color = mix(color, rootColor(q) * vec3(1.2, 0.95, 0.3), tailRoot(q) * 0.75);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xcfc9a0)}, ${rgb(0xe6e0ba)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 上と下に、黒ずんだ影が差す
  iris = mix(iris, ${rgb(0x57532f)}, smoothstep(0.5, 1.0, abs(sin(angle))) * smoothstep(0.62, 0.95, r) * 0.65);
  iris = mix(iris, ${rgb(0xe8c21e)}, dress * 0.45);
  vec3 color = mix(${rgb(0xf0dc6a)}, iris, smoothstep(0.58, 0.64, r));
  color = mix(vec3(0.003), color, smoothstep(0.51, 0.55, r));
  return mix(color, ${rgb(0x4a472e)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = 1.0 - step(0.5, abs(kind - 5.0));
  if (kind > 5.5) {
    // あぶらびれ。根元は背の色で、縁が明るく、夏の姿では橙に染まる
    vec3 flesh = mix(${rgb(0x7d7a50)}, ${rgb(0xb8a872)}, smoothstep(0.25, 0.8, v));
    vec3 rim = mix(${rgb(0xcdbb86)}, ${rgb(0xf08c1e)}, dress);
    return vec4(mix(flesh, rim, smoothstep(0.62, 0.9, max(v, u * 0.9))), 0.94);
  }
  // ふだんは、淡い黄を帯びた透ける膜
  vec3 web = mix(${rgb(0xdcd9bd)}, ${rgb(0xe0cf80)}, max(isTail, isAnal * 0.6));
  vec3 bone = mix(${rgb(0x9a9672)}, ${rgb(0xb09c4c)}, max(isTail, isAnal * 0.6));
  bone = mix(bone, ${rgb(0x5c5a40)}, isDorsal);
  float film = mix(0.38, 0.62, isTail);
  // 夏の姿は、どのひれも濃い黄に染まる。背びれは条が黒ずみ、縁ほど黄色い
  vec3 gold = mix(${rgb(0xf2c012)}, ${rgb(0xffa414)}, isAnal * smoothstep(0.3, 1.0, v));
  vec3 dressed = mix(gold, mix(${rgb(0xb0953c)}, ${rgb(0xfbb814)}, smoothstep(0.4, 0.95, v)), isDorsal);
  vec3 dressedBone = mix(${rgb(0xc08a10)}, ${rgb(0x3a3216)}, isDorsal * 0.85);
  float thick = mix(film, mix(0.86, 0.72, isDorsal), dress);
  // 背びれは夏の姿の大きさで作ってあり、ふだんは先を消して低く見せる
  float tall = mix(0.68, 1.02, dress);
  float kept = 1.0 - isDorsal * smoothstep(tall - 0.03, tall, v);
  return vec4(mix(mix(web, dressed, dress), mix(bone, dressedBone, dress), ray), max(thick, ray * 0.75) * kept);
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.22 * cos(6.2832 * (glance * 1.0 + vec3(0.02, 0.18, 0.5))); }`;

const { smoothstep } = MathUtils;

export const AYU: FishPlan = {
  key: 'ayu',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.84, low: 0.84, eye: 1.3, grown: [0.45, 1.3], deepen: 0.07, anal: [0.86, 0.94], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.34, gleam: 0.12 },
  scales: { size: 0.0072, shrink: 0.0015 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const holder = quirk < 0.4;
    return { dress: holder ? smoothstep(size, 13, 16) : 0, tone: 0.93 + 0.14 * ((quirk * 7.31) % 1) };
  },
};
