import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BARBEL, SHAPE, TAIL_ROOT } from './form';

/** タモロコの色と模様。褐色の背と黄みを帯びた銀の体側に、太い黒の縦帯。帯の上下に、細い点の列が筋になって並ぶ */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.152, 0.012, q.x) * past(0.05, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.006; return 0.138 - (d > 0.0 ? 6.0 : 9.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { float d = q.y + 0.001; return smoothstep(0.795, 0.83, q.x + 5.0 * d * d + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が体の端まで続いて見え、真ん中に、丸い黒斑が残る */
vec3 rootColor(vec4 q) {
  vec3 color = ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0)));
  return mix(color, ${rgb(0x14130f)}, 1.0 - smoothstep(0.008, 0.0145, length((q.xy - vec2(0.826, 0.0005)) * vec2(0.8, 1.0))));
}
/** 縦帯の真ん中の高さと、幅の半分。側線のすぐ上を太く通り、尾へ向かって細くなる */
float stripeAt(float s) { return mix(0.021, 0.0015, smoothstep(0.34, 0.8, s)); }
float stripeWide(float s) { return mix(0.0122, 0.0165, smoothstep(0.2, 0.34, s)) - 0.0068 * smoothstep(0.46, 0.78, s); }
/** 縦帯。真ん中ほど濃く、縁は細かい点にほどける */
float stripe(vec4 q) {
  vec4 plate = scales(lattice(q));
  float y = q.y - stripeAt(q.x) + (plate.z - 0.5) * 0.0045 + (cloud(vec2(q.x * 80.0, q.z * 210.0)) - 0.5) * 0.012;
  float wide = stripeWide(q.x);
  float inside = 1.0 - smoothstep(wide * 0.45, wide * 1.18, abs(y));
  float front = 1.0 - smoothstep(0.3, 0.55, q.x);
  // 前のほうは、うろこごとに地の色がのぞく
  float open = smoothstep(0.5, 0.75, plate.x) * step(fract(plate.z * 5.3), 0.3 + 0.35 * front) * (0.28 + 0.3 * front);
  float net = mix(0.62, 1.0, smoothstep(0.32, 0.6, noise(q.xz * 330.0)));
  return inside * net * (1.0 - open) * past(0.002, 0.008, gillGap(q));
}
/** うろこの列に沿って走る、細い点の列。帯の上下に3〜4本の筋になって見え、腹では消える */
float dotted(vec4 q) {
  vec2 cell = lattice(q);
  float row = floor(cell.y + 0.5);
  float off = cell.y - row + (noise(vec2(cell.x * 1.7, row * 7.0)) - 0.5) * 0.12;
  // 細かい点の寄り集まり。うろこ1枚ごとに濃い所と切れ目ができ、大きさも間隔もそろわない
  float bead = noise(vec2(cell.x * 2.3 + row * 5.3, row * 9.0));
  float grain = smoothstep(0.36, 0.62, noise(q.xz * vec2(330.0, 400.0)));
  float line = 1.0 - smoothstep(0.08, 0.24, abs(off) + 0.12 * (1.0 - smoothstep(0.2, 0.7, bead)));
  return line * grain * past(0.008, 0.006, gillGap(q)) * (1.0 - tailRoot(q)) * smoothstep(0.024, 0.05, q.w);
}
/** ほおとえらぶたに散る、小さな黒い点 */
float freckles(vec4 q) {
  vec2 p = mat2(0.86, 0.5, -0.5, 0.86) * q.xy * 165.0;
  vec2 cell = floor(p);
  vec2 at = fract(p) - 0.5 - (vec2(hash(cell), hash(cell + 5.0)) - 0.5) * 0.6;
  return (1.0 - smoothstep(0.14, 0.3, length(at))) * step(0.42, hash(cell + 11.0)) * headBone(q) * past(0.1, 0.012, q.x) * past(-0.026, 0.012, q.y);
}
/** 鼻の穴。前後に並ぶ2つ */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0305, 0.0245)), size) + ridge(length(q.xy - vec2(0.0385, 0.0285)), size * 0.9); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.042, 0.066, q.w);
  float jaw = ridge(q.w - 0.007 - 0.2 * (q.x - 0.012), 0.0022) * past(0.02, 0.006, q.x) * (1.0 - past(0.094, 0.012, q.x));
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
  float h = (1.0 - tailRoot(q)) * on * 0.0008 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += on * 0.0005 * ridge(q.z, 0.0018) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  h -= 0.001 * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.052, 0.01, q.y));
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.003) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.052, 0.008, q.y) * headBone(q);
  // 口の線と、厚めの上唇の後ろの溝
  float lip = overLip(q);
  h -= 0.002 * ridge(lip, 0.0021) * mouth(q);
  h -= 0.0008 * ridge(lip - 0.0082, 0.0018) * mouth(q) * past(0.007, 0.004, q.x);
  h -= 0.0018 * nostril(q, 0.003);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  h -= 0.0007 * throat(q);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.38, mix(0.47, 0.29, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.14, 0.38, vLevel) * (1.0 - 0.5 * smoothstep(0.75, 0.97, vLevel));
  flank *= (1.0 - 0.9 * stripe(q)) * (1.0 - 0.7 * dotted(q));
  float cover = headBone(q) * (1.0 - on) * past(0.06, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.62 + 0.32 * plate.z) + cover * 0.8));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.46 * ridge(gillGap(q) - 0.004, 0.0046) * (1.0 - past(0.052, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.0032) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.052, 0.008, q.y) * headBone(q);
  float lip = overLip(q);
  shade *= (1.0 - 0.74 * ridge(lip, 0.0023) * mouth(q)) * (1.0 - 0.3 * ridge(lip - 0.0082, 0.002) * mouth(q) * past(0.007, 0.004, q.x));
  shade *= 1.0 - 0.72 * min(1.0, nostril(q, 0.0026));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.26 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xb5a878)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、真ん中が金色に光る */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.98 + (plate.z - 0.5) * mix(0.08, 0.2, deep)) * mix(1.0 - 0.45 * deep, 1.0, smoothstep(0.0, 0.18, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** 背は褐色、体側は黄みを帯びた銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.04;
  vec4 plate = scales(lattice(q));
  vec3 color = mix(${rgb(0x382d14)}, ${rgb(0x5e4f26)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x8d7c4a)}, smoothstep(0.16, 0.36, level));
  color = mix(color, ${rgb(0xcdbf8e)}, smoothstep(0.44, 0.6, level));
  color = mix(color, ${rgb(0xf3ecd8)}, smoothstep(0.7, 0.9, level));
  float back = 1.0 - smoothstep(0.2, 0.44, level);
  // 背のうろこは、真ん中に金色の粒が光る
  float gilt = smoothstep(0.42, 0.62, plate.x) * (1.0 - smoothstep(0.16, 0.34, abs(plate.w))) * scaled(q);
  color = mix(color, ${rgb(0xc3a95a)}, gilt * back * smoothstep(0.03, 0.12, level) * (0.25 + 0.4 * plate.z));
  color *= netting(q, 1.0 - smoothstep(0.3, 0.62, level) * 0.75);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x4a3d1f)}, head * (1.0 - smoothstep(0.2, 0.42, level)) * 0.85);
  // ほおとえらぶたは金を帯びた銀色で、下は白い
  color = mix(color, ${rgb(0xd6c791)}, head * smoothstep(0.4, 0.56, level) * past(0.05, 0.02, q.x) * 0.75);
  color = mix(color, ${rgb(0xf3ebd9)}, head * smoothstep(0.64, 0.8, level) * 0.85);
  // 目の前の、くすんだ褐色の斑
  color = mix(color, ${rgb(0x5a4824)}, (1.0 - smoothstep(0.4, 1.0, length((q.xy - vec2(0.03, 0.004)) / vec2(0.022, 0.012)))) * 0.7);
  // 帯のすぐ上に、明るい筋が沿う
  color = mix(color, ${rgb(0xe0cd8c)}, ridge(q.y - stripeAt(q.x) - stripeWide(q.x) - 0.0055, 0.004) * past(0.012, 0.01, gillGap(q)) * (1.0 - tailRoot(q)) * 0.6);
  color = mix(color, ${rgb(0x2a2519)}, dotted(q) * 0.85);
  color = mix(color, ${rgb(0x17171c)} * (0.8 + 0.4 * mottle), stripe(q) * 0.94);
  // えらぶたの上に、帯の続きの暗い斑
  float cover = ridge(q.y - 0.018, 0.011) * past(0.142, 0.007, q.x) * (1.0 - past(0.19, 0.01, q.x)) * headBone(q);
  color = mix(color, ${rgb(0x2a2418)}, max(cover * 0.55 * mix(0.6, 1.0, mottle), freckles(q) * 0.75));
  // 唇は、うすい肌色
  color = mix(color, ${rgb(0xc9b48c)}, ridge(overLip(q) - 0.001, 0.0062) * mouth(q) * 0.6);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.9 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xa89c74)}, ${rgb(0xdccf9f)}, 0.5 + 0.4 * sin(angle * 21.0 + sin(angle * 7.0) * 2.0));
  // 虹彩は、上側が暗い
  iris = mix(iris, ${rgb(0x4a3d20)}, smoothstep(0.3, 0.95, sin(angle)) * 0.8);
  // 瞳を、金色の輪が囲む
  vec3 color = mix(${rgb(0xecc96c)}, iris, smoothstep(0.56, 0.64, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.51, r));
  return mix(color, ${rgb(0x3c331d)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  if (abs(kind - ${num(BARBEL.kind)}) < 0.1) return vec4(mix(${rgb(0xb09a6c)}, ${rgb(0xe6dabb)}, smoothstep(0.05, 0.6, v)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  // どのひれも、うすい黄を帯びて透ける。模様はない
  vec3 web = mix(${rgb(0xdccf98)}, ${rgb(0xd2bf78)}, isTail);
  vec3 bone = mix(${rgb(0xa8965a)}, ${rgb(0x94834c)}, max(isTail, isDorsal));
  float film = mix(0.36, 0.5, isTail);
  // 尾の付け根の黒斑が、真ん中の条へにじむ
  float blot = isTail * exp(-pow((u - 0.5) / 0.11, 2.0)) * (1.0 - smoothstep(0.08, 0.3, v));
  web = mix(web, ${rgb(0x1d1a12)}, blot * 0.8);
  bone = mix(bone, ${rgb(0x1d1a12)}, blot * 0.9);
  // 上を向いて光を受ける腹びれは、そのままでは白く浮く
  float dim = 1.0 - (1.0 - step(0.5, abs(kind - 4.0))) * 0.18;
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.9 - 0.45 * smoothstep(0.1, 0.45, v)));
  return vec4(mix(web, bone, ray) * dim, max(film, ray * 0.76));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.1, 1.03, 0.9) + 0.15 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

export const TAMOROKO: FishPlan = {
  key: 'tamoroko',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.85, eye: 1.32, grown: [0.3, 0.9], deepen: 0, anal: [1, 1], supple: [0.65, 0.25], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.22, gleam: 0.08 },
  scales: { size: 0.0222, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  // 雌雄の色の差は目立たないので、装いは作らない
  look: (_, quirk) => ({ dress: 0, tone: 0.9 + 0.18 * ((quirk * 7.31) % 1) }),
};
