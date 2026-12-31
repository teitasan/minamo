import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BARBEL, SHAPE, TAIL_ROOT } from './form';

/** アブラボテの色と模様。若いうちから全身が黄褐色で、縦帯も肩の斑もない。育った雄は、油を塗ったような黒褐色になり、背びれと尻びれに橙の帯と黒い縁が出る */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.14, 0.01, q.x) * past(0.055, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.006; return 0.13 - (d > 0.0 ? 7.0 : 9.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.036, 0.01, q.y)) * past(-0.062, 0.008, q.y) * headBone(q); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.802, 0.832, q.x + 3.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1200.0))); }
/** うろこの付け根の、縦に長い暗い斑。前のうろこに隠れる 0.5 より前には置かない */
float crescents(vec4 q) {
  vec4 plate = scales(lattice(q));
  return ridge(plate.x - 0.57, 0.12) * ridge(plate.w, 0.3) * scaled(q) * mix(0.65, 1.0, plate.z);
}
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.036, 0.056, q.w);
  float jaw = ridge(q.w - 0.006 - 0.2 * (q.x - 0.012), 0.002) * past(0.022, 0.006, q.x) * (1.0 - past(0.084, 0.01, q.x));
  float folds = ridge(gillGap(q) + 0.012, 0.0018) * past(0.094, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.035, 0.026)), size) + ridge(length(q.xy - vec2(0.043, 0.031)), size * 0.9); }
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0008 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += on * 0.0004 * ridge(q.z, 0.0018) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  h -= 0.001 * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.054, 0.01, q.y));
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q);
  float lip = overLip(q);
  h -= 0.002 * ridge(lip, 0.002) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0078, 0.0018) * mouth(q) * past(0.01, 0.005, q.x);
  h -= 0.0018 * nostrils(q, 0.0028);
  h -= 0.0008 * throat(q);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。銀色のタナゴと違い、ぬれた油のように鈍く光る */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.44, 0.27, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.1, 0.4, vLevel) * (1.0 - 0.6 * smoothstep(0.75, 0.97, vLevel)) * (1.0 - 0.6 * crescents(q));
  float cover = headBone(q) * (1.0 - on) * past(0.06, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.42 + 0.3 * plate.z) + cover * 0.6));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.45 * ridge(gillGap(q) - 0.004, 0.005) * (1.0 - past(0.054, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q);
  shade *= 1.0 - 0.72 * ridge(overLip(q), 0.0022) * mouth(q);
  shade *= 1.0 - 0.7 * nostrils(q, 0.0026);
  shade *= 1.0 - 0.3 * throat(q);
  // 胸びれの付け根
  shade *= 1.0 - 0.3 * ridge(length((q.xy - vec2(0.203, -0.072)) * vec2(1.0, 0.55)), 0.009);
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  return mix(mix(vec3(0.01), ${rgb(0xcfc7ac)}, smoothstep(0.46, 0.58, gap)), color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。縁が暗く、網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.97 + (plate.z - 0.5) * mix(0.1, 0.2, deep)) * mix(1.0 - 0.36 * deep, 1.08, smoothstep(0.4, 0.78, plate.x)) * mix(1.0 - 0.46 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は焦げ茶、体側は金色を帯びた黄褐色、腹は淡い黄土色 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.05;
  vec4 plate = scales(lattice(q));
  vec3 color = mix(${rgb(0x3d2612)}, ${rgb(0x744d26)}, smoothstep(0.0, 0.18, level));
  color = mix(color, ${rgb(0xad7c42)}, smoothstep(0.16, 0.38, level));
  color = mix(color, ${rgb(0xc49a5e)}, smoothstep(0.4, 0.66, level));
  color = mix(color, ${rgb(0xdcc193)}, smoothstep(0.72, 0.94, level));
  color *= netting(q, 1.0 - smoothstep(0.55, 0.9, level) * 0.5);
  color *= 1.0 - 0.5 * crescents(q) * smoothstep(0.1, 0.24, vLevel) * (1.0 - smoothstep(0.76, 0.92, vLevel));
  // 背の上のうろこは、ところどころ金色に光る
  float glint = scaled(q) * smoothstep(0.45, 0.9, plate.z) * smoothstep(0.62, 0.85, plate.x) * ridge(plate.w, 0.2) * ridge(level - 0.16, 0.12);
  color = mix(color, ${rgb(0xd9c27e)}, glint * 0.42);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x54401f)}, head * (1.0 - smoothstep(0.2, 0.42, vLevel)) * 0.7);
  color = mix(color, mix(${rgb(0xb59f6a)}, ${rgb(0xd2bf85)}, smoothstep(0.35, 0.75, cloud(q.xy * 60.0))), head * smoothstep(0.42, 0.6, vLevel) * past(0.05, 0.02, q.x) * 0.7);
  color = mix(color, ${rgb(0x8c6a44)}, (1.0 - smoothstep(0.005, 0.034, q.x)) * 0.5);
  color = mix(color, rootColor(q), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q));
}
/** 雄の婚姻色。背から腹まで、緑がかった黒褐色に沈む */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.14 + (mottle - 0.5) * 0.06;
  vec4 plate = scales(lattice(q));
  vec3 color = mix(${rgb(0x17110b)}, ${rgb(0x35281a)}, smoothstep(0.02, 0.24, level));
  color = mix(color, ${rgb(0x574a26)}, smoothstep(0.2, 0.42, level));
  color = mix(color, ${rgb(0x4a3a20)}, smoothstep(0.5, 0.72, level));
  color = mix(color, ${rgb(0x231a12)}, smoothstep(0.74, 0.94, level));
  color *= netting(q, 1.0);
  color *= 1.0 - 0.55 * crescents(q);
  // うろこ1枚ずつの縁に、緑と銅色の油膜のような照り
  float lit = smoothstep(0.6, 0.86, plate.x) * smoothstep(0.02, 0.24, plate.y) * scaled(q) * smoothstep(0.08, 0.26, level) * (1.0 - smoothstep(0.7, 0.9, level));
  color = mix(color, mix(${rgb(0x6f7a3a)}, ${rgb(0x8a5e34)}, smoothstep(0.35, 0.7, cloud(vec2(q.x * 14.0, q.y * 18.0 + 5.0)) + (plate.z - 0.5) * 0.3)), lit * 0.5);
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x1a130c)}, ${rgb(0x43341e)}, smoothstep(0.16, 0.5, level));
  face = mix(face, mix(${rgb(0x6d5a2e)}, ${rgb(0x8a6a38)}, smoothstep(0.35, 0.75, cloud(q.xy * 60.0))), smoothstep(0.4, 0.56, level) * past(0.06, 0.02, q.x) * (1.0 - smoothstep(0.72, 0.9, level)) * 0.8);
  color = mix(color, face, head);
  // 追星。鼻先の左右に、白いこぶがかたまる
  float stars = 0.0;
  for (float i = 0.0; i < 8.0; i++) {
    vec2 jitter = vec2(hash(vec2(i, 3.0)), hash(vec2(i, 8.0))) - 0.5;
    stars += ridge(length(q.xy - vec2(0.0135, 0.009) - jitter * vec2(0.014, 0.014)), 0.0028 + 0.001 * jitter.x);
  }
  color = mix(color, ${rgb(0xe8dfd0)}, min(1.0, stars) * head * 0.85);
  color = mix(color, rootColor(q) * vec3(0.5, 0.42, 0.36), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.9 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0);
  // 暗い体の中で、目だけが白っぽく浮く
  vec3 iris = mix(${rgb(0xb9ae90)}, ${rgb(0xe8e0c8)}, fibre) * mix(1.0, 0.86, dress);
  iris = mix(iris, ${rgb(0x5f4c2c)}, smoothstep(0.35, 0.95, sin(angle)) * 0.6);
  vec3 color = mix(${rgb(0xe0b85e)}, iris, smoothstep(0.53, 0.6, r));
  color = mix(vec3(0.003), color, smoothstep(0.46, 0.5, r));
  return mix(color, ${rgb(0x33291a)}, smoothstep(0.98, 1.22, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  if (abs(kind - ${num(BARBEL.kind)}) < 0.1) return vec4(mix(${rgb(0xa88f62)}, ${rgb(0x5a4527)}, max(dress * 0.8, smoothstep(0.0, 0.7, v) * 0.4)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  float median = isDorsal + isAnal;
  float wave = (finNoise(vec2(fin.x * 1.8, kind * 5.0)) - 0.5) * 0.07;
  // ふだんは、黄褐色の薄い膜
  vec3 web = mix(${rgb(0xd9c994)}, ${rgb(0xcfae62)}, isTail);
  vec3 bone = mix(${rgb(0x9c8450)}, ${rgb(0x94783e)}, isTail);
  float film = mix(0.44, 0.52, isTail);
  // 背びれの中ほどの、黒ずんだ紡錘形の斑。膜にだけ出る
  float spindle = isDorsal * smoothstep(0.1, 0.24, v) * (1.0 - smoothstep(0.42, 0.6, v)) * (1.0 - ray);
  web = mix(web, ${rgb(0x4a3a22)}, spindle * mix(0.5, 0.85, dress));
  film = max(film, spindle * mix(0.55, 0.85, dress));
  // 縁に沿う橙の帯と、その外の黒い縁。尻びれの縁のほうが幅広い
  float from = mix(0.86, 0.72, isAnal) + wave;
  float band = median * smoothstep(from - 0.32, from - 0.2, v) * (1.0 - smoothstep(from - 0.02, from + 0.03, v));
  float hem = median * smoothstep(from - 0.02, from + 0.05, v);
  web = mix(web, ${rgb(0xf08a2c)}, band * mix(0.4, 0.95, dress));
  bone = mix(bone, ${rgb(0xd06a1e)}, band * mix(0.35, 0.9, dress));
  web = mix(web, ${rgb(0x15100c)}, hem * mix(0.4, 0.96, dress));
  bone = mix(bone, ${rgb(0x100c09)}, hem * mix(0.4, 0.95, dress));
  // 雄のほかのひれは、橙がかった茶色に濃くなる
  float rest = (isTail * 0.45 + isPelvic * 0.92 + isPectoral * 0.7 + median * (1.0 - band) * (1.0 - hem) * 0.55) * dress;
  web = mix(web, ${rgb(0x6a4018)}, rest);
  bone = mix(bone, ${rgb(0x4a3018)}, rest);
  film = max(film, max(max(band, hem) * mix(0.55, 0.93, dress), rest * 0.85));
  return vec4(mix(web, bone, ray), max(film, ray * 0.75));
}`;

/** 見る角度で、金色から緑へ移る */
const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.08, 0.98, 0.72) + 0.24 * cos(6.2832 * (glance * 0.9 + vec3(0.1, 0.3, 0.55))); }`;

const { smoothstep } = MathUtils;

/** 口が小さく、中ほどの細かさの輪切りでは唇の形が出ないので、そこだけ増やす */
const DETAILS: FishPlan['details'] = { ...SHOALING, mid: { ...SHOALING.mid, rings: 30 } };

export const ABURABOTE: FishPlan = {
  key: 'aburabote',
  shape: SHAPE,
  details: DETAILS,
  build: { slim: 0.88, low: 0.84, eye: 1.32, grown: [0.25, 0.6], deepen: 0.03, anal: [0.9, 0.95], supple: [0.46, 0.11], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.3, gleam: 0.07 },
  scales: { size: 0.0258, shrink: 0.007 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.5;
    return { dress: male ? smoothstep(size, 4.8, 6.2) : 0, tone: 0.9 + 0.18 * ((quirk * 7.31) % 1) };
  },
};
