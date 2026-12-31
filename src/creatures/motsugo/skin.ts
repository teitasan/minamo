import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** モツゴの色と模様。灰褐色の体に、口先から目を抜けて尾まで続く細い黒の帯。育った雄は、帯が消えて全身が黒ずみ、口の周りに追星が出る */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.155, 0.012, q.x) * past(0.05, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.008; return 0.148 - (d > 0.0 ? 7.0 : 9.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { float d = q.y - 0.006; return smoothstep(0.785, 0.831, q.x + 6.0 * d * d + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))); }
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/**
 * 閉じた口の線から後ろへの隔たり。鼻先の上の縁から口角へ、立ち気味に下りる。負の側が、一番前へ出た下あごの先。
 * 形のほうの線は体の上の縁まで届かないので、前の端だけは描いて延ばす
 */
float cleftGap(vec4 q) { return q.y > 0.0 ? (q.x - 0.0128 + 0.35 * q.y) / 1.06 : (q.x - 0.0128 + q.y) / 1.41; }
/** 口角より上 */
float gapeOn(vec4 q) { return past(-0.0152, 0.0012, q.y) * (1.0 - past(0.032, 0.003, q.x)); }
/** 口の線と、上唇の後ろのひだ */
float cleftLine(vec4 q) { return ridge(cleftGap(q), 0.0016) * gapeOn(q); }
float lipFold(vec4 q) { return ridge(cleftGap(q) - 0.0068, 0.0013) * past(-0.012, 0.002, q.y) * (1.0 - past(0.032, 0.003, q.x)); }
/** 鼻の穴。前後に並ぶ2つ */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0405, 0.0195)), size) + ridge(length(q.xy - vec2(0.049, 0.0228)), size * 0.9); }
/** うろこ1枚の中心の、前後の位置と高さ。模様の縁を、うろこの形に切りそろえる */
vec2 seat(vec4 q, vec4 plate) {
  float size = scaleSize(q.x);
  return vec2(q.x - (plate.x * 2.0 - 1.0) * 0.74 * size, q.y + plate.w * size);
}
/** 黒い縦帯の真ん中の高さ。側線のすぐ上を通る */
float stripeAt(float s) { return mix(0.009, 0.0175, smoothstep(0.17, 0.36, s)) - 0.0075 * smoothstep(0.46, 0.8, s); }
/** 体側の縦帯。真ん中が一番太く、縁は黒い点が散ってぼやける。下の縁だけ、うろこの形がわずかに出る。尾の付け根で少しふくらんで終わる */
float stripe(vec4 q) {
  vec4 plate = scales(lattice(q));
  float below = 1.0 - step(stripeAt(q.x), q.y);
  float y = mix(seat(q, plate).y, q.y, mix(0.92, 0.74, below)) + (plate.z - 0.5) * 0.002 + (cloud(vec2(q.x * 70.0, q.z * 170.0)) - 0.5) * 0.009;
  float wide = mix(0.0068, 0.0098, smoothstep(0.2, 0.36, q.x)) - 0.0032 * smoothstep(0.48, 0.72, q.x) + 0.0022 * ridge(q.x - 0.806, 0.014);
  float inside = 1.0 - smoothstep(wide * 0.6, wide * 1.3, abs(y - stripeAt(q.x)));
  return inside * past(0.004, 0.006, gillGap(q)) * (1.0 - past(0.819, 0.006, q.x)) * mix(0.82, 1.0, smoothstep(0.3, 0.6, cloud(q.xz * 150.0)));
}
/** 頭を通る縦帯。口先から目まで、目の後ろの斑、えらぶたの上の斑 */
float headStripe(vec4 q) {
  float snout = ridge(q.y - 0.004 - (0.075 - q.x) * 0.02, 0.0056) * past(0.023, 0.005, q.x) * (1.0 - past(0.075, 0.01, q.x));
  float behind = ridge(q.y - 0.0085, 0.0072) * past(0.108, 0.005, q.x) * (1.0 - past(0.128, 0.005, q.x));
  float cover = ridge(q.y - 0.0125, 0.0092) * past(0.146, 0.006, q.x) * (1.0 - past(0.19, 0.008, q.x));
  return max(snout, max(behind, cover * 0.85)) * mix(0.55, 1.0, smoothstep(0.35, 0.6, cloud(q.xy * 190.0)));
}
/** うろこの付け根の、縦に長い三日月形の黒ずみ。列になって並ぶ */
float crescents(vec4 q) {
  vec4 plate = scales(lattice(q));
  float mark = (1.0 - smoothstep(0.54, 0.7, plate.x)) * (1.0 - smoothstep(0.26, 0.46, abs(plate.w)));
  return mark * mix(0.65, 1.0, plate.z) * scaled(q) * (1.0 - tailRoot(q));
}
/** 肌いちめんに散る、細かい黒い点 */
float specks(vec4 q) { return smoothstep(0.62, 0.86, noise(q.xz * 480.0)); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.007 - 0.2 * (q.x - 0.014), 0.0022) * past(0.024, 0.006, q.x) * (1.0 - past(0.098, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0125, 0.0018), 0.8 * ridge(gill + 0.0225, 0.0018)) * past(0.112, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0008 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  vec2 cell = lattice(q);
  h += on * 0.0005 * ridge(q.z, 0.0018) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  float gill = gillGap(q);
  h -= 0.001 * ridge(gill - 0.003, 0.0036) * (1.0 - past(0.055, 0.01, q.y));
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0005 * ridge(cheek, 0.003) * (1.0 - past(0.028, 0.01, q.y)) * past(-0.056, 0.008, q.y) * headBone(q);
  h -= 0.0018 * cleftLine(q) + 0.0008 * lipFold(q);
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
  float flank = smoothstep(0.12, 0.36, vLevel) * (1.0 - 0.45 * smoothstep(0.75, 0.97, vLevel));
  flank *= (1.0 - 0.8 * stripe(q)) * (1.0 - 0.6 * crescents(q)) * (1.0 - 0.7 * headStripe(q));
  float cover = headBone(q) * (1.0 - on) * past(0.06, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.74 + 0.26 * plate.z) + cover * 0.85));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q);
  float shade = 1.0 - 0.46 * ridge(gill - 0.004, 0.0046) * (1.0 - past(0.055, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.0032) * (1.0 - past(0.028, 0.01, q.y)) * past(-0.056, 0.008, q.y) * headBone(q);
  shade *= (1.0 - 0.8 * cleftLine(q)) * (1.0 - 0.34 * lipFold(q));
  shade *= 1.0 - 0.72 * min(1.0, nostril(q, 0.0026));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.26 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color, vec3 iris) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), iris, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.98 + (plate.z - 0.5) * mix(0.07, 0.16, deep)) * mix(1.0 - 0.42 * deep, 1.0, smoothstep(0.0, 0.17, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は灰褐色、体側は黄みを帯びた銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x4d4730)}, ${rgb(0x7d765a)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xb0aa8c)}, smoothstep(0.16, 0.36, level));
  color = mix(color, ${rgb(0xd6d1b6)}, smoothstep(0.42, 0.58, level));
  color = mix(color, ${rgb(0xf4efdf)}, smoothstep(0.66, 0.88, level));
  float side = 1.0 - smoothstep(0.6, 0.84, level);
  color *= netting(q, 1.0 - smoothstep(0.28, 0.6, level) * 0.75);
  color = mix(color, ${rgb(0x4a4636)}, crescents(q) * side * 0.52);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x5b543c)}, head * (1.0 - smoothstep(0.18, 0.42, level)) * 0.8);
  // ほおとえらぶたは銀色で、下は白い
  color = mix(color, ${rgb(0xd4d2c4)}, head * smoothstep(0.4, 0.58, level) * past(0.05, 0.02, q.x) * 0.7);
  color = mix(color, ${rgb(0xf3eee2)}, head * smoothstep(0.66, 0.82, level) * 0.8);
  color = mix(color, ${rgb(0x3c382c)}, specks(q) * (1.0 - smoothstep(0.56, 0.8, level)) * 0.3);
  // 縦帯のすぐ上に、明るい筋が沿う
  color = mix(color, ${rgb(0xd9d3b2)}, ridge(q.y - stripeAt(q.x) - 0.0135, 0.0042) * past(0.012, 0.01, gillGap(q)) * (1.0 - tailRoot(q)) * 0.4);
  float dark = max(stripe(q), headStripe(q));
  color = mix(color, ${rgb(0x1b1c26)} * (0.85 + 0.3 * mottle), dark * 0.93);
  // 下あごの先と上唇は白っぽい
  color = mix(color, ${rgb(0xd9d2be)}, (1.0 - past(0.0055, 0.0015, cleftGap(q))) * gapeOn(q) * 0.7);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q), ${rgb(0xc3c0a4)});
}
/** 追星の1粒。上が明るく、下に陰が付く */
void bead(inout vec3 color, vec2 d, float size) {
  float r = length(d) / size;
  color *= 1.0 - 0.45 * (1.0 - smoothstep(1.0, 1.35, r));
  color = mix(color, mix(${rgb(0xaca4a2)}, ${rgb(0xfaf6f0)}, smoothstep(-0.9, 0.4, d.y / size)), 1.0 - smoothstep(0.86, 1.04, r));
}
/** 雄の婚姻色。縦帯は地に沈み、黒いうろこの列が全身に並ぶ */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x100e0b)}, ${rgb(0x28231c)}, smoothstep(0.0, 0.24, level));
  color = mix(color, ${rgb(0x4d463b)}, smoothstep(0.2, 0.5, level));
  color = mix(color, ${rgb(0x7a7061)}, smoothstep(0.6, 0.9, level));
  color *= netting(q, 1.0 - smoothstep(0.3, 0.7, level) * 0.5);
  // うろこの後ろの縁は、淡い紫を帯びて光る
  vec4 plate = scales(lattice(q));
  float rim = smoothstep(0.66, 0.8, plate.x) * (1.0 - smoothstep(0.4, 0.62, abs(plate.w))) * scaled(q);
  color = mix(color, ${rgb(0xb5aaa8)}, rim * smoothstep(0.08, 0.42, level) * (0.3 + 0.5 * plate.z) * mix(0.6, 1.0, smoothstep(0.35, 0.65, broad)));
  color = mix(color, ${rgb(0x100f10)}, crescents(q) * (1.0 - 0.5 * smoothstep(0.7, 0.95, level)) * 0.94);
  color = mix(color, ${rgb(0x131216)}, stripe(q) * 0.3);
  // 顔は黒く、ほおとえらぶたに、くすんだ紫と金の照りが残る
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x14110f)}, ${rgb(0x3a3335)}, smoothstep(0.15, 0.55, level));
  face = mix(face, ${rgb(0x8a7b8f)}, ridge(eyeGap(q) - 1.62, 0.36) * smoothstep(0.42, 0.62, vLevel) * past(0.05, 0.02, q.x) * (0.4 + 0.6 * mottle));
  face = mix(face, ${rgb(0x7d7468)}, past(0.0, 0.02, q.x - cheekEdge(q.y)) * smoothstep(0.34, 0.66, vLevel) * smoothstep(0.25, 0.75, mottle) * 0.8);
  face = mix(face, ${rgb(0x6b6259)}, smoothstep(0.76, 0.94, level) * 0.8);
  color = mix(color, face, head);
  color = mix(color, ${rgb(0x5a5048)}, (1.0 - past(0.0055, 0.0015, cleftGap(q))) * gapeOn(q) * 0.6);
  color = mix(color, rootColor(q) * vec3(0.27, 0.26, 0.33), tailRoot(q));
  color *= shadeAt(q);
  // 追星。上唇の後ろに固まる粒と、目の下と下あごに離れて付く粒。大きさも間隔もそろえない
  for (float i = 0.0; i < 5.0; i++) {
    vec2 jitter = vec2(hash(vec2(i, 3.0)), hash(vec2(i, 8.0))) - 0.5;
    float turn = mix(3.5, 5.0, i / 4.0);
    bead(color, q.xy - vec2(0.086, 0.0055) - vec2(cos(turn), sin(turn)) * vec2(0.037, 0.034) - jitter * vec2(0.008, 0.011), 0.0024 + 0.002 * abs(jitter.x));
    if (i < 4.0) bead(color, q.xy - vec2(0.0265 + 0.0035 * i, 0.0125 - i * 0.0062) - jitter.yx * vec2(0.008, 0.004), 0.0021 + 0.0022 * abs(jitter.y));
    if (i < 3.0) bead(color, q.xy - vec2(0.021 + i * 0.014, -0.018 - i * 0.0066) - jitter * 0.004, 0.0022);
  }
  return underEye(q, color, ${rgb(0x9a8a52)});
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.9 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xa8a68e)}, ${rgb(0xdddbc6)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 虹彩は、縦帯の続く前後と、上側が暗い
  iris = mix(iris, ${rgb(0x4c4a3a)}, max(smoothstep(0.35, 0.95, sin(angle)), 0.55 * smoothstep(0.86, 0.98, abs(cos(angle)))) * 0.8);
  iris = mix(iris, ${rgb(0x2c2618)}, dress * 0.75);
  // 瞳を、細い金色の輪が囲む
  vec3 color = mix(${rgb(0xe6c878)}, iris, smoothstep(0.54, 0.6, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.51, r));
  return mix(color, ${rgb(0x45412f)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  // ふだんは、うすい黄を帯びた透ける膜
  vec3 web = mix(${rgb(0xdcd8b8)}, ${rgb(0xd8cf98)}, isTail);
  vec3 bone = mix(${rgb(0x9c967a)}, ${rgb(0xa69c6c)}, isTail);
  float film = mix(0.38, 0.5, isTail);
  // 背びれの中ほどを、暗い帯が斜めに横切る
  float off = (v - 0.62 + 0.3 * u) / 0.15;
  float band = isDorsal * exp(-off * off) * smoothstep(0.06, 0.2, u);
  web = mix(web, ${rgb(0x2c2f2c)}, band * 0.7);
  bone = mix(bone, ${rgb(0x2c2f2c)}, band * 0.55);
  // 雄のひれは黒ずみ、条の間に黒い筋が入る
  float streak = (1.0 - ray) * smoothstep(0.1, 0.3, v) * (1.0 - smoothstep(0.66, 0.9, v)) * mix(1.0, 0.45, isTail);
  vec3 dressed = mix(${rgb(0x5c574c)}, ${rgb(0x191715)}, max(streak * 0.8, band));
  web = mix(web, mix(dressed, ${rgb(0x6f6748)}, isTail * 0.6), dress * 0.9);
  bone = mix(bone, mix(${rgb(0x4a453a)}, ${rgb(0x5c5440)}, isTail), dress * 0.9);
  // 上を向いて光を受ける腹びれは、そのままでは白く浮く
  float dim = 1.0 - (1.0 - step(0.5, abs(kind - 4.0))) * mix(0.18, 0.72, dress);
  web *= dim;
  bone *= dim;
  film = max(film, band * 0.62);
  film = mix(film, max(0.62, max(streak, band) * 0.86), dress);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.9 - 0.45 * smoothstep(0.1, 0.45, v)));
  return vec4(mix(web, bone, ray), max(film, ray * 0.76));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.08, 1.03, 0.94) + 0.16 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

const { smoothstep } = MathUtils;

export const MOTSUGO: FishPlan = {
  key: 'motsugo',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.82, eye: 1.28, grown: [0.3, 0.8], deepen: 0.04, anal: [0.88, 0.9], supple: [0.65, 0.25], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.24, gleam: 0.09 },
  scales: { size: 0.0215, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.42;
    return { dress: male ? smoothstep(size, 6.8, 8.6) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
