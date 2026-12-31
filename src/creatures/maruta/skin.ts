import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** マルタの色と模様。ふだんは、暗い背が体側の銀へゆるやかに溶ける。春の装いでは、背から体側の半ばまで黒く、白い腹との境に朱の縦帯が1本だけ走る */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.155, 0.012, q.x) * past(0.052, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.004; return 0.14 - (d > 0.0 ? 5.0 : 9.0) * d * d; }
/** 頭の骨の線が見える高さ */
float cheekSeen(float y) { return (1.0 - past(0.04, 0.008, y)) * past(-0.054, 0.007, y); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { float d = q.y + 0.002; return smoothstep(0.812, 0.85, q.x + 7.0 * d * d + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))) * mix(0.62, 1.0, smoothstep(0.05, 0.6, vLevel)); }
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 鼻の穴。鼻先と目の前縁の、ちょうど中ほど */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.034, 0.0195)), size) + ridge(length(q.xy - vec2(0.0425, 0.023)), size * 0.9); }
/** 唇の厚み。口角へ向かって細くなる */
float lipWide(float s) { return 0.0064 * sqrt(max(0.0, 1.0 - pow(s / 0.0465, 4.0))); }
/** 上唇。口の線のすぐ上の帯 */
float upperLip(vec4 q) { return past(0.0, 0.0008, overLip(q)) * (1.0 - past(lipWide(q.x), 0.0012, overLip(q))) * past(0.004, 0.002, q.x) * step(q.x, 0.0465); }
/** 下唇 */
float lowerLip(vec4 q) { return past(-0.9 * lipWide(q.x), 0.0012, overLip(q)) * (1.0 - past(0.0, 0.0008, overLip(q))) * step(q.x, 0.0465); }
/** うろこ1枚の中心の、前後の位置と高さ。模様の縁を、うろこの形に切りそろえる */
vec2 seat(vec4 q, vec4 plate) {
  float size = scaleSize(q.x);
  return vec2(q.x - (plate.x * 2.0 - 1.0) * 0.74 * size, q.y + plate.w * size);
}
/** 縁をうろこの形に近づけた高さ */
float stepped(vec4 q, vec4 plate) { return mix(seat(q, plate).y, q.y, 0.35) + (plate.z - 0.5) * 0.004; }
/** 朱の帯の上の縁。ここまでが黒い */
float bandTop(float s) { return mix(-0.034, -0.014, smoothstep(0.42, 0.78, s)); }
/** 朱の帯の下の縁。ここから下は白い腹 */
float bandFoot(float s) { return mix(-0.061, -0.0325, smoothstep(0.42, 0.78, s)); }
/** えらぶたの真ん中の、鈍く光る板 */
float cover(vec4 q) { return 1.0 - smoothstep(0.55, 1.15, length((q.xy - vec2(0.17, 0.008)) / vec2(0.024, 0.038))); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.007 - 0.22 * (q.x - 0.016), 0.0022) * past(0.026, 0.006, q.x) * (1.0 - past(0.1, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0125, 0.0018), 0.8 * ridge(gill + 0.0225, 0.0018)) * past(0.112, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00058 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += on * 0.0005 * ridge(q.z, 0.0015) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  float gill = gillGap(q);
  h -= 0.001 * ridge(gill - 0.003, 0.0036) * (1.0 - past(0.05, 0.01, q.y));
  h -= 0.0006 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q.y) * headBone(q);
  // 口の線と、厚い上唇の縁
  float lip = overLip(q);
  h -= 0.0022 * ridge(lip, 0.0021) * mouth(q);
  h -= 0.0009 * ridge(lip - lipWide(q.x) - 0.0008, 0.0017) * mouth(q) * past(0.006, 0.003, q.x);
  h -= 0.0009 * nostril(q, 0.0028);
  h -= 0.0006 * ridge(eyeGap(q) - 1.2, 0.09);
  h -= 0.0007 * throat(q);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.37, mix(0.46, 0.27, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = mix(0.3, 1.0, smoothstep(0.46, 0.68, vLevel)) * smoothstep(0.1, 0.3, vLevel) * (1.0 - 0.45 * smoothstep(0.75, 0.97, vLevel));
  float bony = headBone(q) * (1.0 - on) * past(0.055, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.76 + 0.24 * plate.z) + bony * 0.85));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.004, 0.0048) * (1.0 - past(0.05, 0.012, q.y));
  shade *= 1.0 - 0.32 * ridge(q.x - cheekEdge(q.y), 0.0034) * cheekSeen(q.y) * headBone(q);
  shade *= 1.0 - 0.75 * ridge(overLip(q), 0.0022) * mouth(q);
  shade *= 1.0 - 0.28 * ridge(overLip(q) - lipWide(q.x) - 0.0008, 0.0016) * mouth(q) * past(0.006, 0.003, q.x);
  shade *= 1.0 - 0.85 * min(1.0, nostril(q, 0.0026));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.26 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0x9c967e)}, smoothstep(0.54, 0.64, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, vec4 plate, float deep) {
  float tone = (0.98 + (plate.z - 0.5) * mix(0.07, 0.16, deep)) * mix(1.0 - 0.28 * deep, 1.05, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.46 * deep, 1.0, smoothstep(0.0, 0.17, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は黒褐色で、ウグイのような帯を作らずに、体側の銀へゆるやかに溶ける。腹は白 */
vec3 plainColor(vec4 q) {
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.07 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x201d16)}, ${rgb(0x3b382c)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x3d403e)}, smoothstep(0.2, 0.45, level));
  color = mix(color, ${rgb(0x9da7a9)}, smoothstep(0.5, 0.66, level));
  color = mix(color, ${rgb(0xfaf8f1)}, smoothstep(0.66, 0.79, level));
  color *= netting(q, plate, 1.0 - smoothstep(0.48, 0.78, level) * 0.75);
  // 体側の下のほうは、うろこの芯だけが青みを帯びる
  float core = (1.0 - smoothstep(0.25, 0.7, length(vec2((plate.x * 2.0 - 1.0) * 0.74 - 0.12, plate.w)) / 0.62));
  color = mix(color, ${rgb(0x8b9bb0)}, core * scaled(q) * (1.0 - tailRoot(q)) * smoothstep(0.52, 0.62, level) * (1.0 - smoothstep(0.72, 0.85, level)) * 0.5);
  // 頭は真ちゅう色を帯びた褐色
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x2c2820)}, head * (1.0 - smoothstep(0.22, 0.42, level)) * 0.9);
  color = mix(color, ${rgb(0x8d7f5c)}, head * smoothstep(0.26, 0.46, level) * past(0.045, 0.02, q.x) * (0.55 + 0.5 * mottle));
  color = mix(color, ${rgb(0xb9a676)}, head * cover(q) * smoothstep(0.35, 0.65, mottle) * 0.5);
  color = mix(color, ${rgb(0xf4efe4)}, head * smoothstep(0.56, 0.72, level) * 0.92);
  color = mix(color, ${rgb(0x544a3a)}, (1.0 - smoothstep(0.006, 0.034, q.x)) * (1.0 - smoothstep(0.5, 0.66, vLevel)) * 0.6);
  color = mix(color, ${rgb(0xdcbfb0)}, max(upperLip(q), lowerLip(q)) * 0.8);
  // えらぶたのすぐ後ろの、暗い縁
  color = mix(color, ${rgb(0x2b2822)}, ridge(gillGap(q) - 0.008, 0.0056) * smoothstep(0.14, 0.28, vLevel) * (1.0 - smoothstep(0.58, 0.72, vLevel)) * 0.75);
  color = mix(color, rootColor(q), tailRoot(q) * 0.55);
  return underEye(q, color * shadeAt(q));
}
/** 春の装い。背から体側の半ばまで黒く染まり、白い腹との境を、朱の帯が1本だけ走る。雌雄とも染まる */
vec3 dressColor(vec4 q) {
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float y = stepped(q, plate) + (broad - 0.5) * 0.006;
  vec3 vermilion = mix(${rgb(0xfa5a1e)}, ${rgb(0xff8636)}, smoothstep(0.25, 0.75, mottle));
  // 背は黒褐色で、側線のあたりが一番黒い
  float jet = past(bandTop(q.x), 0.004, y) * (1.0 - past(mix(0.036, 0.018, smoothstep(0.4, 0.8, q.x)), 0.009, y));
  vec3 color = mix(${rgb(0x1a1913)}, ${rgb(0x4c4527)}, smoothstep(0.0, 0.14, vLevel + (mottle - 0.5) * 0.04));
  color *= netting(q, plate, 0.7);
  color = mix(color, mix(${rgb(0x0f1113)}, ${rgb(0x474b4a)}, smoothstep(0.78, 0.95, plate.x) * (0.3 + 0.4 * plate.z)), jet * 0.94);
  // 朱の帯。胸びれのすぐ上から、尾びれの付け根の下まで続く
  vec3 belly = ${rgb(0xfbf7ee)} * mix(1.0, netting(q, plate, 0.4), 0.5);
  vec3 low = mix(belly, vermilion * mix(1.0, netting(q, plate, 0.35), 0.5), past(bandFoot(q.x), 0.0035, y + (mottle - 0.5) * 0.008));
  color = mix(low, color, past(bandTop(q.x), 0.003, y));
  // 顔。暗い頭の下を、口角からほお、えらぶたの下へ同じ朱が通り、のどは白い
  float head = headBone(q) * (1.0 - scaled(q));
  float level = vLevel + (broad - 0.5) * 0.08;
  vec3 face = mix(${rgb(0x1c1b15)}, ${rgb(0x3d392c)}, smoothstep(0.1, 0.4, level));
  face = mix(face, ${rgb(0x6c6552)}, cover(q) * (0.2 + 0.6 * smoothstep(0.3, 0.7, mottle)));
  face *= 1.0 - 0.4 * ridge(q.x - cheekEdge(q.y) - 0.0045, 0.0055) * cheekSeen(q.y);
  float line = mix(-0.0135, -0.041, smoothstep(0.03, 0.2, q.x)) + (mottle - 0.5) * 0.009;
  // ほおでは、朱が目の下へにじんで広がる
  float blush = 0.008 * ridge(q.x - 0.092, 0.03) * (0.4 + 1.2 * broad);
  face = mix(face, vermilion, 1.0 - past(line + 0.0075 + blush, 0.0035, q.y));
  face = mix(face, ${rgb(0xf9f3e8)}, 1.0 - past(line - 0.0105, 0.0035, q.y));
  face = mix(face, ${rgb(0xe6a48c)}, max(upperLip(q), lowerLip(q)) * 0.9);
  color = mix(color, face, head);
  color = mix(color, ${rgb(0x100f0c)}, ridge(gillGap(q) - 0.008, 0.0056) * smoothstep(0.2, 0.3, vLevel) * (1.0 - smoothstep(0.52, 0.62, vLevel)) * 0.85);
  color = mix(color, rootColor(q) * vec3(0.4, 0.36, 0.32), tailRoot(q) * past(bandTop(0.85) - 0.004, 0.004, q.y) * 0.8);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0x807a62)}, ${rgb(0xb5af96)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 虹彩は鈍い真ちゅう色で、上側が暗い
  iris = mix(iris, ${rgb(0x38342a)}, smoothstep(-0.1, 0.8, sin(angle)) * mix(0.75, 0.9, dress));
  vec3 color = mix(${rgb(0xe8d9a0)}, iris, smoothstep(0.59, 0.65, r));
  color = mix(vec3(0.003), color, smoothstep(0.54, 0.58, r));
  return mix(color, ${rgb(0x3f3e36)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  float isLow = 1.0 - max(isTail, isDorsal);
  // 背びれと尾びれは黒褐色。胸びれ、腹びれ、尻びれは淡く、付け根から条に沿って橙を帯びる
  vec3 web = mix(mix(${rgb(0x5d5548)}, ${rgb(0x565048)}, isTail), ${rgb(0xe8d7bd)}, isLow);
  vec3 bone = mix(mix(${rgb(0x3b342b)}, ${rgb(0x3d372e)}, isTail), ${rgb(0xc79a70)}, isLow);
  float warm = isLow * (1.0 - smoothstep(0.12, 0.62, u + v * 0.22));
  vec3 orange = mix(${rgb(0xee9a4e)}, ${rgb(0xf0561f)}, dress);
  // 尾びれは、縁へ向かって暗くなる
  float edge = isTail * smoothstep(0.55, 0.95, v);
  web = mix(web, ${rgb(0x2b2823)}, edge * 0.5);
  float film = mix(0.4, mix(0.62, 0.66, isTail), 1.0 - isLow);
  // 装いでは、下のひれの条が朱に染まって縁が白く抜け、背びれと尾びれはさらに黒ずむ
  float glowing = isLow * (1.0 - smoothstep(0.4, 0.86, v + 0.34 * u));
  vec3 dusk = mix(${rgb(0x8a4426)}, ${rgb(0x2e2a24)}, max(smoothstep(0.03, 0.3, v), isTail));
  vec3 dressed = mix(mix(${rgb(0xf6e6d6)}, orange, max(glowing, warm)), dusk, 1.0 - isLow);
  vec3 dressedBone = mix(mix(${rgb(0xf0c8ae)}, orange * 0.9, max(glowing, warm)), dusk * 0.6, 1.0 - isLow);
  web = mix(mix(web, orange, warm * 0.75), dressed, dress);
  bone = mix(mix(bone, orange * 0.85, warm * 0.7), dressedBone, dress);
  film = mix(max(film, warm * 0.68), max(film, max(max(glowing, warm) * 0.86, (1.0 - isLow) * 0.72)), dress);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.94 - 0.4 * smoothstep(0.12, 0.5, v)));
  return vec4(mix(web, bone, ray), max(film, ray * 0.77));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.06, 1.04, 0.98) + 0.2 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

const { lerp, smoothstep } = MathUtils;

export const MARUTA: FishPlan = {
  key: 'maruta',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.86, eye: 1.42, grown: [1, 3.8], deepen: 0.02, anal: [1, 1], supple: [0.65, 0.25], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.34, gleam: 0.13 },
  scales: { size: 0.0121, shrink: 0.003 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    // 産める体長になると、雌雄とも染まる。濃さは個体で違い、4匹に1匹はまだ染まっていない
    const deep = quirk < 0.25 ? 0 : lerp(0.5, 1, smoothstep(quirk, 0.25, 0.7));
    return { dress: deep * smoothstep(size, 35, 39), tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
