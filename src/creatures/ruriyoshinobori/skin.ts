import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** ルリヨシノボリの色と模様。ほおと体のうろこに瑠璃色の点が散る。育った雄は赤みのある暗い褐色で、点が冴え、赤い条の入ったひれの縁が青白い */

const { eye, lip } = SHAPE;

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.004, gillGap(q)); }
/** 体のうろこ。うなじにもあるが、ほおと胸にはない */
float scaled(vec4 q) {
  float nape = past(0.205, 0.016, q.x) * past(0.036, 0.01, q.y);
  float breast = (1.0 - smoothstep(0.3, 0.4, q.x)) * (1.0 - smoothstep(0.032, 0.052, q.w));
  return max(past(0.012, 0.006, gillGap(q)), nape) * (1.0 - breast);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.794, 0.815, q.x + 2.4 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
/** 目の縁からの隔たり。側線の線を目の中心に通してあるので、肌をたどった道のりで測れる。1 が目の縁 */
float eyeFar(vec4 q) { return length(vec2(q.x - ${num(eye.s)}, q.z)) / ${num(eye.radius)}; }
/** ほおとえらぶたの境 */
float cheekEdge(float y) { float d = y + 0.012; return 0.19 - (d > 0.0 ? 6.0 : 11.0) * d * d; }
/** 下あごの骨の縁。腹の真ん中からの道のりで、先では左右が合わさる */
float chinAt(float s) { return 0.054 * sqrt(clamp((s - 0.018) / 0.1, 0.0, 1.0)); }
/** 厚い上唇の、上の縁と後ろの端 */
float lipTop(float s) { return mix(0.0095, 0.0145, smoothstep(0.0, 0.06, s)); }
float upperLip(vec4 q) {
  float above = overLip(q);
  return past(0.0, 0.0015, above) * (1.0 - past(lipTop(q.x), 0.0014, above)) * (1.0 - past(${num(lip.end + 0.004)} - 90.0 * (above - 0.004) * (above - 0.004), 0.0025, q.x));
}
float lowerLip(vec4 q) {
  float below = -overLip(q);
  return past(0.0, 0.0015, below) * (1.0 - past(0.0095, 0.0016, below)) * mouth(q);
}
/** えらの膜のひだ。のどの両わきに、あごの縁に沿って弧を描いて並ぶ。x は何本目か、y は見える濃さ */
vec2 folds(vec4 q) {
  float across = (q.w - 0.012 - 0.2 * max(0.0, 0.205 - q.x)) / 0.013;
  return vec2(across + (noise(vec2(q.x * 21.0, 3.0)) - 0.5) * 0.3, past(0.135, 0.02, q.x) * (1.0 - past(0.236, 0.012, q.x)) * past(0.0, 0.15, across) * (1.0 - past(2.1, 0.2, across)));
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.4, t) * (1.0 - smoothstep(0.5, 1.0, t)); }
/** 鼻の穴。前は短い管、後ろは目の手前のくぼみ */
float nostrils(vec4 q, float wide) { return ridge(length(q.xy - vec2(0.053, 0.0215)), wide) + ridge(length(q.xy - vec2(0.072, 0.0315)), wide * 0.85); }

/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float h = (1.0 - tailRoot(q)) * on * 0.0008 * plate.x * smoothstep(0.0, 0.22, plate.y);
  float gill = gillGap(q), side = smoothstep(0.02, 0.05, q.w) * (1.0 - past(0.03, 0.012, q.y));
  h -= 0.0013 * ridge(gill - 0.003, 0.0034) * side;
  h -= 0.0006 * ridge(q.x - cheekEdge(q.y), 0.0034) * (1.0 - past(0.02, 0.01, q.y)) * past(0.05, 0.01, q.w);
  // 厚い唇
  float above = overLip(q);
  h += 0.0013 * upperLip(q) + 0.001 * lowerLip(q);
  h -= 0.0024 * ridge(above, 0.002) * mouth(q);
  h -= 0.0009 * ridge(above - lipTop(q.x) - 0.001, 0.002) * (1.0 - past(${num(lip.end)}, 0.006, q.x));
  h -= 0.0007 * ridge(above + 0.0112, 0.002) * mouth(q);
  // 下あごの骨の縁と、のどのひだ
  float bone = q.w - chinAt(q.x);
  float under = smoothstep(0.0, -0.012, above) * smoothstep(0.02, 0.036, q.x) * (1.0 - past(0.205, 0.02, q.x));
  h -= 0.0009 * under * ridge(bone, 0.0024);
  vec2 fold = folds(q);
  h += 0.0011 * foldAt(fold.x) * fold.y;
  h -= 0.0016 * min(1.0, nostrils(q, 0.0024));
  h += 0.0009 * ridge(length(q.xy - vec2(0.05, 0.0225)), 0.0026);
  // 目の後ろの、うなじの真ん中の浅い溝
  h -= 0.0007 * ridge(vLevel, 0.03) * past(0.122, 0.01, q.x) * (1.0 - past(0.21, 0.03, q.x));
  float far = eyeFar(q);
  h -= 0.0007 * ridge(far - 1.22, 0.12);
  // 目は頭の上寄りにあるので、目の下の肌に描いた目が空を映して白けないように、下を向かせる。急に戻すと、境目が光る
  h -= 0.6 * q.z * exp(-0.3 * far * far);
  return h + (1.0 - on) * 0.0004 * (cloud(q.xz * 190.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。ぬめりはあるが、銀色はほとんどない */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.42, mix(0.52, 0.36, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.35, 0.6, vLevel);
  rough = mix(0.68, rough, smoothstep(1.2, 2.0, eyeFar(q)));
  return vec2(mix(rough, 0.6, tailRoot(q)), (1.0 - tailRoot(q)) * flank * mix(0.45, 0.4 + 0.4 * plate.z, on));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float above = overLip(q), side = smoothstep(0.02, 0.05, q.w) * (1.0 - past(0.03, 0.012, q.y));
  float shade = 1.0 - 0.5 * ridge(gillGap(q) - 0.0035, 0.0042) * side;
  shade *= 1.0 - 0.22 * ridge(q.x - cheekEdge(q.y), 0.0036) * (1.0 - past(0.02, 0.01, q.y)) * past(0.05, 0.01, q.w);
  shade *= 1.0 - 0.8 * ridge(above, 0.0022) * mouth(q);
  shade *= 1.0 - 0.34 * ridge(above - lipTop(q.x) - 0.001, 0.0022) * (1.0 - past(${num(lip.end)}, 0.006, q.x));
  shade *= 1.0 - 0.3 * ridge(above + 0.0112, 0.0024) * mouth(q);
  float under = smoothstep(0.0, -0.012, above) * smoothstep(0.02, 0.036, q.x) * (1.0 - past(0.205, 0.02, q.x));
  shade *= 1.0 - 0.3 * under * ridge(q.w - chinAt(q.x), 0.003);
  vec2 fold = folds(q);
  shade *= 1.0 - 0.2 * (1.0 - smoothstep(0.0, 0.45, foldAt(fold.x))) * fold.y;
  shade *= 1.0 - 0.7 * min(1.0, nostrils(q, 0.0018));
  shade *= mix(0.5, 1.0, smoothstep(0.92, 1.25, eyeFar(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  // 目のあたりは上を向いていて横からは縦につぶれるので、低めに、縦長に描く
  float gap = length(vec2(q.x - ${num(eye.s)}, (q.z - 0.004) * 0.86)) / ${num(eye.radius)};
  vec3 eye = mix(vec3(0.01), ${rgb(0xb39c62)}, smoothstep(0.42, 0.5, gap));
  return mix(eye, color, smoothstep(0.56, 0.7, gap));
}

/** 体側の斑。8つが体の中ほどに並ぶ。間隔も大きさも揃えない。中ほど正、縁が 0。at は（s, 側線からの道のり） */
float blots(vec2 at) {
  float found = -1.0;
  for (float i = 0.0; i < 8.0; i++) {
    float r = hash(vec2(i, 5.0)), r2 = hash(vec2(i, 8.0)), r3 = hash(vec2(i, 13.0));
    vec2 d = at - vec2(0.312 + i * 0.0655 + (r - 0.5) * 0.02, 0.008 + (r2 - 0.5) * 0.012);
    d.x += d.y * (r3 - 0.5) * 0.9;
    d = abs(d) / (vec2(0.023, 0.027) * (0.82 + 0.34 * vec2(r3, r)));
    found = max(found, 1.0 - pow(pow(d.x, 2.4) + pow(d.y, 2.4), 0.4167));
  }
  return found;
}
/** 背をまたぐ鞍形の斑。うなじに1つ、背びれの下に3つ、尾の付け根に2つ */
float saddles(vec4 q) {
  float found = -1.0;
  for (float i = 0.0; i < 6.0; i++) {
    float r = hash(vec2(i, 21.0)), r2 = hash(vec2(i, 27.0));
    found = max(found, 1.0 - length(vec2((q.x - 0.262 - i * 0.098 - (r - 0.5) * 0.02) / (0.026 + 0.012 * r2), vLevel / (0.3 + 0.12 * r))));
  }
  return found;
}
/** 頭の赤い筋。目から上唇へ1本、目の後ろからうなじへ途切れて数本。頭の上は平たいので、高さではなく道のりで描く */
float streaks(vec4 q) {
  float wave = (cloud(q.xz * 80.0) - 0.5) * 0.012, up = -q.z + wave;
  float nose = ridge(up - 0.0015, 0.0026) * past(0.018, 0.006, q.x) * (1.0 - past(0.095, 0.004, q.x));
  float brow = ridge(up - 0.0145 - (0.08 - q.x) * 0.1, 0.0018) * past(0.052, 0.005, q.x) * (1.0 - past(0.094, 0.005, q.x));
  float first = ridge(up - 0.004 - (q.x - 0.14) * 0.3, 0.0026) * past(0.137, 0.005, q.x) * (1.0 - past(0.182, 0.008, q.x));
  float second = ridge(up + 0.007, 0.0024) * past(0.14, 0.006, q.x) * (1.0 - past(0.174, 0.008, q.x));
  float third = ridge(up - 0.012 - (q.x - 0.2) * 0.1, 0.003) * past(0.194, 0.006, q.x) * (1.0 - past(0.252, 0.01, q.x));
  return max(max(nose, brow * 0.7), max(first, max(second * 0.8, third)));
}
/** ほおとえらぶたに散る、瑠璃色の点。目の下ほど詰まり、いくつかは横へ伸びてつながる。x は点、y は点を囲む影。many は点の入る升の割合 */
vec2 gems(vec4 q, float many) {
  vec2 p = q.xy * mat2(0.93, 0.37, -0.37, 0.93) * 98.0 + 0.35 + (vec2(cloud(q.xy * 60.0), cloud(q.xy * 60.0 + 9.0)) - 0.5) * 1.1, cell = floor(p);
  vec2 jitter = vec2(hash(cell), hash(cell + 5.0)) - 0.5;
  float r = hash(cell + 23.0);
  vec2 d = (fract(p) - 0.5 - jitter * 0.5) * mat2(0.93, -0.37, 0.37, 0.93) * vec2(mix(0.55, 1.1, r), 1.0);
  float wide = 0.13 + 0.23 * hash(cell + 31.0), gap = length(d);
  float crowd = 1.0 - 0.45 * smoothstep(0.17, 0.24, q.x);
  float area = past(0.106, 0.012, q.x) * (1.0 - past(0.25, 0.008, q.x)) * (1.0 - past(0.012 - 0.35 * max(0.0, 0.135 - q.x), 0.006, q.y)) * past(-0.052, 0.008, q.y) * headBone(q) * smoothstep(1.2, 1.5, eyeFar(q));
  float on = step(1.0 - many * crowd, hash(cell + 11.0)) * area;
  return on * vec2(1.0 - smoothstep(wide * 0.62, wide * 1.05, gap), 1.0 - smoothstep(wide, wide * 1.8, gap));
}
/** 体のうろこ1枚ごとの、空色の点。前のうろこに隠れない、後ろ寄りに置く */
float sparks(vec4 q, vec4 plate) {
  float size = 0.12 + 0.14 * fract(plate.z * 7.3);
  float spot = 1.0 - smoothstep(size * 0.6, size * 1.25, length(vec2((plate.x - 0.7) * 1.48, plate.w * 0.72)));
  float where = smoothstep(0.16, 0.3, vLevel) * (1.0 - smoothstep(0.76, 0.88, vLevel)) * past(0.285, 0.02, q.x) * (1.0 - past(0.77, 0.03, q.x));
  return spot * where * scaled(q) * step(0.16 + 0.5 * smoothstep(0.62, 0.78, q.x), plate.z);
}
/** 尾の付け根の、横倒しの八の字の斑 */
float hooks(vec4 q) {
  float wave = (cloud(q.xy * 120.0) - 0.5) * 0.008;
  vec2 d = vec2(q.x - 0.806 + (abs(q.y + 0.003) - 0.018) * 0.55 + wave, abs(q.y + 0.003) - 0.0225 + wave);
  return 1.0 - smoothstep(0.55, 1.05, length(d / vec2(0.0115, 0.0185)));
}
/** 胸びれの付け根。白い帯に、三日月形の赤い線が2本入り、上の端に暗い斑がある */
vec3 armpit(vec4 q, vec3 color, float strong) {
  float rise = q.y + 0.022, bow = q.x - 0.276 + 5.0 * rise * rise;
  float tall = past(-0.054, 0.006, q.y) * (1.0 - past(0.006, 0.006, q.y));
  color = mix(color, ${rgb(0xded3c4)}, ridge(bow - 0.004, 0.0085) * tall * 0.75);
  color = mix(color, ${rgb(0xb5563a)}, (ridge(bow - 0.0005, 0.0017) + ridge(bow - 0.0085, 0.0018)) * tall * strong);
  float spot = 1.0 - smoothstep(0.0065, 0.0115, length((q.xy - vec2(0.281, 0.015)) * vec2(0.85, 1.0)) + (cloud(q.xy * 140.0) - 0.5) * 0.004);
  return mix(color, ${rgb(0x251a15)}, spot * 0.85);
}

/** ふだんの色。雌と若い魚 */
vec3 plainColor(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * vec2(170.0, 190.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.06;
  float head = headBone(q) * (1.0 - on);
  vec3 color = mix(${rgb(0x665539)}, ${rgb(0x8d7550)}, smoothstep(0.02, 0.22, level));
  color = mix(color, ${rgb(0x9c8160)}, smoothstep(0.24, 0.48, level));
  color = mix(color, ${rgb(0xb9a58a)}, smoothstep(0.6, 0.78, level));
  color = mix(color, ${rgb(0xeae4d8)}, smoothstep(0.78, 0.92, level));
  color = mix(color, mix(${rgb(0x5d4a35)}, ${rgb(0x957c62)}, smoothstep(0.16, 0.66, level + (mottle - 0.5) * 0.6)), head * (1.0 - smoothstep(0.7, 0.86, vLevel)) * 0.85);
  // うろこの縁は、赤みのある網目に見える
  float net = mix(0.86, 1.05, smoothstep(0.26, 0.7, plate.x)) * mix(0.66, 1.0, smoothstep(0.0, 0.2, plate.y)) * (0.94 + 0.12 * plate.z);
  color *= mix(1.0, net, on * (1.0 - 0.6 * smoothstep(0.7, 0.88, level)));
  // 斑。うろこの中心へ寄せて、縁をうろこの形にぎざぎざにする
  vec2 shift = vec2((plate.x - 0.5) * 1.48, plate.w) * scaleSize(q.x) * 0.7 * on;
  float ragged = (cloud(q.xz * vec2(60.0, 70.0)) - 0.5) * 1.3 + (plate.z - 0.5) * 0.7 * on;
  float body = max(on, past(0.215, 0.02, q.x) * past(0.024, 0.012, q.y));
  float mark = max(blots(q.xz - shift), saddles(q) * 1.1) + ragged;
  color = mix(color, mix(${rgb(0x5a4735)}, ${rgb(0x382c24)}, smoothstep(0.1, 0.7, mark)) * mix(0.75, 1.1, smoothstep(0.0, 0.3, plate.y)), smoothstep(-0.05, 0.5, mark) * body * 0.8 * (1.0 - smoothstep(0.74, 0.88, vLevel)));
  // 頭の上の虫食い模様と、あごの両わきの薄いまだら
  float worm = smoothstep(0.1, 0.02, abs(cloud(q.xz * 82.0 + 3.0) - 0.5));
  color = mix(color, ${rgb(0x3d2f22)}, head * max(smoothstep(0.52, 0.68, fine * 0.45 + mottle * 0.55), worm * 0.75) * (1.0 - smoothstep(0.36, 0.56, vLevel)) * 0.62);
  color = mix(color, ${rgb(0x97866c)}, head * smoothstep(0.68, 0.8, vLevel) * past(0.024, 0.014, q.w) * smoothstep(0.45, 0.75, fine) * 0.4);
  color = mix(color, mix(${rgb(0xb0986c)}, ${rgb(0x8c7550)}, smoothstep(0.35, 0.65, mottle)), upperLip(q) * 0.8);
  color = mix(color, ${rgb(0xd3cabb)}, lowerLip(q) * 0.75);
  color = mix(color, ${rgb(0x8a3a24)}, streaks(q) * 0.8);
  color = armpit(q, color, 0.7);
  // 瑠璃色の点は、雌や若い魚では少なく淡い
  vec2 gem = gems(q, 0.72);
  color = mix(color, color * 0.55, gem.y * 0.75);
  color = mix(color, ${rgb(0x4ea6f2)}, gem.x * 0.95);
  color = mix(color, ${rgb(0x8fb9c4)}, sparks(q, plate) * 0.5);
  // 尾の付け根の淡い所に、横倒しの八の字の濃い斑
  color = mix(color, ${rgb(0xdca765)}, past(0.772, 0.018, q.x) * 0.7);
  color = mix(color, ${rgb(TAIL_ROOT)}, tailRoot(q) * 0.7);
  color = mix(color, ${rgb(0x2c1f16)}, hooks(q) * 0.92);
  return underEye(q, color * shadeAt(q));
}

/** 育った雄の色。赤みのある暗い褐色に、瑠璃色の点が冴え、口先は黄緑を帯びる */
vec3 dressColor(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.06;
  float head = headBone(q) * (1.0 - on);
  vec3 color = mix(${rgb(0x4a3120)}, ${rgb(0x7d5030)}, smoothstep(0.02, 0.26, level));
  color = mix(color, ${rgb(0x8e5c3c)}, smoothstep(0.3, 0.54, level));
  color = mix(color, ${rgb(0x9b7a64)}, smoothstep(0.6, 0.8, level));
  color = mix(color, ${rgb(0xc0b3a8)}, smoothstep(0.84, 0.96, level));
  float net = mix(0.8, 1.08, smoothstep(0.26, 0.7, plate.x)) * mix(0.55, 1.0, smoothstep(0.0, 0.2, plate.y)) * (0.92 + 0.16 * plate.z);
  color *= mix(1.0, net, on);
  // うろこの縁の赤み。斑は地の色に沈み、鞍形の斑だけが薄く残る
  color = mix(color, ${rgb(0x9c4e30)}, on * smoothstep(0.3, 0.05, plate.y) * smoothstep(0.1, 0.4, vLevel) * 0.42);
  float mark = max(blots(q.xz) * 0.9, saddles(q)) + (cloud(q.xz * vec2(70.0, 80.0)) - 0.5) * 1.1;
  color = mix(color, ${rgb(0x3a2a20)}, on * smoothstep(0.05, 0.6, mark) * (1.0 - smoothstep(0.6, 0.8, vLevel)) * 0.5);
  vec3 face = mix(${rgb(0x5a4028)}, ${rgb(0x946f5a)}, smoothstep(0.2, 0.62, level + (mottle - 0.5) * 0.3));
  face = mix(face, ${rgb(0xa79c98)}, smoothstep(0.74, 0.94, vLevel));
  // えらの膜の下側は、橙を帯びる
  face = mix(face, ${rgb(0xc98444)}, smoothstep(0.8, 0.95, vLevel) * past(0.17, 0.03, q.x) * 0.45);
  // 口先と上唇は黄緑、下唇は淡い空色
  float muzzle = (1.0 - smoothstep(0.03, 0.082, q.x + (mottle - 0.5) * 0.02)) * past(0.0, 0.003, overLip(q));
  face = mix(face, ${rgb(0x9c9a4c)}, muzzle * 0.85);
  color = mix(color, face, head);
  color = mix(color, ${rgb(0xaaa75a)}, upperLip(q) * 0.7);
  color = mix(color, ${rgb(0xa9c6d2)}, lowerLip(q) * 0.85);
  color = mix(color, ${rgb(0xa8351c)}, streaks(q) * 0.88);
  color = armpit(q, color, 0.95);
  vec2 gem = gems(q, 0.92);
  color = mix(color, color * 0.5, gem.y * 0.8);
  color = mix(color, mix(${rgb(0x2585f5)}, ${rgb(0x62b6ff)}, smoothstep(0.3, 1.0, gem.x)), gem.x);
  color = mix(color, ${rgb(0x66bdec)}, sparks(q, plate) * 0.92);
  // 尾の付け根の上側は、黄色く抜ける
  float glow = ridge(length((q.xy - vec2(0.803, 0.018)) * vec2(1.0, 0.7)), 0.0145);
  color = mix(color, ${rgb(0x5a3024)}, tailRoot(q) * 0.92);
  color = mix(color, ${rgb(0xd0aa58)}, glow * 0.85);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  // 瞳を金色の細い輪が囲み、その外は褐色のまだら。雄では青緑を帯びる
  vec3 iris = mix(${rgb(0x54452f)}, ${rgb(0x93825a)}, 0.5 + 0.5 * sin(angle * 9.0 + sin(angle * 4.0) * 2.0));
  iris = mix(iris, ${rgb(0x3f6a70)}, dress * 0.45);
  iris = mix(iris, ${rgb(0x3a2a20)}, smoothstep(0.1, 0.9, sin(angle)) * 0.75);
  vec3 color = mix(${rgb(0xe8cf86)}, iris, smoothstep(0.62, 0.72, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.52, r));
  return mix(color, ${rgb(0x43301f)}, smoothstep(0.95, 1.25, r));
}`;

const FINS = /* glsl */ `
float row(float x, float w) { return exp(-x * x / (w * w)); }
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isSpiny = 1.0 - step(0.5, kind), isSoft = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isDisc = 1.0 - step(0.5, abs(kind - 4.0)), isAnal = step(4.5, kind);
  float isBack = max(isSpiny, isSoft);
  // 装っていない個体では、第1背びれの伸びた先を消して、半円に近い低いひれにする
  float cut = mix(1.0 - 0.42 * row(u - 0.23, 0.24), 1.0, dress);
  float tip = mix(v, v / cut, isSpiny);
  // 膜の真ん中が 1、条の上が 0
  float web = smoothstep(0.16, 0.34, abs(fract(fin.x + 0.5) - 0.5));
  web = mix(web, 0.6, smoothstep(0.35, 0.9, fwidth(fin.x)));

  // ふだんは、淡く透ける膜。背びれだけに、暗い点の列がある
  vec3 plain = mix(mix(${rgb(0xd3c5a6)}, ${rgb(0xc8b088)}, isTail), mix(${rgb(0x9a7a5c)}, ${rgb(0xa8926e)}, max(isPectoral, isAnal)), ray);
  float speck = finHash(vec2(floor(fin.x + 0.5), kind + 2.0));
  float dots = isBack * (0.9 * row(tip - 0.14, 0.08) + 0.75 * row(tip - 0.38 - 0.1 * speck, 0.05) + 0.6 * row(tip - 0.64 - 0.1 * speck, 0.05)) * smoothstep(0.38, 0.12, abs(fract(fin.x + 0.5) - 0.5));
  plain = mix(plain, ${rgb(0x57382a)}, min(1.0, dots) * 0.85);
  plain = mix(plain, ${rgb(0xe9e3cc)}, (isBack + isTail) * smoothstep(0.84, 0.95, tip) * 0.75);
  float thin = 0.44 * isBack + 0.46 * isTail + 0.34 * isPectoral + 0.38 * isAnal;
  thin = max(max(thin, ray * 0.72), min(1.0, dots) * 0.8);

  // 雄の背びれは、淡い条の間に赤褐色の帯が走り、先へ向かって青緑に光る
  vec3 band = mix(mix(${rgb(0xc9b98a)}, ${rgb(0x8fd0c0)}, smoothstep(0.35, 0.8, tip)), ${rgb(0x7c2c1a)}, web * mix(1.0, 0.55, smoothstep(0.55, 0.9, tip)));
  // 尾びれは暗い赤褐色で、付け根の上寄りが黄色く抜ける
  vec3 fan = mix(${rgb(0x4e261c)}, ${rgb(0x8a5a40)}, ray * 0.8);
  fan = mix(fan, ${rgb(0xcfae62)}, row(u - 0.26, 0.17) * (1.0 - smoothstep(0.12, 0.42, v)) * 0.8);
  vec3 low = mix(${rgb(0xb59a80)}, ${rgb(0x7a3a28)}, web * smoothstep(0.1, 0.5, v));
  vec3 arm = mix(${rgb(0x8b8078)}, ${rgb(0xbab6a4)}, ray);
  vec3 male = band * isBack + fan * isTail + low * isAnal + arm * isPectoral;
  // 縁は青白い
  float edge = smoothstep(0.8, 0.88, tip) * (1.0 - isPectoral);
  male = mix(male, ${rgb(0xb4e2ec)}, edge * 0.95);
  float full = max(max(0.8 * isBack + 0.88 * isTail + 0.5 * isPectoral + 0.78 * isAnal, ray * 0.85), edge * 0.85);

  vec4 found = vec4(mix(plain, male, dress), mix(thin, full, dress));
  // 吸盤は、縁の厚い白っぽい皿
  vec3 cup = mix(${rgb(0x939a9f)}, ${rgb(0xb0b6b8)}, max(ray * 0.7, smoothstep(0.8, 0.9, v)));
  found = mix(found, vec4(mix(cup, cup * ${rgb(0xbdb5b2)}, dress), max(0.5, smoothstep(0.78, 0.9, v) * 0.66)), isDisc);
  found.a *= 1.0 - isSpiny * (1.0 - smoothstep(0.97, 1.0, dress)) * smoothstep(0.96, 1.0, tip);
  return found;
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.9, 0.98, 1.12), vec3(1.06, 1.02, 0.94), glance); }`;

const { smoothstep } = MathUtils;

export const RURIYOSHINOBORI: FishPlan = {
  key: 'ruriyoshinobori',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.88, low: 0.88, eye: 1.28, grown: [0.3, 0.8], deepen: 0, anal: [0.86, 0.7], supple: [0.7, 0.35], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.1, gleam: 0.08 },
  scales: { size: 0.0205, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.5;
    return { dress: male ? smoothstep(size, 5.2, 7.6) : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) };
  },
};
