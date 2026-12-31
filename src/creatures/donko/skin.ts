import { MathUtils, Vector3 } from 'three';
import { surfaceOf } from '../fish/form';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { LIP, SHAPE, TAIL_ROOT } from './form';

/** ドンコの色と模様。黄みのある褐色に、縁のちぎれた大きな黒い斑が3つ。沈み木の色に溶け込む。育つほど全体が黒ずむ */

/** 側線から目の中心まで、肌をたどった道のり。頭の上が平たいので、目の周りの絵は高さではなくこの道のりで描く */
const EYE_PATH = (() => {
  const { eye: { s, y }, lateral } = SHAPE;
  const surface = surfaceOf(SHAPE);
  const [from, to] = [surface.angleAt(s, lateral(s)), surface.angleAt(s, y)];
  const spots = Array.from({ length: 41 }, (_, i) => surface.at(s, MathUtils.lerp(from, to, i / 40), new Vector3()));
  return Math.sign(to - from) * spots.slice(1).reduce((sum, at, i) => sum + at.distanceTo(spots[i]!), 0);
})();

const SHARED = /* glsl */ `
/** 口の線の高さ。form.ts の lineAt と、同じ式にする */
float lineAt(float s) { return ${num(LIP.start)} - ${num(LIP.fall)} * s - ${num(LIP.dip)} * ridge(s, ${num(LIP.wide)}); }
/** 口の線から上への隔たり。急に下がる所でも同じ幅に見えるよう、傾きで割る */
float overLine(vec4 q) {
  float lean = (lineAt(q.x + 0.001) - lineAt(q.x - 0.001)) * 500.0;
  return (q.y - lineAt(q.x)) / sqrt(1.0 + lean * lean);
}
/** 口のある所。口角の後ろで消える */
float jaws(vec4 q) { return 1.0 - past(-0.002, 0.003, (q.x - ${num(LIP.end)}) * 0.88 - (q.y - lineAt(${num(LIP.end)})) * 0.47); }
float headBone(vec4 q) { return 1.0 - past(0.0, 0.004, gillGap(q)); }
/** 体のうろこ。うなじから、目の後ろまで続く。のどにはない */
float scaled(vec4 q) {
  float nape = past(0.15, 0.02, q.x) * past(0.05, 0.01, q.y);
  float breast = (1.0 - smoothstep(0.32, 0.42, q.x)) * (1.0 - smoothstep(0.03, 0.05, q.w));
  return max(past(0.012, 0.006, gillGap(q)), nape) * (1.0 - breast);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.792, 0.814, q.x + 2.6 * q.y * q.y + (cloud(q.xy * 110.0) - 0.5) * 0.01); }
/** 目の縁からの隔たり。1 が目の縁 */
float eyeFar(vec4 q) { return length(q.xz - vec2(${num(SHAPE.eye.s)}, ${num(EYE_PATH)})) / ${num(SHAPE.eye.radius)}; }
/** 唇の太さ。下唇のほうが厚い */
float lipOver(float s) { return mix(0.0065, 0.0105, smoothstep(0.012, 0.07, s)); }
float lipUnder(float s) { return mix(0.0125, 0.0095, smoothstep(0.0, 0.07, s)); }
float upperLip(vec4 q) { float line = overLine(q); return past(0.0, 0.0014, line) * (1.0 - past(lipOver(q.x), 0.0016, line)) * jaws(q); }
float lowerLip(vec4 q) { float line = overLine(q); return (1.0 - past(0.0, 0.0014, line)) * past(-lipUnder(q.x), 0.002, line) * jaws(q); }
/** ほおとえらぶたの境 */
float cheekEdge(float y) { float d = y + 0.012; return 0.205 - (d > 0.0 ? 4.0 : 7.0) * d * d; }
/** 鼻の穴。前は口先の縁、後ろは目の前 */
float nostrils(vec4 q, float wide) { return ridge(length((q.xy - vec2(0.036, 0.0125)) * vec2(1.0, 0.8)), wide) + ridge(length((q.xy - vec2(0.066, 0.029)) * vec2(1.0, 0.8)), wide * 0.9); }
/** 頭の上とほおを走る、細い溝。目の後ろからえらの上へ1本、ほおに2本 */
float seams(vec4 q, float wide) {
  float wave = (noise(vec2(q.x * 60.0, 5.0)) - 0.5) * 0.006;
  float crown = ridge(q.y - mix(0.04, 0.047, smoothstep(0.11, 0.25, q.x)) + wave, wide) * past(0.112, 0.006, q.x) * (1.0 - past(0.262, 0.01, q.x));
  float cheek = ridge(q.y + 0.006 + 0.1 * (q.x - 0.1) + wave, wide * 0.8) * 0.6 + ridge(q.y + 0.03 + 0.22 * (q.x - 0.1) - wave, wide * 0.8) * 0.6;
  return max(crown, cheek * past(0.1, 0.01, q.x) * (1.0 - past(0.19, 0.01, q.x)));
}
/** のどの両わきに弧を描いて並ぶ、えらの膜のひだ。x は何本目か、y は見える濃さ */
vec2 folds(vec4 q) {
  float across = (q.w - 0.014 - 0.24 * max(0.0, 0.215 - q.x)) / 0.0145;
  return vec2(across + (noise(vec2(q.x * 21.0, 3.0)) - 0.5) * 0.35, past(0.12, 0.025, q.x) * (1.0 - past(0.27, 0.014, q.x)) * past(0.0, 0.15, across) * (1.0 - past(4.1, 0.25, across)));
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.4, t) * (1.0 - smoothstep(0.5, 1.0, t)); }
/** えらぶたの縁の溝が見える所。うなじの近くではつながっている */
float gillSide(vec4 q) { return smoothstep(0.018, 0.05, q.w) * (1.0 - past(0.048, 0.014, q.y)); }

/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q), line = overLine(q), far = eyeFar(q);
  vec4 plate = scales(lattice(q));
  float h = (1.0 - tailRoot(q)) * on * 0.0007 * plate.x * smoothstep(0.0, 0.22, plate.y);
  h -= 0.002 * ridge(gillGap(q) - 0.004, 0.0044) * gillSide(q);
  h -= 0.0009 * ridge(q.x - cheekEdge(q.y), 0.0045) * (1.0 - past(0.034, 0.012, q.y)) * past(0.045, 0.012, q.w);
  h += 0.0016 * upperLip(q) + 0.0019 * lowerLip(q);
  h -= 0.003 * ridge(line, 0.0024) * jaws(q);
  h -= 0.0011 * ridge(line - lipOver(q.x) - 0.001, 0.0024) * jaws(q);
  h -= 0.0011 * ridge(line + lipUnder(q.x) + 0.001, 0.0026) * jaws(q);
  h -= 0.0009 * seams(q, 0.0018) + 0.0018 * min(1.0, nostrils(q, 0.0024));
  vec2 fold = folds(q);
  h += 0.0014 * foldAt(fold.x) * fold.y;
  h -= 0.0009 * ridge(far - 1.25, 0.13);
  // 目は頭の上寄りにあるので、遠くで目の代わりになる絵が水面を映して白けないように、下を向かせる
  h -= 0.8 * (q.z - ${num(EYE_PATH)}) * (1.0 - smoothstep(0.6, 0.9, far));
  // 頭の皮は厚く、でこぼこがある
  return h + (1.0 - on) * (0.0005 * (cloud(q.xz * 150.0) - 0.5) + 0.0014 * (cloud(q.xz * 48.0) - 0.5));
}
/** 粗さと、照り返す強さ。銀色はどこにもない */
vec2 finish(vec4 q) { return vec2(mix(mix(0.52, 0.46, scaled(q)), 0.6, tailRoot(q)) + 0.1 * (cloud(q.xz * 60.0) - 0.5), 0.0); }
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float line = overLine(q);
  float shade = 1.0 - 0.6 * ridge(gillGap(q) - 0.0045, 0.0052) * gillSide(q);
  shade *= 1.0 - 0.28 * ridge(q.x - cheekEdge(q.y), 0.0045) * (1.0 - past(0.034, 0.012, q.y)) * past(0.045, 0.012, q.w);
  shade *= 1.0 - 0.85 * ridge(line, 0.0025) * jaws(q);
  shade *= 1.0 - 0.36 * ridge(line - lipOver(q.x) - 0.001, 0.0024) * jaws(q);
  shade *= 1.0 - 0.36 * ridge(line + lipUnder(q.x) + 0.001, 0.0026) * jaws(q);
  shade *= 1.0 - 0.42 * seams(q, 0.0016);
  shade *= 1.0 - 0.8 * min(1.0, nostrils(q, 0.002));
  vec2 fold = folds(q);
  shade *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.45, foldAt(fold.x))) * fold.y;
  vec4 plate = scales(lattice(q));
  shade *= 1.0 - 0.2 * (1.0 - smoothstep(0.0, 0.2, plate.y)) * scaled(q) * (1.0 - tailRoot(q));
  return shade * mix(0.55, 1.0, smoothstep(0.95, 1.3, eyeFar(q)));
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeFar(q);
  vec3 eye = mix(vec3(0.006), ${rgb(0xa88f4a)}, smoothstep(0.46, 0.56, gap));
  return mix(eye, color, smoothstep(0.7, 0.84, gap));
}

/** 体側の3つの大きな黒い斑。第1背びれの下、第2背びれの下、尾の付け根にあり、縁はちぎれる。下寄りでは、前後につながりかける */
float blots(vec4 q) {
  vec2 p = q.xz * vec2(1.0, 0.8);
  float ragged = (cloud(p * 34.0 + 3.0) - 0.5) * 0.085 + (cloud(p * 100.0) - 0.5) * 0.05 + (noise(p * 260.0) - 0.5) * 0.016;
  float low = smoothstep(0.1, 0.5, vLevel) * (1.0 - smoothstep(0.62, 0.8, vLevel));
  float first = abs(q.x - 0.435 - 0.03 * (vLevel - 0.4)) - mix(0.026, 0.05, low);
  float second = abs(q.x - 0.61 + 0.02 * vLevel) - mix(0.018, 0.05, low);
  float third = abs(q.x - 0.768) - mix(0.017, 0.026, low);
  float bridge = max(abs(vLevel - 0.57) * 0.16 - 0.007, max(0.42 - q.x, q.x - 0.78));
  float away = min(min(first, second), min(third, bridge)) + ragged;
  return (1.0 - smoothstep(-0.004, 0.006, away)) * (1.0 - smoothstep(0.74, 0.9, vLevel + (cloud(p * 80.0) - 0.5) * 0.2));
}
/** 細かい暗い点。size は升の細かさ、many は点の入る升の割合 */
float specks(vec2 at, float size, float many) {
  vec2 p = at * mat2(0.91, 0.41, -0.41, 0.91) * size + (vec2(cloud(at * 70.0), cloud(at * 70.0 + 9.0)) - 0.5) * 1.2, cell = floor(p);
  vec2 jitter = vec2(hash(cell), hash(cell + 5.0)) - 0.5;
  float wide = 0.14 + 0.22 * hash(cell + 17.0);
  return (1.0 - smoothstep(wide * 0.6, wide * 1.3, length(fract(p) - 0.5 - jitter * 0.5))) * step(1.0 - many, hash(cell + 11.0));
}
/** 地の色が抜けた、黄土色のかけら。大きな塊に寄り集まる */
float dapples(vec4 q) {
  float clump = cloud(q.xz * 21.0 + 13.0), chip = cloud(q.xz * 95.0 + 4.0) * 0.6 + noise(q.xz * 240.0) * 0.4;
  return smoothstep(0.5, 0.62, chip * 0.6 + clump * 0.55 - 0.03);
}

/** old は黒ずみの強さ。0 は地の色が明るく斑のくっきりした若い個体、1 は全体が黒い大きな個体 */
vec3 bodyColor(vec4 q, float old) {
  float head = headBone(q), tail = tailRoot(q);
  float mottle = cloud(q.xz * vec2(40.0, 48.0)), broad = cloud(q.xz * vec2(12.0, 17.0) + 4.0), fine = cloud(q.xz * 160.0);
  float level = vLevel + (broad - 0.5) * 0.14 + (mottle - 0.5) * 0.08;
  vec3 light = mix(${rgb(0x59482a)}, ${rgb(0x7f6c40)}, smoothstep(0.05, 0.4, level));
  light = mix(light, ${rgb(0x9d8b5c)}, smoothstep(0.45, 0.72, level));
  vec3 dark = mix(${rgb(0x2f2718)}, ${rgb(0x40361f)}, smoothstep(0.05, 0.5, level));
  vec3 color = mix(light, dark, old * 0.86) * (0.78 + 0.44 * mottle);
  // うろこ1枚ずつの濃淡
  vec4 plate = scales(lattice(q));
  color *= mix(1.0, 0.84 + 0.3 * hash(plate.zw), scaled(q) * (1.0 - tail) * 0.8);
  color = mix(color, ${rgb(0x33291a)}, smoothstep(0.5, 0.64, fine * 0.55 + mottle * 0.45) * (1.0 - smoothstep(0.55, 0.8, vLevel)) * mix(0.55, 0.4, old));
  color = mix(color, mix(${rgb(0xb39c5e)}, ${rgb(0xa08a58)}, old), dapples(q) * (1.0 - smoothstep(0.68, 0.84, vLevel)) * mix(0.55, 0.42, old));
  // 頭。ほおは暗く、虫食いのような明るい所が残る
  float worm = smoothstep(0.05, 0.02, abs(cloud(q.xz * 62.0 + 21.0) - 0.5)) * smoothstep(0.42, 0.6, mottle);
  color = mix(color, mix(${rgb(0x4a3b20)}, ${rgb(0x2b2417)}, old) * (0.8 + 0.4 * fine), head * smoothstep(0.2, 0.4, level) * (1.0 - smoothstep(0.66, 0.84, level)) * 0.62);
  color = mix(color, ${rgb(0xb8a468)}, worm * head * smoothstep(0.24, 0.42, vLevel) * mix(0.6, 0.32, old));
  // 目から口の後ろへ下がる、暗い帯
  float tear = ridge(q.x - 0.098 - (0.02 - q.y) * 0.25 + (mottle - 0.5) * 0.02, 0.011) * (1.0 - past(0.02, 0.006, q.y)) * past(-0.05, 0.012, q.y);
  color = mix(color, ${rgb(0x1e1810)}, tear * mix(0.62, 0.4, old));
  color = mix(color, mix(${rgb(0x271b0d)}, ${rgb(0x171109)}, old), blots(q) * (1.0 - head) * mix(0.92, 0.84, old) * (1.0 - 0.6 * smoothstep(0.54, 0.7, fine * 0.7 + mottle * 0.3)));
  // 腹は淡く、暗い点がびっしり散る
  float belly = smoothstep(0.76, 0.92, level);
  vec3 under = mix(mix(${rgb(0xc4b78f)}, ${rgb(0x7f7452)}, old * 0.7), ${rgb(0xcdb98c)}, smoothstep(0.5, 0.7, broad) * 0.4);
  under = mix(under, ${rgb(0x3e3423)}, max(specks(q.xz, 120.0, 0.75), specks(q.xz + 0.3, 190.0, 0.6) * 0.7) * mix(0.62, 0.8, old));
  under = mix(under, ${rgb(0x5b4c2f)}, head * smoothstep(0.46, 0.66, mottle) * 0.6);
  color = mix(color, under, belly);
  color = mix(color, ${rgb(0x1c170f)}, specks(q.xz, 105.0, 0.4) * (1.0 - belly) * 0.45);
  // 唇。明るい所と暗い所が、交互に並ぶ
  float barred = smoothstep(0.42, 0.6, noise(vec2(q.x * 95.0, 7.0)) * 0.6 + mottle * 0.4);
  color = mix(color, mix(${rgb(0x3a2f1b)}, ${rgb(0x9a8652)}, barred * mix(1.0, 0.6, old)), max(upperLip(q), lowerLip(q)) * 0.72);
  // 胸びれの付け根の上に、黄土色のしみ
  color = mix(color, ${rgb(0xb7a062)}, ridge(length((q.xy - vec2(0.318, 0.028)) * vec2(1.0, 0.8)), 0.013) * smoothstep(0.35, 0.6, fine) * 0.7);
  // 尾びれの付け根は、上と下が明るく抜ける
  vec3 root = mix(${rgb(TAIL_ROOT)}, ${rgb(0xb7a364)}, smoothstep(0.02, 0.036, abs(q.y)) * (1.0 - old * 0.6));
  color = mix(color, mix(root, ${rgb(0x4a3d25)}, old * 0.6), tail * 0.85);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at), angle = atan(at.y, at.x);
  // 瞳を細い金の輪が囲み、虹彩は黄土色に暗いしみがかかる
  float stain = 0.5 + 0.5 * sin(angle * 7.0 + sin(angle * 3.0) * 2.0);
  vec3 iris = mix(${rgb(0xb59a4c)}, ${rgb(0x5c4a27)}, stain * 0.75);
  vec3 color = mix(${rgb(0xe6cf78)}, iris, smoothstep(0.56, 0.66, r));
  color = mix(vec3(0.004), color, smoothstep(0.46, 0.51, r));
  return mix(color, ${rgb(0x2a2214)}, smoothstep(0.92, 1.18, r));
}`;

const FINS = /* glsl */ `
/** 条に沿って並ぶ暗い点の列。細かすぎて見分けられない遠さでは、平均の濃さへ溶かす */
float beads(vec4 fin, float rows) {
  float ray = floor(fin.x + 0.5), at = fin.y * rows + (finHash(vec2(ray, fin.z + 2.0)) - 0.5) * 0.7;
  float some = finHash(vec2(ray, floor(at) + 9.0)), tall = mix(0.1, 0.34, some);
  float spot = step(0.2, some) * smoothstep(tall + 0.08, tall - 0.06, abs(fract(at) - 0.5)) * smoothstep(0.46, 0.24, abs(fin.x - ray));
  float blur = smoothstep(0.3, 0.8, max(fwidth(fin.y) * rows, fwidth(fin.x)));
  return mix(spot, 0.3, blur) * smoothstep(0.02, 0.1, fin.y);
}
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isSpiny = 1.0 - step(0.5, kind), isSoft = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0)), isAnal = step(4.5, kind);
  float cloudy = finNoise(vec2(fin.x * 0.9, v * 3.2 + kind * 5.0));
  // 膜は淡く透け、条に褐色の点が並ぶ。大きな個体では膜も黒ずむ
  vec3 color = mix(mix(${rgb(0x9c8f68)}, ${rgb(0x453a26)}, dress * 0.85), mix(${rgb(0xb8a670)}, ${rgb(0x8d7a4c)}, dress), ray * 0.8);
  float rows = 5.0 * isSpiny + 6.0 * isSoft + 8.0 * isTail + 7.0 * isPectoral + 5.0 * isPelvic + 5.0 * isAnal;
  float dots = beads(fin, rows) * (1.0 - 0.4 * isAnal);
  // 第1背びれは、真ん中に大きな黒い斑
  float mark = isSpiny * smoothstep(1.0, 0.55, length(vec2((u - 0.52) / 0.46, (v - 0.34) / 0.46)) + (cloudy - 0.5) * 0.7);
  // 尾びれの付け根は、体の黒い斑が条の間へ染み出す
  float stain = isTail * (1.0 - smoothstep(0.1, 0.5, v + (cloudy - 0.5) * 0.4)) * smoothstep(0.42, 0.2, abs(u - 0.5));
  // 胸びれの付け根には、暗いしみが2つ
  float spots = isPectoral * max(smoothstep(1.0, 0.6, length(vec2((u - 0.28) / 0.17, (v - 0.1) / 0.11))), smoothstep(1.0, 0.6, length(vec2((u - 0.68) / 0.19, (v - 0.12) / 0.11))));
  float ink = max(max(dots, mark), max(stain * 0.8, spots * 0.85));
  color = mix(color, ${rgb(0x20190f)}, ink * 0.88);
  // 縁は白く抜ける
  float edge = smoothstep(0.88, 0.96, v) * (1.0 - isPelvic);
  color = mix(color, ${rgb(0xcfc297)}, edge * 0.7);
  float film = 0.4 * isSpiny + 0.36 * isSoft + 0.46 * isTail + 0.44 * isPectoral + 0.5 * isPelvic + 0.4 * isAnal;
  film = mix(film, 0.84, dress * 0.8) * mix(1.0, 0.6, edge);
  return vec4(color, max(max(film, ray * 0.85), ink * 0.92));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.96, 0.98, 1.03), vec3(1.04, 1.02, 0.93), glance); }`;

const { smoothstep } = MathUtils;

export const DONKO: FishPlan = {
  key: 'donko',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.86, low: 0.88, eye: 1.4, grown: [0.5, 1.7], deepen: 0, anal: [1, 1], supple: [0.8, 0.4], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0, gleam: 0 },
  scales: { size: 0.0215, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt, 0.0)', dress: 'bodyColor(vAt, 1.0)' },
  // 繁殖期の装いはない。装いの割合は、体の黒ずみに使う。大きいほど黒く、同じ大きさでも個体で違う
  look(size, quirk) {
    return { dress: 0.75 * smoothstep(size, 7, 22) + 0.25 * ((quirk * 5.77) % 1), tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
