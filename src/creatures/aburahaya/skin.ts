import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** アブラハヤの色と模様。黄褐色のぬめる体に、黒褐色の粒が集まった縦帯と、そのすぐ上の金色の筋。帯の下にも黒い粒が散る */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.15, 0.012, q.x) * past(0.045, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.006; return 0.136 - (d > 0.0 ? 5.0 : 9.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { float d = q.y - 0.003; return smoothstep(0.796, 0.825, q.x + 6.0 * d * d + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が体の端まで続いて見え、真ん中に、帯の終わりの黒い斑が残る */
vec3 rootColor(vec4 q) {
  vec3 color = ${rgb(TAIL_ROOT)} * vec3(0.98, 0.86, 0.62) * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0)));
  return mix(color, ${rgb(0x1d1810)}, (1.0 - smoothstep(0.006, 0.0135, abs(q.y - 0.0025))) * 0.95);
}
/** 縦帯の真ん中の高さと、幅の半分。前は太く、後ろは細く濃い */
float stripeAt(float s) { return mix(0.0175, 0.0035, smoothstep(0.28, 0.74, s)); }
float stripeWide(float s) { return mix(0.0185, 0.0105, smoothstep(0.34, 0.7, s)); }
/** うろこ1枚に1つの黒い粒。大きさと位置を崩す。much は粒の付くうろこの割合 */
float grain(vec4 plate, float much, float size) {
  vec2 off = vec2(fract(plate.z * 17.3), fract(plate.z * 41.7)) - 0.5;
  vec2 d = vec2((plate.x * 2.0 - 1.0) * 0.74 - 0.2, plate.w) - off * vec2(0.3, 0.36);
  float r = size * (0.55 + 0.85 * fract(plate.z * 73.1));
  return (1.0 - smoothstep(r * 0.72, r * 1.2, length(d))) * step(1.0 - much, fract(plate.z * 7.7));
}
/** 縦帯。黒褐色の粒が集まったもので、前のほうは地の色がのぞき、後ろほど詰まる。上の縁はそろい、下の縁はほどける */
float stripe(vec4 q) {
  vec4 plate = scales(lattice(q));
  float rear = smoothstep(0.34, 0.66, q.x);
  float wide = stripeWide(q.x);
  float y = q.y - stripeAt(q.x) + (cloud(vec2(q.x * 60.0, q.z * 150.0)) - 0.5) * 0.008 + (plate.z - 0.5) * mix(0.006, 0.003, rear);
  float inside = (1.0 - past(wide, 0.0028, y)) * past(-wide, mix(0.007, 0.0045, rear), y);
  // 地の色と銀紫の照りが、うろこの後ろの縁に細かくのぞく
  float open = smoothstep(0.42, 0.7, noise(q.xz * 260.0 + 40.0)) * smoothstep(0.52, 0.72, plate.x) * step(fract(plate.z * 5.3), mix(0.6, 0.25, rear));
  float net = mix(mix(0.8, 0.94, rear), 1.0, smoothstep(0.35, 0.62, noise(q.xz * 330.0)));
  return inside * net * (1.0 - open * mix(0.6, 0.4, rear)) * past(0.004, 0.006, gillGap(q));
}
/** 帯の上下に散る黒い粒。帯に近いほど多く、腹では消える */
float flecks(vec4 q) {
  vec4 plate = scales(lattice(q));
  float below = stripeAt(q.x) - stripeWide(q.x) - q.y;
  float much = 0.62 * (1.0 - smoothstep(0.0, 0.05, below)) * past(-0.006, 0.006, below) * (1.0 - 0.45 * smoothstep(0.62, 0.74, q.x));
  return grain(plate, much, 0.19) * past(0.012, 0.006, gillGap(q)) * smoothstep(0.012, 0.03, q.w);
}
/** 帯のすぐ上を、えらから尾まで走る金色の筋 */
float gilt(vec4 q) {
  vec4 plate = scales(lattice(q));
  float y = q.y - stripeAt(q.x) - stripeWide(q.x) - 0.0042 + (plate.z - 0.5) * 0.002;
  return ridge(y, 0.0036) * (0.55 + 0.45 * smoothstep(0.3, 0.75, plate.x)) * past(0.004, 0.012, gillGap(q)) * (1.0 - smoothstep(0.7, 0.79, q.x));
}
/** 頭の黒い斑。鼻の穴から目までと、えらぶたの上半分。帯が頭へ続いて見える */
float headMarks(vec4 q) {
  float snout = 1.0 - smoothstep(0.0055, 0.0125, length((q.xy - vec2(0.0425, 0.0095)) * vec2(0.62, 1.0)) + (cloud(q.xy * 150.0) - 0.5) * 0.007);
  float behind = ridge(q.y - 0.012, 0.007) * past(0.106, 0.005, q.x) * (1.0 - past(0.126, 0.006, q.x)) * 0.5;
  float cover = past(0.0, 0.005, q.x - cheekEdge(q.y) - 0.004) * past(0.0, 0.014, q.y) * (1.0 - past(0.029, 0.009, q.y)) * (1.0 - 0.5 * past(0.182, 0.02, q.x)) * headBone(q);
  return max(max(snout, behind), cover) * mix(0.72, 1.0, smoothstep(0.3, 0.62, cloud(q.xy * 230.0)));
}
/** ほおとえらぶたの下に散る、ごく小さな黒い点 */
float freckles(vec4 q) {
  vec2 p = mat2(0.86, 0.5, -0.5, 0.86) * q.xy * 175.0;
  vec2 cell = floor(p);
  vec2 at = fract(p) - 0.5 - (vec2(hash(cell), hash(cell + 5.0)) - 0.5) * 0.6;
  return (1.0 - smoothstep(0.12, 0.26, length(at))) * step(0.5, hash(cell + 11.0)) * headBone(q) * past(0.055, 0.01, q.x) * past(-0.036, 0.01, q.y) * (1.0 - past(0.004, 0.012, q.y));
}
/** 鼻の穴。前後に並ぶ2つ */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.037, 0.0215)), size) + ridge(length(q.xy - vec2(0.045, 0.025)), size * 0.9); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.04, 0.062, q.w);
  float jaw = ridge(q.w - 0.006 - 0.2 * (q.x - 0.012), 0.0021) * past(0.022, 0.007, q.x) * (1.0 - past(0.094, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0115, 0.0017), 0.8 * ridge(gill + 0.021, 0.0017)) * past(0.112, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ。うろこは細かく、ぬめりに埋もれてなめらか */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00024 * (1.0 - 0.7 * breast) * plate.x * smoothstep(0.0, 0.2, plate.y);
  vec2 cell = lattice(q);
  h += on * 0.00032 * ridge(q.z, 0.0014) * (0.6 + 0.4 * sin(cell.x * 6.2832));
  h -= 0.0009 * ridge(gillGap(q) - 0.003, 0.0034) * (1.0 - past(0.05, 0.01, q.y));
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.0028) * (1.0 - past(0.028, 0.01, q.y)) * past(-0.05, 0.008, q.y) * headBone(q);
  float lip = overLip(q);
  h -= 0.002 * ridge(lip, 0.0021) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0078, 0.0018) * mouth(q) * past(0.009, 0.005, q.x);
  h -= 0.0018 * nostril(q, 0.0028);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  h -= 0.0006 * throat(q);
  return h + (1.0 - on) * 0.00022 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。ぬめりの分だけ、ほかの魚よりなめらかにする */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.34, mix(0.38, 0.29, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.2, 0.42, vLevel) * (1.0 - 0.5 * smoothstep(0.78, 0.97, vLevel));
  flank *= (1.0 - 0.8 * stripe(q)) * (1.0 - 0.8 * flecks(q)) * (1.0 - 0.7 * headMarks(q));
  float cover = headBone(q) * (1.0 - on) * past(0.06, 0.02, q.x);
  float shine = flank * (on * (0.62 + 0.3 * plate.z) + cover * 0.85);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * max(shine, gilt(q) * (0.4 + 0.6 * plate.z)));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q);
  float shade = 1.0 - 0.46 * ridge(gill - 0.004, 0.0046) * (1.0 - past(0.05, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.003) * (1.0 - past(0.028, 0.01, q.y)) * past(-0.05, 0.008, q.y) * headBone(q);
  shade *= 1.0 - 0.72 * ridge(overLip(q), 0.0023) * mouth(q);
  shade *= 1.0 - 0.72 * min(1.0, nostril(q, 0.0025));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.24 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0x9f936c)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。細かいので、背でもうすい網目にとどめる */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.99 + (plate.z - 0.5) * mix(0.05, 0.13, deep)) * mix(1.0 - 0.24 * deep, 1.0, smoothstep(0.0, 0.18, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** 背はオリーブがかった黄褐色、帯の下は淡い真鍮色を帯びた銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.09 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x362b13)}, ${rgb(0x5f4e26)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x927c48)}, smoothstep(0.16, 0.34, level));
  color = mix(color, ${rgb(0xd3c290)}, smoothstep(0.46, 0.62, level));
  color = mix(color, ${rgb(0xf5eeda)}, smoothstep(0.68, 0.88, level));
  // 背の真ん中に、暗い筋が1本通る
  color = mix(color, ${rgb(0x2b210c)}, (1.0 - smoothstep(0.05, 0.16, sqrt(vLevel))) * past(0.13, 0.04, q.x) * 0.8);
  color *= netting(q, 1.0 - smoothstep(0.3, 0.6, level) * 0.7);
  color = mix(color, ${rgb(0xf0cc78)}, gilt(q) * 0.75);
  color = mix(color, ${rgb(0x2e2618)}, flecks(q) * 0.82);
  color = mix(color, ${rgb(0x1c1610)} * (0.8 + 0.45 * mottle), stripe(q) * 0.94);
  // 頭の上は褐色、ほおとえらぶたは金を帯びた銀、下は白
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x4d3d1c)}, head * (1.0 - smoothstep(0.22, 0.42, level)) * 0.8);
  color = mix(color, ${rgb(0xdccb98)}, head * smoothstep(0.42, 0.58, level) * past(0.055, 0.02, q.x) * 0.7);
  color = mix(color, ${rgb(0xf3ead6)}, head * smoothstep(0.66, 0.82, level) * 0.85);
  // 口先は、うすい橙褐色
  color = mix(color, ${rgb(0x8f6833)}, (1.0 - smoothstep(0.004, 0.036, q.x)) * (1.0 - smoothstep(0.55, 0.78, vLevel)) * 0.7);
  // えらぶたの手前の縁と上の縁に、金色の線が光る
  color = mix(color, ${rgb(0xecc458)}, head * (ridge(q.x - cheekEdge(q.y) - 0.0045, 0.0026) * past(-0.02, 0.012, q.y) * (1.0 - past(0.03, 0.006, q.y)) * (0.5 + 0.7 * mottle)) * 0.6);
  color = mix(color, ${rgb(0x1e180f)}, max(headMarks(q) * 0.95, freckles(q) * 0.6));
  // 上唇の縁と下唇は明るい
  float lip = overLip(q);
  color = mix(color, ${rgb(0xdcc79a)}, ridge(lip + 0.0042, 0.003) * mouth(q) * 0.7);
  // 胸びれの付け根は、橙色ににじむ
  color = mix(color, ${rgb(0xe07a28)}, ridge(length((q.xy - vec2(0.2125, -0.0455)) * vec2(1.0, 0.62)), 0.0095) * past(-0.002, 0.004, gillGap(q)) * 0.85);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xb9aa7c)}, ${rgb(0xe9dfba)}, 0.6 + 0.22 * sin(angle * 17.0 + sin(angle * 5.0) * 2.0));
  // 虹彩は、縦帯の続く前後と、上側が暗い
  iris = mix(iris, ${rgb(0x4a3a1c)}, max(smoothstep(0.4, 0.95, sin(angle)) * 0.8, 0.75 * smoothstep(0.84, 0.98, abs(cos(angle)))));
  // 瞳を、細い金色の輪が囲む
  vec3 color = mix(${rgb(0xf0cc62)}, iris, smoothstep(0.55, 0.61, r));
  color = mix(vec3(0.003), color, smoothstep(0.48, 0.52, r));
  return mix(color, ${rgb(0x463a20)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  // どのひれも、うすい黄を帯びて透ける。条は、背びれと尾びれでは褐色が濃い
  vec3 web = mix(${rgb(0xdccf9c)}, ${rgb(0xd2be7c)}, isTail);
  vec3 bone = mix(${rgb(0xb9a66c)}, ${rgb(0x9f8b52)}, max(isTail, isDorsal));
  // 胸びれは付け根が橙で、前の縁が黄色い
  float warm = isPectoral * (1.0 - smoothstep(0.08, 0.34, v));
  float lead = isPectoral * (1.0 - smoothstep(0.05, 0.3, u));
  web = mix(mix(web, ${rgb(0xe0b040)}, lead * 0.7), ${rgb(0xe87a24)}, warm);
  bone = mix(mix(bone, ${rgb(0xc08e2c)}, lead * 0.7), ${rgb(0xd86a1c)}, warm);
  // 縦帯の終わりの黒い斑が、尾びれの真ん中の条へにじむ
  float blot = isTail * exp(-pow((u - 0.5) / 0.13, 2.0)) * (1.0 - smoothstep(0.12, 0.38, v));
  web = mix(web, ${rgb(0x1d1810)}, blot * 0.8);
  bone = mix(bone, ${rgb(0x1d1810)}, blot * 0.9);
  float film = mix(0.36, 0.5, isTail);
  film = max(film, max(warm * 0.75, lead * 0.5));
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.92 - 0.45 * smoothstep(0.12, 0.5, v)));
  return vec4(mix(web, bone, ray), max(film, ray * 0.76));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.12, 1.03, 0.88) + 0.16 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

export const ABURAHAYA: FishPlan = {
  key: 'aburahaya',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.86, eye: 1.34, grown: [0.35, 1], deepen: 0, anal: [1, 1], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.22, gleam: 0.08 },
  scales: { size: 0.0128, shrink: 0.003 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  // 雌雄の色の差は目立たないので、装いは作らない。若い魚ほど明るく、育つと褐色が濃くなる
  look: (size, quirk) => ({ dress: 0, tone: 0.88 + 0.18 * ((quirk * 7.31) % 1) + 0.08 * (1 - MathUtils.smoothstep(size, 4, 11)) }),
};
