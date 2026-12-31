import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** タイリクバラタナゴの色と模様。ふだんは黄みを帯びた銀色で、体の後ろ半分に細い青緑の線が走る。育った雄は、背が青く、体側と腹がばら色に染まる */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.128, 0.01, q.x) * past(0.045, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.014; return 0.122 - (d > 0.0 ? 7.0 : 9.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.026, 0.01, q.y)) * past(-0.066, 0.008, q.y) * headBone(q); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.796, 0.826, q.x + 4.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.88, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1300.0))); }
/** 尾びれの付け根の真ん中の、赤い斑。体の端の色はひれへ続くので、ひれの中まで染まる */
float ember(vec4 q) { return past(0.775, 0.028, q.x + (cloud(q.xy * 90.0) - 0.5) * 0.03) * (1.0 - smoothstep(0.012, 0.036, abs(q.y + 0.001))); }
/** 体の後ろ半分の、青緑の線。背びれの下で針のように細く始まり、少し太くなって尾の付け根へ届く。タナゴの帯の半分ほどの太さ */
float stripe(vec4 q) {
  float middle = mix(0.008, -0.002, smoothstep(0.45, 0.78, q.x));
  float half_ = mix(0.0012, 0.0066, smoothstep(0.42, 0.66, q.x)) * (1.0 - 0.3 * past(0.77, 0.02, q.x));
  return (1.0 - past(half_, 0.0022, abs(q.y - middle))) * smoothstep(0.42, 0.52, q.x) * (1.0 - past(0.805, 0.012, q.x));
}
/** うろこの付け根の、縦に長い暗い斑。大きなうろこの列が、斜めの格子に見える。前のうろこに隠れる 0.5 より前には置かない */
float crescents(vec4 q) {
  vec4 plate = scales(lattice(q));
  return ridge(plate.x - 0.58, 0.13) * ridge(plate.w, 0.27) * scaled(q) * mix(0.62, 1.0, plate.z);
}
/** えらの後ろの、縦に並ぶ2つの斑。x は手前の桃色、y はその後ろの青黒い斑 */
vec2 collar(vec4 q) {
  vec4 plate = scales(lattice(q));
  float wave = (cloud(q.xy * 90.0) - 0.5) * 0.016 + (plate.x - 0.5) * 0.006;
  float tall = past(-0.06, 0.03, q.y) * (1.0 - past(0.075, 0.02, q.y));
  return vec2(ridge(q.x + wave - 0.203 + 0.1 * q.y, 0.016) * tall, ridge(q.x + wave - 0.243 + 0.1 * q.y, 0.0125) * past(-0.03, 0.022, q.y) * (1.0 - past(0.07, 0.022, q.y))) * scaled(q);
}
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.036, 0.056, q.w);
  float jaw = ridge(q.w - 0.006 - 0.2 * (q.x - 0.012), 0.002) * past(0.022, 0.006, q.x) * (1.0 - past(0.078, 0.01, q.x));
  float folds = ridge(gillGap(q) + 0.012, 0.0018) * past(0.088, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.031, 0.0155)), size) + ridge(length(q.xy - vec2(0.039, 0.0195)), size * 0.9); }
/** 側線の穴。えらの後ろの6枚だけにある */
float pores(vec4 q) { return ridge(q.z, 0.0018) * (1.0 - past(0.325, 0.006, q.x)) * scaled(q); }
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0008 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += 0.0003 * pores(q);
  h -= 0.001 * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.046, 0.01, q.y));
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q);
  float lip = overLip(q);
  h -= 0.002 * ridge(lip, 0.002) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0072, 0.0018) * mouth(q) * past(0.009, 0.005, q.x);
  h -= 0.0018 * nostrils(q, 0.0026);
  h -= 0.0008 * throat(q);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.46, 0.25, smoothstep(0.0, 0.3, plate.y)), on) + 0.12 * smoothstep(0.24, 0.08, vLevel);
  float flank = smoothstep(0.1, 0.32, vLevel) * (1.0 - 0.5 * smoothstep(0.78, 0.97, vLevel)) * (1.0 - 0.6 * stripe(q)) * (1.0 - 0.5 * crescents(q));
  float cover = headBone(q) * (1.0 - on) * past(0.06, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.72 + 0.28 * plate.z) + cover * 0.85));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.5 * ridge(gillGap(q) - 0.004, 0.005) * (1.0 - past(0.046, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q);
  shade *= 1.0 - 0.72 * ridge(overLip(q), 0.0022) * mouth(q);
  shade *= 1.0 - 0.75 * nostrils(q, 0.0024);
  shade *= 1.0 - 0.3 * throat(q);
  shade *= 1.0 - 0.3 * pores(q);
  // 胸びれの付け根
  shade *= 1.0 - 0.3 * ridge(length((q.xy - vec2(0.192, -0.083)) * vec2(1.0, 0.55)), 0.009);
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
  float tone = (0.97 + (plate.z - 0.5) * mix(0.08, 0.18, deep)) * mix(1.0 - 0.34 * deep, 1.06, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.46 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は黄みのあるオリーブ、体側はわずかに桃色を帯びた銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.08 + (mottle - 0.5) * 0.04;
  vec4 plate = scales(lattice(q));
  vec3 color = mix(${rgb(0x4d4a24)}, ${rgb(0x86803c)}, smoothstep(0.0, 0.14, level));
  color = mix(color, ${rgb(0xb9b48c)}, smoothstep(0.12, 0.27, level));
  color = mix(color, ${rgb(0xdbd9cc)}, smoothstep(0.25, 0.45, level));
  color = mix(color, ${rgb(0xf4efe8)}, smoothstep(0.66, 0.9, level));
  // 体側に、うすい桃色と青緑の照りがまだらに乗る
  float sheen = scaled(q) * smoothstep(0.28, 0.42, level) * (1.0 - smoothstep(0.72, 0.9, level));
  color = mix(color, mix(${rgb(0xe4bcc0)}, ${rgb(0xb9d6cc)}, step(0.6, plate.z)), sheen * 0.34);
  color *= netting(q, 1.0 - smoothstep(0.2, 0.55, level) * 0.7);
  color *= 1.0 - 0.5 * crescents(q) * smoothstep(0.16, 0.3, vLevel) * (1.0 - smoothstep(0.66, 0.84, vLevel));
  vec2 mark = collar(q);
  color = mix(color, ${rgb(0xe2a9a4)}, mark.x * 0.45);
  color = mix(color, ${rgb(0x5c7f86)}, mark.y * 0.42);
  color = mix(color, mix(${rgb(0x46b3a6)}, ${rgb(0x1f7f8e)}, smoothstep(0.5, 0.76, q.x)), stripe(q) * 0.9);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x6d6636)}, head * (1.0 - smoothstep(0.18, 0.4, vLevel)) * 0.7);
  color = mix(color, ${rgb(0xe6e4dc)}, head * smoothstep(0.42, 0.6, vLevel) * past(0.05, 0.02, q.x) * 0.6);
  color = mix(color, ${rgb(0xbf9c88)}, (1.0 - smoothstep(0.005, 0.034, q.x)) * 0.5);
  color = mix(color, rootColor(q), tailRoot(q) * 0.45);
  color = mix(color, ${rgb(0xd4805c)}, ember(q) * 0.3);
  return underEye(q, color * shadeAt(q), ${rgb(0xd6cdb8)});
}
/** 雄の婚姻色。背は青緑から青に輝き、体側は藤色、胸から腹はばら色 */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.05;
  vec4 plate = scales(lattice(q));
  vec3 color = mix(${rgb(0x242a33)}, ${rgb(0x5a5068)}, smoothstep(0.02, 0.22, level));
  // 体側は、胸のばら色から、後ろの藤色へ
  vec3 flank = mix(${rgb(0xf09aa6)}, ${rgb(0xd0a6cf)}, smoothstep(0.24, 0.5, q.x + (broad - 0.5) * 0.1));
  flank = mix(flank, ${rgb(0xcf9db0)}, smoothstep(0.6, 0.74, q.x));
  color = mix(color, flank, smoothstep(0.16, 0.38, level));
  // 腹の下と胸は、濃いばら色
  vec3 rose = mix(${rgb(0xf26a78)}, ${rgb(0xee95a0)}, smoothstep(0.3, 0.55, q.x));
  color = mix(color, rose, smoothstep(0.6, 0.84, level + 0.2 * smoothstep(0.34, 0.2, q.x)) * (1.0 - smoothstep(0.62, 0.74, q.x)) * 0.9);
  color *= netting(q, 0.62 - 0.35 * smoothstep(0.55, 0.85, level));
  color = mix(color, ${rgb(0x2b2c50)}, crescents(q) * smoothstep(0.14, 0.28, vLevel) * (1.0 - smoothstep(0.78, 0.95, vLevel)) * 0.85);
  // 背のうろこは1枚ずつ、うなじで青緑、後ろで青に光る
  vec3 gem = mix(${rgb(0x2fa8b4)}, ${rgb(0x4a63c4)}, smoothstep(0.2, 0.42, q.x + (plate.z - 0.5) * 0.12));
  float lit = smoothstep(0.28, 0.72, plate.x) * smoothstep(0.02, 0.3, plate.y) * scaled(q) * (1.0 - smoothstep(0.2, 0.42, level)) * (1.0 - 0.75 * smoothstep(0.42, 0.7, q.x));
  color = mix(color, gem, lit * mix(0.7, 1.0, plate.z));
  vec2 mark = collar(q);
  color = mix(color, ${rgb(0xef6f76)}, mark.x * 0.85);
  color = mix(color, ${rgb(0x2c4576)}, mark.y * 0.72);
  color = mix(color, mix(${rgb(0x55c8cc)}, ${rgb(0x1c86ae)}, smoothstep(0.5, 0.76, q.x)), stripe(q) * 0.94);
  // 顔は暗い藤色。頬とえらぶたは、赤と金に光る
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x35343c)}, ${rgb(0xa07a86)}, smoothstep(0.12, 0.42, level));
  float cheek = smoothstep(0.38, 0.56, level) * past(0.055, 0.02, q.x);
  face = mix(face, mix(${rgb(0xe2a2ac)}, ${rgb(0xe08a68)}, smoothstep(0.4, 0.75, cloud(q.xy * 60.0))), cheek * 0.9);
  face = mix(face, ${rgb(0xef8a8e)}, smoothstep(0.7, 0.9, level) * 0.7);
  color = mix(color, face, head);
  // 追星。上唇の上と、目の前にかたまる白い粒
  float stars = 0.0;
  for (float i = 0.0; i < 9.0; i++) {
    vec2 jitter = vec2(hash(vec2(i, 3.0)), hash(vec2(i, 8.0))) - 0.5;
    stars += ridge(length(q.xy - vec2(0.013, 0.008) - jitter * vec2(0.016, 0.015)), 0.0021 + 0.001 * jitter.x);
    if (i < 4.0) stars += ridge(length(q.xy - vec2(0.041, 0.027) - jitter.yx * vec2(0.014, 0.01)), 0.0017);
  }
  color = mix(color, ${rgb(0xf3ece8)}, min(1.0, stars) * head * 0.9);
  color = mix(color, rootColor(q) * vec3(0.95, 0.78, 0.72), tailRoot(q) * 0.5);
  color = mix(color, ${rgb(0xe8481c)}, ember(q) * 0.92);
  return underEye(q, color * shadeAt(q), ${rgb(0xd2401c)});
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.9 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0);
  // ふだんは銀で、上だけうすく赤い。婚姻色の雄では、全体が赤い
  vec3 iris = mix(${rgb(0xbdb9a8)}, ${rgb(0xe6e0cc)}, fibre);
  iris = mix(iris, ${rgb(0xc4603c)}, smoothstep(0.35, 0.95, sin(angle)) * 0.6);
  iris = mix(iris, mix(${rgb(0xb02a12)}, ${rgb(0xee6a2a)}, fibre), dress);
  vec3 color = mix(mix(${rgb(0xdcc987)}, ${rgb(0xf6c070)}, dress), iris, smoothstep(0.52, 0.6, r));
  color = mix(vec3(0.003), color, smoothstep(0.46, 0.5, r));
  return mix(color, ${rgb(0x3c3a32)}, smoothstep(0.98, 1.22, r));
}`;

const FINS = /* glsl */ `
float ridgeAt(float x, float w) { return exp(-x * x / (w * w)); }
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  // ふだんは、ほとんど色のない薄い膜
  vec3 web = mix(${rgb(0xe4e3d6)}, ${rgb(0xe6dfb4)}, isTail);
  vec3 bone = mix(${rgb(0xb0ab96)}, ${rgb(0xbcb184)}, isTail);
  float film = mix(0.34, 0.46, isTail);
  // 背びれの条に、淡い点が2列
  float dots = isDorsal * max(ridgeAt(v - 0.42 + 0.08 * u, 0.05), ridgeAt(v - 0.68 + 0.08 * u, 0.045)) * ray;
  float dusk = isDorsal * (1.0 - dots) * smoothstep(0.06, 0.2, v) * mix(0.5, 1.0, finNoise(vec2(fin.x * 2.6, v * 6.0)));
  web = mix(web, ${rgb(0x77766c)}, dusk * 0.55);
  bone = mix(bone, ${rgb(0x4e4d46)}, dusk * 0.5);
  bone = mix(bone, ${rgb(0xf4f2ea)}, dots * 0.85);
  film = max(film, dusk * 0.5);
  // 若い魚だけにある、背びれの前の黒い斑
  float young = isDorsal * (1.0 - smoothstep(0.25, 0.95, vGrown)) * smoothstep(1.15, 0.6, length(vec2((u - 0.15) / 0.17, (v - 0.5) / 0.32)));
  web = mix(web, ${rgb(0x0d0e10)}, young * 0.95);
  bone = mix(bone, ${rgb(0x121314)}, young * 0.92);
  film = max(film, young * 0.95);
  // 雄のひれは赤い。背びれは前の先だけが赤く、尻びれは全体がばら色で、縁が黒く細い
  float blush = isDorsal * smoothstep(0.5, 0.95, v + 0.16 * (1.0 - u)) * (1.0 - smoothstep(0.2, 0.62, u)) + isAnal * mix(0.62, 0.95, v) + isPectoral * 0.4 + isPelvic * 0.35 + isTail * 0.1;
  vec3 dressed = mix(web, ${rgb(0xe6503f)}, blush);
  vec3 dressedBone = mix(bone, ${rgb(0xb23a34)}, blush * 0.9);
  float hem = isAnal * smoothstep(0.88, 0.95, v);
  dressed = mix(dressed, ${rgb(0x2a2024)}, hem * 0.85);
  dressedBone = mix(dressedBone, ${rgb(0x1c1618)}, hem * 0.85);
  // 尾びれの真ん中は、付け根から赤くにじむ
  float glow = isTail * (1.0 - smoothstep(0.3, 0.75, v)) * (1.0 - smoothstep(0.16, 0.36, abs(u - 0.5)));
  dressed = mix(dressed, ${rgb(0xf0551f)}, glow);
  dressedBone = mix(dressedBone, ${rgb(0xd8431c)}, glow);
  web = mix(web, dressed, dress);
  bone = mix(bone, dressedBone, dress);
  film = mix(film, max(film, max(0.62 * blush + 0.2, glow * 0.9)), dress);
  // 腹びれの前の縁は白い。雄ではっきりし、ほかの個体ではうすい
  float edge = isPelvic * (1.0 - smoothstep(0.08, 0.2, u)) * mix(0.35, 1.0, dress);
  web = mix(web, ${rgb(0xfbfbfa)}, edge);
  bone = mix(bone, ${rgb(0xfbfbfa)}, edge);
  film = max(film, edge * 0.95);
  return vec4(mix(web, bone, ray), max(film, ray * 0.72));
}`;

/** 見る角度で、青緑から桃色へ移る */
const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.36 * cos(6.2832 * (glance * 1.1 + vec3(0.02, 0.36, 0.5))); }`;

const { smoothstep } = MathUtils;

/** 口が小さく、中ほどの細かさの輪切りでは唇の形が出ないので、そこだけ増やす */
const DETAILS: FishPlan['details'] = { ...SHOALING, mid: { ...SHOALING.mid, rings: 33 } };

export const BARATANAGO: FishPlan = {
  key: 'baratanago',
  shape: SHAPE,
  details: DETAILS,
  build: { slim: 0.88, low: 0.82, eye: 1.32, grown: [0.25, 0.65], deepen: 0.045, anal: [0.9, 0.95], supple: [0.42, 0.1], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.4, gleam: 0.14 },
  scales: { size: 0.0268, shrink: 0.007 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.5;
    return { dress: male ? smoothstep(size, 5, 6.5) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
