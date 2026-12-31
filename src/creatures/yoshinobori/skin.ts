import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** ヨシノボリの色と模様。ふだんは砂に紛れる黄褐色に暗い斑が並び、育った雄は黒ずんで、尾の付け根が橙色に染まる */

const { eye, lip } = SHAPE;

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.004, gillGap(q)); }
/** 体のうろこ。うなじにもあるが、ほおと胸にはない */
float scaled(vec4 q) {
  float nape = past(0.2, 0.016, q.x) * past(0.036, 0.01, q.y);
  float breast = (1.0 - smoothstep(0.3, 0.4, q.x)) * (1.0 - smoothstep(0.03, 0.05, q.w));
  return max(past(0.012, 0.006, gillGap(q)), nape) * (1.0 - breast);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.8, 0.824, q.x + 3.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
/** 目の縁からの隔たり。側線の線を目の中心に通してあるので、肌をたどった道のりで測れる。1 が目の縁 */
float eyeFar(vec4 q) { return length(vec2(q.x - ${num(eye.s)}, q.z)) / ${num(eye.radius)}; }
/** ほおとえらぶたの境 */
float cheekEdge(float y) { float d = y + 0.012; return 0.182 - (d > 0.0 ? 6.0 : 11.0) * d * d; }
/** 下あごの骨の縁。腹の真ん中からの道のりで、先では左右が合わさる */
float chinAt(float s) { return 0.05 * sqrt(clamp((s - 0.018) / 0.1, 0.0, 1.0)); }
/** 厚い上唇の、上の縁と後ろの端 */
float lipTop(float s) { return mix(0.0085, 0.0135, smoothstep(0.0, 0.05, s)); }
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
  float across = (q.w - 0.012 - 0.2 * max(0.0, 0.2 - q.x)) / 0.0125;
  return vec2(across + (noise(vec2(q.x * 21.0, 3.0)) - 0.5) * 0.3, past(0.125, 0.02, q.x) * (1.0 - past(0.232, 0.012, q.x)) * past(0.0, 0.15, across) * (1.0 - past(2.1, 0.2, across)));
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.4, t) * (1.0 - smoothstep(0.5, 1.0, t)); }
/** 鼻の穴。前は短い管、後ろは目の手前のくぼみ */
float nostrils(vec4 q, float wide) { return ridge(length(q.xy - vec2(0.047, 0.0225)), wide) + ridge(length(q.xy - vec2(0.068, 0.035)), wide * 0.85); }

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
  float under = smoothstep(0.0, -0.012, above) * smoothstep(0.02, 0.036, q.x) * (1.0 - past(0.2, 0.02, q.x));
  h -= 0.0009 * under * ridge(bone, 0.0024);
  vec2 fold = folds(q);
  h += 0.0011 * foldAt(fold.x) * fold.y;
  h -= 0.0016 * min(1.0, nostrils(q, 0.0024));
  h += 0.0009 * ridge(length(q.xy - vec2(0.044, 0.0235)), 0.0026);
  // 目の後ろの、うなじの真ん中の浅い溝
  h -= 0.0007 * ridge(vLevel, 0.03) * past(0.11, 0.01, q.x) * (1.0 - past(0.2, 0.03, q.x));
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
  float under = smoothstep(0.0, -0.012, above) * smoothstep(0.02, 0.036, q.x) * (1.0 - past(0.2, 0.02, q.x));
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

/** 体側の斑。7つほどが側線に沿って並ぶ。間隔も大きさも揃えない。中ほど正、縁が 0。at は（s, 側線からの道のり） */
float blots(vec2 at) {
  float found = -1.0;
  for (float i = 0.0; i < 7.0; i++) {
    float r = hash(vec2(i, 4.0)), r2 = hash(vec2(i, 9.0)), r3 = hash(vec2(i, 15.0));
    float x = 0.322 + i * 0.0755 + (r - 0.5) * 0.016;
    float slim = 1.0 - 0.3 * smoothstep(0.4, 0.8, x);
    vec2 d = at - vec2(x, 0.002 + (r2 - 0.5) * 0.012);
    d.x += d.y * (0.25 + (r3 - 0.5) * 0.8);
    d = abs(d) / (vec2(0.031, 0.036) * slim * (0.86 + 0.26 * vec2(r3, r)));
    found = max(found, 1.0 - pow(pow(d.x, 2.4) + pow(d.y, 2.4), 0.4167));
  }
  return found;
}
/** 背をまたぐ鞍形の斑。背びれの付け根ごとに並ぶ */
float saddles(vec4 q) {
  float found = -1.0;
  for (float i = 0.0; i < 7.0; i++) {
    float r = hash(vec2(i, 21.0)), r2 = hash(vec2(i, 27.0));
    float x = 0.297 + i * 0.0765 + (r - 0.5) * 0.022;
    found = max(found, 1.0 - length(vec2((q.x - x) / (0.021 + 0.01 * r2), vLevel / (0.24 + 0.12 * r))));
  }
  return found;
}
/** 頭の赤褐色の筋。目から口先へ1本、目の後ろからうなじへ途切れて数本。頭の上は平たいので、高さではなく道のりで描く */
float streaks(vec4 q) {
  float wave = (cloud(q.xz * 80.0) - 0.5) * 0.013, up = -q.z + wave;
  float nose = ridge(up - 0.001, 0.0027) * past(0.012, 0.005, q.x) * (1.0 - past(0.084, 0.004, q.x));
  float first = ridge(up - 0.003 - (q.x - 0.126) * 0.36, 0.0025) * past(0.127, 0.005, q.x) * (1.0 - past(0.172, 0.008, q.x));
  float second = ridge(up + 0.008, 0.0026) * past(0.13, 0.006, q.x) * (1.0 - past(0.162, 0.008, q.x));
  float third = ridge(up - 0.017 - (q.x - 0.19) * 0.1, 0.003) * past(0.186, 0.006, q.x) * (1.0 - past(0.242, 0.01, q.x));
  float below = ridge(q.y - 0.004 + (q.x - 0.088) * 1.1, 0.0024) * past(0.07, 0.004, q.x) * (1.0 - past(0.098, 0.006, q.x));
  return max(max(nose, first), max(max(second * 0.8, third), below * 0.55));
}
/** ほおに散る、朱色の細かい点 */
float freckles(vec4 q) {
  vec2 p = q.xy * mat2(0.94, 0.34, -0.34, 0.94) * 105.0, cell = floor(p);
  vec2 jitter = vec2(hash(cell), hash(cell + 5.0)) - 0.5;
  float dot_ = 1.0 - smoothstep(0.14, 0.27, length(fract(p) - 0.5 - jitter * 0.5));
  return dot_ * step(0.42, hash(cell + 11.0)) * past(0.125, 0.02, q.x) * (1.0 - past(0.246, 0.01, q.x)) * (1.0 - past(0.008, 0.012, q.y)) * past(-0.066, 0.008, q.y) * headBone(q);
}
/** 胸びれの付け根の上にある、丸い暗い斑 */
float shoulder(vec4 q) { return 1.0 - smoothstep(0.006, 0.0105, length((q.xy - vec2(0.273, 0.012)) * vec2(1.0, 0.9)) + (cloud(q.xy * 140.0) - 0.5) * 0.004); }
/** うろこ1枚ごとの、朱色の斑。前のうろこに隠れない、後ろ寄りに置く。胴の真ん中から下でよく見える */
float rusts(vec4 q, vec4 plate) {
  float size = 0.1 + 0.13 * fract(plate.z * 7.3);
  float spot = 1.0 - smoothstep(size * 0.6, size * 1.5, length(vec2((plate.x - 0.74) * 1.48, plate.w * 0.7)));
  return spot * mix(0.35, 1.0, smoothstep(0.2, 0.6, plate.z)) * smoothstep(0.26, 0.46, vLevel) * (1.0 - smoothstep(0.8, 0.92, vLevel)) * (1.0 - past(0.785, 0.012, q.x)) * scaled(q);
}

/** ふだんの色 */
vec3 plainColor(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * vec2(170.0, 190.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.06;
  float head = headBone(q) * (1.0 - on);
  vec3 color = mix(${rgb(0x6b5636)}, ${rgb(0x94774c)}, smoothstep(0.02, 0.22, level));
  color = mix(color, ${rgb(0xb89a6a)}, smoothstep(0.24, 0.46, level));
  color = mix(color, ${rgb(0xd0bc98)}, smoothstep(0.58, 0.76, level));
  color = mix(color, ${rgb(0xf0e9d8)}, smoothstep(0.76, 0.92, level));
  // 頭は、ほおまで茶色い
  color = mix(color, mix(${rgb(0x5f4a30)}, ${rgb(0x957853)}, smoothstep(0.2, 0.7, level + (mottle - 0.5) * 0.7)), head * (1.0 - smoothstep(0.66, 0.82, vLevel)) * 0.85);
  // うろこの縁は暗く、網目に見える
  float tone = (0.94 + 0.12 * plate.z) * mix(0.86, 1.06, smoothstep(0.26, 0.7, plate.x)) * mix(0.62, 1.0, smoothstep(0.0, 0.2, plate.y));
  color *= mix(1.0, tone, on * (1.0 - 0.6 * smoothstep(0.66, 0.86, level)));
  // 斑。うろこの中心へ寄せて、縁をうろこの形にぎざぎざにする
  vec2 shift = vec2((plate.x - 0.5) * 1.48, plate.w) * scaleSize(q.x) * 0.7 * on;
  // うろこ1枚ごとに濃さが違い、斑の中にも明るいうろこが混じる
  float ragged = (cloud(q.xz * vec2(60.0, 70.0)) - 0.5) * 1.3 + (plate.z - 0.5) * 0.75 * on;
  float mark = max(blots(q.xz - shift), saddles(q)) + ragged;
  float inside = smoothstep(-0.05, 0.5, mark) * max(on, past(0.21, 0.02, q.x) * past(0.02, 0.012, q.y));
  vec3 blotch = mix(${rgb(0x5e4226)}, ${rgb(0x3a2715)}, smoothstep(0.1, 0.7, mark)) * mix(0.72, 1.12, smoothstep(0.0, 0.3, plate.y));
  color = mix(color, blotch, inside * 0.84 * (1.0 - smoothstep(0.74, 0.88, vLevel)));
  // 体側の下半分は、斑の間が青灰色を帯びる
  color = mix(color, ${rgb(0x8e9696)}, on * inside * smoothstep(0.42, 0.62, vLevel) * 0.3);
  color = mix(color, ${rgb(0xb8682c)}, rusts(q, plate) * 0.72);
  // 頭の模様
  // 頭の上は、虫食いのような細い筋
  float worm = smoothstep(0.1, 0.02, abs(cloud(q.xz * 88.0 + 3.0) - 0.5));
  color = mix(color, ${rgb(0x40301d)}, head * max(smoothstep(0.5, 0.66, fine * 0.45 + mottle * 0.55), worm * 0.7) * (1.0 - smoothstep(0.5, 0.78, vLevel)) * 0.6);
  color = mix(color, ${rgb(0xb8a077)}, head * smoothstep(0.55, 0.7, broad) * (1.0 - smoothstep(0.5, 0.7, vLevel)) * 0.35);
  // あごの両わきに、薄い褐色の細かなまだら
  color = mix(color, ${rgb(0x9c8c6c)}, head * smoothstep(0.66, 0.78, vLevel) * past(0.024, 0.014, q.w) * smoothstep(0.45, 0.75, fine) * 0.45);
  color = mix(color, ${rgb(0xc4642e)}, freckles(q) * 0.7);
  color = mix(color, mix(${rgb(0xb39a68)}, ${rgb(0x8f764c)}, smoothstep(0.35, 0.65, mottle)), upperLip(q) * 0.8);
  color = mix(color, ${rgb(0xd9cdb4)}, lowerLip(q) * 0.75);
  color = mix(color, ${rgb(0x7e341b)}, streaks(q) * 0.88);
  color = mix(color, ${rgb(0x352718)}, shoulder(q) * 0.85);
  // 尾の付け根の暗い斑と、その後ろの淡い所
  float base = max(ridge(length((q.xy - vec2(0.808, 0.012)) * vec2(1.0, 0.75)), 0.013), ridge(length((q.xy - vec2(0.81, -0.017)) * vec2(1.0, 0.75)), 0.0145));
  color = mix(color, ${rgb(TAIL_ROOT)}, tailRoot(q) * 0.8);
  color = mix(color, ${rgb(0x3b2c1a)}, base * 0.85);
  return underEye(q, color * shadeAt(q));
}

/** 育った雄の色。頭と体が黒ずみ、朱の点が冴え、のどは黄色、尾の付け根は橙 */
vec3 dressColor(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.06;
  float head = headBone(q) * (1.0 - on);
  vec3 color = mix(${rgb(0x2c2219)}, ${rgb(0x493a2c)}, smoothstep(0.02, 0.24, level));
  color = mix(color, ${rgb(0x64574a)}, smoothstep(0.26, 0.5, level));
  color = mix(color, ${rgb(0x7d8080)}, smoothstep(0.54, 0.76, level));
  color = mix(color, ${rgb(0xa9b5b4)}, smoothstep(0.8, 0.95, level));
  float tone = (0.92 + 0.16 * plate.z) * mix(0.84, 1.1, smoothstep(0.26, 0.7, plate.x)) * mix(0.55, 1.0, smoothstep(0.0, 0.2, plate.y));
  color *= mix(1.0, tone, on);
  // 斑は地の色に沈み、間が黄褐色に抜ける
  vec2 shift = vec2((plate.x - 0.5) * 1.48, plate.w) * scaleSize(q.x) * 0.7 * on;
  float mark = max(blots(q.xz - shift), saddles(q)) + (cloud(q.xz * vec2(85.0, 95.0)) - 0.5) * 0.9;
  color = mix(color, ${rgb(0x9c7c4c)}, on * (1.0 - smoothstep(-0.7, -0.1, mark)) * (1.0 - smoothstep(0.6, 0.8, vLevel)) * past(0.3, 0.03, q.x) * 0.62);
  color = mix(color, ${rgb(0xd2762a)}, rusts(q, plate) * 0.85);
  vec3 face = mix(${rgb(0x30261e)}, ${rgb(0x54473c)}, smoothstep(0.2, 0.62, level + (mottle - 0.5) * 0.2));
  face = mix(face, ${rgb(0x8b8a86)}, smoothstep(0.74, 0.94, vLevel));
  // えらぶたの下の縁から、のどへ続く黄色
  float throat = smoothstep(0.54, 0.84, level + (mottle - 0.5) * 0.12) * smoothstep(-0.1, -0.03, gillGap(q)) * (1.0 - past(-0.007, 0.004, gillGap(q)));
  face = mix(face, ${rgb(0xcfa02c)}, throat * 0.85);
  color = mix(color, face, head);
  // 上唇と口先は、くすんだ黄。下唇は青白い
  color = mix(color, ${rgb(0x93833f)}, max(upperLip(q) * 0.85, (1.0 - smoothstep(0.02, 0.055, q.x)) * past(0.0, 0.003, overLip(q)) * 0.6));
  color = mix(color, ${rgb(0xa9b6bb)}, lowerLip(q) * 0.8);
  color = mix(color, ${rgb(0x9a3b1f)}, streaks(q) * 0.8);
  color = mix(color, ${rgb(0xd0692c)}, freckles(q) * 0.75);
  color = mix(color, ${rgb(0x15100b)}, shoulder(q) * 0.8);
  // 尾の付け根の橙色
  float glow = smoothstep(0.752, 0.804, q.x + (mottle - 0.5) * 0.05 + 6.0 * q.y * q.y + (plate.z - 0.5) * 0.02);
  color = mix(color, ${rgb(0xe08a2c)} * mix(1.0, tone, 0.4), glow * 0.9);
  color = mix(color, ${rgb(0x4a2d18)}, ridge(length((q.xy - vec2(0.806, -0.003)) * vec2(1.0, 0.6)), 0.014) * 0.75);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  // 瞳を金色の細い輪が囲み、その外は、頭と同じ褐色のまだら
  vec3 iris = mix(${rgb(0x5c4c30)}, ${rgb(0x9a8658)}, 0.5 + 0.5 * sin(angle * 9.0 + sin(angle * 4.0) * 2.0));
  iris = mix(iris, ${rgb(0x3a2f20)}, smoothstep(0.1, 0.9, sin(angle)) * 0.75);
  vec3 color = mix(${rgb(0xe8cf86)}, iris, smoothstep(0.62, 0.72, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.52, r));
  color = mix(color, color * 0.55, dress * 0.6 * smoothstep(0.62, 0.72, r));
  return mix(color, ${rgb(0x4a3c26)}, smoothstep(0.95, 1.25, r));
}`;

const FINS = /* glsl */ `
float row(float x, float w) { return exp(-x * x / (w * w)); }
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isSpiny = 1.0 - step(0.5, kind), isSoft = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isDisc = 1.0 - step(0.5, abs(kind - 4.0)), isAnal = step(4.5, kind);
  float isBack = max(isSpiny, isSoft);
  // 装っていない個体では、第1背びれの伸びた先を消して、低い台形にする
  float cut = mix(mix(0.8, 0.68, row(u - 0.42, 0.3)), 1.0, dress);
  float tip = mix(v, v / cut, isSpiny);

  // ふだんは、淡く透ける膜に褐色の点が並ぶ
  vec3 web = mix(${rgb(0xd8ccaa)}, ${rgb(0xd9c394)}, isTail);
  vec3 bone = mix(${rgb(0x957a55)}, ${rgb(0xa5946f)}, max(isPectoral, isAnal));
  float speck = finHash(vec2(floor(fin.x + 0.5), kind + 2.0));
  float lines = isBack * (0.8 * row(tip - 0.12, 0.09) + 0.7 * row(tip - 0.36 - 0.12 * speck, 0.045) + 0.6 * row(tip - 0.62 - 0.12 * speck, 0.045));
  lines += isTail * (row(v - 0.3 - 0.05 * speck, 0.035) + row(v - 0.5 - 0.05 * speck, 0.035) + row(v - 0.7 - 0.05 * speck, 0.035)) * 0.7;
  float dots = lines * smoothstep(0.38, 0.12, abs(fract(fin.x + 0.5) - 0.5));
  vec3 plain = mix(mix(web, bone, ray), ${rgb(0x5a3a22)}, min(1.0, dots) * 0.85);
  plain = mix(plain, ${rgb(0xece0b4)}, isBack * smoothstep(0.86, 0.96, tip) * 0.8);
  float film = 0.34 * isBack + 0.42 * isTail + 0.34 * isPectoral + 0.36 * isAnal;
  float thick = max(max(film, ray * 0.72), min(1.0, dots) * 0.8);

  // 雄は、背びれと尾びれが赤褐色で、縁が淡い黄。尻びれは橙で、縁が青白い
  vec3 red = mix(${rgb(0xb06a4c)}, ${rgb(0x84412c)}, ray);
  red = mix(red, mix(${rgb(0xe08a34)}, ${rgb(0xb05c22)}, ray), max(isTail * smoothstep(0.62, 0.86, u + (finNoise(fin.xy * vec2(1.0, 4.0)) - 0.5) * 0.1), isAnal * smoothstep(0.12, 0.3, v)));
  red = mix(red, mix(${rgb(0x5d5348)}, ${rgb(0x938672)}, ray), isPectoral);
  float edge = smoothstep(0.84, 0.92, tip) * (1.0 - isPectoral);
  red = mix(red, mix(${rgb(0xf0e4a0)}, ${rgb(0xc4dbe0)}, isAnal), edge);
  float full = max(max(0.8 * isBack + 0.78 * isTail + 0.46 * isPectoral + 0.8 * isAnal, ray * 0.85), edge * 0.85);

  vec4 found = vec4(mix(plain, red, dress), mix(thick, full, dress));
  // 吸盤は、縁の厚い白っぽい皿
  vec3 cup = mix(${rgb(0x8f979c)}, ${rgb(0xa9b0b2)}, max(ray * 0.7, smoothstep(0.8, 0.9, v)));
  cup = mix(cup, cup * ${rgb(0xb7bcbc)}, dress);
  found = mix(found, vec4(cup, max(0.5, smoothstep(0.78, 0.9, v) * 0.66)), isDisc);
  found.a *= 1.0 - isSpiny * (1.0 - dress) * smoothstep(0.96, 1.0, tip);
  return found;
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.94, 0.98, 1.08), vec3(1.08, 1.02, 0.9), glance); }`;

const { smoothstep } = MathUtils;

export const YOSHINOBORI: FishPlan = {
  key: 'yoshinobori',
  shape: SHAPE,
  // 数は多くないが小さいので、群れの魚と同じ細かさで足りる
  details: SHOALING,
  build: { slim: 0.88, low: 0.86, eye: 1.3, grown: [0.2, 0.65], deepen: 0, anal: [0.88, 0.74], supple: [0.7, 0.35], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.1, gleam: 0.08 },
  scales: { size: 0.0205, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.45;
    return { dress: male ? smoothstep(size, 4.8, 6.4) : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) };
  },
};
