import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT, THREAD } from './form';

/** コノシロの色と模様。暗いオリーブの背と銀の体側。上半分に黒い点の列、えらの後ろに大きな黒斑が1つ。季節や雌雄で色は変わらない */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.15, 0.012, q.x) * past(0.06, 0.012, q.y);
  return max(past(0.005, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。下で前へ曲がる */
float cheekEdge(float y) { float d = y + 0.012; return 0.117 - (d > 0.0 ? 5.0 : 11.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.79, 0.85, q.x + 4.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.88, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1500.0))); }
/** えらの後ろの黒斑。上が細く、下が丸い */
float spot(vec4 q) {
  vec2 d = q.xy - vec2(0.234, 0.027);
  d.x += d.y * 0.12;
  float wide = mix(0.0135, 0.009, smoothstep(0.0, 0.024, d.y));
  return 1.0 - smoothstep(0.8, 1.12, length(d / vec2(wide, 0.0235)) + (cloud(q.xy * 260.0) - 0.5) * 0.3);
}
/** 上半分の黒い点。うろこの列に1列おきに載り、1枚に1つ。尾へ向かうと前後につながり、線になる */
float dots(vec4 q) {
  vec2 p = lattice(q) - vec2(0.12, 0.0);
  vec2 cell = floor(p + 0.5);
  vec2 d = p - cell + (vec2(hash(cell), hash(cell + 5.0)) - 0.5) * 0.12;
  float run = smoothstep(0.55, 0.8, q.x);
  float dot_ = 1.0 - smoothstep(0.7, 1.15, length(d / vec2(mix(0.25, 0.44, run), mix(0.24, 0.17, run))));
  // 体の真ん中より下の列は、薄れて消える
  float fade = 1.0 - smoothstep(0.42, 0.56, vLevel);
  return dot_ * fade * mix(0.72, 1.0, hash(cell + 11.0)) * scaled(q) * past(0.232, 0.012, q.x) * (1.0 - past(0.825, 0.02, q.x));
}
/** 腹の縁に並ぶ、とがったうろこ。x は前後の位置（0〜1。後ろがとがる）、y は濃さ */
vec2 keel(vec4 q) {
  float on = (1.0 - smoothstep(0.011, 0.014, q.w)) * past(0.125, 0.012, q.x) * (1.0 - past(0.585, 0.008, q.x));
  // 縁から離れるほど、うろこの前へ寄る
  return vec2(fract(q.x * 62.0 + q.w * 42.0), on);
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.05, q.w)) * (1.0 - smoothstep(0.18, 0.36, q.x));
  vec2 edge = keel(q);
  float h = (1.0 - tailRoot(q)) * on * 0.00055 * (1.0 - 0.5 * breast) * (1.0 - edge.y) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += 0.0016 * edge.y * edge.x * smoothstep(1.0, 0.84, edge.x);
  float gill = gillGap(q);
  h -= 0.0009 * ridge(gill - 0.0025, 0.0034) * (1.0 - past(0.06, 0.012, q.y));
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.003) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.056, 0.01, q.y) * headBone(q);
  float lip = overLip(q);
  h -= 0.0016 * ridge(lip, 0.0018) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0075, 0.0017) * mouth(q) * past(0.008, 0.005, q.x);
  h -= 0.0014 * (ridge(length(q.xy - vec2(0.02, 0.0125)), 0.0022) + ridge(length(q.xy - vec2(0.0265, 0.0155)), 0.002));
  h -= 0.0005 * ridge(eyeGap(q) - 1.18, 0.08);
  return h + (1.0 - on) * 0.0002 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。背は鈍く、体側は鏡のように返す。黒い斑と点は光らない */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.32, mix(0.42, 0.24, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.1, 0.42, vLevel) * (1.0 - 0.35 * smoothstep(0.8, 0.98, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.05, 0.02, q.x);
  float dark = max(spot(q), dots(q));
  return vec2(mix(rough, 0.45, max(tailRoot(q), dark)), (1.0 - tailRoot(q)) * (1.0 - 0.9 * dark) * flank * (on * (0.78 + 0.22 * plate.z) + cover * 0.95));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  // えらの縁の陰は、のどの側では淡い
  float shade = 1.0 - mix(0.18, 0.4, smoothstep(0.015, 0.05, q.w)) * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.06, 0.014, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.003) * (1.0 - past(0.03, 0.01, q.y)) * past(-0.056, 0.01, q.y) * headBone(q);
  shade *= 1.0 - 0.6 * ridge(overLip(q), 0.002) * mouth(q);
  shade *= 1.0 - 0.7 * (ridge(length(q.xy - vec2(0.02, 0.0125)), 0.0021) + ridge(length(q.xy - vec2(0.0265, 0.0155)), 0.0019));
  vec2 edge = keel(q);
  shade *= 1.0 - 0.2 * edge.y * smoothstep(0.75, 0.95, edge.x);
  return shade * mix(0.5, 1.0, smoothstep(0.92, 1.22, eyeGap(q)));
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xcfc48c)}, smoothstep(0.48, 0.6, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこの重なり。後ろの縁が三日月形に淡く光る */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.98 + (plate.z - 0.5) * 0.09) * mix(1.0 - 0.2 * deep, 1.07, smoothstep(0.24, 0.7, plate.x)) * mix(1.0 - 0.32 * deep, 1.0, smoothstep(0.0, 0.17, plate.y));
  return mix(1.0, tone, scaled(q));
}
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 44.0, q.z * 56.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.06 + (mottle - 0.5) * 0.03;
  // 背は青みを帯びた暗いオリーブ。真鍮色の照りをはさんで、銀へ移る
  vec3 color = mix(${rgb(0x2f3a35)}, ${rgb(0x5a6350)}, smoothstep(0.0, 0.13, level));
  color = mix(color, ${rgb(0x9a9a78)}, smoothstep(0.1, 0.26, level));
  color = mix(color, ${rgb(0xc3c6b4)}, smoothstep(0.24, 0.4, level));
  color = mix(color, ${rgb(0xe4ebed)}, smoothstep(0.38, 0.52, level));
  color = mix(color, ${rgb(0xf8faf8)}, smoothstep(0.54, 0.76, level));
  // うろこ1枚ずつの、うすい桃色と青の照り
  vec4 plate = scales(lattice(q));
  float glint = scaled(q) * smoothstep(0.2, 0.7, plate.x) * smoothstep(0.3, 0.5, level) * (1.0 - smoothstep(0.75, 0.95, level));
  color = mix(color, mix(${rgb(0xe8d6e4)}, ${rgb(0xcfe2f0)}, step(0.5, plate.z)), glint * 0.26);
  color *= netting(q, 1.0 - smoothstep(0.55, 0.85, level) * 0.6);
  // 頭の上は飴色に透け、えらぶたは真鍮色を帯びた銀の板
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, mix(${rgb(0x35382e)}, ${rgb(0x5c5a42)}, smoothstep(0.02, 0.3, vLevel) * 0.7 + 0.3 * mottle), head * (1.0 - smoothstep(0.24, 0.42, vLevel)) * 0.85);
  color = mix(color, ${rgb(0xe3e6e2)}, head * smoothstep(0.36, 0.52, vLevel) * past(0.04, 0.015, q.x) * 0.75);
  color = mix(color, ${rgb(0xc9ab62)}, head * ridge(length((q.xy - vec2(0.15, 0.034)) * vec2(0.8, 1.2)), 0.022) * (0.35 + 0.5 * mottle));
  color = mix(color, ${rgb(0xe6cfd4)}, head * ridge(length((q.xy - vec2(0.15, -0.03)) * vec2(1.0, 0.8)), 0.022) * 0.45);
  // えらぶたには、後ろ下へ流れる細い筋と、青い照りのむらがある
  float fanned = headBone(q) * past(0.0, 0.006, q.x - cheekEdge(q.y)) * smoothstep(0.34, 0.5, vLevel);
  float streak = 0.5 + 0.5 * sin(atan(q.y - 0.03, q.x - 0.11) * 34.0 + mottle * 5.0);
  color *= 1.0 - 0.1 * fanned * streak;
  color = mix(color, ${rgb(0xb9cfda)}, fanned * smoothstep(0.45, 0.75, cloud(q.xy * vec2(60.0, 40.0) + 3.0)) * 0.55);
  // 頬は、目の下から斜めに走る骨の縁で、明るさが分かれる
  float jowl = headBone(q) * (1.0 - past(0.0, 0.003, q.x - cheekEdge(q.y))) * past(0.045, 0.01, q.x) * smoothstep(0.42, 0.56, vLevel);
  color = mix(color, ${rgb(0xa9b0a6)}, jowl * smoothstep(0.42, 0.7, cloud(q.xy * vec2(70.0, 50.0) + 9.0)) * 0.5);
  color = mix(color, ${rgb(0xf6f3e4)}, jowl * ridge(q.y + 0.024 - (q.x - 0.06) * 0.1, 0.0028) * 0.6);
  // 鼻先は、身が透けて薄い桃色を帯びる
  color = mix(color, ${rgb(0xa8948a)}, (1.0 - smoothstep(0.004, 0.036, q.x)) * mix(0.35, 0.6, smoothstep(0.1, 0.5, vLevel)));
  color = mix(color, ${rgb(0x23251f)}, dots(q) * 0.86);
  color = mix(color, ${rgb(0x14161a)}, spot(q) * 0.94);
  // 腹の縁のとがったうろこは、先が白く光る
  vec2 edge = keel(q);
  color = mix(color, mix(${rgb(0xd8dddb)}, ${rgb(0xfdfdf8)}, smoothstep(0.1, 0.7, edge.x)), edge.y * 0.8);
  color = mix(color, rootColor(q), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 虹彩は淡い金色。上の縁だけ暗い
  vec3 iris = mix(${rgb(0xbfae68)}, ${rgb(0xe6dcae)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0x5b5230)}, smoothstep(0.4, 0.98, sin(angle)) * 0.7);
  vec3 color = mix(${rgb(0xe8d27a)}, iris, smoothstep(0.55, 0.62, r));
  color = mix(vec3(0.003), color, smoothstep(0.5, 0.54, r));
  return mix(color, ${rgb(0x55543f)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isBack = 1.0 - step(0.5, abs(kind - 1.0)), isThread = 1.0 - step(0.05, abs(kind - ${num(THREAD)}));
  // 尾びれは暗い黄。下の葉ほど黄色く、後ろの縁は黒ずむ
  vec3 web = mix(${rgb(0xdedecb)}, ${rgb(0x7d7b5c)}, isBack);
  web = mix(web, mix(${rgb(0xb09f50)}, ${rgb(0xdcb83c)}, smoothstep(0.35, 0.9, fin.w)), isTail);
  vec3 bone = mix(web * 0.72, web * 0.6, isBack);
  float rim = isTail * smoothstep(0.62, 1.0, v) + isBack * smoothstep(0.7, 1.0, v) * 0.6;
  web = mix(web, ${rgb(0x4a4632)}, rim * 0.6);
  bone = mix(bone, ${rgb(0x3a3727)}, rim * 0.6);
  float film = 0.32 + 0.24 * isTail + 0.14 * isBack;
  vec4 color = vec4(mix(web, bone, ray), max(film, ray * 0.68));
  return mix(color, vec4(mix(${rgb(0x5a563c)}, ${rgb(0xb4b092)}, smoothstep(0.1, 0.8, fin.w)), 1.0), isThread);
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return 1.04 + 0.26 * cos(6.2832 * (glance * 1.0 + vec3(0.06, 0.3, 0.56))); }`;

/** 口が小さく、中ほどの細かさの輪切りでは唇の形が出ないので、そこだけ増やす */
const DETAILS: FishPlan['details'] = { ...SHOALING, mid: { ...SHOALING.mid, rings: 28 } };

export const KONOSHIRO: FishPlan = {
  key: 'konoshiro',
  shape: SHAPE,
  details: DETAILS,
  build: { slim: 0.84, low: 0.86, eye: 1.35, grown: [0.5, 1.8], deepen: 0, anal: [1, 1], supple: [0.55, 0.2], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.42, gleam: 0.25 },
  scales: { size: 0.0168, shrink: 0.005 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  look: (_, quirk) => ({ dress: 0, tone: 0.94 + 0.12 * ((quirk * 7.31) % 1) }),
};
