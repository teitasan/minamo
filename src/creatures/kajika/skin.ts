import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** カジカの色と模様。石に紛れる褐色のまだらに、背をまたぐ暗い帯が並ぶ。うろこはない。育った雄は黒ずみ、第1背びれの縁が黄橙に抜ける */

const { eye, lip } = SHAPE;

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.004, gillGap(q)); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.808, 0.834, q.x + 2.0 * q.y * q.y + (cloud(q.xy * 120.0) - 0.5) * 0.01); }
/** 目の縁からの隔たり。側線の線を目の中心に通してあるので、肌をたどった道のりで測れる。1 が目の縁 */
float eyeFar(vec4 q) { return length(vec2(q.x - ${num(eye.s)}, q.z)) / ${num(eye.radius)}; }
/** ほおとえらぶたの境。後ろの角に、短い棘が1本ある */
float cheekEdge(float y) { float d = y + 0.006; return 0.158 - (d > 0.0 ? 9.0 : 16.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.03, 0.01, q.y)) * past(0.07, 0.012, q.w); }
/** ほおの棘。後ろ斜め上を向く */
float thorn(vec4 q) {
  vec2 d = q.xy - vec2(0.162, 0.003);
  float run = dot(d, vec2(0.93, 0.37)), off = dot(d, vec2(-0.37, 0.93));
  return smoothstep(-0.012, -0.004, run) * (1.0 - smoothstep(0.004, 0.009, run)) * ridge(off, 0.0032 - 0.12 * max(0.0, run));
}
/** 下あごの骨の縁。腹の真ん中からの道のりで、先では左右が合わさる */
float chinAt(float s) { return 0.068 * sqrt(clamp((s - 0.02) / 0.1, 0.0, 1.0)); }
/** 厚い上唇の、上の縁と後ろの端 */
float lipTop(float s) { return mix(0.0095, 0.0155, smoothstep(0.0, 0.055, s)); }
float upperLip(vec4 q) {
  float above = overLip(q);
  return past(0.0, 0.0015, above) * (1.0 - past(lipTop(q.x), 0.0014, above)) * (1.0 - past(${num(lip.end + 0.005)} - 80.0 * (above - 0.004) * (above - 0.004), 0.0025, q.x));
}
float lowerLip(vec4 q) {
  float below = -overLip(q);
  return past(0.0, 0.0015, below) * (1.0 - past(0.011, 0.0016, below)) * mouth(q);
}
/** えらの膜のひだ。のどの両わきに、あごの縁に沿って弧を描いて並ぶ。x は何本目か、y は見える濃さ */
vec2 folds(vec4 q) {
  float across = (q.w - 0.016 - 0.24 * max(0.0, 0.17 - q.x)) / 0.0145;
  return vec2(across + (noise(vec2(q.x * 21.0, 3.0)) - 0.5) * 0.3, past(0.09, 0.02, q.x) * (1.0 - past(0.196, 0.012, q.x)) * past(0.0, 0.15, across) * (1.0 - past(3.1, 0.2, across)));
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.4, t) * (1.0 - smoothstep(0.5, 1.0, t)); }
/** 鼻の穴。前は短い管、後ろは目の手前 */
float nostrils(vec4 q, float wide) { return ridge(length(q.xy - vec2(0.027, 0.017)), wide) + ridge(length(q.xy - vec2(0.041, 0.031)), wide * 0.85); }
/** 側線の、小さな管の並び。尾の付け根の手前で消える */
float pores(vec4 q, float wide) {
  float seen = past(0.235, 0.008, q.x) * (1.0 - past(0.76, 0.03, q.x));
  return ridge(q.z, wide) * smoothstep(-0.5, 0.35, sin(q.x * 330.0)) * seen;
}
/** うろこのない肌の、細かいしわと粒 */
float leather(vec4 q) { return cloud(q.xz * 170.0) * 0.65 + noise(q.xz * 460.0) * 0.35; }

/** 表面の高さ */
float relief(vec4 q) {
  float h = 0.0009 * (leather(q) - 0.5) * (1.0 - tailRoot(q)) * smoothstep(0.95, 0.75, vLevel);
  float gill = gillGap(q), side = smoothstep(0.02, 0.05, q.w) * (1.0 - past(0.055, 0.012, q.y));
  h -= 0.0014 * ridge(gill - 0.003, 0.0036) * side;
  h -= 0.0007 * ridge(q.x - cheekEdge(q.y), 0.0038) * cheekSeen(q);
  h += 0.0017 * thorn(q);
  h += 0.0006 * pores(q, 0.0022);
  float above = overLip(q);
  h += 0.0015 * upperLip(q) + 0.0011 * lowerLip(q);
  h -= 0.0026 * ridge(above, 0.0022) * mouth(q);
  h -= 0.0011 * ridge(above - lipTop(q.x) - 0.001, 0.0022) * (1.0 - past(${num(lip.end + 0.003)}, 0.006, q.x));
  h -= 0.0008 * ridge(above + 0.0128, 0.0022) * mouth(q);
  float under = smoothstep(0.0, -0.012, above) * smoothstep(0.022, 0.04, q.x) * (1.0 - past(0.17, 0.02, q.x));
  h -= 0.001 * under * ridge(q.w - chinAt(q.x), 0.0026);
  vec2 fold = folds(q);
  h += 0.0012 * foldAt(fold.x) * fold.y;
  h -= 0.0016 * min(1.0, nostrils(q, 0.0024));
  h += 0.0009 * ridge(length(q.xy - vec2(0.0245, 0.0185)), 0.0026);
  // 目の間からうなじへの、浅い溝
  h -= 0.0008 * ridge(vLevel, 0.03) * past(0.055, 0.01, q.x) * (1.0 - past(0.16, 0.03, q.x));
  float far = eyeFar(q);
  h -= 0.0007 * ridge(far - 1.22, 0.12);
  // 目は頭の上寄りにあるので、目の下の肌に描いた目が空を映して白けないように、下を向かせる
  return h - 0.6 * q.z * exp(-0.3 * far * far);
}
/** 粗さと、銀色に照り返す強さ。ぬめりだけで、銀色はほとんどない */
vec2 finish(vec4 q) {
  float rough = mix(0.5, 0.4, smoothstep(0.4, 0.65, leather(q)));
  rough = mix(0.68, rough, smoothstep(1.2, 2.0, eyeFar(q)));
  return vec2(mix(rough, 0.6, tailRoot(q)), (1.0 - tailRoot(q)) * 0.3 * smoothstep(0.45, 0.7, vLevel));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float above = overLip(q), side = smoothstep(0.02, 0.05, q.w) * (1.0 - past(0.055, 0.012, q.y));
  float shade = 1.0 - 0.5 * ridge(gillGap(q) - 0.0035, 0.0045) * side;
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.004) * cheekSeen(q);
  shade *= 1.0 - 0.3 * ridge(length((q.xy - vec2(0.164, -0.004)) * vec2(0.6, 1.0)), 0.004);
  shade *= 1.0 - 0.8 * ridge(above, 0.0024) * mouth(q);
  shade *= 1.0 - 0.38 * ridge(above - lipTop(q.x) - 0.001, 0.0024) * (1.0 - past(${num(lip.end + 0.003)}, 0.006, q.x));
  shade *= 1.0 - 0.3 * ridge(above + 0.0128, 0.0026) * mouth(q);
  float under = smoothstep(0.0, -0.012, above) * smoothstep(0.022, 0.04, q.x) * (1.0 - past(0.17, 0.02, q.x));
  shade *= 1.0 - 0.3 * under * ridge(q.w - chinAt(q.x), 0.0034);
  vec2 fold = folds(q);
  shade *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.5, foldAt(fold.x))) * fold.y;
  shade *= 1.0 - 0.7 * min(1.0, nostrils(q, 0.0018));
  shade *= mix(0.5, 1.0, smoothstep(0.92, 1.25, eyeFar(q)));
  return shade * mix(0.9, 1.08, smoothstep(0.3, 0.7, leather(q)));
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  // 目のあたりは上を向いていて横からは縦につぶれるので、低めに、縦長に描く
  float gap = length(vec2(q.x - ${num(eye.s)}, (q.z - 0.004) * 0.86)) / ${num(eye.radius)};
  vec3 eye = mix(vec3(0.01), ${rgb(0xa98a4c)}, smoothstep(0.44, 0.52, gap));
  return mix(eye, color, smoothstep(0.58, 0.72, gap));
}

/** 背をまたいで体側へ下りる、暗い帯。x は前後の位置、縁はちぎれる。中ほど正、縁が 0 */
float bands(vec4 q) {
  float torn = (cloud(q.xz * vec2(34.0, 30.0) + 5.0) - 0.5) * 0.04 + (cloud(q.xz * 120.0) - 0.5) * 0.02;
  float found = -1.0;
  for (int i = 0; i < 4; i++) {
    // 前から、弱い1本、第2背びれの前寄り、後ろ寄り、尾の付け根
    vec4 band = i == 0 ? vec4(0.36, 0.03, 0.66, 0.75) : i == 1 ? vec4(0.52, 0.042, 0.86, 1.0) : i == 2 ? vec4(0.69, 0.034, 0.9, 1.0) : vec4(0.824, 0.019, 1.1, 1.0);
    float lean = band.x + 0.05 * (vLevel - 0.3) + torn;
    float wide = band.y * (1.0 - 0.35 * vLevel);
    float gap = 1.0 - abs(q.x - lean) / wide;
    float low = 1.0 - smoothstep(band.z - 0.14, band.z + 0.06, vLevel + torn * 3.0);
    found = max(found, min(gap, 1.0) * low * band.w - (1.0 - low) * 0.4 - (1.0 - band.w) * 0.15);
  }
  return found;
}
/** 肌に散る黒い細かい点。升目を傾けて、並びを崩す */
float pepper(vec4 q, float scale, float rare) {
  vec2 p = q.xz * mat2(0.88, 0.47, -0.47, 0.88) * scale, cell = floor(p);
  vec2 jitter = vec2(hash(cell), hash(cell + 5.0)) - 0.5;
  float size = 0.16 + 0.2 * hash(cell + 17.0);
  return (1.0 - smoothstep(size * 0.5, size, length(fract(p) - 0.5 - jitter * 0.5))) * step(rare, hash(cell + 11.0));
}
/** 腹の下り始め。体側の褐色が、まだらに途切れて白くなる */
float belly(vec4 q) { return smoothstep(0.7, 0.88, vLevel + (cloud(q.xz * vec2(38.0, 44.0)) - 0.5) * 0.24); }

/** ふだんの色 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 42.0, q.z * 48.0)), broad = cloud(vec2(q.x * 13.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * 150.0);
  float level = vLevel + (broad - 0.5) * 0.16, head = headBone(q);
  vec3 color = mix(${rgb(0x5f4b2d)}, ${rgb(0x8a7044)}, smoothstep(0.02, 0.3, level));
  color = mix(color, ${rgb(0xa08656)}, smoothstep(0.35, 0.62, level));
  // 地の中の、濃いまだらと淡い抜け
  color = mix(color, ${rgb(0x4b3b22)}, smoothstep(0.5, 0.62, mottle) * 0.72);
  color = mix(color, ${rgb(0x5c4627)}, smoothstep(0.48, 0.66, broad) * (1.0 - smoothstep(0.62, 0.84, vLevel)) * 0.55);
  float pale = smoothstep(0.55, 0.68, cloud(vec2(q.x * 30.0 + 9.0, q.z * 34.0)));
  color = mix(color, ${rgb(0xcdb88a)}, pale * smoothstep(0.3, 0.6, vLevel) * 0.8);
  color = mix(color, ${rgb(0xb9a274)}, pale * (1.0 - head) * 0.4);
  // 腹は白い
  vec3 white = mix(${rgb(0xd9ceb4)}, ${rgb(0xefe8d8)}, smoothstep(0.8, 0.98, vLevel));
  color = mix(color, white, belly(q) * mix(1.0, 0.9, head));
  // のどと腹の両わきに、褐色の細かい点がにじむ
  color = mix(color, ${rgb(0x8c7a58)}, smoothstep(0.52, 0.7, fine * 0.6 + mottle * 0.4) * smoothstep(0.72, 0.84, vLevel) * past(0.02, 0.016, q.w) * mix(0.35, 0.75, head));
  float mark = bands(q);
  color = mix(color, mix(${rgb(0x46341d)}, ${rgb(0x2a1e11)}, smoothstep(0.05, 0.5, mark)) * (0.85 + 0.3 * fine), smoothstep(-0.02, 0.2, mark) * 0.9);
  color = mix(color, ${rgb(0x2e2415)}, (pepper(q, 88.0, 0.35) * 0.75 + pepper(q, 150.0, 0.5) * 0.55) * (1.0 - smoothstep(0.62, 0.86, vLevel)));
  // 頭。ほおは黄褐色で、目から下へ薄暗い影がにじむ
  color = mix(color, ${rgb(0x5c4729)}, head * smoothstep(0.46, 0.6, broad * 0.5 + mottle * 0.5) * (1.0 - smoothstep(0.45, 0.72, vLevel)) * 0.6);
  color = mix(color, ${rgb(0x5a4428)}, ridge(q.x - 0.075 - 0.35 * (0.03 - q.y), 0.011 + (mottle - 0.5) * 0.01) * past(-0.036, 0.008, q.y) * (1.0 - past(0.026, 0.01, q.y)) * 0.55);
  vec3 lips = mix(${rgb(0xa58c5c)}, ${rgb(0x7a6239)}, smoothstep(0.42, 0.62, fine));
  color = mix(color, lips, max(upperLip(q), lowerLip(q) * 0.75) * 0.75);
  color = mix(color, ${rgb(0xcbb98e)}, pores(q, 0.0016) * 0.5);
  color = mix(color, ${rgb(TAIL_ROOT)}, tailRoot(q));
  return underEye(q, color * shadeAt(q));
}

/** 育った雄の色。頭から体側まで黒ずみ、帯は地の色に沈む。腹の後ろだけ白く残る */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 42.0, q.z * 48.0)), broad = cloud(vec2(q.x * 13.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * 150.0);
  float level = vLevel + (broad - 0.5) * 0.16, head = headBone(q);
  vec3 color = mix(${rgb(0x2b2215)}, ${rgb(0x453823)}, smoothstep(0.02, 0.35, level));
  color = mix(color, ${rgb(0x62533a)}, smoothstep(0.4, 0.7, level));
  float pale = smoothstep(0.54, 0.68, cloud(vec2(q.x * 30.0 + 9.0, q.z * 34.0)));
  color = mix(color, ${rgb(0x8d7c5a)}, pale * smoothstep(0.35, 0.6, vLevel) * past(0.36, 0.06, q.x) * 0.9);
  color = mix(color, ${rgb(0x1f180e)}, smoothstep(0.5, 0.62, mottle) * (1.0 - smoothstep(0.62, 0.84, vLevel)) * 0.7);
  color = mix(color, ${rgb(0xd6ccb4)}, belly(q) * (1.0 - head) * 0.85);
  // のどは青みを帯びた灰色
  color = mix(color, mix(${rgb(0x51504c)}, ${rgb(0x8f959c)}, smoothstep(0.76, 0.95, vLevel)), head * smoothstep(0.62, 0.84, vLevel) * 0.85);
  float mark = bands(q);
  color = mix(color, ${rgb(0x17120b)} * (0.85 + 0.3 * fine), smoothstep(-0.02, 0.2, mark) * 0.82);
  color = mix(color, ${rgb(0x17120b)}, (pepper(q, 88.0, 0.35) * 0.75 + pepper(q, 150.0, 0.5) * 0.55) * (1.0 - smoothstep(0.66, 0.86, vLevel)));
  color = mix(color, ${rgb(0x6d6350)} * (0.8 + 0.4 * fine), max(upperLip(q), lowerLip(q)) * 0.6);
  color = mix(color, ${rgb(0x8d8062)}, pores(q, 0.0016) * 0.4);
  color = mix(color, ${rgb(TAIL_ROOT)} * 0.55, tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  // 瞳を金色の細い輪が囲み、その外は、頭と同じ褐色のまだら
  vec3 iris = mix(${rgb(0x43331c)}, ${rgb(0x8a6d3a)}, 0.5 + 0.5 * sin(angle * 11.0 + sin(angle * 4.0) * 2.0));
  iris = mix(iris, ${rgb(0x2a2013)}, smoothstep(0.0, 0.9, sin(angle)) * 0.8);
  vec3 color = mix(${rgb(0xe0b862)}, iris, smoothstep(0.6, 0.68, r));
  color = mix(vec3(0.003), color, smoothstep(0.5, 0.55, r));
  color = mix(color, color * 0.6, dress * smoothstep(0.6, 0.68, r));
  return mix(color, ${rgb(0x3c2f1b)}, smoothstep(0.95, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z;
  float isSpiny = 1.0 - step(0.5, kind), isSoft = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0)), isAnal = step(4.5, kind);
  vec3 web = mix(${rgb(0xcfc3a0)}, ${rgb(0xddd8c6)}, max(isAnal, isPelvic));
  vec3 bone = mix(${rgb(0xb89d68)}, ${rgb(0xd2c6a4)}, max(isAnal, isPelvic));
  // 条に沿って褐色の点が並び、ひれを横切る縞に見える。点は1本ごとにわずかにずれる
  float slip = finHash(vec2(floor(fin.x + 0.5), kind + 2.0)) * 0.07;
  float rows = isPectoral * 5.5 + isTail * 5.0 + isSoft * 4.6 + isSpiny * 3.4 + isAnal * 4.0;
  float beat = smoothstep(0.05, 0.55, sin((v + slip) * rows * 6.2832 - 1.2));
  float core = smoothstep(0.42, 0.14, abs(fract(fin.x + 0.5) - 0.5));
  float spots = beat * mix(core, 1.0, 0.2 + isTail * 0.25) * (1.0 - isPelvic) * (1.0 - 0.72 * isAnal) * smoothstep(0.99, 0.9, v);
  vec3 spot = mix(${rgb(0x5a3f1f)}, ${rgb(0x7a4f24)}, isTail);
  vec3 plain = mix(mix(web, bone, ray), spot, spots * 0.9);
  // 第1背びれの縁は、ふだんから淡い黄橙
  plain = mix(plain, ${rgb(0xdc9a45)}, isSpiny * smoothstep(0.84, 0.94, v) * 0.75);
  float film = 0.42 * isSpiny + 0.36 * isSoft + 0.5 * isTail + 0.5 * isPectoral + 0.36 * isAnal + 0.5 * isPelvic;
  float thick = max(max(film, ray * 0.74), spots * 0.86);
  // 胸びれの付け根は、肌の続きで濃い
  float stem = isPectoral * smoothstep(0.26, 0.08, v);
  plain = mix(plain, ${rgb(0x6b522f)}, stem * 0.7);
  thick = max(thick, stem * 0.8);

  // 黒ずんだ雄。第1背びれは黒く、縁だけ黄橙に抜ける。ほかのひれも膜が黒ずむ
  vec3 dark = mix(${rgb(0x3c3a38)}, ${rgb(0x6c5a3c)}, ray * 0.7);
  dark = mix(dark, ${rgb(0x1d1710)}, spots * 0.85);
  vec3 sail = mix(${rgb(0x1b1a1e)}, ${rgb(0x33291c)}, ray);
  sail = mix(sail, ${rgb(0xe7b04a)}, smoothstep(0.83, 0.91, v));
  dark = mix(dark, sail, isSpiny);
  dark = mix(dark, ${rgb(0xc9c7be)}, max(isAnal, isPelvic) * smoothstep(0.72, 0.92, v) * 0.85);
  float full = max(max(0.6, ray * 0.84), max(isSpiny * 0.86, spots * 0.85));
  return vec4(mix(plain, dark, dress), mix(thick, full, dress));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.94, 0.98, 1.06), vec3(1.05, 1.0, 0.92), glance); }`;

const { smoothstep } = MathUtils;

export const KAJIKA: FishPlan = {
  key: 'kajika',
  shape: SHAPE,
  // 石の間に散らばって何匹も映り、体も小さいので、群れの魚と同じ細かさにする
  details: SHOALING,
  build: { slim: 0.88, low: 0.88, eye: 1.28, grown: [0.4, 1.2], deepen: 0.02, anal: [0.9, 0.85], supple: [0.68, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.08, gleam: 0.07 },
  // うろこはない。値は部品に渡すだけで、絵には使わない
  scales: { size: 0.02, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.45;
    return { dress: male ? smoothstep(size, 8, 11) : 0, tone: 0.86 + 0.28 * ((quirk * 7.31) % 1) };
  },
};
