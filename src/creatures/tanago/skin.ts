import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BARBEL, SHAPE, TAIL_ROOT } from './form';

/** タナゴの色と模様。ふだんは銀色で、体の後ろ半分に青緑の縦帯が走る。育った雄は、背が青紫、腹とひれが黒の婚姻色を装う */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.142, 0.01, q.x) * past(0.05, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.004; return 0.126 - (d > 0.0 ? 7.0 : 10.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.034, 0.01, q.y)) * past(-0.052, 0.008, q.y) * headBone(q); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { return smoothstep(0.796, 0.824, q.x + 4.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1300.0))); }
/** 今いるうろこの中心。模様の縁を、うろこの形にそろえるのに使う */
vec2 seat(vec4 q, vec4 plate) {
  float size = scaleSize(q.x);
  return vec2(q.x, q.y + plate.w * size);
}
/** 体側の縦帯。腹びれの付け根より前で細く始まり、尾へ向かって太く濃くなる。x は帯、y はすぐ上の桃色の筋 */
vec2 stripe(vec4 q) {
  vec4 plate = scales(lattice(q));
  float y = mix(seat(q, plate).y, q.y, 0.82);
  float rear = smoothstep(0.36, 0.7, q.x);
  float middle = mix(0.016, 0.004, smoothstep(0.4, 0.8, q.x));
  float half_ = mix(0.0035, 0.0105, rear) * (1.0 - 0.25 * past(0.76, 0.03, q.x));
  float seen = smoothstep(0.34, 0.5, q.x);
  float line = (1.0 - past(half_, 0.0042, abs(y - middle))) * seen;
  float above = ridge(y - middle - half_ - 0.0095, 0.0075) * smoothstep(0.42, 0.62, q.x);
  return vec2(line, above);
}
/** 肩の、輪郭のはっきりしない暗い斑。縦帯とはつながらない */
float shoulder(vec4 q) { return ridge(length((q.xy - vec2(0.232, 0.026)) * vec2(1.0, 0.72)) + (cloud(q.xy * 120.0) - 0.5) * 0.012, 0.0125) * scaled(q); }
/** うろこの付け根の、暗い三日月。体側に縦の点線として並ぶ */
float crescents(vec4 q) {
  vec4 plate = scales(lattice(q));
  return ridge(plate.x - 0.3, 0.13) * ridge(plate.w, 0.36) * scaled(q) * mix(0.6, 1.0, plate.z);
}
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.036, 0.056, q.w);
  float jaw = ridge(q.w - 0.006 - 0.2 * (q.x - 0.012), 0.002) * past(0.022, 0.006, q.x) * (1.0 - past(0.082, 0.01, q.x));
  float folds = ridge(gillGap(q) + 0.012, 0.0018) * past(0.094, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 鼻の穴。目の前に2つ並ぶ */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.034, 0.018)), size) + ridge(length(q.xy - vec2(0.042, 0.023)), size * 0.9); }
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0007 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += on * 0.0005 * ridge(q.z, 0.0018) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  h -= 0.001 * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.052, 0.01, q.y));
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q);
  // 口の線と、上唇の縁
  float lip = overLip(q);
  h -= 0.002 * ridge(lip, 0.002) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0075, 0.0018) * mouth(q) * past(0.01, 0.005, q.x);
  h -= 0.0018 * nostrils(q, 0.0028);
  h -= 0.0008 * throat(q);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.46, 0.25, smoothstep(0.0, 0.3, plate.y)), on) + 0.12 * smoothstep(0.26, 0.1, vLevel);
  float flank = smoothstep(0.12, 0.34, vLevel) * (1.0 - 0.55 * smoothstep(0.75, 0.97, vLevel)) * (1.0 - 0.6 * stripe(q).x);
  float cover = headBone(q) * (1.0 - on) * past(0.06, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.74 + 0.26 * plate.z) + cover * 0.85));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.5 * ridge(gillGap(q) - 0.004, 0.005) * (1.0 - past(0.052, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q);
  shade *= 1.0 - 0.72 * ridge(overLip(q), 0.0022) * mouth(q);
  shade *= 1.0 - 0.75 * nostrils(q, 0.0026);
  shade *= 1.0 - 0.3 * throat(q);
  // 胸びれの付け根
  shade *= 1.0 - 0.3 * ridge(length((q.xy - vec2(0.205, -0.062)) * vec2(1.0, 0.55)), 0.009);
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color, vec3 iris) {
  float gap = eyeGap(q);
  return mix(mix(vec3(0.01), iris, smoothstep(0.46, 0.58, gap)), color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.97 + (plate.z - 0.5) * mix(0.08, 0.18, deep)) * mix(1.0 - 0.36 * deep, 1.06, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.5 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は黄みのある灰褐色、体側は銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x3b3722)}, ${rgb(0x6d6640)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xacad98)}, smoothstep(0.17, 0.34, level));
  color = mix(color, ${rgb(0xd9dcd0)}, smoothstep(0.32, 0.52, level));
  color = mix(color, ${rgb(0xf7f4ea)}, smoothstep(0.68, 0.9, level));
  // えらの後ろに、うすい桃色が差す
  color = mix(color, ${rgb(0xe3b4b0)}, ridge(q.x - 0.225, 0.04) * smoothstep(0.34, 0.5, level) * (1.0 - smoothstep(0.7, 0.86, level)) * 0.45);
  color *= netting(q, 1.0 - smoothstep(0.26, 0.6, level) * 0.75);
  color *= 1.0 - 0.45 * crescents(q) * smoothstep(0.2, 0.34, vLevel) * (1.0 - smoothstep(0.62, 0.8, vLevel));
  color = mix(color, ${rgb(0x4f6468)}, shoulder(q) * 0.42);
  vec2 line = stripe(q);
  color = mix(color, ${rgb(0xc98f94)}, line.y * 0.55);
  color = mix(color, mix(${rgb(0x4f9384)}, ${rgb(0x1f4a4c)}, smoothstep(0.45, 0.8, q.x)), line.x * mix(0.62, 0.92, smoothstep(0.4, 0.66, q.x)));
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x5b5438)}, head * (1.0 - smoothstep(0.2, 0.42, vLevel)) * 0.7);
  color = mix(color, ${rgb(0xe6e6de)}, head * smoothstep(0.42, 0.6, vLevel) * past(0.05, 0.02, q.x) * 0.6);
  // 口先は少し赤みを帯びる
  color = mix(color, ${rgb(0xb09680)}, (1.0 - smoothstep(0.005, 0.034, q.x)) * 0.5);
  color = mix(color, rootColor(q), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q), ${rgb(0xcfcfc0)});
}
/** 雄の婚姻色。背は青紫に光り、胸は桃色、縦帯は緑に輝き、腹の下は黒い */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.08 + (mottle - 0.5) * 0.05;
  vec4 plate = scales(lattice(q));
  // 背の黒褐色の地に、うろこ1枚ずつが青から紫へ光る
  vec3 color = ${rgb(0x201c1e)};
  vec3 gem = mix(${rgb(0x4a68c0)}, ${rgb(0x7b64b4)}, smoothstep(0.35, 0.8, cloud(vec2(q.x * 16.0, q.y * 20.0 + 5.0)) + (plate.z - 0.5) * 0.3));
  float lit = smoothstep(0.3, 0.74, plate.x) * smoothstep(0.02, 0.3, plate.y) * (1.0 - 0.55 * smoothstep(0.2, 0.62, abs(plate.w))) * scaled(q);
  color = mix(color, gem, lit * smoothstep(0.06, 0.2, level) * mix(0.75, 1.0, plate.z));
  // 体側は、胸の桃色から、後ろの灰みがかった藤色へ
  vec3 flank = mix(${rgb(0xdf97ac)}, ${rgb(0xb7aab8)}, smoothstep(0.22, 0.46, q.x + (broad - 0.5) * 0.08));
  flank = mix(flank, ${rgb(0x9a86c2)}, smoothstep(0.52, 0.7, q.x) * 0.75);
  color = mix(color, flank * netting(q, 0.35), smoothstep(0.3, 0.46, level));
  color *= 1.0 - 0.45 * crescents(q) * smoothstep(0.3, 0.42, vLevel) * (1.0 - smoothstep(0.66, 0.8, vLevel));
  vec2 line = stripe(q);
  color = mix(color, ${rgb(0xa565a4)}, line.y * 0.5);
  color = mix(color, mix(${rgb(0x9cc26a)}, ${rgb(0x1f8f76)}, smoothstep(0.5, 0.78, q.x)), line.x * mix(0.7, 0.95, smoothstep(0.4, 0.6, q.x)));
  // 腹の下は黒い。境は、うろこの粒で崩れる
  float edge = 0.89 + (cloud(vec2(q.x * 180.0, q.w * 160.0)) - 0.5) * 0.2 + (plate.x - 0.5) * 0.04;
  float black = smoothstep(edge - 0.06, edge + 0.05, vLevel) * past(-0.004, 0.003, gillGap(q)) * (1.0 - smoothstep(0.62, 0.76, q.x));
  color = mix(color, ${rgb(0xe8b9b0)}, smoothstep(0.68, 0.8, level) * (1.0 - black) * 0.6 * (1.0 - smoothstep(0.5, 0.66, q.x)));
  color = mix(color, ${rgb(0x17151b)}, black * 0.94);
  // 顔は黒褐色。頬とえらぶたは紫と金に光り、のどへ向かってまた黒ずむ
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x231e1c)}, ${rgb(0x4e4244)}, smoothstep(0.2, 0.5, level));
  float cheek = past(0.0, 0.014, q.x - cheekEdge(q.y)) * smoothstep(0.3, 0.44, vLevel);
  face = mix(face, mix(${rgb(0xb596bc)}, ${rgb(0xcfa2b0)}, smoothstep(0.25, 0.85, cloud(q.xy * 60.0))), max(cheek, smoothstep(0.44, 0.6, level) * past(0.07, 0.02, q.x) * 0.7) * 0.85);
  face = mix(face, ${rgb(0x2a2428)}, smoothstep(0.74, 0.92, level) * 0.85);
  color = mix(color, face, head);
  // 追星。上唇の上と、目の前にかたまる白い粒
  float stars = 0.0;
  for (float i = 0.0; i < 9.0; i++) {
    vec2 jitter = vec2(hash(vec2(i, 3.0)), hash(vec2(i, 8.0))) - 0.5;
    stars += ridge(length(q.xy - vec2(0.0125, 0.0) - jitter * vec2(0.017, 0.026)), 0.0022 + 0.001 * jitter.x);
    if (i < 4.0) stars += ridge(length(q.xy - vec2(0.041, 0.028) - jitter.yx * vec2(0.014, 0.012)), 0.0019);
  }
  color = mix(color, ${rgb(0xf0eae6)}, min(1.0, stars) * head * 0.9);
  color = mix(color, rootColor(q) * vec3(0.7, 0.58, 0.55), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q), ${rgb(0xb9803c)});
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.9 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0);
  // 銀の虹彩。婚姻色の雄では、橙がかった金色になる
  vec3 iris = mix(mix(${rgb(0xb9bbb0)}, ${rgb(0xe3e2d2)}, fibre), mix(${rgb(0x9a5a22)}, ${rgb(0xd39a4c)}, fibre), dress);
  iris = mix(iris, ${rgb(0x5a5238)}, smoothstep(0.3, 0.95, sin(angle)) * mix(0.55, 0.35, dress));
  vec3 color = mix(mix(${rgb(0xdcc987)}, ${rgb(0xf0b860)}, dress), iris, smoothstep(0.53, 0.6, r));
  color = mix(vec3(0.003), color, smoothstep(0.46, 0.5, r));
  return mix(color, ${rgb(0x3c3a32)}, smoothstep(0.98, 1.22, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  if (abs(kind - ${num(BARBEL.kind)}) < 0.1) return vec4(mix(${rgb(0x6d634e)}, ${rgb(0x2c2723)}, max(dress, smoothstep(0.0, 0.6, v))), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  // ふだんは、黄みを帯びた薄い膜
  float yellow = max(isTail, isPectoral);
  vec3 web = mix(${rgb(0xdedcc2)}, ${rgb(0xd8c98a)}, yellow);
  vec3 bone = mix(${rgb(0xaaa582)}, ${rgb(0xa8985a)}, yellow);
  float film = mix(0.4, 0.55, isTail);
  // 背びれと尻びれは、黒ずんだ地に、淡い点線が2本通る
  float dots = max(ridgeAt(v - 0.42 + 0.06 * u, 0.055), ridgeAt(v - 0.68 + 0.06 * u, 0.05)) * mix(0.35, 1.0, smoothstep(0.3, 0.7, finNoise(vec2(fin.x * 3.0 + 5.0, floor(v * 4.0 + 0.2) * 3.7))));
  float smut = smoothstep(0.1, 0.26, v) * (1.0 - dots) * mix(0.55, 1.0, finNoise(vec2(fin.x * 2.6 + kind * 7.0, v * 7.0))) * (isDorsal + 0.55 * isAnal);
  web = mix(web, ${rgb(0x443f30)}, smut * 0.88 * (1.0 - dress));
  bone = mix(bone, ${rgb(0x3a3628)}, smut * 0.7 * (1.0 - dress));
  film = max(film, max(smut * 0.7, dots * 0.6 * isDorsal));
  // 雄のひれは黒い。点線だけが淡く残り、尾びれは赤褐色にくすむ
  float dark = max(isPelvic, max(isDorsal, isAnal));
  vec3 dressed = mix(web, ${rgb(0x1d191b)}, dark * (1.0 - 0.7 * dots * isDorsal));
  vec3 dressedBone = mix(bone, ${rgb(0x120f12)}, dark * (1.0 - 0.45 * dots * isDorsal));
  dressed = mix(dressed, ${rgb(0xb0603c)}, isTail * 0.8);
  dressedBone = mix(dressedBone, ${rgb(0x5a3427)}, isTail * 0.8);
  dressed = mix(dressed, ${rgb(0xc98c48)}, isPectoral * 0.7);
  float thick = mix(mix(film, 0.7, isTail), 0.86, dark);
  // 尻びれの縁は、幅広く白い
  float hem = isAnal * smoothstep(0.7, 0.76, v + (finNoise(vec2(fin.x * 2.0, 4.0)) - 0.5) * 0.05);
  dressed = mix(dressed, ${rgb(0xf6f4f2)}, hem);
  dressedBone = mix(dressedBone, ${rgb(0xe4e0de)}, hem);
  thick = max(thick, hem * 0.95);
  return vec4(mix(mix(web, dressed, dress), mix(bone, dressedBone, dress), ray), max(mix(film, thick, dress), ray * 0.75));
}`;

/** 見る角度で、青から紫、緑へ移る */
const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.4 * cos(6.2832 * (glance * 1.1 + vec3(0.1, 0.42, 0.7))); }`;

const { smoothstep } = MathUtils;

/** 口が小さく、中ほどの細かさの輪切りでは唇の形が出ないので、そこだけ増やす */
const DETAILS: FishPlan['details'] = { ...SHOALING, mid: { ...SHOALING.mid, rings: 28 } };

export const TANAGO: FishPlan = {
  key: 'tanago',
  shape: SHAPE,
  details: DETAILS,
  build: { slim: 0.88, low: 0.84, eye: 1.32, grown: [0.25, 0.65], deepen: 0.03, anal: [0.88, 0.95], supple: [0.5, 0.12], gait: GAITS.deep },
  finish: { eye: EYE, fins: `float ridgeAt(float x, float w) { return exp(-x * x / (w * w)); }\n${FINS}`, film: FILM, silver: 0.4, gleam: 0.13 },
  scales: { size: 0.0235, shrink: 0.007 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.45;
    return { dress: male ? smoothstep(size, 5.4, 7) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
