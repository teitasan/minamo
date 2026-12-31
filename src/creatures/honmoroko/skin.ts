import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BARBEL, SHAPE, TAIL_ROOT } from './form';

/** ホンモロコの色と模様。沖を泳ぐ銀色の魚で、背は青みのある灰色、体側の縦帯は細く淡い。タモロコのような、帯の下の点の筋はない */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.142, 0.012, q.x) * past(0.04, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.008; return 0.129 - (d > 0.0 ? 7.0 : 9.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.796, 0.828, q.x + 6.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が体の端まで続いて見え、真ん中に、小さな暗い斑が残る */
vec3 rootColor(vec4 q) {
  vec3 color = ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1500.0)));
  return mix(color, ${rgb(0x4a5058)}, (1.0 - smoothstep(0.004, 0.0105, length((q.xy - vec2(0.826, 0.0)) * vec2(0.8, 1.0)))) * 0.75);
}
/** 縦帯の真ん中の高さ */
float stripeAt(float s) { return mix(0.0175, 0.0015, smoothstep(0.26, 0.76, s)); }
/** 縦帯。前は幅のあるかすんだ影で、後ろは細く締まる */
float stripe(vec4 q) {
  vec4 plate = scales(lattice(q));
  float y = q.y - stripeAt(q.x) + (plate.z - 0.5) * 0.003 + (cloud(vec2(q.x * 80.0, q.z * 200.0)) - 0.5) * 0.007;
  float wide = mix(0.0094, 0.005, smoothstep(0.3, 0.66, q.x));
  float net = mix(0.6, 1.0, smoothstep(0.3, 0.6, noise(q.xz * 340.0)));
  return (1.0 - smoothstep(wide * 0.35, wide * 1.25, abs(y))) * net * past(0.004, 0.012, gillGap(q)) * mix(0.75, 1.0, smoothstep(0.3, 0.62, q.x));
}
/** 帯の真ん中を通る、側線の小さな黒い点 */
float beads(vec4 q) {
  vec2 cell = lattice(q);
  float at = abs(fract(cell.x) - 0.5);
  return (1.0 - smoothstep(0.16, 0.3, length(vec2(at, cell.y * 0.9)))) * mix(0.5, 1.0, hash(vec2(floor(cell.x), 4.0))) * past(0.012, 0.01, gillGap(q)) * (1.0 - tailRoot(q));
}
/** えらぶたの上に、まばらに散る細かい点 */
float freckles(vec4 q) {
  vec2 p = mat2(0.86, 0.5, -0.5, 0.86) * q.xy * 190.0;
  vec2 cell = floor(p);
  vec2 at = fract(p) - 0.5 - (vec2(hash(cell), hash(cell + 5.0)) - 0.5) * 0.6;
  return (1.0 - smoothstep(0.12, 0.26, length(at))) * step(0.62, hash(cell + 11.0)) * headBone(q) * past(0.105, 0.012, q.x) * past(-0.01, 0.012, q.y);
}
/** 鼻の穴。前後に並ぶ2つ */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0335, 0.0165)), size) + ridge(length(q.xy - vec2(0.041, 0.0195)), size * 0.9); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.036, 0.058, q.w);
  float jaw = ridge(q.w - 0.006 - 0.18 * (q.x - 0.012), 0.002) * past(0.02, 0.006, q.x) * (1.0 - past(0.088, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0115, 0.0017), 0.8 * ridge(gill + 0.021, 0.0017)) * past(0.104, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0007 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += on * 0.0005 * ridge(q.z, 0.0016) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  h -= 0.0009 * ridge(gillGap(q) - 0.003, 0.0034) * (1.0 - past(0.043, 0.01, q.y));
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.0028) * (1.0 - past(0.024, 0.01, q.y)) * past(-0.05, 0.008, q.y) * headBone(q);
  // 口の線と、上唇の後ろの溝
  float lip = overLip(q);
  h -= 0.0019 * ridge(lip, 0.0021) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0072, 0.0016) * mouth(q) * past(0.007, 0.004, q.x);
  h -= 0.0016 * nostril(q, 0.0027);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  h -= 0.0006 * throat(q);
  return h + (1.0 - on) * 0.00025 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。体側から腹の近くまで広く光る */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.35, mix(0.44, 0.24, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.16, 0.36, vLevel) * (1.0 - 0.4 * smoothstep(0.78, 0.97, vLevel));
  flank *= 1.0 - 0.6 * stripe(q);
  float cover = headBone(q) * (1.0 - on) * past(0.055, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.8 + 0.2 * plate.z) + cover * 0.95));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.46 * ridge(gillGap(q) - 0.004, 0.0044) * (1.0 - past(0.043, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.003) * (1.0 - past(0.024, 0.01, q.y)) * past(-0.05, 0.008, q.y) * headBone(q);
  float lip = overLip(q);
  shade *= (1.0 - 0.72 * ridge(lip, 0.0022) * mouth(q)) * (1.0 - 0.25 * ridge(lip - 0.0072, 0.0018) * mouth(q) * past(0.007, 0.004, q.x));
  shade *= 1.0 - 0.7 * min(1.0, nostril(q, 0.0024));
  shade *= mix(0.5, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.24 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xcfd2c8)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える。淡い体側では弱くする */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.98 + (plate.z - 0.5) * mix(0.06, 0.15, deep)) * mix(1.0 - 0.42 * deep, 1.0, smoothstep(0.0, 0.17, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** 背は青みのある灰色、体側は明るい銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.08 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x343c32)}, ${rgb(0x566052)}, smoothstep(0.0, 0.18, level));
  color = mix(color, ${rgb(0xa3ada4)}, smoothstep(0.14, 0.32, level));
  color = mix(color, ${rgb(0xdce3e2)}, smoothstep(0.32, 0.5, level));
  color = mix(color, ${rgb(0xf8f7f2)}, smoothstep(0.62, 0.86, level));
  color *= netting(q, 1.0 - smoothstep(0.26, 0.58, level) * 0.85);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x454d42)}, head * (1.0 - smoothstep(0.2, 0.42, level)) * 0.8);
  color = mix(color, ${rgb(0xe6e9e6)}, head * smoothstep(0.42, 0.58, level) * past(0.045, 0.02, q.x) * 0.75);
  // 帯のすぐ上を、淡い金色の筋が走る
  color = mix(color, ${rgb(0xe8dfb4)}, ridge(q.y - stripeAt(q.x) - 0.0135, 0.0048) * past(0.012, 0.01, gillGap(q)) * (1.0 - tailRoot(q)) * 0.6);
  // 縦帯は、地の銀に青灰色がのるだけの淡さ
  color = mix(color, ${rgb(0x43566a)}, stripe(q) * 0.82);
  color = mix(color, ${rgb(0x2c353e)}, beads(q) * stripe(q) * 0.82);
  color = mix(color, ${rgb(0x4a5148)}, freckles(q) * 0.6);
  // えらぶたの上の、うすい暗がり
  color = mix(color, ${rgb(0x6f7870)}, ridge(q.y - 0.012, 0.009) * past(0.134, 0.007, q.x) * (1.0 - past(0.176, 0.01, q.x)) * headBone(q) * 0.45);
  // 口先は暗く、下唇の縁だけが白い
  float lip = overLip(q);
  color = mix(color, ${rgb(0x747465)}, (1.0 - smoothstep(0.004, 0.034, q.x)) * past(0.001, 0.003, lip) * 0.7);
  color = mix(color, ${rgb(0xe6e2d2)}, ridge(lip + 0.0036, 0.003) * mouth(q) * 0.7);
  color = mix(color, rootColor(q), tailRoot(q) * 0.85);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xc8ccc2)}, ${rgb(0xeceee4)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 虹彩は銀色で、上側だけがくすむ
  iris = mix(iris, ${rgb(0x7c7c66)}, smoothstep(0.35, 0.95, sin(angle)) * 0.7);
  vec3 color = mix(${rgb(0xe8dcae)}, iris, smoothstep(0.54, 0.6, r));
  color = mix(vec3(0.003), color, smoothstep(0.48, 0.52, r));
  return mix(color, ${rgb(0x50544c)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z;
  if (abs(kind - ${num(BARBEL.kind)}) < 0.1) return vec4(mix(${rgb(0xb8b6a2)}, ${rgb(0xeeebdc)}, smoothstep(0.05, 0.6, v)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  // 色の薄い、よく透ける膜。尾びれと背びれの条だけが、わずかに暗い
  vec3 web = mix(${rgb(0xe4e8dc)}, ${rgb(0xdadfca)}, isTail);
  vec3 bone = mix(${rgb(0xb8bca8)}, ${rgb(0xa2a99a)}, max(isTail, isDorsal));
  float film = mix(0.32, 0.46, isTail);
  // 上を向いて光を受ける腹びれは、そのままでは白く浮く
  float dim = 1.0 - (1.0 - step(0.5, abs(kind - 4.0))) * 0.2;
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.9 - 0.48 * smoothstep(0.1, 0.45, v)));
  return vec4(mix(web, bone, ray) * dim, max(film, ray * 0.74));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.0, 1.05, 1.08) + 0.2 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

export const HONMOROKO: FishPlan = {
  key: 'honmoroko',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.85, eye: 1.32, grown: [0.35, 1.05], deepen: 0, anal: [1, 1], supple: [0.72, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.42, gleam: 0.14 },
  scales: { size: 0.0208, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  // 雌雄の色の差は目立たないので、装いは作らない
  look: (_, quirk) => ({ dress: 0, tone: 0.93 + 0.14 * ((quirk * 7.31) % 1) }),
};
