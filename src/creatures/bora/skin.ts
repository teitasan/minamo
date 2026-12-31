import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BLOTCH, SHAPE, TAIL_ROOT } from './form';

/** ボラの色と模様。背は青みのある灰褐色、体側は銀で、大きなうろこの列に沿って細い暗い縦筋が並ぶ。装いはない */

const SHARED = /* glsl */ `
/** 体のうろこは1。ボラは頭の上やほおにもうろこがあるので、弱く続ける */
float scaled(vec4 q) {
  float head = past(0.082, 0.014, q.x) * step(1.7, eyeGap(q)) * past(0.03, 0.012, q.w);
  return max(past(0.006, 0.003, gillGap(q)), 0.5 * head);
}
/** えらぶたの手前の骨の縁 */
float cheekEdge(float y) { float d = y + 0.012; return 0.136 - (d > 0.0 ? 5.0 : 9.0) * d * d; }
/** 頭の骨の線が見える高さ */
float cheekSeen(float y) { return (1.0 - past(0.028, 0.008, y)) * past(-0.056, 0.007, y); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.812, 0.85, q.x + 7.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))) * mix(0.62, 1.0, smoothstep(0.05, 0.6, vLevel)); }
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 鼻の穴。目と鼻先の間に、離れて2つ */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0265, 0.0165)), size * 0.8) + ridge(length((q.xy - vec2(0.0395, 0.0225)) * vec2(1.0, 0.8)), size); }
/** 口の線からの高さ。まっすぐな線の式は先の丸みを追えないので、形と同じ曲がりを足す */
float lipGap(vec4 q) { return overLip(q) - 0.0027 * exp(-q.x / 0.0022); }
/** 唇の厚み。口角へ向かって細くなる */
float lipWide(float s) { return 0.0068 * sqrt(max(0.0, 1.0 - pow(s / 0.044, 4.0))); }
/** 上唇は厚く、下唇は縁の薄い板 */
float upperLip(vec4 q) { return past(0.0, 0.0008, lipGap(q)) * (1.0 - past(lipWide(q.x), 0.0012, lipGap(q))) * step(q.x, 0.044); }
float lowerLip(vec4 q) { return past(-0.5 * lipWide(q.x), 0.001, lipGap(q)) * (1.0 - past(0.0, 0.0008, lipGap(q))) * step(q.x, 0.044); }
/** 目のまわりを覆う、透明な脂の膜（脂瞼）。前後へ長いだ円 */
float lidGap(vec4 q) { return length((q.xy - vec2(${num(SHAPE.eye.s + 0.003)}, ${num(SHAPE.eye.y)})) / vec2(0.0375, 0.0285)); }
float lid(vec4 q) { return 1.0 - smoothstep(0.86, 1.06, lidGap(q)); }
/** 胸びれの付け根の、青黒い斑 */
float blotch(vec4 q) { return 1.0 - smoothstep(0.55, 1.1, length((q.xy - vec2(${num(BLOTCH.s)}, ${num(BLOTCH.y)})) / vec2(0.0125, 0.0215))); }
/** うろこの列の真ん中を通る暗い縦筋。列は互い違いなので、1つおきの列だけに乗る */
float stripe(vec4 q, vec2 cell, vec4 plate) {
  float d = abs(fract(cell.y + 0.5) - 0.5);
  float along = mix(1.0, 0.42, smoothstep(0.45, 0.95, plate.x));
  float high = past(0.12, 0.05, vLevel) * (1.0 - past(0.74, 0.07, vLevel));
  return (1.0 - smoothstep(0.08, 0.25, d + (plate.z - 0.5) * 0.08)) * along * high * past(0.012, 0.012, gillGap(q)) * (1.0 - tailRoot(q));
}
/** のどの溝。左右の下あごの縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.005 - 0.27 * (q.x - 0.012), 0.0024) * past(0.02, 0.006, q.x) * (1.0 - past(0.09, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0125, 0.0018), 0.8 * ridge(gill + 0.0225, 0.0018)) * past(0.096, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float h = (1.0 - tailRoot(q)) * on * 0.0009 * plate.x * smoothstep(0.0, 0.18, plate.y);
  float gill = gillGap(q);
  h -= 0.0011 * ridge(gill - 0.003, 0.0036) * (1.0 - past(0.046, 0.01, q.y));
  h -= 0.0006 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q.y) * headBone(q);
  float lip = lipGap(q);
  h -= 0.0022 * ridge(lip, 0.0021) * mouth(q);
  h -= 0.0011 * ridge(lip - lipWide(q.x) - 0.0008, 0.0017) * mouth(q) * past(0.004, 0.002, q.x);
  h -= 0.0009 * nostril(q, 0.0026);
  // 脂瞼は、なめらかにふくらみ、縁でわずかに落ちる
  h += 0.0009 * lid(q) * smoothstep(0.95, 1.2, eyeGap(q));
  h -= 0.0007 * throat(q);
  return h + (1.0 - on) * (1.0 - lid(q)) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.46, 0.25, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.2, 0.42, vLevel) * (1.0 - 0.45 * smoothstep(0.75, 0.97, vLevel));
  float bony = headBone(q) * past(0.05, 0.02, q.x);
  float silver = (1.0 - tailRoot(q)) * flank * max(past(0.006, 0.003, gillGap(q)) * (0.7 + 0.3 * plate.z), bony * 0.75);
  silver *= (1.0 - 0.7 * blotch(q)) * (1.0 - 0.5 * lid(q));
  return vec2(mix(mix(rough, 0.2, lid(q)), 0.45, tailRoot(q)), silver);
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.004, 0.0048) * (1.0 - past(0.046, 0.012, q.y));
  shade *= 1.0 - 0.3 * ridge(q.x - cheekEdge(q.y), 0.0034) * cheekSeen(q.y) * headBone(q);
  shade *= 1.0 - 0.75 * ridge(lipGap(q), 0.002) * mouth(q);
  shade *= 1.0 - 0.34 * ridge(lipGap(q) - lipWide(q.x) - 0.0008, 0.0016) * mouth(q) * past(0.004, 0.002, q.x);
  shade *= 1.0 - 0.85 * min(1.0, nostril(q, 0.0024));
  shade *= mix(0.4, 1.0, smoothstep(0.92, 1.2, eyeGap(q)));
  shade *= 1.0 - 0.26 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xd2cba6)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, vec4 plate, float deep) {
  float tone = (0.98 + (plate.z - 0.5) * mix(0.06, 0.15, deep)) * mix(1.0 - 0.24 * deep, 1.05, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.5 * deep, 1.0, smoothstep(0.0, 0.17, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** 背は青みのある灰褐色、体側は銀に暗い縦筋、腹は白 */
vec3 coatColor(vec4 q) {
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.06 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x23292a)}, ${rgb(0x434b47)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x7f8a88)}, smoothstep(0.17, 0.34, level));
  color = mix(color, ${rgb(0xc9d0cd)}, smoothstep(0.33, 0.52, level));
  color = mix(color, ${rgb(0xf8f7f0)}, smoothstep(0.58, 0.8, level));
  color *= netting(q, plate, 1.0 - smoothstep(0.3, 0.7, level) * 0.62);
  color = mix(color, ${rgb(0x363c3a)}, stripe(q, cell, plate) * mix(0.86, 0.66, smoothstep(0.45, 0.75, level)));
  float head = headBone(q);
  color = mix(color, ${rgb(0x2f3532)}, head * (1.0 - smoothstep(0.2, 0.42, level)) * 0.8);
  color = mix(color, ${rgb(0xc6c8b8)}, head * smoothstep(0.34, 0.5, level) * past(0.045, 0.02, q.x) * 0.7);
  // えらぶたの真ん中の板は、鈍い金色を帯びる
  float cover = 1.0 - smoothstep(0.5, 1.15, length((q.xy - vec2(0.17, -0.004)) / vec2(0.026, 0.036)));
  color = mix(color, ${rgb(0xc9b987)}, cover * smoothstep(0.3, 0.7, mottle) * 0.55);
  color = mix(color, ${rgb(0xf4f0e6)}, head * smoothstep(0.62, 0.8, level) * 0.9);
  color = mix(color, ${rgb(0x4a4e44)}, head * past(0.05, 0.02, q.x) * smoothstep(0.55, 0.95, noise(q.xy * 330.0)) * (1.0 - smoothstep(0.48, 0.66, level)) * 0.4);
  // 脂瞼は、下の色を白っぽくかすませ、縁に細い影ができる
  color = mix(color, ${rgb(0xa9b1a8)}, lid(q) * 0.72);
  color *= 1.0 - 0.42 * ridge(lidGap(q) - 1.0, 0.06);
  color = mix(color, ${rgb(0x5c5c50)}, (1.0 - smoothstep(0.004, 0.03, q.x)) * (1.0 - smoothstep(0.4, 0.56, vLevel)) * 0.5);
  color = mix(color, ${rgb(0xc7b5a4)}, max(upperLip(q), lowerLip(q)) * 0.75);
  color = mix(color, ${rgb(0x474a44)}, ridge(gillGap(q) - 0.008, 0.0052) * smoothstep(0.14, 0.28, vLevel) * (1.0 - smoothstep(0.6, 0.74, vLevel)) * 0.5);
  color = mix(color, mix(${rgb(0x1d2a52)}, ${rgb(0x10131c)}, smoothstep(0.35, 0.75, mottle)), blotch(q) * 0.92);
  color = mix(color, rootColor(q), tailRoot(q) * 0.55);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 虹彩は淡い金銀色。メナダのように橙にはならない
  vec3 iris = mix(${rgb(0xb3ab86)}, ${rgb(0xe8e2c4)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0x5d5a47)}, smoothstep(0.35, 0.95, sin(angle)) * 0.6);
  vec3 color = mix(${rgb(0xf0e6ba)}, iris, smoothstep(0.6, 0.65, r));
  color = mix(vec3(0.003), color, smoothstep(0.54, 0.58, r));
  // 虹彩の外は細い暗い輪で、その外側は脂瞼に覆われる
  color = mix(color, ${rgb(0x3f4039)}, smoothstep(0.88, 0.98, r) * 0.8);
  // 脂瞼は、瞳の所だけ縦に開き、前後から目にかぶさる
  float open = 0.74 * sqrt(max(0.0, 1.0 - pow(at.y / 1.12, 2.0)));
  float veil = smoothstep(open - 0.03, open + 0.05, abs(at.x));
  color = mix(color, ${rgb(0xa9b1a8)}, veil * mix(0.5, 0.92, smoothstep(0.95, 1.25, r)));
  return color * (1.0 - 0.4 * exp(-pow((abs(at.x) - open) / 0.05, 2.0)) * step(0.01, open));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isBack = 1.0 - step(1.5, kind), isArm = 1.0 - step(0.5, abs(kind - 3.0));
  float isLow = 1.0 - max(isArm, max(isTail, isBack));
  // 背びれと胸びれは煤け、尾びれは黄みのある灰色、腹びれと尻びれは淡い黄白色
  vec3 web = mix(${rgb(0x8d9188)}, ${rgb(0xa3a38a)}, isTail);
  web = mix(web, ${rgb(0xded8bd)}, isLow);
  vec3 bone = mix(${rgb(0x6f746c)}, ${rgb(0x82836c)}, isTail);
  bone = mix(bone, ${rgb(0xc6bf9f)}, isLow);
  float film = mix(mix(0.44, 0.34, isLow), 0.58, isTail);
  float edge = isTail * smoothstep(0.62, 0.96, v);
  web = mix(web, ${rgb(0x4b4e46)}, edge * 0.6);
  // 胸びれは、付け根の青黒い斑が条の間まで続く
  float ink = isArm * (1.0 - smoothstep(0.1, 0.34, v)) * (1.0 - smoothstep(0.55, 0.95, u));
  web = mix(web, ${rgb(0x1b2440)}, ink);
  bone = mix(bone, ${rgb(0x1b2440)}, ink);
  film = max(film, ink * 0.92);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.94 - 0.4 * smoothstep(0.12, 0.5, v)));
  return vec4(mix(web, bone, ray), max(film, ray * 0.7));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.02, 1.04, 1.02) + 0.16 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

export const BORA: FishPlan = {
  key: 'bora',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.9, eye: 1.4, grown: [0.8, 4], deepen: 0, anal: [1, 1], supple: [0.65, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.34, gleam: 0.15 },
  // 縦に並ぶうろこは約38枚。もともと大きいので、本物の数のまま見せる
  scales: { size: 0.0184, shrink: 0.0035 },
  coat: { shared: SHARED, plain: 'coatColor(vAt)' },
  look: (_, quirk) => ({ dress: 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
