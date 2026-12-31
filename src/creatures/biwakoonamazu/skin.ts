import { MathUtils, Vector3 } from 'three';
import { surfaceOf } from '../fish/form';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { ANAL_RAYS, BARBEL, CHIN_BARBEL, LIP, SHAPE, TAIL_ROOT } from './form';

/** ビワコオオナマズの色と模様。うろこのない青黒い皮に紫の光沢が乗り、腹とのどは真っ白。若いうちだけ、青みの薄い地に大きな暗い斑がある */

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
float tailRoot(vec4 q) { return smoothstep(0.868, 0.91, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 70.0) - 0.5) * 0.03); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) {
  float gap = abs(fract((0.0275 - q.y) / 0.0032 + 0.5) - 0.5);
  return mix(${rgb(TAIL_ROOT)} * 0.85, ${rgb(0x4a4b58)}, 1.0 - smoothstep(0.1, 0.34, gap));
}
/** 口の線の高さ。form.ts の lineAt と、同じ式にする */
float lineAt(float s) { return ${num(LIP.start)} - ${num(LIP.fall)} * s - ${num(LIP.dip)} * ridge(s, ${num(LIP.wide)}); }
/** 口の線から上への隔たり */
float gapeLine(vec4 q) { return (q.y - lineAt(min(q.x, ${num(LIP.end)}))) * 0.915; }
float jaws(vec4 q) { return 1.0 - past(${num(LIP.end)}, 0.0025, q.x); }
/** 上唇の上の縁と、下唇の下の縁。下唇は厚く、前へ回り込む */
const float UPPER_LIP = 0.0048;
float lowerLip(float s) { return mix(0.0155, 0.0075, smoothstep(0.012, 0.05, s)); }
/** 目の縁からの隔たり。1 が目の縁 */
float eyeFar(vec4 q) { return length(q.xz - vec2(${num(SHAPE.eye.s)}, ${num(EYE_PATH)})) / ${num(SHAPE.eye.radius)}; }
/** 口角の後ろの、頬のしわ */
float cheekFold(vec4 q) {
  float y = q.y + 0.0165 - 34.0 * (q.x - 0.09) * (q.x - 0.09);
  return ridge(y, 0.0018) * past(0.073, 0.005, q.x) * (1.0 - past(0.106, 0.009, q.x));
}
/** えらの縁から上は、うなじへ続いて消える */
float gillOpen(vec4 q) { return 1.0 - past(0.04, 0.012, q.y); }
/** 前の鼻の穴は口先の縁、後ろの鼻の穴は目の前に開き、互いに離れている */
float nostrils(vec4 q, float wide) {
  return ridge(length((q.xz - vec2(0.03, ${num(EYE_PATH + 0.005)})) * vec2(1.0, 0.8)), wide) + ridge(length((q.xz - vec2(0.055, ${num(EYE_PATH + 0.003)})) * vec2(1.0, 0.8)), wide * 1.1);
}
/** 針で突いたような小さな穴。頭の上と体の上半分に散る */
float pinholes(vec4 q) {
  vec2 cell = q.xz * 95.0, id = floor(cell);
  vec2 at = fract(cell) - 0.25 - 0.5 * vec2(hash(id), hash(id + 17.0));
  return (1.0 - smoothstep(0.04, 0.09, length(at))) * step(0.45, hash(id + 5.0)) * (1.0 - smoothstep(0.42, 0.55, vLevel)) * past(0.03, 0.01, q.x);
}
/** 側線。くすんだ色の短い管が、点々と続いて見える */
float sideLine(vec4 q, float wide) {
  float dash = 0.45 + 0.55 * smoothstep(-0.3, 0.5, sin(q.x * 620.0));
  return ridge(q.z, wide) * dash * past(0.012, 0.01, gillGap(q)) * (1.0 - past(0.875, 0.015, q.x));
}
/** 体の筋肉の節。くの字に曲がった筋が、頭から尾まで並ぶ */
float muscle(vec4 q) { return sin((q.x + 0.42 * abs(q.z - 0.004) - 0.1 * q.z) * 250.0); }
/** のどの骨の縁と、えらの下のしわ */
float throatFold(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.062, q.w);
  float bone = ridge(q.w - 0.036 * sqrt(clamp((q.x - 0.03) / 0.11, 0.0, 1.0)), 0.0024) * past(0.034, 0.008, q.x) * (1.0 - past(0.14, 0.02, q.x));
  float folds = ridge(gillGap(q) + 0.014, 0.003) * 0.7 + ridge(gillGap(q) + 0.026, 0.003) * 0.5 + ridge(gillGap(q) + 0.038, 0.003) * 0.3;
  return max(bone, folds * past(0.012, 0.01, q.w)) * under;
}

/** 表面の高さ。うろこがないので、骨、しわ、皮の細かなちりめんだけ */
float relief(vec4 q) {
  float gill = gillGap(q), head = headBone(q), tail = 1.0 - tailRoot(q);
  float h = 0.00018 * muscle(q) * past(0.01, 0.012, gill) * tail * smoothstep(0.02, 0.06, q.w);
  h += 0.0004 * sideLine(q, 0.0014);
  h -= 0.0022 * ridge(gill - 0.0028, 0.0032) * gillOpen(q);
  float line = gapeLine(q);
  h += 0.0007 * past(-0.001, 0.0016, line) * (1.0 - past(UPPER_LIP, 0.0014, line)) * jaws(q);
  h += 0.0009 * past(-lowerLip(q.x), 0.0016, line) * (1.0 - past(0.0, 0.0014, line)) * jaws(q);
  h -= 0.0024 * ridge(line, 0.0017) * jaws(q);
  h -= 0.0014 * cheekFold(q);
  h -= 0.0024 * nostrils(q, 0.0019) + 0.0005 * pinholes(q);
  h -= 0.0009 * throatFold(q);
  // 頭の上の真ん中に、浅い溝が通る
  h -= 0.0007 * ridge(vLevel, 0.02) * past(0.06, 0.02, q.x) * (1.0 - past(0.19, 0.02, q.x));
  float eye = eyeFar(q);
  h -= 0.0005 * ridge(eye - 1.25, 0.14);
  // 目は頭の上寄りにあるので、遠くで目の代わりになる絵が水面を映して白けないように、下を向かせる
  h -= 0.8 * (q.z - ${num(EYE_PATH)}) * (1.0 - smoothstep(0.6, 0.9, eye));
  return h + 0.00025 * (cloud(q.xz * 190.0) - 0.5) + head * 0.0006 * (cloud(q.xz * 55.0) - 0.5);
}
/** 粗さと、照り返す強さ。暗い皮に、金属のような光沢が乗る */
vec2 finish(vec4 q) {
  float sheen = 0.42 * smoothstep(0.08, 0.24, vLevel) * (1.0 - smoothstep(0.5, 0.64, vLevel)) * (0.7 + 0.6 * cloud(q.xz * 34.0));
  float belly = smoothstep(0.62, 0.8, vLevel) * 0.2;
  return vec2(mix(0.29, 0.5, tailRoot(q)) + 0.07 * (cloud(q.xz * 60.0) - 0.5), (1.0 - tailRoot(q)) * max(sheen, belly));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q), line = gapeLine(q);
  float shade = 1.0 - 0.62 * ridge(gill - 0.0034, 0.0042) * gillOpen(q);
  shade *= 1.0 - 0.82 * ridge(line, 0.0019) * jaws(q);
  shade *= 1.0 - 0.3 * ridge(line + lowerLip(q.x) + 0.0006, 0.0018) * jaws(q);
  shade *= 1.0 - 0.3 * ridge(line - UPPER_LIP - 0.0006, 0.0016) * jaws(q);
  shade *= 1.0 - 0.5 * cheekFold(q);
  shade *= 1.0 - 0.8 * min(1.0, nostrils(q, 0.0019));
  shade *= 1.0 - 0.4 * pinholes(q);
  shade *= 1.0 - 0.2 * throatFold(q);
  shade *= mix(0.55, 1.0, smoothstep(0.95, 1.35, eyeFar(q)));
  // 胸びれの付け根
  shade *= 1.0 - 0.35 * ridge(length((q.xy - vec2(0.23, -0.043)) * vec2(1.0, 0.7)), 0.012);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeFar(q);
  vec3 eye = mix(vec3(0.006), ${rgb(0xa79a72)}, smoothstep(0.4, 0.5, gap));
  return mix(eye, color, smoothstep(0.74, 0.88, gap));
}
/** 育った体に薄く浮く、網目の模様 */
float mesh(vec4 q) {
  vec2 p = q.xz + (vec2(cloud(q.xz * 50.0 + 5.0), cloud(q.xz * 50.0 + 41.0)) - 0.5) * 0.02;
  return 1.0 - smoothstep(0.03, 0.16, abs(noise(p * 95.0) - 0.5));
}
/** 若い体の、大きく不ぞろいな暗い斑 */
float blotches(vec4 q) {
  vec2 p = q.xz + (vec2(cloud(q.xz * 40.0 + 5.0), cloud(q.xz * 40.0 + 41.0)) - 0.5) * 0.03;
  return smoothstep(-0.12, 0.14, noise(p * vec2(26.0, 32.0)) * 0.65 + noise(p * 64.0 + 9.0) * 0.35 - 0.5);
}
/** youth は若い体の模様の強さ */
vec3 bodyColor(vec4 q, float youth) {
  float mottle = cloud(vec2(q.x * 42.0, q.z * 50.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * 170.0);
  float head = headBone(q);
  // 白い腹は、尻びれの付け根に沿って細くなりながら後ろへ続く。頭では、下唇のすぐ下から白い
  float down = vLevel - 0.36 * smoothstep(0.36, 0.56, q.x) + 0.06 * head * smoothstep(0.03, 0.1, q.x);
  float level = down + (broad - 0.5) * 0.07 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x281f30)}, ${rgb(0x40304d)}, smoothstep(0.02, 0.22, level));
  color = mix(color, ${rgb(0x5f4a6c)}, smoothstep(0.2, 0.46, level));
  color = mix(color, ${rgb(0x87748d)}, smoothstep(0.46, 0.62, level));
  // 濃淡のむらは弱い。ナマズのような雲形のまだらは出ない
  color *= 0.9 + 0.2 * mottle;
  color *= 1.0 + 0.06 * muscle(q) * (1.0 - head) * smoothstep(0.1, 0.3, vLevel);
  color = mix(color, color * 1.35 + 0.012, mesh(q) * smoothstep(0.08, 0.3, level) * (1.0 - youth) * 0.35);
  // 若い体は、青みの薄い地に暗い斑
  vec3 pale = mix(${rgb(0x59607a)}, ${rgb(0x8f91a8)}, smoothstep(0.1, 0.5, level));
  color = mix(color, mix(pale, ${rgb(0x33283f)}, blotches(q) * 0.8), youth * 0.85);
  // 腹とのど。境はなだらかでなく、はっきり切り替わる
  float white = smoothstep(0.58, 0.7, level + (fine - 0.5) * 0.05);
  color = mix(color, mix(${rgb(0xdcd3cf)}, ${rgb(0xfff6ec)}, smoothstep(0.66, 0.85, down)), white);
  // 唇。上唇も下唇も青黒く、白いあごとの境が目立つ
  float line = gapeLine(q);
  float upper = past(0.0, 0.0012, line) * (1.0 - past(UPPER_LIP, 0.0014, line)) * jaws(q);
  float lower = (1.0 - past(0.0, 0.0012, line)) * past(-lowerLip(q.x), 0.0025, line) * jaws(q);
  color = mix(color, mix(${rgb(0x3a3a47)}, ${rgb(0x5d5a68)}, mottle), upper * 0.8);
  color = mix(color, mix(${rgb(0x363744)}, ${rgb(0x6a6672)}, smoothstep(0.35, 0.75, mottle)), lower * 0.9);
  // 目の前のひげの付け根の、明るい盛り上がり
  color = mix(color, ${rgb(0x77737c)}, ridge(length((q.xy - vec2(0.049, 0.0065)) * vec2(0.7, 1.0)), 0.0055) * 0.5);
  color = mix(color, ${rgb(0x8d8c98)}, sideLine(q, 0.0013) * 0.35);
  // 尻びれの付け根は、赤みのある淡い紫
  color = mix(color, ${rgb(0x8a7a88)}, past(0.45, 0.03, q.x) * (1.0 - smoothstep(0.004, 0.022, q.w)) * 0.5);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 小さな瞳を細い金の輪が囲み、外の虹彩は青みのある灰色
  vec3 iris = mix(${rgb(0x3a3b44)}, ${rgb(0x6d6c74)}, 0.5 + 0.5 * sin(angle * 17.0 + sin(angle * 6.0) * 2.0));
  vec3 color = mix(${rgb(0xe0cb8e)}, iris, smoothstep(0.47, 0.58, r));
  color = mix(vec3(0.003), color, smoothstep(0.38, 0.43, r));
  return mix(color, ${rgb(0x24252d)}, smoothstep(0.85, 1.12, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 口ひげ。上のひげは青黒く、先が淡い。下のひげは白い
  if (abs(kind - ${num(BARBEL)}) < 0.08) return vec4(mix(${rgb(0x55545f)}, ${rgb(0xa39da2)}, smoothstep(0.3, 1.0, v)), 1.0);
  if (abs(kind - ${num(CHIN_BARBEL)}) < 0.08) return vec4(mix(${rgb(0xe0b8ae)}, ${rgb(0xf4e9df)}, smoothstep(0.1, 0.6, v)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  // 尻びれは、張った条の間にも条がある
  float bone = isAnal > 0.5 ? rayAt(vec2(fin.x * ${num(ANAL_RAYS.drawn)}, v * 0.7), 1.0) : ray;
  float cloudy = finNoise(vec2(fin.x * mix(0.7, 1.4, isAnal), v * 2.6 + kind * 5.0));
  vec3 web = ${rgb(0x3d3e4a)} * isDorsal + ${rgb(0x5b5462)} * isAnal + ${rgb(0x363743)} * isTail + ${rgb(0x3f404c)} * isPectoral + ${rgb(0x5f5b68)} * isPelvic;
  vec3 stick = ${rgb(0x666674)} * isDorsal + ${rgb(0x85798a)} * isAnal + ${rgb(0x5b5c6a)} * isTail + ${rgb(0x747480)} * isPectoral + ${rgb(0x928a95)} * isPelvic;
  vec3 color = mix(web, stick, bone * 0.7) * (0.84 + 0.32 * cloudy);
  // 尻びれは、付け根が淡い赤紫で、縁へ向かって黒ずむ
  color = mix(color, ${rgb(0xa08b98)}, isAnal * (1.0 - smoothstep(0.1, 0.55, v)) * 0.6);
  color = mix(color, ${rgb(0x1b1b23)}, isAnal * smoothstep(0.55, 0.95, v) * 0.6 + isTail * smoothstep(0.3, 0.95, v) * 0.6 + isDorsal * smoothstep(0.5, 1.0, v) * 0.5);
  color = mix(color, ${rgb(0x22232c)}, isPectoral * smoothstep(0.55, 0.85, v) * (1.0 - bone) * 0.6);
  // 前の縁の棘は、太く淡い
  color = mix(color, ${rgb(0xa8a4ac)}, isPectoral * (1.0 - smoothstep(0.02, 0.06, u)) * 0.6);
  // 若いうちは、ひれが薄く透ける
  float film = 0.86 * isDorsal + 0.9 * isAnal + 0.93 * isTail + 0.86 * isPectoral + 0.7 * isPelvic;
  return vec4(color, max(film * mix(0.72, 1.0, vGrown), bone * 0.94));
}`;

/** 青黒い皮に乗る、赤紫から青紫へ変わる光沢 */
const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(1.35, 0.75, 1.5), vec3(0.95, 0.78, 1.5), glance); }`;

export const BIWAKOONAMAZU: FishPlan = {
  key: 'biwakoonamazu',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.84, low: 0.88, eye: 1.45, grown: [1.2, 7], deepen: 0, anal: [1, 1], supple: [0.85, 0.5], gait: GAITS.long },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.32, gleam: 0.05 },
  // うろこはないので、共通の部品に渡す値だけを置く
  scales: { size: 0.01, shrink: 0.002 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt, 0.0)', dress: 'bodyColor(vAt, 1.0)' },
  // 雌雄で姿は変わらない。装いの割合は、若い体の斑の強さに使い、育つと消える
  look(size, quirk) {
    return { dress: MathUtils.lerp(0.95, 0.12 * quirk, MathUtils.smoothstep(size, 18, 50)), tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) };
  },
};
