import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** カワムツの色と模様。黄褐色の体に、えらの後ろから尾まで続く太い紺の帯。育った雄は、のどと腹が赤く染まる */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.165, 0.012, q.x) * past(0.05, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.008; return 0.16 - (d > 0.0 ? 7.0 : 8.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { return smoothstep(0.804, 0.836, q.x + 7.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える。紺の帯の終わりが、真ん中にわずかに残る */
vec3 rootColor(vec4 q) {
  vec3 color = ${rgb(TAIL_ROOT)} * vec3(1.18, 1.02, 0.7) * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0)));
  return mix(color, ${rgb(0x3a3a34)}, ridge(q.y, 0.013) * 0.6 * (1.0 - smoothstep(0.812, 0.834, q.x)));
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** うろこ1枚の中心の、前後の位置と高さ。模様の縁を、うろこの形に切りそろえる */
vec2 seat(vec4 q, vec4 plate) {
  float size = scaleSize(q.x);
  return vec2(q.x - (plate.x * 2.0 - 1.0) * 0.74 * size, q.y + plate.w * size);
}
const float BAND_TOP = 0.024;
/** 紺の縦帯。上の縁はそろい、下の縁はうろこの形にぎざぎざになる。尾へ向かって細く、濃い */
float band(vec4 q) {
  vec4 plate = scales(lattice(q));
  vec2 at = mix(seat(q, plate), q.xy, 0.3);
  float rear = smoothstep(0.4, 0.66, q.x);
  float high = mix(BAND_TOP, 0.018, rear), low = mix(-0.032, -0.017, smoothstep(0.42, 0.72, q.x));
  float inside = past(low, mix(0.007, 0.003, rear), at.y + (plate.z - 0.5) * 0.008 * (1.0 - rear)) * (1.0 - past(high, 0.0035, at.y));
  // 前のほうでは、うろこの後ろの縁に淡い隙間が残る
  float gap = 1.0 - 0.4 * (1.0 - rear) * smoothstep(0.84, 0.98, plate.x);
  return inside * gap * past(0.012, 0.012, gillGap(q)) * mix(0.88, 0.98, rear);
}
/** 帯の下に散る、うろこごとの小さな黒い点。下ほど薄い */
float flecks(vec4 q) {
  vec4 plate = scales(lattice(q));
  vec2 at = seat(q, plate);
  float mark = ridge(plate.x - 0.66, 0.1) * ridge(plate.w, 0.26) * step(0.25, plate.z);
  return mark * smoothstep(-0.078, -0.03, at.y) * (1.0 - past(-0.02, 0.01, at.y)) * past(0.02, 0.01, gillGap(q));
}
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.006 - 0.22 * (q.x - 0.014), 0.0022) * past(0.026, 0.008, q.x) * (1.0 - past(0.104, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0125, 0.0018), 0.8 * ridge(gill + 0.0225, 0.0018)) * past(0.118, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0007 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  vec2 cell = lattice(q);
  h += on * 0.0005 * ridge(q.z, 0.0018) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  float gill = gillGap(q);
  h -= 0.001 * ridge(gill - 0.003, 0.0036) * (1.0 - past(0.055, 0.01, q.y));
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0005 * ridge(cheek, 0.003) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.06, 0.008, q.y) * headBone(q);
  // 口の線と、上唇の縁
  float lip = overLip(q);
  h -= 0.0022 * ridge(lip, 0.0024) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0095, 0.002) * mouth(q) * past(0.012, 0.006, q.x);
  h -= 0.002 * (ridge(length(q.xy - vec2(0.04, 0.024)), 0.0032) + ridge(length(q.xy - vec2(0.049, 0.028)), 0.003));
  float eye = eyeGap(q);
  h -= 0.0006 * ridge(eye - 1.18, 0.08);
  h -= 0.0007 * throat(q);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.46, 0.27, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.14, 0.34, vLevel) * (1.0 - 0.45 * smoothstep(0.75, 0.97, vLevel)) * (1.0 - 0.85 * band(q));
  float cover = headBone(q) * (1.0 - on) * past(0.07, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.76 + 0.24 * plate.z) + cover * 0.8));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q);
  float shade = 1.0 - 0.5 * ridge(gill - 0.004, 0.005) * (1.0 - past(0.055, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.0032) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.06, 0.008, q.y) * headBone(q);
  shade *= 1.0 - 0.72 * ridge(overLip(q), 0.0026) * mouth(q);
  shade *= 1.0 - 0.75 * (ridge(length(q.xy - vec2(0.04, 0.024)), 0.003) + ridge(length(q.xy - vec2(0.049, 0.028)), 0.0028));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.26 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xd2c79a)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.97 + (plate.z - 0.5) * mix(0.08, 0.18, deep)) * mix(1.0 - 0.3 * deep, 1.06, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.45 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** 背の真ん中の暗い筋と、背びれのすぐ前にある黄色い斑 */
vec3 ridgeLine(vec4 q, vec3 color, float level) {
  color = mix(color, ${rgb(0x3a2a0e)}, (1.0 - smoothstep(0.04, 0.15, sqrt(level))) * past(0.12, 0.04, q.x) * 0.75);
  float spot = length(vec2((q.x - 0.4) / 0.018, sqrt(level) / 0.062));
  return mix(color, ${rgb(0x94701f)}, 1.0 - smoothstep(0.5, 1.15, spot));
}
/** ふだんの色。背は黄褐色、帯の下は淡い金色を帯びた銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x5a4016)}, ${rgb(0x9a702a)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xcb9f52)}, smoothstep(0.16, 0.36, level));
  color = mix(color, ${rgb(0xe6cf9c)}, smoothstep(0.5, 0.66, level));
  color = mix(color, ${rgb(0xfaf0dc)}, smoothstep(0.7, 0.9, level));
  // 帯のすぐ上を、明るい金色の筋が走る
  color = mix(color, ${rgb(0xf0c870)}, ridge(q.y - BAND_TOP - 0.008 + 0.008 * smoothstep(0.4, 0.66, q.x), 0.0065) * past(0.24, 0.03, q.x) * 0.6);
  color = ridgeLine(q, color, vLevel);
  color *= netting(q, 1.0 - smoothstep(0.28, 0.6, level) * 0.8);
  color = mix(color, ${rgb(0x3a3a38)}, flecks(q) * 0.7);
  float dark = band(q);
  color = mix(color, ${rgb(0x8d95ab)}, smoothstep(0.0, 0.5, dark));
  color = mix(color, ${rgb(0x0f1632)} * (0.85 + 0.3 * mottle), dark);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x5c431a)}, head * (1.0 - smoothstep(0.2, 0.44, level)) * 0.85);
  color = mix(color, ${rgb(0xdcbf78)}, head * smoothstep(0.38, 0.55, level) * past(0.05, 0.02, q.x) * 0.7);
  // えらぶたの真ん中は、奥のえらが透けて鈍い緑金に見える
  color = mix(color, ${rgb(0x7f6c34)}, head * ridge(length((q.xy - vec2(0.186, 0.002)) * vec2(1.0, 0.62)), 0.02) * (0.4 + 0.5 * mottle));
  color = mix(color, ${rgb(0xf3e6c8)}, head * smoothstep(0.62, 0.8, level) * 0.8);
  color = mix(color, ${rgb(0xf0c98c)}, head * smoothstep(0.7, 0.85, level) * (1.0 - smoothstep(0.03, 0.12, q.x)) * 0.3);
  // 口先は少し暗く、下あごは黄みを帯びる
  color = mix(color, ${rgb(0x7d6236)}, (1.0 - smoothstep(0.005, 0.04, q.x)) * (1.0 - smoothstep(0.55, 0.75, vLevel)) * 0.6);
  // えらぶたのすぐ後ろの、暗い縁
  float gill = gillGap(q);
  color = mix(color, ${rgb(0x4a4436)}, ridge(gill - 0.008, 0.005) * smoothstep(0.2, 0.32, vLevel) * (1.0 - smoothstep(0.62, 0.76, vLevel)) * 0.55);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}
/** 追星の1粒。上が明るく、下に陰が付く */
void bead(inout vec3 color, vec2 d, float size) {
  float r = length(d) / size;
  color *= 1.0 - 0.45 * (1.0 - smoothstep(1.0, 1.35, r));
  color = mix(color, mix(${rgb(0xc4a294)}, ${rgb(0xfff2ea)}, smoothstep(-0.9, 0.4, d.y / size)), 1.0 - smoothstep(0.86, 1.04, r));
}
/** 雄の婚姻色。のどから腹が赤く染まり、口の周りに大きな追星が並ぶ */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x3c2c10)}, ${rgb(0x7d5c26)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xb08f58)}, smoothstep(0.16, 0.36, level));
  color = mix(color, ${rgb(0xe8b094)}, smoothstep(0.5, 0.64, level));
  // 赤は腹で一番濃く、尻びれの後ろで薄れる
  float belly = smoothstep(0.7, 0.92, level) * (1.0 - smoothstep(0.6, 0.76, q.x));
  color = mix(color, ${rgb(0xee6630)}, belly * 0.9);
  // 真下は、赤が抜けて桃色になる
  color = mix(color, ${rgb(0xffc9b0)}, smoothstep(0.92, 1.0, level) * past(0.2, 0.03, q.x) * 0.75);
  color = ridgeLine(q, color, vLevel);
  color *= netting(q, 1.0 - smoothstep(0.28, 0.6, level) * 0.6);
  color = mix(color, ${rgb(0x4a3436)}, flecks(q) * 0.7);
  float dark = band(q);
  color = mix(color, ${rgb(0x8f9bbd)}, smoothstep(0.0, 0.5, dark));
  color = mix(color, ${rgb(0x111d42)} * (0.85 + 0.3 * mottle), dark);
  // えらぶたのすぐ後ろの、濃い紺の弧
  float gill = gillGap(q);
  color = mix(color, ${rgb(0x141c30)}, ridge(gill - 0.009, 0.006) * smoothstep(0.16, 0.26, vLevel) * (1.0 - smoothstep(0.66, 0.8, vLevel)) * 0.9);
  // 顔は暗い褐色、えらぶたは鈍い金色、のどは鮮やかな赤
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x3b2e14)}, ${rgb(0x75603a)}, smoothstep(0.15, 0.5, level));
  face = mix(face, ${rgb(0xc79f48)}, past(-0.004, 0.026, q.x - cheekEdge(q.y)) * smoothstep(0.18, 0.42, level) * (0.55 + 0.6 * mottle));
  // ほおは、細かい銀の粒が散る
  face = mix(face, ${rgb(0xb3a084)}, smoothstep(0.38, 0.58, level) * past(0.05, 0.02, q.x) * smoothstep(0.35, 0.65, noise(q.xy * 620.0)) * 0.6);
  float chin = smoothstep(0.57, 0.78, level);
  face = mix(face, mix(${rgb(0xa63216)}, ${rgb(0xf0501e)}, smoothstep(0.01, 0.07, q.x + (mottle - 0.5) * 0.04)), chin);
  color = mix(color, face, head);
  // 追星。上あごと目の下に並ぶ粒と、下あごとほおの、つながった大きな粒
  for (float i = 0.0; i < 9.0; i++) {
    float turn = mix(3.5, 5.9, i / 8.0);
    vec2 jitter = vec2(hash(vec2(i, 3.0)), hash(vec2(i, 8.0))) - 0.5;
    bead(color, q.xy - vec2(0.081, 0.011) - vec2(-cos(turn), sin(turn)) * vec2(0.036, 0.031) - jitter * 0.003, 0.0027 + 0.0012 * jitter.x);
    if (i < 7.0) bead(color, q.xy - vec2(0.006 + i * 0.0075, 0.007 - i * 0.0028) - jitter.yx * 0.004, 0.0024);
    if (i < 5.0) bead(color, q.xy - vec2(0.014 + i * 0.0092, -0.022 - i * 0.004), 0.0052 - 0.0005 * abs(i - 2.0));
    if (i < 5.0) bead(color, q.xy - vec2(0.086 + i * 0.0085, -0.04 + 0.0012 * abs(i - 2.0)), 0.0062 - 0.0007 * abs(i - 2.0));
  }
  color = mix(color, rootColor(q) * 0.85, tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xb8a874)}, ${rgb(0xe6dcb0)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 上側に赤みが差す。婚姻色の雄では濃い
  iris = mix(iris, ${rgb(0xd8481c)}, smoothstep(0.2, 0.9, sin(angle)) * mix(0.5, 0.95, dress));
  vec3 color = mix(${rgb(0xe8c04a)}, iris, smoothstep(0.53, 0.58, r));
  color = mix(vec3(0.003), color, smoothstep(0.48, 0.52, r));
  return mix(color, ${rgb(0x4a4230)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  float isAnal = step(4.5, kind), isPaired = 1.0 - step(1.0, abs(kind - 3.5));
  // どのひれも黄色い。胸びれと腹びれは前の縁が濃い。ここが赤ければヌマムツ
  vec3 web = mix(${rgb(0xf6b832)}, ${rgb(0xdfb644)}, isTail);
  vec3 bone = mix(${rgb(0xd09a24)}, ${rgb(0xb09030)}, isTail);
  float lead = 1.0 - smoothstep(0.06, 0.3, u);
  web = mix(web, ${rgb(0xf5a610)}, lead * isPaired);
  // 背びれは、前の縁が赤く、後ろでは条の間に黒い筋が入る
  float red = isDorsal * (1.0 - smoothstep(0.2, 0.42, u + v * 0.08));
  float streak = isDorsal * smoothstep(0.08, 0.2, v) * (1.0 - smoothstep(0.5, 0.74, v)) * (1.0 - ray) * smoothstep(0.24, 0.42, u);
  web = mix(web, ${rgb(0x2a2418)}, streak * 0.8);
  // 雄では黄色も赤も濃い
  web = mix(web, web * vec3(1.05, 0.88, 0.5), dress * (1.0 - isTail));
  bone = mix(bone, bone * vec3(1.0, 0.8, 0.5), dress * (1.0 - isTail));
  vec3 flame = mix(${rgb(0xff6a40)}, ${rgb(0xff4e1c)}, dress) * 1.35;
  web = mix(web, flame, red);
  bone = mix(bone, flame, red);
  float film = mix(mix(0.62, 0.72, isTail), 0.76, dress);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.95 - 0.35 * smoothstep(0.16, 0.6, v)));
  film = max(film, max(red, max(streak * 0.8, lead * isPaired * 0.7)));
  return vec4(mix(web, bone, ray), max(film, ray * 0.78));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.12, 1.02, 0.86) + 0.18 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

const { smoothstep } = MathUtils;

export const KAWAMUTSU: FishPlan = {
  key: 'kawamutsu',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.84, eye: 1.36, grown: [0.35, 1.05], deepen: 0.04, anal: [0.8, 0.5], supple: [0.65, 0.25], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.25, gleam: 0.09 },
  scales: { size: 0.0174, shrink: 0.007 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.42;
    return { dress: male ? smoothstep(size, 9.5, 12) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
