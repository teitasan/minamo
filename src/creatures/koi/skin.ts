import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { BARBEL, SHAPE, TAIL_ROOT } from './form';

/**
 * コイの色と模様。背は暗いオリーブ褐色、体側は真鍮色。うろこの付け根ごとに黒いくさびが入り、整った網目に見える。
 * 婚姻色は目立たないので、装いは、年を経て黒ずんだ大きなコイ（真鯉）の姿に使う
 */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない。背では、えらの上の端からうなじへ境が続く */
float scaled(vec4 q) {
  float nape = past(0.192, 0.005, q.x + (cloud(q.xy * 90.0) - 0.5) * 0.008);
  return past(0.006, 0.003, gillGap(q)) * mix(1.0, nape, past(0.075, 0.008, q.y));
}
/** えらの縁の線が見える高さ。うなじの近くでは、皮がつながって消える */
float gillSeen(vec4 q) { return 1.0 - past(0.086, 0.01, q.y); }
/** えらぶたの手前の骨の縁。目の後ろを下りて、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.004; return 0.137 - (d > 0.0 ? 3.0 : 9.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.05, 0.01, q.y)) * past(-0.056, 0.008, q.y); }
/** えらぶたの骨の上。y は、手前の上の角から扇に広がる細い筋 */
vec2 operculum(vec4 q) {
  float on = past(0.006, 0.004, q.x - cheekEdge(q.y)) * (1.0 - past(-0.022, 0.004, gillGap(q))) * (1.0 - past(0.07, 0.01, q.y)) * past(-0.06, 0.01, q.y);
  vec2 from = q.xy - vec2(0.142, 0.058);
  float rib = sin(atan(from.y, max(0.004, from.x)) * 60.0 + noise(q.xy * 80.0) * 3.0) * noise(q.xy * vec2(60.0, 80.0) + 3.0);
  return vec2(on, on * smoothstep(0.015, 0.05, length(from)) * rib);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { return smoothstep(0.806, 0.83, q.x + 4.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.68, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1150.0))); }
/** 側線。うろこ1枚ごとに、短い管が1本ずつ並ぶ */
float pores(vec4 q) { return ridge(q.z, 0.0012) * smoothstep(0.0, 0.5, sin(lattice(q).x * 6.2832)) * scaled(q) * (1.0 - tailRoot(q)); }
/** 鼻の穴。前の穴の後ろに、皮のひだが立つ */
const vec2 NOSE = vec2(0.0485, 0.0315);
float nostrils(vec4 q) { return ridge(length((q.xy - NOSE) * vec2(1.0, 1.2)), 0.0026) + ridge(length(q.xy - NOSE - vec2(0.0068, 0.0032)), 0.0028); }
float noseFlap(vec4 q) { return ridge(length((q.xy - NOSE - vec2(0.0033, 0.0018)) * vec2(1.6, 0.8)), 0.0026); }
/** 唇の厚み。上は下より厚い。口角へ向かって細くなる */
float lipTaper(float s) { return sqrt(max(0.0, 1.0 - pow(s / 0.047, 4.0))); }
const float UPPER = 0.0082, LOWER = 0.0068;
/** 上下の厚い唇 */
float lips(vec4 q) {
  float lip = overLip(q), wide = lipTaper(q.x);
  return past(-LOWER * wide, 0.0013, lip) * (1.0 - past(UPPER * wide, 0.0013, lip)) * step(q.x, 0.047);
}
/** 上唇の後ろのひだ。鼻先から口角の後ろへ回る。上あごが伸びるときに、ここがほどける */
float fold(vec4 q) {
  vec2 d = (q.xy - vec2(0.012, -0.022)) / vec2(0.0425, 0.0275);
  float turn = atan(d.y, d.x);
  return ridge(length(d) - 1.0, 0.075) * smoothstep(-0.65, -0.15, turn) * (1.0 - smoothstep(1.15, 1.9, turn));
}
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.048, 0.072, q.w);
  float jaw = ridge(q.w - 0.009 - 0.24 * (q.x - 0.016), 0.0024) * past(0.03, 0.006, q.x) * (1.0 - past(0.1, 0.012, q.x));
  float folds = (ridge(gillGap(q) + 0.014, 0.0022) + 0.75 * ridge(gillGap(q) + 0.026, 0.0021)) * past(0.118, 0.01, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.02, 0.07, q.w)) * (1.0 - smoothstep(0.22, 0.42, q.x));
  // 前のうろこの下から出てくる所を低くして、重なりの際に段を作らない
  float h = (1.0 - tailRoot(q)) * on * 0.0016 * (1.0 - 0.6 * breast) * max(0.0, plate.x - 0.46) * smoothstep(0.0, 0.26, plate.y);
  // うろこの面の、細い縦の筋
  h += on * 0.00003 * sin(q.z * 2600.0 + plate.z * 20.0) * smoothstep(0.1, 0.4, plate.y);
  h += 0.0005 * pores(q);
  h -= 0.0014 * ridge(gillGap(q) - 0.003, 0.0038) * gillSeen(q);
  h -= 0.0008 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q);
  // えらぶたの骨の後ろに、薄い皮の縁取りが付く
  h -= 0.0005 * ridge(gillGap(q) + 0.019, 0.0028) * gillSeen(q) * past(-0.06, 0.01, q.y);
  h += 0.00005 * operculum(q).y;
  h -= 0.0024 * ridge(overLip(q), 0.002) * mouth(q);
  // 鼻先の1点では面がすぼまるので、唇の盛り上がりを消して切れ目に見せない
  h += 0.0011 * lips(q) * past(0.0045, 0.003, q.x);
  h -= 0.0011 * fold(q);
  h -= 0.0017 * nostrils(q) - 0.0012 * noseFlap(q);
  h -= 0.0009 * throat(q);
  h -= 0.0007 * ridge(eyeGap(q) - 1.2, 0.09);
  // 遠くで目の球を省くと、上を向いた肌が水面を映して瞳が白ける。目の下だけ、真横へ向ける
  h += 0.8 * (q.y - ${num(SHAPE.eye.y)}) * (1.0 - past(0.88, 0.06, eyeGap(q)));
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 200.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.4, mix(0.5, 0.3, smoothstep(0.0, 0.3, plate.y)), on) + 0.18 * smoothstep(0.34, 0.12, vLevel);
  float flank = smoothstep(0.14, 0.4, vLevel) * (1.0 - 0.55 * smoothstep(0.75, 0.97, vLevel));
  float cover = (1.0 - on) * past(0.09, 0.02, q.x) * past(0.9, 0.05, eyeGap(q));
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * smoothstep(0.54, 0.8, plate.x) * (0.7 + 0.3 * plate.z) + cover * 0.45));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.004, 0.0054) * gillSeen(q);
  shade *= 1.0 - 0.32 * ridge(q.x - cheekEdge(q.y), 0.0034) * cheekSeen(q);
  shade *= 1.0 - 0.18 * ridge(gillGap(q) + 0.019, 0.003) * gillSeen(q) * past(-0.06, 0.01, q.y);
  shade *= 1.0 + 0.05 * operculum(q).y;
  shade *= 1.0 - 0.75 * ridge(overLip(q), 0.0021) * mouth(q);
  shade *= 1.0 - 0.36 * fold(q);
  shade *= 1.0 - 0.8 * min(1.0, nostrils(q));
  shade *= 1.0 - 0.3 * throat(q);
  shade *= 1.0 - 0.32 * pores(q);
  // 胸びれの付け根
  shade *= 1.0 - 0.35 * ridge(length((q.xy - vec2(0.229, -0.058)) * vec2(1.0, 0.55)), 0.012);
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  return mix(mix(vec3(0.01), ${rgb(0xa08848)}, smoothstep(0.54, 0.66, gap)), color, smoothstep(0.85, 0.95, gap));
}
/** うろこ1枚ごとの濃淡。x は明るさ、y は黒いくさび（前の2枚のうろこの間から出てくる所）の濃さ */
vec2 armour(vec4 q) {
  vec4 plate = scales(lattice(q));
  float wedge = 1.0 - smoothstep(0.55, 0.77, plate.x);
  float edge = 1.0 - smoothstep(0.02, 0.085, plate.y);
  float tone = (0.94 + 0.14 * plate.z) * mix(0.84, 1.08, smoothstep(0.6, 0.88, plate.x));
  float on = scaled(q) * (1.0 - tailRoot(q));
  return vec2(mix(1.0, tone, on), max(wedge, edge * 0.6) * on);
}
/** 頭の色。上は暗く、頬とえらぶたは鈍い金色、あごの下は淡い */
vec3 headColor(vec4 q, float level, vec3 crown, vec3 cheek, vec3 chin, vec3 mouthColor) {
  float mottle = cloud(q.xy * 60.0);
  vec3 face = mix(crown, cheek, smoothstep(0.26, 0.62, level + (mottle - 0.5) * 0.22));
  face = mix(face, chin, smoothstep(0.68, 0.92, level));
  // 鼻先は暗く、唇とそのまわりは赤みのある橙
  face = mix(face, mouthColor, max(lips(q), 0.55 * (1.0 - smoothstep(0.6, 1.0, length((q.xy - vec2(0.014, -0.022)) / vec2(0.042, 0.027))))));
  return face;
}
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 10.0 + 4.0, q.z * 14.0));
  float level = vLevel + (broad - 0.5) * 0.14 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x2b2613)}, ${rgb(0x5e4926)}, smoothstep(0.0, 0.16, level));
  color = mix(color, ${rgb(0xb27a38)}, smoothstep(0.12, 0.34, level));
  color = mix(color, ${rgb(0xdca45c)}, smoothstep(0.34, 0.62, level));
  color = mix(color, ${rgb(0xf0dfb8)}, smoothstep(0.66, 0.98, level));
  vec2 plate = armour(q);
  color *= plate.x;
  color = mix(color, ${rgb(0x2a2210)}, plate.y * mix(0.9, 0.36, smoothstep(0.55, 0.85, level)));
  vec3 face = headColor(q, level, ${rgb(0x40331f)}, ${rgb(0xb5814a)}, ${rgb(0xeadab6)}, ${rgb(0xc08455)});
  color = mix(color, face, 1.0 - scaled(q));
  color = mix(color, rootColor(q), tailRoot(q) * 0.75);
  return underEye(q, color * shadeAt(q));
}
/** 真鯉。背から体側まで黒褐色に沈み、うろこの後ろの縁だけが鈍い金色に光る */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 10.0 + 4.0, q.z * 14.0));
  float level = vLevel + (broad - 0.5) * 0.14 + (mottle - 0.5) * 0.06;
  vec3 color = mix(${rgb(0x15140f)}, ${rgb(0x2c281c)}, smoothstep(0.0, 0.18, level));
  color = mix(color, ${rgb(0x664e30)}, smoothstep(0.14, 0.42, level));
  color = mix(color, ${rgb(0x8e6f3f)}, smoothstep(0.42, 0.7, level));
  color = mix(color, ${rgb(0xc9b48a)}, smoothstep(0.76, 0.96, level));
  vec2 plate = armour(q);
  color *= plate.x;
  color = mix(color, ${rgb(0x100e09)}, plate.y * mix(0.85, 0.45, smoothstep(0.55, 0.9, level)));
  vec3 face = headColor(q, level, ${rgb(0x1f1d16)}, ${rgb(0x54472a)}, ${rgb(0xb9a680)}, ${rgb(0x9a6a49)});
  color = mix(color, face, 1.0 - scaled(q));
  color = mix(color, rootColor(q) * vec3(0.5, 0.46, 0.44), tailRoot(q) * 0.6);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.92 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0);
  // 瞳を明るい金の輪が囲み、外は鈍い真鍮色。上の縁は暗い
  vec3 iris = mix(${rgb(0x7d6a3a)}, ${rgb(0xb59c5e)}, fibre);
  iris = mix(iris, ${rgb(0x3d3520)}, smoothstep(0.3, 0.95, sin(angle)) * 0.6);
  vec3 color = mix(${rgb(0xe6cf92)}, iris, smoothstep(0.58, 0.68, r));
  color = mix(vec3(0.003), color, smoothstep(0.45, 0.49, r));
  return mix(color, ${rgb(0x4a4129)}, smoothstep(1.02, 1.28, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 口ひげ。根元は唇の色で、先へ向かって淡くなる
  if (abs(kind - ${num(BARBEL)}) < 0.08) return vec4(mix(mix(${rgb(0x8a5a34)}, ${rgb(0xd9ab78)}, smoothstep(0.0, 0.8, v)), ${rgb(0x5a4027)}, dress * 0.6), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0));
  // 尻びれと、尾びれの下の葉は、赤みのある橙に染まる。背びれは煤けた褐色、胸びれは黄土
  float red = max(isAnal, isTail * smoothstep(0.42, 0.72, u));
  red = max(red, (1.0 - max(isTail, max(isDorsal, max(isAnal, isPectoral)))) * 0.8) * mix(1.0, 0.45, dress);
  vec3 web = mix(${rgb(0xa58653)}, ${rgb(0xb89d68)}, isPectoral);
  vec3 bone = mix(${rgb(0x66552f)}, ${rgb(0x86703f)}, isPectoral);
  web = mix(web, ${rgb(0xc2672f)}, red);
  bone = mix(bone, ${rgb(0x8f4a24)}, red);
  float smoke = finNoise(vec2(fin.x * 1.3 + kind * 7.0, v * 5.0));
  web *= (0.84 + 0.3 * smoke) * mix(0.8, 1.0, max(isTail, max(isDorsal, max(isAnal, isPectoral))));
  web = mix(web, web * ${rgb(0x8f867c)}, dress);
  bone = mix(bone, bone * ${rgb(0x877e75)}, dress);
  // 縁へ向かって、わずかに暗くなる
  web = mix(web, ${rgb(0x3b3220)}, (1.0 - 0.6 * red) * smoothstep(0.6, 0.98, v) * 0.45);
  float film = mix(0.88, 0.68, isPectoral);
  // 背びれと尻びれの一番前は、のこぎりの歯をもつ硬い棘
  float spine = max(isDorsal, isAnal) * (1.0 - smoothstep(0.3, 0.55, fin.x)) * (1.0 - smoothstep(0.88, 0.96, v));
  vec3 color = mix(mix(web, bone, ray), mix(${rgb(0x40361f)}, ${rgb(0x6e3d1f)}, isAnal), spine);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.94 - 0.34 * smoothstep(0.1, 0.45, v)));
  return vec4(color, max(max(film, ray * 0.82), spine));
}`;

/** 見る角度で、金から青緑へわずかに移る */
const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.14, 1.02, 0.78) + 0.14 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.25, 0.5))); }`;

const { smoothstep } = MathUtils;

export const KOI: FishPlan = {
  key: 'koi',
  shape: SHAPE,
  details: LONE,
  // 若い魚は細く、目が大きい
  build: { slim: 0.86, low: 0.92, eye: 1.55, grown: [1, 4.5], deepen: 0, anal: [1, 1], supple: [0.65, 0.2], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.3, gleam: 0.12 },
  scales: { size: 0.0208, shrink: 0.0045 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  // 大きく育った個体の4割ほどが、黒ずんだ真鯉になる
  look: (size, quirk) => ({ dress: quirk < 0.4 ? smoothstep(size, 40, 65) : 0, tone: 0.88 + 0.22 * ((quirk * 7.31) % 1) }),
};
