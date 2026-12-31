import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** ハスの色と模様。ふだんは背の暗い銀色で、育った雄は頭が黄と薄紫、体側が青緑と淡い桃色になる */

const SHARED = /* glsl */ `
const float CORNER = ${num(SHAPE.lip.end)};
/** 口の線の高さ。開く口の形に使う form.ts の heAt と、同じ式にする */
float heAt(float s) {
  float x = s - 0.0275;
  x = 0.5 * (x + sqrt(x * x + 0.00002));
  return 0.0022 - 0.0088 * ridge(s - 0.015, 0.0062) - 0.62 * x - 4.9 * x * x;
}
/** 口の線から上への隔たり。急に下がる所でも、同じ幅に見えるよう傾きで割る */
float overHe(vec4 q) {
  float lean = (heAt(q.x + 0.001) - heAt(q.x - 0.001)) * 500.0;
  return (q.y - heAt(q.x)) / sqrt(1.0 + lean * lean);
}
/** 口角から後ろへの隔たり。口の線に沿って測る */
float behindCorner(vec4 q) { return (q.x - CORNER) * 0.65 - (q.y - heAt(CORNER)) * 0.76; }
/** 口が続く所 */
float jaws(vec4 q) { return 1.0 - past(-0.0015, 0.0015, behindCorner(q)); }
/** 上くちびるの幅。口角へ向かって太り、下あごの外へ被さる */
float lipWide(float s) { return mix(0.0062, 0.0086, smoothstep(0.03, 0.075, s)); }
/** 上くちびるの縁から外への隔たり。口角の後ろの端は丸い */
float lipRim(vec4 q) {
  float half_ = lipWide(q.x) * 0.5;
  vec2 d = vec2(abs(overHe(q) - half_) - half_, behindCorner(q)) + 0.0036;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.0036;
}
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.16, 0.012, q.x) * past(0.056, 0.01, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
/** えらぶたの手前の骨の縁。目の後ろをまっすぐ下り、あごの下で前へ回る */
float cheekEdge(float y) { float d = y - 0.012; return 0.155 - (d > 0.0 ? 0.6 : 6.6) * d * d; }
/** 頬の下の縁。口角から、えらぶたの手前の骨まで続く */
float jowl(vec4 q) { return q.y + 0.0475 - 0.0035 * smoothstep(0.08, 0.13, q.x); }
/** あごの裏の、左右の骨の内側の縁。あごの先から V 字に開き、間は柔らかい皮になる */
float chinFold(vec4 q) { return (q.w - 0.0008 - 0.21 * q.x) * 0.98; }
float chinSeen(float s) { return past(0.012, 0.006, s) * (1.0 - past(0.108, 0.02, s)); }
/** えらの下に重なる、膜のひだ。のどの切れ込みに沿って3本並ぶ */
float gillFolds(vec4 q) {
  float gill = gillGap(q) + 0.0012 * (cloud(q.xw * 60.0) - 0.5);
  return (ridge(gill + 0.0085, 0.0022) + ridge(gill + 0.0165, 0.0022) * 0.8 + ridge(gill + 0.0245, 0.0024) * 0.6) * (1.0 - past(0.034, 0.008, q.w)) * past(0.003, 0.003, q.w);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { return smoothstep(0.822, 0.843, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1500.0))) * mix(0.55, 1.0, smoothstep(0.02, 0.24, vLevel)); }
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 鼻の穴 */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.049, 0.031)), size) + ridge(length((q.xy - vec2(0.059, 0.034)) * vec2(1.0, 0.8)), size); }
/** 胸びれの付け根の、肉のふくらみ。1 が縁 */
float shoulder(vec4 q) { return length((q.xy - vec2(0.213, -0.0535)) / vec2(0.011, 0.0135)); }
/** 追星。下あごと頬の下の縁に並ぶ、白い粒 */
float stars(vec4 q) {
  float found = 0.0;
  for (float i = 0.0; i < 9.0; i++) {
    vec2 jitter = vec2(hash(vec2(i, 3.0)), hash(vec2(i, 8.0))) - 0.5;
    float s = 0.007 + i * 0.0085;
    found += ridge(length(q.xy - vec2(s, heAt(s) - 0.0125 + s * 0.05) - jitter * vec2(0.004, 0.004)), 0.0022 + 0.001 * jitter.x);
    found += ridge(length(q.xy - vec2(0.088 + i * 0.0062, -0.0455 + 0.0008 * i) - jitter.yx * 0.003), 0.0021) * step(i, 6.5);
    found += ridge(length(q.xy - vec2(0.012 + i * 0.004, 0.0125 + i * 0.0012) - jitter.yx * vec2(0.004, 0.009)), 0.0014) * step(i, 5.5);
  }
  return min(1.0, found);
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0007 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += on * 0.0005 * ridge(q.z, 0.0016) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  float gill = gillGap(q);
  h -= 0.0012 * ridge(gill - 0.003, 0.0034) * (1.0 - past(0.06, 0.01, q.y));
  float cheek = q.x - cheekEdge(q.y);
  float cheekSeen = (1.0 - past(0.045, 0.01, q.y)) * past(-0.05, 0.006, q.y) * headBone(q);
  h -= 0.0008 * ridge(cheek, 0.0028) * cheekSeen;
  // えらぶたの下に重なる、もう一枚の骨
  h -= 0.0004 * ridge(gill + 0.021 + 0.25 * q.y, 0.002) * (1.0 - past(-0.012, 0.012, q.y)) * past(0.0, 0.008, cheek) * past(-0.062, 0.006, q.y);
  h -= 0.0007 * ridge(jowl(q), 0.0022) * past(0.083, 0.004, q.x) * (1.0 - past(0.0, 0.006, cheek));
  // への字の口。線の奥は深く、上下のくちびるは丸く盛り上がる
  float he = overHe(q), wide = lipWide(q.x), open = jaws(q);
  float rim = lipRim(q);
  h += 0.0015 * (1.0 - past(-0.002, 0.0022, rim)) - 0.0011 * ridge(rim - 0.0012, 0.0014);
  h += open * (0.0011 * ridge(he + 0.0042, 0.0026) - 0.0034 * ridge(he, 0.0017) - 0.0008 * ridge(he + 0.0084, 0.0016));
  // あごの裏とのどのひだ
  h -= 0.0011 * ridge(chinFold(q), 0.0022) * chinSeen(q.x) - 0.0006 * ridge(chinFold(q) - 0.005, 0.004) * chinSeen(q.x);
  h -= 0.0008 * gillFolds(q);
  h += 0.0016 * (1.0 - smoothstep(0.3, 1.15, shoulder(q))) * (1.0 - headBone(q));
  h -= 0.0018 * nostrils(q, 0.0027);
  h -= 0.0007 * ridge(eyeGap(q) - 1.2, 0.09);
  // 遠くで目の球を省くと、上を向いた肌が水面を映して瞳が白ける。目の下だけ、真横へ向ける
  h += 0.9 * (q.y - ${num(SHAPE.eye.y)}) * (1.0 - past(0.88, 0.06, eyeGap(q)));
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.34, mix(0.46, 0.25, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.2, 0.42, vLevel) * (1.0 - 0.45 * smoothstep(0.75, 0.97, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.07, 0.02, q.x) * past(0.9, 0.05, eyeGap(q));
  float lips = jaws(q) * ridge(overHe(q), 0.009);
  return vec2(mix(rough, 0.45, max(tailRoot(q), lips)), (1.0 - tailRoot(q)) * (1.0 - lips) * flank * (on * mix(0.72 + 0.28 * plate.z, 0.86, smoothstep(0.6, 0.85, vLevel)) + cover));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q);
  float shade = 1.0 - 0.55 * ridge(gill - 0.004, 0.0048) * (1.0 - past(0.06, 0.012, q.y));
  float cheek = q.x - cheekEdge(q.y);
  float cheekSeen = (1.0 - past(0.045, 0.01, q.y)) * past(-0.05, 0.006, q.y) * headBone(q);
  shade *= 1.0 - 0.32 * ridge(cheek, 0.003) * cheekSeen;
  shade *= 1.0 - 0.2 * ridge(jowl(q), 0.0026) * past(0.083, 0.004, q.x) * (1.0 - past(0.0, 0.006, cheek));
  shade *= 1.0 - 0.3 * ridge(chinFold(q), 0.0024) * chinSeen(q.x);
  shade *= 1.0 - 0.26 * min(1.0, gillFolds(q));
  shade *= 1.0 - 0.22 * ridge(shoulder(q) - 1.2, 0.3) * (1.0 - headBone(q)) * past(0.21, 0.006, q.x);
  shade *= 1.0 - 0.7 * min(1.0, nostrils(q, 0.0026));
  shade *= mix(0.42, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** くちびると、奥まで裂けた口の暗がり。lip はくちびるの色 */
vec3 mouthColor(vec4 q, vec3 color, vec3 lip) {
  float he = overHe(q), rim = lipRim(q), open = jaws(q);
  float lower = open * past(-0.0072, 0.0012, he) * (1.0 - past(0.0, 0.001, he));
  color = mix(color, lip, max(lower * 0.8, 1.0 - past(0.0, 0.001, rim)));
  // くちびるの外側の縁
  color *= 1.0 - 0.42 * ridge(rim - 0.0012, 0.0016) - 0.3 * open * ridge(he + 0.0084, 0.0018);
  // 折れる所のすぐ下がいちばん開き、口角へ向かって細くなる
  float gape = mix(0.0024, 0.0017, smoothstep(0.03, 0.08, q.x)) + 0.0022 * ridge(q.x - 0.033, 0.01);
  return mix(color, ${rgb(0x1c0f0d)}, open * (1.0 - smoothstep(gape * 0.5, gape * 1.5, abs(he + gape * 0.5))) * 0.94);
}
/** 銀色の頬。骨に沿う細い筋と、映り方の大きなむら */
float gloss(vec4 q) {
  float streak = cloud(vec2(length(q.xy - vec2(0.125, 0.03)) * 420.0, atan(q.y - 0.03, q.x - 0.125) * 2.0));
  return 0.86 + 0.24 * smoothstep(0.3, 0.7, cloud(q.xy * vec2(34.0, 22.0))) + 0.14 * (streak - 0.5);
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.003), ${rgb(0xb4b09a)}, smoothstep(0.54, 0.66, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.97 + (plate.z - 0.5) * mix(0.05, 0.22, deep)) * mix(1.0 - 0.36 * deep, 1.06, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.55 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は暗い灰緑、体側は鋼のような銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.09 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x262c22)}, ${rgb(0x49523f)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x8c988f)}, smoothstep(0.18, 0.36, level));
  color = mix(color, ${rgb(0xcfd8d6)}, smoothstep(0.34, 0.58, level));
  color = mix(color, ${rgb(0xf6f5ee)}, smoothstep(0.68, 0.88, level));
  // 尾の付け根は、うろこの色が抜けて白く光る
  color = mix(color, ${rgb(0xe8ecea)}, past(0.7, 0.07, q.x) * smoothstep(0.2, 0.42, level) * 0.6);
  color *= netting(q, 1.0 - smoothstep(0.34, 0.72, level) * 0.75);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x3c4233)}, head * (1.0 - smoothstep(0.2, 0.38, vLevel)) * 0.8);
  color = mix(color, ${rgb(0xf3f4ef)} * gloss(q), head * smoothstep(0.32, 0.46, vLevel) * past(0.045, 0.02, q.x) * 0.9);
  // 口先は赤茶を帯び、下あごは白い
  float snout = (1.0 - smoothstep(0.03, 0.062, q.x)) * past(0.004, 0.004, overHe(q)) * smoothstep(0.02, 0.2, vLevel);
  color = mix(color, ${rgb(0x7a4f38)}, snout * 0.62);
  color = mix(color, ${rgb(0xf0efe6)}, jaws(q) * (1.0 - past(-0.006, 0.003, overHe(q))) * 0.8);
  color = mouthColor(q, color, ${rgb(0xb98d78)});
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}
/** 雄の婚姻色。黄ばんだ頭に薄紫の頬、青緑と淡い桃色の体側 */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.05;
  vec4 plate = scales(lattice(q));
  vec3 color = mix(${rgb(0x23261f)}, ${rgb(0x4f523c)}, smoothstep(0.02, 0.24, level));
  // 青緑と青紫のうろこが混じる。えらの後ろだけ、まとまって青い
  float front = 1.0 - smoothstep(0.26, 0.36, q.x + (mottle - 0.5) * 0.06);
  vec3 teal = mix(${rgb(0x74a08f)}, ${rgb(0x8795b2)}, smoothstep(0.35, 0.68, plate.z * 0.2 + broad * 0.8));
  teal = mix(teal, ${rgb(0x4c86a8)}, front * 0.85);
  // 淡い桃色の縞。オイカワの朱と違って淡く、幅も間隔もそろわず、うろこの形に縁が乱れる
  float wave = (cloud(vec2(q.x * 17.0, q.y * 13.0)) - 0.5) * 0.045;
  float band = 0.5 + 0.5 * sin((q.x + wave + q.y * 0.12) * 126.0) + (plate.z - 0.5) * 0.55;
  vec3 pale = mix(${rgb(0xe2cbc6)}, ${rgb(0xfac3b3)}, smoothstep(0.4, 0.7, level));
  float paled = smoothstep(0.35, 1.0, band + smoothstep(0.4, 0.7, level) * 0.7 - front * 0.8);
  // うろこの縁は淡く、真ん中だけが色づく
  paled = max(paled, (1.0 - smoothstep(0.06, 0.3, plate.y)) * 0.55);
  vec3 flank = mix(teal, pale, paled * 0.88);
  color = mix(color, flank, smoothstep(0.2, 0.36, level));
  color = mix(color, ${rgb(0xfdcdbd)}, smoothstep(0.62, 0.78, level));
  color = mix(color, ${rgb(0xfbf0e6)}, smoothstep(0.8, 0.94, level));
  color *= netting(q, 1.0 - smoothstep(0.24, 0.6, level) * 0.75);
  // 頭は上が暗い黄緑、頬は薄紫、下は山吹色
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x33301f)}, ${rgb(0x7d7350)}, smoothstep(0.08, 0.34, level));
  face = mix(face, ${rgb(0xd2b2b4)} * gloss(q), smoothstep(0.3, 0.5, level) * past(0.075, 0.03, q.x));
  face = mix(face, ${rgb(0xd2ae68)}, smoothstep(0.58, 0.9, level + (mottle - 0.5) * 0.12));
  face = mix(face, ${rgb(0x8b8270)}, jaws(q) * (1.0 - past(-0.004, 0.003, overHe(q))) * 0.75);
  color = mix(color, face, head);
  color = mouthColor(q, color, ${rgb(0xd6c2ae)});
  color = mix(color, ${rgb(0xf2ecdf)}, stars(q) * head * 0.9);
  color = mix(color, rootColor(q) * vec3(0.92, 0.88, 0.84), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は縦にわずかに長く、前へ尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.98 : 1.1, 0.94));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xc9c9b8)}, ${rgb(0xe8e6d4)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0xb98f45)}, dress * 0.6);
  // 瞳のすぐ外に金色の輪。上側は橙が濃い
  float above = smoothstep(-0.1, 0.8, sin(angle));
  float rim = 1.0 - smoothstep(0.56, 0.68 + 0.26 * above, r);
  iris = mix(iris, mix(${rgb(0xdcb45a)}, ${rgb(0xe0591c)}, above), rim * mix(0.75, 1.0, dress));
  vec3 color = mix(vec3(0.003), iris, smoothstep(0.5, 0.54, r));
  return mix(color, ${rgb(0x3d4038)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  float isPaired = 1.0 - step(0.75, abs(kind - 3.5));
  // ふだんは透けた薄い膜。尾びれは黄みを帯び、後ろの縁が煤ける
  vec3 web = mix(${rgb(0xdadccb)}, ${rgb(0xc9c394)}, isTail);
  web = mix(web, ${rgb(0x6d6a55)}, isTail * smoothstep(0.72, 1.0, v) * 0.6);
  vec3 bone = mix(${rgb(0x9fa189)}, ${rgb(0x9a9570)}, isTail);
  float film = mix(0.4, 0.62, isTail);
  // 雄は、背びれと尻びれの膜が黒ずみ、尻びれと対のひれの前縁が黄に染まる
  float lead = isPaired * (1.0 - smoothstep(0.12, 0.4, u)) + isAnal * max(1.0 - smoothstep(0.04, 0.2, u), smoothstep(0.62, 0.95, v) * (1.0 - smoothstep(0.3, 0.7, u)));
  vec3 dusk = mix(${rgb(0x54443e)}, ${rgb(0x8a5f50)}, isDorsal * v);
  vec3 dressed = mix(web, dusk, isDorsal * 0.85 + isAnal * 0.72 * (1.0 - smoothstep(0.7, 0.98, v)) + isTail * 0.5);
  dressed = mix(dressed, ${rgb(0xd9b878)}, isPaired * 0.6);
  dressed = mix(dressed, ${rgb(0xb7a552)}, lead);
  vec3 dressedBone = mix(mix(bone, ${rgb(0xb08a72)}, isDorsal + isAnal), ${rgb(0xcbbb6a)}, lead);
  float thick = mix(film, max(film, max(lead * 0.85, max(isDorsal, isAnal) * 0.74)), dress);
  return vec4(mix(mix(web, dressed, dress), mix(bone, dressedBone, dress), ray), max(thick, ray * 0.78));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.24 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

const { smoothstep } = MathUtils;

export const HASU: FishPlan = {
  key: 'hasu',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.86, low: 0.85, eye: 1.26, grown: [0.6, 2.3], deepen: 0.09, anal: [0.5, 0.62], supple: [0.65, 0.25], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.32, gleam: 0.2 },
  scales: { size: 0.0176, shrink: 0.0068 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.4;
    return { dress: male ? smoothstep(size, 22, 27) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
