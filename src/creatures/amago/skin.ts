import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { LIP_BOW, LIP_END, SHAPE, TAIL_ROOT } from './form';

/** アマゴの色と模様。小判形の斑（パーマーク）と朱点が体側に並ぶ。秋の雄は、赤くさびた婚姻色を装う */

/** パーマークの数 */
export const PARR = 9;

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.168, 0.012, q.x) * past(0.052, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを回って、口角の後ろへ下りる */
float cheekEdge(float y) { float d = y + 0.004; return 0.163 - (d > 0.0 ? 5.0 : 8.0) * d * d; }
float cheekSeen(float y) { return (1.0 - past(0.04, 0.01, y)) * past(-0.054, 0.008, y); }
/** えらぶたの骨の継ぎ目 */
float coverSeam(vec4 q) { return q.x < cheekEdge(q.y) ? 1.0 : q.y + 0.03 + 0.45 * (q.x - 0.17); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.815, 0.854, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))); }
/** 口の線からの隔たり。弓なりの分を合わせる */
float lipGap(vec4 q) { float t = clamp(q.x / ${num(LIP_END)}, 0.0, 1.0); return overLip(q) - ${num(LIP_BOW)} * t * (1.0 - t); }
/** 上あごの骨。口の線のすぐ上に沿い、後ろの端は丸い */
float maxilla(vec4 q) {
  float t = q.x / ${num(LIP_END + 0.006)};
  float wide = 0.0098 * smoothstep(0.06, 0.4, t) * sqrt(max(0.0, 1.0 - pow(t, 7.0)));
  float gap = lipGap(q);
  return past(0.0006, 0.0008, gap) * (1.0 - past(wide, 0.0011, gap)) * step(t, 1.0);
}
/** 上あごの骨の、上の縁の溝 */
float maxillaRim(vec4 q) {
  float t = q.x / ${num(LIP_END + 0.006)};
  float wide = 0.0098 * smoothstep(0.06, 0.4, t) * sqrt(max(0.0, 1.0 - pow(t, 7.0)));
  return ridge(lipGap(q) - wide - 0.0006, 0.0016) * past(0.018, 0.008, q.x) * step(t, 1.02);
}
/** 下唇の縁。あごの先では消える */
float lowerLip(vec4 q) { float gap = -lipGap(q); return past(0.0006, 0.0008, gap) * (1.0 - past(0.0085, 0.002, gap) * smoothstep(0.008, 0.018, q.w)) * (1.0 - past(0.098, 0.006, q.x)); }
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0445, 0.0225)), size) + ridge(length(q.xy - vec2(0.0525, 0.0255)), size * 0.9); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.006 - 0.15 * (q.x - 0.016), 0.0022) * past(0.028, 0.008, q.x) * (1.0 - past(0.108, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(max(ridge(gill + 0.0125, 0.0018), 0.85 * ridge(gill + 0.0225, 0.0018)), 0.7 * ridge(gill + 0.032, 0.0018)) * past(0.122, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** パーマーク。側線をまたいで並ぶ小判形の斑。大きさと間隔は揃わない */
float parr(vec4 q) {
  float ragged = (cloud(q.xz * 210.0) - 0.5) * 0.34 + (cloud(q.xz * 60.0 + 3.0) - 0.5) * 0.22;
  float found = 0.0;
  for (float i = 0.0; i < ${num(PARR)}; i++) {
    float r = hash(vec2(i, 4.0)), r2 = hash(vec2(i, 9.0));
    float t = i / ${num(PARR - 1)};
    float at = mix(0.274, 0.802, t) + (r - 0.5) * 0.02;
    float tall = mix(0.041, 0.0215, smoothstep(0.45, 1.0, t)) * mix(0.88, 1.1, r2) * mix(0.84, 1.0, smoothstep(0.0, 0.2, t));
    float wide = mix(0.0178, 0.0135, smoothstep(0.5, 1.0, t)) * mix(0.82, 1.12, r);
    vec2 d = (vec2(q.x, q.z) - vec2(at, mix(-0.007, -0.001, t) + (r2 - 0.5) * 0.009)) / vec2(wide, tall);
    found = max(found, 1.0 - smoothstep(0.74, 1.16, length(pow(abs(d), vec2(1.12))) + ragged * 0.75));
  }
  return found * scaled(q);
}
/** パーマークの間の肩にかすむ、小さめの斑 */
float shoulders(vec4 q) {
  float ragged = (cloud(q.xz * 170.0) - 0.5) * 0.5, found = 0.0;
  for (float i = 0.0; i < 7.0; i++) {
    float r = hash(vec2(i, 14.0)), r2 = hash(vec2(i, 19.0));
    vec2 d = (vec2(q.x, q.z) - vec2(0.306 + i * 0.066 + (r - 0.5) * 0.016, mix(-0.064, -0.034, i / 6.0))) / (vec2(0.012, 0.016) * mix(0.75, 1.15, r2));
    found = max(found, 1.0 - smoothstep(0.6, 1.25, length(d) + ragged));
  }
  return found * scaled(q);
}
/** 升目に散る丸い点。傾けた升目の中で、位置と大きさを崩す。戻り値は（点の濃さ, 点ごとの乱数, 点の中心の前後と、側線からの道のり） */
vec4 speckle(vec4 q, float cell, float seed, vec2 sizes) {
  const mat2 TILT = mat2(0.84, 0.54, -0.54, 0.84);
  vec2 p = TILT * q.xz / cell;
  vec2 id = floor(p);
  vec2 centre = id + 0.5 + (vec2(hash(id + seed), hash(id + seed + 7.0)) - 0.5) * 0.34;
  float r = mix(sizes.x, sizes.y, hash(id + seed + 13.0)) / cell;
  float rough = (noise(q.xz * 420.0) - 0.5) * 0.12;
  return vec4(1.0 - smoothstep(r * 0.74, r * 1.16, length(p - centre) + rough * r * 2.0), hash(id + seed + 21.0), (centre * TILT) * cell);
}
/** 背に散る黒い点。側線に近づくほど減る。点の途中で切れないように、点の中心の位置で決める */
float freckles(vec4 q) {
  vec4 dot_ = speckle(q, 0.0198, 2.0, vec2(0.0034, 0.0056));
  float back = mix(0.108, 0.046, smoothstep(0.45, 0.8, dot_.z));
  float share = 0.9 * smoothstep(0.36, 0.66, -dot_.w / back);
  return dot_.x * step(dot_.y, share) * step(0.176, dot_.z) * step(dot_.z, 0.815) * past(0.002, 0.003, gillGap(q));
}
/** 腹の上に並ぶ、灰色の丸い点 */
float pebbles(vec4 q, float share) {
  vec4 dot_ = speckle(q, 0.0265, 31.0, vec2(0.0034, 0.0066));
  float belly = mix(0.052, 0.03, smoothstep(0.5, 0.75, dot_.z));
  return dot_.x * step(dot_.y, share) * step(belly * 0.86, dot_.w) * step(dot_.w, belly * 1.65) * step(0.255, dot_.z) * step(dot_.z, 0.76);
}
/** 朱点。側線に沿って並ぶ列と、その上下にまばらに散る列。x は点、y は周りのにじみ */
vec2 vermilion(vec4 q, float grow) {
  vec2 found = vec2(0.0);
  float ragged = (cloud(q.xz * 330.0) - 0.5) * 0.0026;
  for (float i = 0.0; i < 34.0; i++) {
    float r = hash(vec2(i, 41.0)), r2 = hash(vec2(i, 47.0)), r3 = hash(vec2(i, 53.0));
    vec2 at;
    float size;
    if (i < 17.0) {
      at = vec2(0.25 + i * 0.0325 + (r - 0.5) * 0.017, (r2 - 0.5) * 0.013 - 0.001);
      size = mix(0.0036, 0.0062, r3);
    } else if (i < 28.0) {
      float k = i - 17.0;
      at = vec2(0.272 + k * 0.0465 + (r - 0.5) * 0.026, mix(-0.036, -0.021, k / 10.0) + (r2 - 0.5) * 0.016);
      size = mix(0.0029, 0.0047, r3);
    } else {
      float k = i - 28.0;
      at = vec2(0.33 + k * 0.074 + (r - 0.5) * 0.04, 0.029 + (r2 - 0.5) * 0.012);
      size = mix(0.0028, 0.0042, r3);
    }
    float d = length((vec2(q.x, q.z) - at) * vec2(1.0, 0.88)) + ragged;
    size *= grow;
    found = max(found, vec2(1.0 - smoothstep(size * 0.7, size * 1.12, d), 1.0 - smoothstep(size * 0.9, size * 2.1, d)));
  }
  return found * (1.0 - tailRoot(q)) * past(0.002, 0.003, gillGap(q));
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float h = (1.0 - tailRoot(q)) * on * 0.00016 * plate.x * smoothstep(0.0, 0.25, plate.y);
  h += on * 0.00026 * ridge(q.z, 0.0014) * (0.6 + 0.4 * sin(cell.x * 6.2832));
  h -= 0.001 * ridge(gillGap(q) - 0.003, 0.0034) * (1.0 - past(0.055, 0.01, q.y));
  h -= 0.0006 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q.y) * headBone(q);
  h -= 0.0003 * ridge(coverSeam(q), 0.0024) * headBone(q);
  h -= 0.0022 * ridge(lipGap(q), 0.0018) * mouth(q);
  h += 0.0007 * maxilla(q) + 0.0005 * lowerLip(q);
  h -= 0.0008 * maxillaRim(q);
  h -= 0.0009 * nostril(q, 0.0028);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  h -= 0.0008 * throat(q);
  return h + (1.0 - on) * 0.0002 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.4, 0.29, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.2, 0.46, vLevel) * (1.0 - 0.5 * smoothstep(0.7, 0.95, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.1, 0.02, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - 0.8 * tailRoot(q)) * flank * (on * (0.7 + 0.2 * plate.z) * (1.0 - 0.75 * parr(q)) * (1.0 - 0.9 * vermilion(q, 1.0).x) + cover * 0.95));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.52 * ridge(gillGap(q) - 0.004, 0.0046) * (1.0 - past(0.055, 0.012, q.y));
  shade *= 1.0 - 0.28 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q.y) * headBone(q);
  shade *= 1.0 - 0.14 * ridge(coverSeam(q), 0.0022) * headBone(q);
  shade *= 1.0 - 0.42 * maxillaRim(q);
  shade *= 1.0 - 0.85 * min(1.0, nostril(q, 0.0026));
  shade *= 1.0 - 0.26 * throat(q);
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xd6cc9a)}, smoothstep(0.52, 0.64, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** 細かいうろこの濃淡。背では、1枚ずつの照りが金色の細かい点に見える */
float stipple(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = mix(1.0 - 0.2 * deep, 1.0 + 0.13 * deep, smoothstep(0.08, 0.5, plate.y)) * (1.0 + (plate.z - 0.5) * 0.16 * deep);
  return mix(1.0, tone, scaled(q));
}
/** 腹の側に透ける、筋肉の節。斜めの細い筋 */
float ribs(vec4 q) {
  float line = sin((q.x - 0.55 * q.y) * 480.0 + cloud(q.xy * 24.0) * 4.0);
  return smoothstep(0.5, 1.0, line) * past(0.26, 0.03, q.x) * (1.0 - past(0.7, 0.05, q.x)) * smoothstep(0.56, 0.66, vLevel) * (1.0 - smoothstep(0.82, 0.92, vLevel));
}
/** 口元。上あごの骨と下唇は明るく、合わせ目は暗い */
vec3 mouthed(vec4 q, vec3 color, vec3 upper, vec3 lower) {
  color = mix(color, upper, maxilla(q) * 0.75);
  color = mix(color, lower, lowerLip(q) * 0.7);
  return mix(color, ${rgb(0x3a2420)}, ridge(lipGap(q), 0.0017) * mouth(q) * 0.88);
}
/** ふだんの色。背はオリーブ褐色、体側は淡い金を帯びた銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.07 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x45432a)}, ${rgb(0x6f683f)}, smoothstep(0.0, 0.18, level));
  color = mix(color, ${rgb(0xa89b6c)}, smoothstep(0.15, 0.32, level));
  color = mix(color, ${rgb(0xe8d8b4)}, smoothstep(0.28, 0.46, level));
  color = mix(color, ${rgb(0xf8f0de)}, smoothstep(0.48, 0.62, level));
  color = mix(color, ${rgb(0xfcfaf4)}, smoothstep(0.62, 0.82, level));
  // 側線に沿って、うすい桃色が差す
  color = mix(color, ${rgb(0xf0ae96)}, ridge(q.z + 0.002, 0.019) * past(0.24, 0.03, q.x) * 0.5);
  color = mix(color, ${rgb(0xffffff)}, ribs(q) * 0.22);
  color *= stipple(q, 1.0 - smoothstep(0.26, 0.6, level) * 0.75);
  color = mix(color, ${rgb(0x4d5548)}, shoulders(q) * 0.42);
  // パーマークは青みのある灰色。うろこの照りが細かく残る
  float mark = parr(q);
  color = mix(color, mix(${rgb(0x445660)}, ${rgb(0x74868e)}, smoothstep(0.25, 0.8, mottle)) * mix(0.94, 1.12, stipple(q, 1.0) - 0.4), mark * 0.82);
  color = mix(color, ${rgb(0xb98a76)}, ridge(q.z, 0.0014) * scaled(q) * 0.3);
  color = mix(color, ${rgb(0x55605f)}, pebbles(q, 0.36) * 0.75);
  color = mix(color, ${rgb(0x1f1e16)}, freckles(q) * 0.88);
  vec2 red = vermilion(q, 1.0);
  color = mix(color, ${rgb(0xf0c49a)}, red.y * 0.4);
  color = mix(color, ${rgb(0xff6424)}, red.x * 0.97);
  float head = headBone(q) * (1.0 - scaled(q));
  // 頭の上は濃いオリーブ、頬とえらぶたは金を帯びた銀
  color = mix(color, ${rgb(0x4c4a2e)}, head * (1.0 - smoothstep(0.22, 0.42, level)) * 0.85);
  // えらぶたには、銀色の地に薄紫と金のまだらが浮く
  color = mix(color, ${rgb(0xefe7cf)}, head * smoothstep(0.36, 0.54, level) * (1.0 - smoothstep(0.76, 0.9, vLevel)) * past(0.05, 0.03, q.x) * 0.8);
  float blotch = cloud(q.xy * vec2(48.0, 40.0) + 5.0);
  color = mix(color, ${rgb(0xcbb2b6)}, head * past(0.11, 0.02, q.x) * smoothstep(0.35, 0.75, blotch) * smoothstep(0.34, 0.5, level) * (1.0 - smoothstep(0.7, 0.84, level)) * 0.5);
  color = mix(color, ${rgb(0x8d8660)}, head * past(0.06, 0.03, q.x) * smoothstep(0.45, 0.85, cloud(q.xy * vec2(90.0, 75.0))) * smoothstep(0.24, 0.4, level) * (1.0 - smoothstep(0.62, 0.8, level)) * 0.3);
  color = mix(color, ${rgb(0xe9d79a)}, head * ridge(length((q.xy - vec2(0.196, 0.012)) * vec2(1.0, 0.8)), 0.022) * smoothstep(0.35, 0.65, mottle) * 0.6);
  color = mix(color, ${rgb(0xfaf6ea)}, head * smoothstep(0.66, 0.84, level) * 0.85);
  // えらぶたの上と、目の後ろの煤けた斑
  color = mix(color, ${rgb(0x4a5150)}, head * (1.0 - smoothstep(0.6, 1.3, length((q.xy - vec2(0.186, 0.019)) / vec2(0.0125, 0.0135)) + (mottle - 0.5) * 0.7)) * 0.62);
  color = mix(color, ${rgb(0xf06a34)}, head * ridge(length(q.xy - vec2(0.139, 0.0225)), 0.0062) * 0.62);
  color = mix(color, ${rgb(0x6d6446)}, (1.0 - smoothstep(0.006, 0.04, q.x)) * (1.0 - smoothstep(0.44, 0.6, vLevel)) * 0.6);
  color = mouthed(q, color, ${rgb(0xdccfae)}, ${rgb(0xf3ecdc)});
  color = mix(color, rootColor(q), tailRoot(q) * 0.55);
  return underEye(q, color * shadeAt(q));
}
/** 秋の雄の婚姻色。体側は赤くさび、朱点が広がってつながり、顔とあごは黒ずむ。パーマークは紫がかって残る */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.06;
  vec3 color = mix(${rgb(0x2c2618)}, ${rgb(0x5c4a30)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xa86048)}, smoothstep(0.14, 0.32, level));
  color = mix(color, ${rgb(0xc87a5e)}, smoothstep(0.34, 0.5, level));
  color = mix(color, ${rgb(0xcfc092)}, smoothstep(0.56, 0.7, level));
  color = mix(color, ${rgb(0xd9d4bf)}, smoothstep(0.78, 0.94, level));
  color *= stipple(q, 1.0 - smoothstep(0.3, 0.7, level) * 0.6);
  // 赤い雲形の斑が、体側の上半分に不揃いに広がる
  float cloudy = smoothstep(0.52, 0.66, cloud(vec2(q.x * 34.0 + 9.0, q.z * 30.0))) * smoothstep(0.12, 0.26, level) * (1.0 - smoothstep(0.5, 0.62, level)) * scaled(q);
  color = mix(color, ${rgb(0xd8452a)}, cloudy * 0.62);
  color = mix(color, ${rgb(0x6b5360)}, parr(q) * 0.66);
  color = mix(color, ${rgb(0x6c675a)}, pebbles(q, 0.72) * 0.75);
  color = mix(color, ${rgb(0x1c1710)}, freckles(q) * 0.6);
  color = mix(color, ${rgb(0xfa4a1e)}, vermilion(q, 1.35).x * 0.95);
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x2a2518)}, ${rgb(0x5c5438)}, smoothstep(0.1, 0.4, level));
  face = mix(face, ${rgb(0xb8a876)}, smoothstep(0.38, 0.54, level) * past(0.1, 0.025, q.x) * (0.5 + 0.6 * mottle));
  face = mix(face, ${rgb(0x54402e)}, past(0.018, 0.014, q.x - cheekEdge(q.y)) * (1.0 - smoothstep(0.6, 0.8, level)) * 0.7);
  face = mix(face, ${rgb(0x8d8872)}, smoothstep(0.76, 0.92, level) * past(0.07, 0.03, q.x));
  face = mix(face, ${rgb(0xc4482a)}, ridge(length((q.xy - vec2(0.139, 0.024)) * vec2(0.7, 1.0)), 0.009) * smoothstep(0.3, 0.6, mottle) * 0.8);
  color = mix(color, face, head);
  color = mouthed(q, color, ${rgb(0x3b3426)}, ${rgb(0x2e281e)});
  color = mix(color, rootColor(q) * vec3(0.92, 0.55, 0.42), tailRoot(q) * 0.65);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へ尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.84 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xa5935a)}, ${rgb(0xd6c88e)}, 0.5 + 0.5 * sin(angle * 17.0 + sin(angle * 5.0) * 2.0));
  // 前と後ろに、煤けた影が差す
  iris = mix(iris, ${rgb(0x37321f)}, smoothstep(0.5, 1.0, abs(cos(angle))) * smoothstep(0.7, 0.86, r) * 0.85);
  // 瞳を、淡い金色の輪が囲む
  vec3 color = mix(mix(${rgb(0xf4e6ac)}, ${rgb(0x9a6c34)}, dress * 0.9), mix(iris, ${rgb(0x4a3c22)}, dress * 0.5), smoothstep(0.7, 0.8, r));
  color = mix(vec3(0.003), color, smoothstep(0.56, 0.6, r));
  return mix(color, ${rgb(0x3c3826)}, smoothstep(0.96, 1.16, r));
}`;

const FINS = /* glsl */ `
float strip(float x, float w) { return exp(-x * x / (w * w)); }
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  if (kind > 5.5) {
    // あぶらびれ。中ほどは乳白色に透け、縁が黒ずむ。婚姻色では朱に縁取られる
    vec3 flesh = mix(${rgb(0x8f885e)}, ${rgb(0xd6cfae)}, smoothstep(0.12, 0.55, v));
    vec3 rim = mix(${rgb(0x4a4836)}, ${rgb(0xc4431f)}, dress);
    return vec4(mix(flesh, rim, smoothstep(0.74, 0.94, max(v, u * 0.92)) * 0.8), 0.94);
  }
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = 1.0 - step(0.5, abs(kind - 5.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isLow = 1.0 - max(max(isTail, isDorsal), isPectoral);
  vec3 orange = ${rgb(0xf0782a)};
  vec3 web = ${rgb(0xb5ab84)} * isDorsal + ${rgb(0xb0a67c)} * isTail + ${rgb(0xe8c95c)} * isPectoral + ${rgb(0xe6d3a4)} * isLow;
  vec3 bone = ${rgb(0x6d6648)} * isDorsal + ${rgb(0x746a46)} * isTail + ${rgb(0xb8933a)} * isPectoral + ${rgb(0xc29a58)} * isLow;
  float film = 0.42 + 0.2 * isTail + 0.1 * isPectoral;
  // 背びれは、先の手前に橙の帯。先は白く抜ける
  float band = isDorsal * smoothstep(0.4, 0.62, v) * (1.0 - smoothstep(0.76, 0.92, v)) * (1.0 - smoothstep(0.45, 0.85, u));
  // 尾びれは、上と下の縁が橙。後ろの縁は煤ける
  float rim = isTail * smoothstep(0.62, 0.93, abs(u - 0.5) * 2.0) * smoothstep(0.1, 0.4, v);
  // 腹びれと尻びれは、前の縁のすぐ後ろが橙で、前の角は白い
  float lead = isLow * smoothstep(0.03, 0.12, u) * (1.0 - smoothstep(0.24, 0.56, u)) * smoothstep(0.05, 0.3, v);
  float warm = max(max(band * 0.8, rim * 0.9), lead * 0.85);
  web = mix(web, orange, warm);
  bone = mix(bone, orange * 0.82, warm);
  float white = max(isLow * smoothstep(0.78, 0.92, v) * (1.0 - smoothstep(0.25, 0.5, u)), isDorsal * smoothstep(0.86, 0.96, v) * (1.0 - smoothstep(0.3, 0.6, u)));
  white = max(white, isLow * (1.0 - smoothstep(0.02, 0.07, u)));
  web = mix(web, ${rgb(0xf8f3e6)}, white * 0.9);
  bone = mix(bone, ${rgb(0xf0ead8)}, white * 0.8);
  web = mix(web, ${rgb(0x4b4633)}, isTail * smoothstep(0.82, 0.97, v) * (1.0 - rim) * 0.6);
  // 背びれの付け根寄りに、条の間の膜へ黒い点が散る
  float gapAt = floor(fin.x), lot = fract(sin(gapAt * 12.9898) * 43758.5453);
  float dots = isDorsal * strip(fract(fin.x) - 0.5, 0.26) * max(step(lot, 0.72) * strip(v - 0.13 - 0.16 * lot, 0.032), step(0.4, lot) * strip(v - 0.3 - 0.14 * lot, 0.028)) * (1.0 - smoothstep(0.7, 0.9, u));
  dots = smoothstep(0.3, 0.7, dots) * 0.6;
  // 婚姻色では、ひれが黒ずみ、縁と付け根に赤が差す
  vec3 dusk = mix(${rgb(0x352c20)}, ${rgb(0xb8391a)}, max(rim, max(lead, band * 0.6)));
  dusk = mix(dusk, ${rgb(0xe8d6c0)}, white * isLow * 0.6);
  web = mix(web, dusk, dress * 0.92);
  bone = mix(bone, dusk * 0.72, dress * 0.92);
  film = mix(max(film, max(warm * 0.76, white * 0.7)), 0.8, dress);
  film = max(film, isTail * (0.92 - 0.35 * smoothstep(0.12, 0.5, v)));
  vec3 color = mix(mix(web, bone, ray), ${rgb(0x25221a)}, dots * 0.85);
  return vec4(color, max(max(film, ray * 0.78), dots * 0.85));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.06, 1.03, 0.96) + 0.16 * cos(6.2832 * (glance * 1.0 + vec3(0.02, 0.24, 0.5))); }`;

const { smoothstep } = MathUtils;

export const AMAGO: FishPlan = {
  key: 'amago',
  shape: SHAPE,
  // 渓流に1匹ずつ縄張りをもち、数が少ない
  details: LONE,
  // 尻びれの長さは雌雄でほぼ同じなので、縮めない
  build: { slim: 0.92, low: 0.92, eye: 1.36, grown: [0.6, 1.9], deepen: 0.06, anal: [1, 1], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.28, gleam: 0.17 },
  scales: { size: 0.0078, shrink: 0.0018 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.4;
    return { dress: male ? smoothstep(size, 17, 22) : 0, tone: 0.93 + 0.14 * ((quirk * 7.31) % 1) };
  },
};
