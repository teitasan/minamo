import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** オイカワの色と模様。ふだんは銀色で、育った雄だけが青緑と朱の婚姻色を装う */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.165, 0.012, q.x) * past(0.05, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.006; return 0.172 - (d > 0.0 ? 7.0 : 9.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { return smoothstep(0.794, 0.822, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1500.0))); }
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 朱の横縞。腹から上へ、先の尖った指のように伸びる。間隔も長さも揃わない */
float bars(vec4 q) {
  float wave = (cloud(vec2(q.x * 26.0, q.y * 30.0)) - 0.5) * 0.02;
  float x = q.x + wave;
  float found = 0.0;
  for (float i = 0.0; i < 11.0; i++) {
    float r = hash(vec2(i, 5.0)), r2 = hash(vec2(i, 11.0));
    float at = 0.285 + i * 0.033 + (r - 0.5) * 0.018;
    float tall = mix(-0.03, 0.034, r2) + (i > 6.5 ? 0.012 : 0.0);
    float wide = mix(0.0045, 0.0085, r) * smoothstep(tall + 0.012, tall - 0.045, q.y) + 0.0012;
    float bar = (1.0 - smoothstep(wide * 0.6, wide * 1.5, abs(x - at))) * (1.0 - smoothstep(tall - 0.012, tall + 0.008, q.y));
    found = max(found, bar);
  }
  return found;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00075 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  vec2 cell = lattice(q);
  h += on * 0.0006 * ridge(q.z, 0.0018) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  float gill = gillGap(q);
  h -= 0.001 * ridge(gill - 0.003, 0.0036) * (1.0 - past(0.055, 0.01, q.y));
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0005 * ridge(cheek, 0.003) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.055, 0.008, q.y) * headBone(q);
  // 口の線と、上唇の縁
  float lip = overLip(q);
  h -= 0.002 * ridge(lip, 0.0022) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0085, 0.002) * mouth(q) * past(0.012, 0.006, q.x);
  h -= 0.002 * (ridge(length(q.xy - vec2(0.046, 0.018)), 0.0032) + ridge(length(q.xy - vec2(0.056, 0.022)), 0.003));
  float eye = eyeGap(q);
  h -= 0.0006 * ridge(eye - 1.18, 0.08);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.46, 0.25, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.16, 0.36, vLevel) * (1.0 - 0.45 * smoothstep(0.75, 0.97, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.07, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.78 + 0.22 * plate.z) + cover * 0.85));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q);
  float shade = 1.0 - 0.5 * ridge(gill - 0.004, 0.005) * (1.0 - past(0.055, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.0032) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.055, 0.008, q.y) * headBone(q);
  shade *= 1.0 - 0.72 * ridge(overLip(q), 0.0024) * mouth(q);
  shade *= 1.0 - 0.75 * (ridge(length(q.xy - vec2(0.046, 0.018)), 0.003) + ridge(length(q.xy - vec2(0.056, 0.022)), 0.0028));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xc9cdc4)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.97 + (plate.z - 0.5) * mix(0.09, 0.2, deep)) * mix(1.0 - 0.34 * deep, 1.06, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.5 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は緑がかった灰褐色、体側は銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x353b28)}, ${rgb(0x5f6748)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xb3bdb2)}, smoothstep(0.17, 0.34, level));
  color = mix(color, ${rgb(0xdfe6e4)}, smoothstep(0.32, 0.5, level));
  color = mix(color, ${rgb(0xf8f7f1)}, smoothstep(0.66, 0.88, level));
  // 背と体側の境を、青い光沢の筋が尾まで走る
  color = mix(color, ${rgb(0x8fb0c4)}, ridge(q.y - 0.022 + q.x * 0.018, 0.011) * past(0.26, 0.04, q.x) * 0.6);
  // うすい桃色の縞が、かすかに見える
  color = mix(color, ${rgb(0xf3cdc0)}, bars(q) * 0.22 * smoothstep(0.3, 0.45, vLevel) * scaled(q));
  color *= netting(q, 1.0 - smoothstep(0.28, 0.6, level) * 0.82);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x4c5140)}, head * (1.0 - smoothstep(0.2, 0.42, vLevel)) * 0.7);
  color = mix(color, ${rgb(0xe9ecea)}, head * smoothstep(0.42, 0.6, vLevel) * past(0.05, 0.02, q.x) * 0.6);
  // 口先は少し赤みを帯びる
  color = mix(color, ${rgb(0xa98a78)}, (1.0 - smoothstep(0.005, 0.035, q.x)) * 0.5);
  // 尾びれの付け根の、小さな暗い斑
  color = mix(color, ${rgb(0x5c6248)}, ridge(length((q.xy - vec2(0.796, 0.002)) * vec2(1.0, 0.7)), 0.011) * 0.4);
  color = mix(color, rootColor(q), tailRoot(q) * 0.45);
  return underEye(q, color * shadeAt(q));
}
/** 雄の婚姻色。青緑の体側に朱の縞、黒ずんだ顔、桃色の腹 */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x23261f)}, ${rgb(0x4c4e3e)}, smoothstep(0.02, 0.24, level));
  // 青緑は体側の中ほど。尾へ向かって途切れ、暗い斑になる
  vec3 teal = mix(${rgb(0x2b6076)}, ${rgb(0x55a39a)}, smoothstep(0.25, 0.8, cloud(vec2(q.x * 20.0, q.y * 14.0 + 3.0))));
  float rear = smoothstep(0.6, 0.68, q.x);
  teal = mix(teal, ${rgb(0x3b4744)}, rear);
  color = mix(color, teal, smoothstep(0.2, 0.33, level));
  // 尾の付け根へ、黄と朱の斑が並ぶ
  float blot = max(ridge(q.x - 0.655, 0.02), ridge(q.x - 0.745, 0.017)) * smoothstep(0.18, 0.34, level);
  color = mix(color, ${rgb(0xe0a04a)}, blot * 0.9 * smoothstep(0.55, 0.62, q.x));
  color = mix(color, ${rgb(0xf08a66)}, bars(q) * smoothstep(0.2, 0.32, level));
  // 腹は桃色から白へ。境は縞とつながって、ぎざぎざになる
  float line = 0.66 + (cloud(vec2(q.x * 60.0, 2.0)) - 0.5) * 0.16;
  color = mix(color, ${rgb(0xf6ad94)}, smoothstep(line - 0.05, line + 0.07, level));
  color = mix(color, ${rgb(0xfbe6da)}, smoothstep(0.8, 0.96, level));
  // えらぶたのすぐ後ろの、濃い紺の帯
  float gill = gillGap(q);
  float collar = past(0.004, 0.004, gill) * (1.0 - past(0.034, 0.012, gill + (mottle - 0.5) * 0.02)) * (1.0 - smoothstep(0.6, 0.76, level)) * smoothstep(0.12, 0.28, level);
  color = mix(color, ${rgb(0x182c3f)}, collar * 0.92);
  color *= netting(q, 1.0 - smoothstep(0.24, 0.42, level) * 0.6);
  // 顔は黒紫、えらぶたは薄紫、あごの下は朱
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x2e2a30)}, ${rgb(0x7a6c7a)}, smoothstep(0.2, 0.55, level));
  face = mix(face, ${rgb(0xdcc3cd)}, past(0.0, 0.016, q.x - cheekEdge(q.y)) * smoothstep(0.32, 0.48, vLevel));
  float chin = smoothstep(0.66, 0.82, level);
  face = mix(face, mix(${rgb(0x4a2f2a)}, ${rgb(0xe08a5c)}, smoothstep(0.03, 0.1, q.x + (mottle - 0.5) * 0.05)), chin * 0.85);
  face = mix(face, ${rgb(0xf0d9cc)}, chin * smoothstep(0.12, 0.19, q.x));
  color = mix(color, face, head);
  // 追星。口の周りと、目の下に並ぶ白い粒
  float stars = 0.0;
  for (float i = 0.0; i < 7.0; i++) {
    vec2 jitter = vec2(hash(vec2(i, 3.0)), hash(vec2(i, 8.0))) - 0.5;
    stars += ridge(length(q.xy - vec2(0.048 + i * 0.0115, -0.031 - i * 0.0008) - jitter * vec2(0.008, 0.016)), 0.0026 + 0.0014 * jitter.x);
    stars += ridge(length(q.xy - vec2(0.014 + i * 0.006, 0.004) - jitter.yx * vec2(0.006, 0.02)), 0.0024);
  }
  color = mix(color, ${rgb(0xf0e6ea)}, min(1.0, stars) * head * 0.85);
  color = mix(color, rootColor(q) * 0.85, tailRoot(q) * 0.45);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xcfd3ca)}, ${rgb(0xe9ebe0)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 上側に赤みが差す。婚姻色の雄では濃い
  iris = mix(iris, ${rgb(0xd8582c)}, smoothstep(0.35, 0.95, sin(angle)) * mix(0.35, 0.9, dress));
  vec3 color = mix(${rgb(0xe3c75a)}, iris, smoothstep(0.53, 0.58, r));
  color = mix(vec3(0.003), color, smoothstep(0.48, 0.52, r));
  return mix(color, ${rgb(0x4c504a)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  // ふだんは、ほとんど透けた薄い膜。尾びれだけ黄みを帯びる
  vec3 web = mix(${rgb(0xe3e6d8)}, ${rgb(0xddd8b0)}, isTail);
  vec3 bone = mix(${rgb(0xb4b8a0)}, ${rgb(0xb9b48a)}, isTail);
  float film = mix(0.4, 0.55, isTail);
  // 雄は、前の縁が朱に染まり、背びれの条の間に黒い筋が入る
  float lead = isTail > 0.5 ? 0.0 : 1.0 - smoothstep(0.1, 0.34, u + (isAnal + isDorsal) * v * 0.05);
  vec3 red = ${rgb(0xdc4a2a)};
  vec3 dressed = mix(web, mix(${rgb(0xc98a78)}, ${rgb(0xb4604c)}, v), isAnal * 0.9);
  vec3 dressedBone = mix(bone, ${rgb(0x8c4a40)}, isAnal * 0.85);
  float streak = isDorsal * smoothstep(0.22, 0.36, v) * (1.0 - smoothstep(0.66, 0.82, v)) * (1.0 - ray) * smoothstep(0.12, 0.22, u);
  dressed = mix(dressed, ${rgb(0x2a2422)}, streak * 0.85);
  dressed = mix(dressed, red, lead);
  dressedBone = mix(dressedBone, red, lead);
  // 尻びれは、縁が白く抜ける
  dressed = mix(dressed, ${rgb(0xf2ddd2)}, isAnal * smoothstep(0.86, 0.95, v) * (1.0 - lead));
  float thick = mix(film, max(film, max(max(lead * 0.9, streak * 0.9), isAnal * 0.72)), dress);
  return vec4(mix(mix(web, dressed, dress), mix(bone, dressedBone, dress), ray), max(thick, ray * 0.75));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.35 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

const { smoothstep } = MathUtils;

export const OIKAWA: FishPlan = {
  key: 'oikawa',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.8, eye: 1.28, grown: [0.25, 0.85], deepen: 0.07, anal: [0.52, 0.85], supple: [0.65, 0.25], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.4, gleam: 0.13 },
  scales: { size: 0.0192, shrink: 0.0075 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.42;
    return { dress: male ? smoothstep(size, 6.4, 8.4) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
