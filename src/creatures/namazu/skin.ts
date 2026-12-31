import { MathUtils, Vector3 } from 'three';
import { surfaceOf } from '../fish/form';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { ANAL_RAYS, BARBEL, CHIN_BARBEL, SHAPE, TAIL_ROOT } from './form';

/** ナマズの色と模様。うろこのない、ぬめる暗い皮に、雲のような明るいまだらが散る。腹は白い */

/** 側線から目の中心まで、肌をたどった道のり。頭の上が平たいので、目の周りの絵は高さではなくこの道のりで描く */
const EYE_PATH = (() => {
  const { eye: { s, y }, lateral } = SHAPE;
  const surface = surfaceOf(SHAPE);
  const [from, to] = [surface.angleAt(s, lateral(s)), surface.angleAt(s, y)];
  const spots = Array.from({ length: 41 }, (_, i) => surface.at(s, MathUtils.lerp(from, to, i / 40), new Vector3()));
  return Math.sign(to - from) * spots.slice(1).reduce((sum, at, i) => sum + at.distanceTo(spots[i]!), 0);
})();

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.003, gillGap(q)); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.888, 0.928, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 70.0) - 0.5) * 0.03); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) {
  float gap = abs(fract((0.0325 - q.y) / 0.0045 + 0.5) - 0.5);
  return mix(${rgb(TAIL_ROOT)} * 0.82, ${rgb(0x4f4838)}, 1.0 - smoothstep(0.1, 0.34, gap));
}
/** 見える口の線からの高さ。下あごが前へ出て上あごの先を受けるので、線は口先で上へ回り込む */
float gapeLine(vec4 q) { return overLip(q) - 0.0125 * (1.0 - smoothstep(0.0085, 0.0255, q.x)); }
/** 上唇の上の縁と、下唇の下の縁。下唇は厚く、前へ回り込む */
const float UPPER_LIP = 0.0055;
float lowerLip(float s) { return mix(0.026, 0.0085, smoothstep(0.008, 0.045, s)); }
/** 目の縁からの隔たり。1 が目の縁 */
float eyeFar(vec4 q) { return length(q.xz - vec2(${num(SHAPE.eye.s)}, ${num(EYE_PATH)})) / ${num(SHAPE.eye.radius)}; }
/** 口角の後ろの、頬のしわ */
float cheekFold(vec4 q) {
  float y = q.y + 0.0325 - 0.9 * (q.x - 0.082) * (q.x - 0.082) * 40.0;
  return ridge(y, 0.0018) * past(0.066, 0.006, q.x) * (1.0 - past(0.096, 0.008, q.x));
}
/** えらの縁から上は、うなじへ続いて消える */
float gillOpen(vec4 q) { return 1.0 - past(0.044, 0.012, q.y); }
/** 前の鼻の穴は口先の縁、後ろの鼻の穴は目の前に開く */
float nostrils(vec4 q, float wide) {
  return ridge(length((q.xz - vec2(0.0225, ${num(EYE_PATH + 0.0045)})) * vec2(1.0, 0.8)), wide) + ridge(length((q.xz - vec2(0.049, ${num(EYE_PATH - 0.0035)})) * vec2(1.0, 0.8)), wide * 1.1);
}
/** 頭の感覚の穴。目の上と、下あごに沿って並ぶ */
float pores(vec4 q, float wide) {
  float found = 0.0;
  for (float i = 0.0; i < 5.0; i++) {
    found += ridge(length(q.xz - vec2(0.04 + i * 0.026, ${num(EYE_PATH - 0.015)} - 0.004 * hash(vec2(i, 2.0)))), wide);
    found += ridge(length(vec2(q.x - 0.03 - i * 0.021, q.w - 0.03 - i * 0.004)), wide);
  }
  return min(1.0, found);
}
/** 側線。短い管が点々と続いて見える */
float sideLine(vec4 q, float wide) {
  float dash = 0.45 + 0.55 * smoothstep(-0.3, 0.5, sin(q.x * 620.0));
  return ridge(q.z, wide) * dash * past(0.012, 0.01, gillGap(q)) * (1.0 - past(0.895, 0.015, q.x));
}
/** 体の筋肉の節。くの字に曲がった筋が、頭から尾まで並ぶ */
float muscle(vec4 q) { return sin((q.x + 0.42 * abs(q.z - 0.004) - 0.1 * q.z) * 250.0); }
/** のどの骨の縁と、えらの下のしわ */
float throatFold(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.062, q.w);
  float bone = ridge(q.w - 0.034 * sqrt(clamp((q.x - 0.026) / 0.1, 0.0, 1.0)), 0.0024) * past(0.03, 0.008, q.x) * (1.0 - past(0.125, 0.02, q.x));
  float folds = ridge(gillGap(q) + 0.014, 0.003) * 0.7 + ridge(gillGap(q) + 0.026, 0.003) * 0.45;
  return max(bone, folds * past(0.012, 0.01, q.w)) * under;
}

/** 表面の高さ。うろこがないので、骨、しわ、皮の細かなちりめんだけ */
float relief(vec4 q) {
  float gill = gillGap(q), head = headBone(q), tail = 1.0 - tailRoot(q);
  float h = 0.00022 * muscle(q) * past(0.01, 0.012, gill) * tail * smoothstep(0.02, 0.06, q.w);
  h += 0.0006 * sideLine(q, 0.0016);
  h -= 0.0022 * ridge(gill - 0.0028, 0.0032) * gillOpen(q);
  float line = gapeLine(q);
  h += 0.0007 * past(-0.001, 0.0016, line) * (1.0 - past(UPPER_LIP, 0.0014, line)) * mouth(q);
  h += 0.0009 * past(-lowerLip(q.x), 0.0016, line) * (1.0 - past(0.0, 0.0014, line)) * mouth(q);
  h -= 0.0024 * ridge(line, 0.0019) * mouth(q);
  h -= 0.0014 * cheekFold(q);
  h -= 0.0024 * nostrils(q, 0.0021) + 0.0011 * pores(q, 0.0012);
  h -= 0.0009 * throatFold(q);
  // 頭の上の真ん中に、浅い溝が通る
  h -= 0.0007 * ridge(vLevel, 0.02) * past(0.06, 0.02, q.x) * (1.0 - past(0.17, 0.02, q.x));
  float eye = eyeFar(q);
  h -= 0.0005 * ridge(eye - 1.25, 0.14);
  // 目は頭の上寄りにあるので、遠くで目の代わりになる絵が水面を映して白けないように、下を向かせる
  h -= 0.8 * (q.z - ${num(EYE_PATH)}) * (1.0 - smoothstep(0.6, 0.9, eye));
  return h + 0.0003 * (cloud(q.xz * 190.0) - 0.5) + head * 0.0008 * (cloud(q.xz * 55.0) - 0.5);
}
/** 粗さと、照り返す強さ。ぬめりが強いが、光を鏡のように返す銀色はない */
vec2 finish(vec4 q) {
  float belly = smoothstep(0.62, 0.85, vLevel) * 0.25;
  return vec2(mix(0.3, 0.55, tailRoot(q)) + 0.07 * (cloud(q.xz * 60.0) - 0.5), (1.0 - tailRoot(q)) * belly);
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q), line = gapeLine(q);
  float shade = 1.0 - 0.62 * ridge(gill - 0.0034, 0.0042) * gillOpen(q);
  shade *= 1.0 - 0.82 * ridge(line, 0.0021) * mouth(q);
  shade *= 1.0 - 0.3 * ridge(line + lowerLip(q.x) + 0.0006, 0.0018) * mouth(q);
  shade *= 1.0 - 0.3 * ridge(line - UPPER_LIP - 0.0006, 0.0016) * mouth(q);
  shade *= 1.0 - 0.5 * cheekFold(q);
  shade *= 1.0 - 0.8 * min(1.0, nostrils(q, 0.0021));
  shade *= 1.0 - 0.4 * pores(q, 0.0012);
  shade *= 1.0 - 0.16 * throatFold(q);
  shade *= mix(0.55, 1.0, smoothstep(0.95, 1.35, eyeFar(q)));
  // 胸びれの付け根
  shade *= 1.0 - 0.35 * ridge(length((q.xy - vec2(0.214, -0.052)) * vec2(1.0, 0.7)), 0.012);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeFar(q);
  vec3 eye = mix(vec3(0.006), ${rgb(0x9a8a62)}, smoothstep(0.4, 0.5, gap));
  return mix(eye, color, smoothstep(0.74, 0.88, gap));
}
/** 雲のようなまだら。縁はくっきりとちぎれ、大きな塊と小さなかけらが混じる。much は明るい所の広さ */
float clouds(vec4 q, float much) {
  vec2 p = q.xz * vec2(1.0, 0.86);
  p += (vec2(cloud(p * 64.0 + 5.0), cloud(p * 64.0 + 41.0)) - 0.5) * 0.026;
  float field = noise(p * 58.0) * 0.55 + noise(p * 112.0 + 9.0) * 0.3 + noise(p * 230.0 + 3.0) * 0.15;
  return smoothstep(-0.03, 0.035, field - 1.0 + much);
}
/** 体側に、縦の列になって並ぶ小さな淡い斑 */
float flecks(vec4 q) {
  float column = 0.5 + 0.5 * sin((q.x + 0.42 * abs(q.z) + (cloud(q.xz * 30.0) - 0.5) * 0.012) * 250.0);
  return smoothstep(0.54, 0.74, (noise(q.xz * vec2(300.0, 190.0) + 31.0) * 0.6 + noise(q.xz * vec2(120.0, 90.0) + 7.0) * 0.4) * 0.76 + 0.28 * column);
}
/** marbled はまだらの強さ。0 は一様に暗い個体、1 は明るいまだらの個体 */
vec3 bodyColor(vec4 q, float marbled) {
  float mottle = cloud(vec2(q.x * 42.0, q.z * 50.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * 170.0);
  float head = headBone(q);
  // 白い腹は、尻びれの始まる手前で終わる。頭では、口の線のすぐ下から白い
  float down = vLevel - 0.34 * smoothstep(0.34, 0.5, q.x) + 0.07 * head * smoothstep(0.03, 0.1, q.x);
  float level = down + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.09;
  vec3 color = mix(${rgb(0x2e281a)}, ${rgb(0x403824)}, smoothstep(0.02, 0.24, level));
  color = mix(color, ${rgb(0x605437)}, smoothstep(0.22, 0.5, level));
  color = mix(color, ${rgb(0x8e805c)}, smoothstep(0.5, 0.7, level));
  // 濃淡のむら
  color *= 0.8 + 0.4 * mottle;
  color *= 1.0 + 0.07 * muscle(q) * (1.0 - head) * smoothstep(0.1, 0.3, vLevel);
  // まだら。背では暗い黄褐色、体側へ下りるほど明るい黄緑になる
  float pale = clouds(q, 0.47 + 0.08 * smoothstep(0.1, 0.55, down) + (broad - 0.5) * 0.25 - 0.1 * past(0.88, 0.03, q.x));
  vec3 bright = mix(${rgb(0x6a6038)}, ${rgb(0xa59d62)}, smoothstep(0.12, 0.42, down));
  bright = mix(bright, ${rgb(0xc9c290)}, smoothstep(0.42, 0.66, down));
  bright = mix(bright, ${rgb(0x82744a)}, head * 0.6) * (0.86 + 0.28 * fine);
  color = mix(color, color * vec3(0.8, 0.76, 0.72), marbled * 0.7);
  color = mix(color, bright, pale * mix(0.16, 0.9, marbled));
  // 暗い個体でも、体側には淡い小さな斑が列になって見える
  color = mix(color, ${rgb(0x9c9372)}, flecks(q) * (1.0 - head) * smoothstep(0.14, 0.3, vLevel) * (1.0 - marbled) * (1.0 - past(0.84, 0.05, q.x)) * 0.36);
  // 腹。境はまだらの形にちぎれ、灰色の細かな点が散る
  float white = smoothstep(0.66, 0.84, level + (clouds(q, 0.5) - 0.5) * 0.09);
  vec3 belly = mix(${rgb(0xd9d0b8)}, ${rgb(0xf4ecdc)}, smoothstep(0.78, 0.95, down));
  float freckles = smoothstep(0.52, 0.66, fine * 0.55 + mottle * 0.45) * (1.0 - smoothstep(0.82, 0.98, down));
  belly = mix(belly, ${rgb(0x7f7864)}, freckles * 0.6);
  color = mix(color, belly, white);
  // 頭。上は暗く、頬は褐色で細かな点が散る
  color = mix(color, ${rgb(0x352d1c)} * (0.8 + 0.4 * mottle), head * (1.0 - smoothstep(0.14, 0.4, level)) * mix(0.55, 0.2, marbled));
  // 唇。上唇は黄みのある褐色で、下唇は厚く、くすんだ灰褐色から白いあごへ続く
  float line = gapeLine(q);
  float upper = past(0.0, 0.0012, line) * (1.0 - past(UPPER_LIP, 0.0014, line)) * mouth(q);
  float lower = (1.0 - past(0.0, 0.0012, line)) * past(-lowerLip(q.x), 0.002, line) * mouth(q);
  color = mix(color, mix(${rgb(0x5a5033)}, ${rgb(0x8f8252)}, mottle), upper * 0.8);
  color = mix(color, mix(${rgb(0x4d4635)}, ${rgb(0x9a8e6e)}, smoothstep(0.35, 0.7, mottle)), lower * 0.85);
  // 目の前のひげの付け根の、明るい盛り上がり
  color = mix(color, ${rgb(0x8d7f52)}, ridge(length((q.xy - vec2(0.038, -0.007)) * vec2(0.7, 1.0)), 0.006) * 0.55);
  // 側線は、細く明るい
  color = mix(color, ${rgb(0xb3aa86)}, sideLine(q, 0.0015) * 0.62);
  // 尻びれの付け根に沿って、体の下の縁は暗い
  color = mix(color, ${rgb(0x3f3a2e)}, past(0.46, 0.03, q.x) * (1.0 - smoothstep(0.004, 0.02, q.w)) * 0.6);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 小さな瞳を細い金の輪が囲み、外の虹彩は灰色がかった褐色
  vec3 iris = mix(${rgb(0x3d3a30)}, ${rgb(0x6b6149)}, 0.5 + 0.5 * sin(angle * 17.0 + sin(angle * 6.0) * 2.0));
  vec3 color = mix(${rgb(0xdcc07a)}, iris, smoothstep(0.47, 0.56, r));
  color = mix(vec3(0.003), color, smoothstep(0.38, 0.43, r));
  return mix(color, ${rgb(0x2b281e)}, smoothstep(0.85, 1.12, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 口ひげ。長いひげは褐色で、付け根が明るい。あごのひげは淡く、開いた口の中に覗いても目立たないよう、付け根を口の中の色に寄せる
  if (abs(kind - ${num(BARBEL)}) < 0.08) return vec4(mix(mix(${rgb(0x7a6c44)}, ${rgb(0x4f4630)}, smoothstep(0.0, 0.16, v)), ${rgb(0x8d8058)}, smoothstep(0.45, 1.0, v)), 1.0);
  if (abs(kind - ${num(CHIN_BARBEL)}) < 0.08) return vec4(mix(${rgb(0xcba994)}, ${rgb(0xe6dcc0)}, smoothstep(0.1, 0.7, v)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  // 尻びれは、張った条の間にも条がある
  float bone = isAnal > 0.5 ? rayAt(vec2(fin.x * ${num(ANAL_RAYS.drawn)}, v * 0.7), 1.0) : ray;
  float cloudy = finNoise(vec2(fin.x * mix(0.7, 1.4, isAnal), v * 2.6 + kind * 5.0));
  vec3 web = ${rgb(0x39352a)} * isDorsal + ${rgb(0x4c463b)} * isAnal + ${rgb(0x4a4434)} * isTail + ${rgb(0x4a4230)} * isPectoral + ${rgb(0x5f5847)} * isPelvic;
  vec3 stick = ${rgb(0x6a6248)} * isDorsal + ${rgb(0x7a7160)} * isAnal + ${rgb(0x6c644e)} * isTail + ${rgb(0x7f7353)} * isPectoral + ${rgb(0x8a7f66)} * isPelvic;
  vec3 color = mix(web, stick, bone * 0.7) * (0.82 + 0.36 * cloudy);
  // 尻びれは、付け根が体の色を残して明るく、縁へ向かって黒ずむ。まだらの個体では、まだらが付け根にかかる
  color = mix(color, ${rgb(0x7d7455)}, isAnal * (1.0 - smoothstep(0.12, 0.5, v)) * mix(0.5, 0.85 * smoothstep(0.42, 0.62, cloudy), dress));
  color = mix(color, ${rgb(0x1d1a17)}, isAnal * smoothstep(0.55, 0.95, v) * 0.55 + isTail * smoothstep(0.2, 0.9, v) * 0.7);
  // 胸びれは、付け根が赤みのある褐色で、先に暗い筋が入る
  color = mix(color, ${rgb(0x6d4f33)}, isPectoral * (1.0 - smoothstep(0.08, 0.4, v)) * 0.6);
  color = mix(color, ${rgb(0x26221a)}, isPectoral * smoothstep(0.55, 0.85, v) * (1.0 - bone) * 0.6);
  // 前の縁の棘は、太く淡い
  color = mix(color, ${rgb(0x9a8c66)}, isPectoral * (1.0 - smoothstep(0.02, 0.06, u)) * 0.6);
  // 若いうちは、ひれが薄く透ける
  float film = 0.86 * isDorsal + 0.9 * isAnal + 0.92 * isTail + 0.8 * isPectoral + 0.62 * isPelvic;
  return vec4(color, max(film * mix(0.72, 1.0, vGrown), bone * 0.94));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.95, 0.97, 1.05), vec3(1.05, 1.02, 0.9), glance); }`;

export const NAMAZU: FishPlan = {
  key: 'namazu',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.86, low: 0.86, eye: 1.5, grown: [0.8, 3.6], deepen: 0, anal: [1, 1], supple: [0.9, 0.6], gait: GAITS.long },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.1, gleam: 0.03 },
  // うろこはないので、共通の部品に渡す値だけを置く
  scales: { size: 0.01, shrink: 0.002 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt, 0.0)', dress: 'bodyColor(vAt, 1.0)' },
  // 雌雄で姿は変わらない。装いの割合は、個体ごとのまだらの強さに使う
  look(_size, quirk) {
    return { dress: 0.1 + 0.9 * ((quirk * 5.77) % 1) ** 1.5, tone: 0.9 + 0.18 * ((quirk * 7.31) % 1) };
  },
};
