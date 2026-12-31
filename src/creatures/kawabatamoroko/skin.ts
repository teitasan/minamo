import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { KEEL, SHAPE, TAIL_ROOT } from './form';

/** カワバタモロコの色と模様。銀の体側に暗い縦帯と、そのすぐ上の金の筋。育った雄は、背から尾まで金色に染まる */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.15, 0.012, q.x) * past(0.05, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.012; return 0.142 - (d > 0.0 ? 5.0 : 8.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { float d = q.y - 0.003; return smoothstep(0.792, 0.826, q.x + 5.0 * d * d + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える。付け根に沿って、細い暗い線が縦に入る */
vec3 rootColor(vec4 q) {
  vec3 color = ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0)));
  return mix(color, ${rgb(0x4a3f1e)}, ridge(q.x - 0.819, 0.0035) * 0.3);
}
/** 縦帯の真ん中の高さ */
float stripeAt(float s) { return mix(0.0185, 0.004, smoothstep(0.34, 0.78, s)); }
/** 縦帯。前のほうは点に崩れてかすみ、背びれの下から尾まで濃く締まる */
float stripe(vec4 q) {
  vec4 plate = scales(lattice(q));
  float y = q.y - stripeAt(q.x) + (plate.z - 0.5) * 0.004 + (cloud(vec2(q.x * 80.0, q.z * 200.0)) - 0.5) * 0.009;
  float wide = mix(0.0105, 0.0072, smoothstep(0.4, 0.7, q.x));
  float net = mix(0.55, 1.0, smoothstep(0.3, 0.6, noise(q.xz * 330.0)));
  return (1.0 - smoothstep(wide * 0.45, wide * 1.2, abs(y))) * net * past(0.004, 0.012, gillGap(q)) * mix(0.72, 1.0, smoothstep(0.3, 0.55, q.x)) * (1.0 - past(0.815, 0.006, q.x));
}
/** 帯のすぐ上を走る金の筋。うろこ1枚ごとに光り、点線に見える */
float gilt(vec4 q) {
  vec4 plate = scales(lattice(q));
  float y = q.y - stripeAt(q.x) - 0.0142 + (plate.z - 0.5) * 0.002;
  return ridge(y, 0.0046) * (0.45 + 0.55 * smoothstep(0.35, 0.7, plate.x)) * past(0.006, 0.012, gillGap(q)) * (1.0 - smoothstep(0.775, 0.815, q.x));
}
/** 側線は不完全で、えらの後ろから下へ曲がり、胸びれの上で終わる */
float shortLine(vec4 q) {
  float t = clamp((q.x - 0.208) / 0.115, 0.0, 1.0);
  float y = mix(0.014, -0.05, 1.0 - pow(1.0 - t, 1.7));
  float slope = mix(1.4, 1.0, t);
  return ridge((q.y - y) / slope, 0.0021) * past(0.216, 0.004, q.x) * (1.0 - past(0.318, 0.004, q.x)) * (0.6 + 0.4 * sin(q.x * 620.0));
}
/** 帯の下に散る、細かい黒い点。腹では消える */
float specks(vec4 q) {
  float below = stripeAt(q.x) - q.y;
  return smoothstep(0.7, 0.86, noise(q.xz * vec2(300.0, 340.0))) * past(0.006, 0.006, below) * (1.0 - smoothstep(0.025, 0.055, below)) * past(0.012, 0.008, gillGap(q)) * (1.0 - smoothstep(0.62, 0.74, q.x));
}
/** 腹の縁の、竜骨のような張り */
float keel(vec4 q) { return ridge(q.w, 0.0034) * past(${num(KEEL[0])}, 0.012, q.x) * (1.0 - past(${num(KEEL[1])}, 0.012, q.x)); }
/** 鼻の穴。前後に並ぶ2つ */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0315, 0.0225)), size) + ridge(length(q.xy - vec2(0.0385, 0.0275)), size * 0.9); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.042, 0.066, q.w);
  float jaw = ridge(q.w - 0.006 - 0.2 * (q.x - 0.012), 0.0022) * past(0.02, 0.006, q.x) * (1.0 - past(0.094, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0125, 0.0018), 0.8 * ridge(gill + 0.0225, 0.0018)) * past(0.112, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0008 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += 0.0016 * keel(q) - 0.0012 * shortLine(q);
  h -= 0.001 * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.055, 0.01, q.y));
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.003) * (1.0 - past(0.026, 0.01, q.y)) * past(-0.06, 0.008, q.y) * headBone(q);
  // 口の線と、上唇の後ろの溝
  float lip = overLip(q);
  h -= 0.002 * ridge(lip, 0.0023) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0082, 0.0018) * mouth(q) * past(0.007, 0.004, q.x);
  h -= 0.0018 * nostril(q, 0.003);
  h -= 0.0006 * ridge(eyeGap(q) - 1.16, 0.07);
  h -= 0.0007 * throat(q);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.45, 0.26, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.12, 0.34, vLevel) * (1.0 - 0.4 * smoothstep(0.78, 0.97, vLevel));
  flank *= (1.0 - 0.75 * stripe(q)) * (1.0 - 0.6 * specks(q));
  float cover = headBone(q) * (1.0 - on) * past(0.06, 0.02, q.x);
  float shine = flank * (on * (0.62 + 0.38 * plate.z) + cover * 0.9);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * max(shine, gilt(q) * 0.9));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.46 * ridge(gillGap(q) - 0.004, 0.0046) * (1.0 - past(0.055, 0.012, q.y));
  shade *= 1.0 - 0.22 * ridge(q.x - cheekEdge(q.y), 0.0032) * (1.0 - past(0.026, 0.01, q.y)) * past(-0.06, 0.008, q.y) * headBone(q);
  float lip = overLip(q);
  shade *= (1.0 - 0.72 * ridge(lip, 0.0025) * mouth(q)) * (1.0 - 0.25 * ridge(lip - 0.0082, 0.002) * mouth(q) * past(0.007, 0.004, q.x));
  shade *= 1.0 - 0.72 * min(1.0, nostril(q, 0.0026));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.2, eyeGap(q)));
  shade *= (1.0 - 0.26 * throat(q)) * (1.0 - 0.6 * shortLine(q));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color, vec3 iris) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), iris, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.98 + (plate.z - 0.5) * mix(0.07, 0.18, deep)) * mix(1.0 - 0.4 * deep, 1.0, smoothstep(0.0, 0.18, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は黄みを帯びた褐色、体側は金を帯びた銀、腹は銀白色 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.04;
  vec4 plate = scales(lattice(q));
  vec3 color = mix(${rgb(0x3d3619)}, ${rgb(0x6f6330)}, smoothstep(0.0, 0.18, level));
  color = mix(color, ${rgb(0xaea05c)}, smoothstep(0.14, 0.34, level));
  color = mix(color, ${rgb(0xd8d0a4)}, smoothstep(0.4, 0.56, level));
  color = mix(color, ${rgb(0xf7f5ec)}, smoothstep(0.58, 0.8, level));
  // 背から体側の上へ、うろこの真ん中が銀と金の粒に光る
  float fleck = smoothstep(0.45, 0.65, plate.x) * (1.0 - smoothstep(0.18, 0.36, abs(plate.w))) * scaled(q) * smoothstep(0.08, 0.18, level) * (1.0 - smoothstep(0.42, 0.56, level));
  color = mix(color, mix(${rgb(0xd9c260)}, ${rgb(0xe9e7cf)}, smoothstep(0.2, 0.9, fract(plate.z * 11.3))), fleck * (0.22 + 0.24 * plate.z));
  color *= netting(q, 1.0 - smoothstep(0.3, 0.6, level) * 0.8);
  // 帯の下に、黄色がうすくにじむ
  color = mix(color, ${rgb(0xd2bb52)}, ridge(q.y - stripeAt(q.x) + 0.024, 0.014) * scaled(q) * mix(0.15, 0.55, broad));
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x574c26)}, head * (1.0 - smoothstep(0.2, 0.4, level)) * 0.8);
  color = mix(color, ${rgb(0xe9e6d8)}, head * smoothstep(0.4, 0.54, level) * past(0.05, 0.02, q.x) * 0.8);
  color = mix(color, ${rgb(0xf0d468)}, gilt(q) * 0.75);
  color = mix(color, ${rgb(0x2c2714)}, specks(q) * 0.7);
  color = mix(color, ${rgb(0x29261a)} * (0.85 + 0.3 * mottle), stripe(q) * 0.82);
  // 口先は暗く、下唇の縁は淡い
  float lip = overLip(q);
  color = mix(color, ${rgb(0x5f542f)}, (1.0 - smoothstep(0.004, 0.034, q.x)) * past(0.001, 0.003, lip) * 0.7);
  color = mix(color, ${rgb(0xd9cfa8)}, ridge(lip + 0.004, 0.003) * mouth(q) * 0.6);
  color = mix(color, ${rgb(0xffffff)}, keel(q) * 0.6);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q), ${rgb(0xe2dcbc)});
}
/** 雄の婚姻色。背は橙がかった金、体側は黄金色で、帯とその上の金の筋がくっきり分かれる */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.05;
  vec4 plate = scales(lattice(q));
  vec3 color = mix(${rgb(0x8a5e0a)}, ${rgb(0xcc9418)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xecb420)}, smoothstep(0.16, 0.36, level));
  color = mix(color, ${rgb(0xffd030)}, smoothstep(0.42, 0.58, level));
  color = mix(color, ${rgb(0xffe05c)}, smoothstep(0.66, 0.84, level));
  color = mix(color, ${rgb(0xfbe9b4)}, smoothstep(0.86, 0.98, level));
  float fleck = smoothstep(0.45, 0.65, plate.x) * (1.0 - smoothstep(0.18, 0.36, abs(plate.w))) * scaled(q);
  color = mix(color, ${rgb(0xffe27a)}, fleck * (0.1 + 0.45 * plate.z) * smoothstep(0.1, 0.24, level));
  color *= netting(q, 1.0 - smoothstep(0.3, 0.6, level) * 0.7);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x8a5a18)}, head * (1.0 - smoothstep(0.2, 0.42, level)) * 0.7);
  color = mix(color, ${rgb(0xf0c850)}, head * smoothstep(0.42, 0.56, level) * past(0.05, 0.02, q.x) * 0.7);
  color = mix(color, ${rgb(0xffe860)}, gilt(q));
  color = mix(color, ${rgb(0x4a3408)}, specks(q) * 0.5);
  color = mix(color, ${rgb(0x302408)} * (0.85 + 0.3 * mottle), stripe(q) * 0.88);
  color = mix(color, ${rgb(0x8a6424)}, (1.0 - smoothstep(0.004, 0.034, q.x)) * past(0.001, 0.003, overLip(q)) * 0.6);
  color = mix(color, rootColor(q) * vec3(1.18, 0.98, 0.5), tailRoot(q));
  return underEye(q, color * shadeAt(q), ${rgb(0xf0cc48)});
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.9 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xdcd6b8)}, ${rgb(0xf4f0dc)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 雄では、虹彩も黄色く染まる
  iris = mix(iris, ${rgb(0xf2c628)}, dress * 0.85);
  iris = mix(iris, ${rgb(0x7a6a34)}, smoothstep(0.45, 0.98, sin(angle)) * 0.6);
  vec3 color = mix(${rgb(0xf0d880)}, iris, smoothstep(0.52, 0.58, r));
  color = mix(vec3(0.003), color, smoothstep(0.46, 0.5, r));
  return mix(color, ${rgb(0x3a331c)}, smoothstep(0.96, 1.2, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  // ふだんは、うすい黄を帯びて透ける。雄では、どのひれも黄色く染まる
  vec3 web = mix(${rgb(0xe2dcb4)}, ${rgb(0xdcd096)}, isTail);
  vec3 bone = mix(${rgb(0xb8ab74)}, ${rgb(0x9c8d54)}, max(isTail, isDorsal));
  web = mix(web, ${rgb(0xf0c440)}, dress * 0.85);
  bone = mix(bone, mix(${rgb(0xe0a828)}, ${rgb(0xb8841c)}, max(isTail, isDorsal)), dress * 0.85);
  float film = mix(mix(0.32, 0.46, isTail), 0.54, dress);
  // 上を向いて光を受ける腹びれは、そのままでは白く浮く
  float dim = 1.0 - (1.0 - step(0.5, abs(kind - 4.0))) * 0.18;
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.9 - 0.45 * smoothstep(0.1, 0.45, v)));
  return vec4(mix(web, bone, ray) * dim, max(film, ray * 0.76));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.12, 1.06, 0.86) + 0.18 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

const { smoothstep } = MathUtils;

export const KAWABATAMOROKO: FishPlan = {
  key: 'kawabatamoroko',
  shape: SHAPE,
  details: SHOALING,
  // 雄は、雌より体高が低い
  build: { slim: 0.86, low: 0.82, eye: 1.26, grown: [0.16, 0.44], deepen: -0.05, anal: [1, 1], supple: [0.6, 0.2], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.34, gleam: 0.15 },
  scales: { size: 0.025, shrink: 0.007 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.5;
    return { dress: male ? smoothstep(size, 3.4, 4) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
