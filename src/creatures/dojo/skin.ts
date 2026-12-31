import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BARBEL, NOSTRIL, SHAPE, TAIL_ROOT } from './form';

/** ドジョウの色と模様。ぬめる黄褐色の体に、細かな黒褐色の点が筋になって並び、背に大きな斑、尾の付け根の上に黒い点が1つ */

/** 尾の付け根の上半分にある、黒い点の位置 */
const SPOT = [0.854, 0.0215] as const;

const SHARED = /* glsl */ `
/** 胴の皮。頭とは、えらの縁で分かれる */
float scaled(vec4 q) { return max(past(0.006, 0.004, gillGap(q)), past(0.128, 0.01, q.x) * past(0.036, 0.01, q.y)); }
float headBone(vec4 q) { return 1.0 - past(-0.003, 0.003, gillGap(q)); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。体の端は、尾へ向かって丸くふくらむ */
float tailRoot(vec4 q) { return smoothstep(0.846, 0.868, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1300.0))); }
/** 色素の細かな点。much は点の出やすさ（0〜1）。輪郭はぎざぎざで、集まって大小の塊になる */
float specks(vec4 q, float much) {
  vec2 p = vec2(q.x, q.z);
  float fine = noise(p * 540.0 + 11.0) * 0.56 + noise(p * 265.0 + 3.0) * 0.44;
  return smoothstep(-0.02, 0.09, fine - 1.0 + 0.72 * much);
}
/** 縦に並ぶ筋。体側の上半分に、点の濃い列が3本走る */
float rows(vec4 q) {
  float z = q.z + (cloud(vec2(q.x * 22.0, 6.0)) - 0.5) * 0.006;
  return max(max(ridge(z + 0.0115, 0.0034), ridge(z - 0.001, 0.0036)), 0.75 * ridge(z - 0.0125, 0.003));
}
/** 背の真ん中から、表面をたどった道のり */
float backArc(vec4 q) { return acos(clamp(1.0 - 2.0 * vLevel, -1.0, 1.0)) * mix(0.049, 0.036, smoothstep(0.45, 0.8, q.x)); }
/** 背の両側に並ぶ、輪郭のくずれた大きな斑。上から見ると2列に見える */
float saddles(vec4 q) {
  float found = 0.0;
  vec2 p = vec2(q.x, backArc(q));
  p += (vec2(cloud(p * 85.0), cloud(p * 85.0 + 31.0)) - 0.5) * 0.017;
  for (float i = 0.0; i < 20.0; i++) {
    float r = hash(vec2(i, 4.0)), r2 = hash(vec2(i, 9.0));
    vec2 at = vec2(0.165 + i * 0.0345 + (r - 0.5) * 0.02, mix(0.012, 0.021, r2));
    found = max(found, 1.0 - smoothstep(0.55, 1.15, length((p - at) / vec2(mix(0.0085, 0.013, r2), mix(0.0075, 0.012, r)))));
  }
  return found * past(0.15, 0.012, q.x);
}
/** 体側の真ん中に並ぶ、うすい斑。尾に近いほどはっきりする */
float blotches(vec4 q) {
  float found = 0.0;
  vec2 wave = (vec2(cloud(q.xz * 90.0 + 5.0), cloud(q.xz * 90.0 + 47.0)) - 0.5) * 0.014;
  for (float i = 0.0; i < 17.0; i++) {
    float r = hash(vec2(i, 14.0)), r2 = hash(vec2(i, 19.0));
    vec2 d = (q.xy + wave - vec2(0.2 + i * 0.0385 + (r - 0.5) * 0.018, 0.0035 + (r2 - 0.5) * 0.01)) / vec2(mix(0.0065, 0.0125, r), mix(0.0045, 0.0085, r2));
    found = max(found, (1.0 - smoothstep(0.5, 1.2, length(d))) * mix(0.55, 1.0, r2));
  }
  return found * past(0.01, 0.012, gillGap(q)) * mix(0.6, 1.0, smoothstep(0.35, 0.7, q.x));
}
/** 尾の付け根の黒い点 */
float tailSpot(vec4 q) {
  vec2 d = (q.xy - vec2(${SPOT.map(num).join()}) + (vec2(cloud(q.xy * 210.0), cloud(q.xy * 210.0 + 9.0)) - 0.5) * 0.007) / vec2(0.0092, 0.0082);
  return 1.0 - smoothstep(0.75, 1.1, length(d));
}
/** 口先から目へ走る暗い筋と、その後ろ */
float eyeStripe(vec4 q) {
  float y = q.y - mix(-0.002, 0.0175, smoothstep(0.012, 0.06, q.x));
  return min(1.0, 1.3 * ridge(y, 0.0052)) * past(0.012, 0.007, q.x) * (1.0 - past(0.083, 0.008, q.x));
}
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0495, 0.0212)), size); }
/** えらぶたの手前の、骨の縁 */
float cheekEdge(float y) { float d = y + 0.004; return 0.108 - (d > 0.0 ? 5.0 : 11.0) * d * d; }
/** えらのみぞ。のどの真ん中では消える */
float gillLine(vec4 q, float off, float wide) { return ridge(gillGap(q) - off, wide) * (1.0 - past(0.022, 0.012, q.y)) * smoothstep(0.012, 0.034, q.w); }
/** のどの溝。左右の下唇のひだと、下あごの縁 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.02, 0.034, q.w);
  float jaw = ridge(q.w - 0.004 - 0.2 * (q.x - 0.01), 0.0018) * past(0.018, 0.006, q.x) * (1.0 - past(0.085, 0.014, q.x));
  return jaw * under;
}
/** 表面の高さ。細かなうろこは皮とぬめりに埋もれて見えないので、彫らない */
float relief(vec4 q) {
  float on = scaled(q);
  // 体の筋肉の節が、うっすらと浮く
  float h = (1.0 - tailRoot(q)) * on * 0.00016 * sin((q.x + 0.55 * abs(q.z)) * 230.0) * smoothstep(0.008, 0.03, q.w);
  h += 0.0004 * ridge(q.z, 0.0016) * past(0.006, 0.004, gillGap(q)) * (1.0 - past(0.235, 0.02, q.x));
  h -= 0.0008 * gillLine(q, 0.002, 0.003);
  h -= 0.0003 * ridge(q.x - cheekEdge(q.y), 0.003) * (1.0 - past(0.02, 0.01, q.y)) * past(-0.032, 0.008, q.y) * headBone(q);
  float lip = overLip(q);
  h -= 0.0016 * ridge(lip, 0.0018) * mouth(q);
  h -= 0.0006 * ridge(lip - 0.0066, 0.0016) * mouth(q);
  h -= 0.0006 * ridge(lip + 0.0056, 0.0015) * mouth(q);
  h -= 0.0012 * nostril(q, 0.0017);
  h -= 0.0002 * ridge(eyeGap(q) - 1.25, 0.12);
  h -= 0.0005 * throat(q);
  // 目は頭の上寄りにあるので、遠くで目の代わりになる絵が水面を映して白けないように、下を向かせる
  h -= 0.8 * (${num(SHAPE.eye.y)} - q.y) * (1.0 - smoothstep(0.75, 1.0, eyeGap(q)));
  return h + 0.0002 * (cloud(q.xz * 200.0) - 0.5);
}
/** 金色の細かなきらめき。頬、えらぶた、体側の点の間に散る */
float gold(vec4 q) {
  float glint = smoothstep(0.5, 0.74, noise(q.xz * 290.0 + 60.0) * 0.6 + cloud(q.xz * 60.0) * 0.4);
  return glint * smoothstep(0.2, 0.36, vLevel) * (1.0 - smoothstep(0.6, 0.78, vLevel)) * (1.0 - 0.6 * smoothstep(0.3, 0.75, q.x)) * past(0.04, 0.02, q.x);
}
/** 粗さと、照り返す強さ。ぬめりの分だけ、うろこの魚よりなめらかにする */
vec2 finish(vec4 q) {
  float belly = smoothstep(0.6, 0.8, vLevel) * 0.25;
  return vec2(mix(0.27, 0.42, tailRoot(q)) + 0.05 * (cloud(q.xz * 60.0) - 0.5), (1.0 - tailRoot(q)) * max(gold(q), belly));
}
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.4 * gillLine(q, 0.003, 0.0034);
  shade *= 1.0 - 0.16 * ridge(q.x - cheekEdge(q.y), 0.003) * (1.0 - past(0.02, 0.01, q.y)) * past(-0.032, 0.008, q.y) * headBone(q);
  shade *= 1.0 - 0.7 * ridge(overLip(q), 0.0019) * mouth(q);
  shade *= 1.0 - 0.25 * ridge(overLip(q) - 0.0066, 0.0018) * mouth(q);
  shade *= 1.0 - 0.7 * nostril(q, 0.0016);
  shade *= mix(0.5, 1.0, smoothstep(0.92, 1.4, eyeGap(q)));
  shade *= 1.0 - 0.2 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.006), ${rgb(0x7a4a24)}, 0.8 * ridge(gap - 0.74, 0.1));
  return mix(eye, color, smoothstep(0.92, 1.05, gap));
}
/** deep は色の濃さ。0 は点の散った明るい個体、1 は背と体側が暗い帯になった個体 */
vec3 bodyColor(vec4 q, float deep) {
  float mottle = cloud(vec2(q.x * 46.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 20.0));
  float level = vLevel + (broad - 0.5) * 0.16 + (mottle - 0.5) * 0.1;
  vec3 color = mix(${rgb(0x5a4122)}, ${rgb(0x765730)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xa07e48)}, smoothstep(0.18, 0.4, level));
  color = mix(color, ${rgb(0xc8a56a)}, smoothstep(0.4, 0.62, level));
  color = mix(color, ${rgb(0xf2d9b4)}, smoothstep(0.58, 0.88, level));
  // 濃い個体は、背から体側の下までが暗い。間に明るい筋が1本残る
  float band = 1.0 - smoothstep(0.54, 0.68, level);
  color = mix(color, color * mix(vec3(0.4, 0.38, 0.36), vec3(0.62, 0.6, 0.5), ridge(q.z + 0.017, 0.0036) * past(0.15, 0.03, q.x)), deep * band);
  color = mix(color, ${rgb(0xd8a868)}, deep * smoothstep(0.62, 0.8, level) * 0.6);
  color = mix(color, ${rgb(0xcdb14e)}, gold(q) * 0.55 * (1.0 - 0.5 * deep));
  vec3 dark = mix(${rgb(0x1c1309)}, ${rgb(0x302010)}, mottle);
  // 点は背で多く、腹へ向かって減って消える
  float on = past(0.004, 0.006, gillGap(q));
  float much = mix(0.74, 0.44, smoothstep(0.2, 0.7, level)) + 0.24 * rows(q) + (broad - 0.5) * 0.3;
  much = mix(0.5, much, smoothstep(0.03, 0.2, vLevel)) * (1.0 - smoothstep(0.6, 0.9, level));
  color = mix(color, dark, specks(q, much) * on * 0.86);
  float marks = max(saddles(q) * 0.92, blotches(q) * 0.7);
  color = mix(color, dark, marks * on * mix(0.72, 1.0, specks(q, 0.85)));
  // 頭。上は褐色で、頬に暗いまだらと細かな点が散り、下は淡い
  float head = 1.0 - on;
  float marble = smoothstep(0.47, 0.6, cloud(q.xy * 70.0 + 8.0)) * smoothstep(0.04, 0.2, vLevel) * (1.0 - smoothstep(0.56, 0.74, level));
  color = mix(color, ${rgb(0x5d4524)}, head * (1.0 - smoothstep(0.16, 0.36, level)) * 0.6);
  color = mix(color, dark, head * max(marble * 0.85, specks(q, mix(0.46, 0.74, smoothstep(0.03, 0.22, vLevel)) * (1.0 - smoothstep(0.55, 0.8, level))) * 0.66));
  color = mix(color, dark, eyeStripe(q) * 0.85);
  color = mix(color, ${rgb(0xe6c69c)}, head * smoothstep(0.68, 0.84, level) * smoothstep(0.016, 0.05, q.w + 0.6 * (0.1 - q.x)) * 0.7);
  // 口先と唇は、赤みのある褐色
  color = mix(color, ${rgb(0xa8794c)}, (1.0 - smoothstep(0.004, 0.024, q.x)) * 0.55);
  color = mix(color, ${rgb(0xc89a6c)}, (ridge(overLip(q) - 0.003, 0.0028) + ridge(overLip(q) + 0.003, 0.0026)) * mouth(q) * 0.5);
  // えらのすぐ後ろに、金色の明るい帯
  color = mix(color, ${rgb(0xcfb65a)}, ridge(gillGap(q) - 0.0085, 0.0042) * smoothstep(0.24, 0.4, level) * (1.0 - smoothstep(0.66, 0.8, level)) * 0.5);
  // 尾の付け根。上下の縁は淡く、端に暗い弧が通り、上寄りに黒い点がある
  color = mix(color, ${rgb(0xb08f58)}, past(0.8, 0.055, q.x) * past(0.032, 0.007, abs(q.y)) * 0.6);
  color = mix(color, rootColor(q), tailRoot(q) * 0.7);
  color = mix(color, ${rgb(0x4c341c)}, ridge(q.x + 9.0 * q.y * q.y - 0.8625, 0.0032) * (0.4 + 0.5 * mottle) * (1.0 - past(0.034, 0.006, abs(q.y))));
  color = mix(color, ${rgb(0x0f0b07)}, tailSpot(q) * 0.96);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 虹彩は暗い褐色で、瞳のすぐ外を、赤銅色の細い輪が囲む
  vec3 iris = mix(${rgb(0x21160b)}, ${rgb(0x3c2912)}, 0.5 + 0.5 * sin(angle * 15.0 + sin(angle * 6.0) * 2.0));
  vec3 color = mix(${rgb(0xe8772c)}, iris, smoothstep(0.68, 0.8, r));
  color = mix(vec3(0.003), color, smoothstep(0.52, 0.57, r));
  return mix(color, ${rgb(0x2a1e10)}, smoothstep(0.95, 1.2, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float flaw = finNoise(vec2(v * 9.0, kind * 40.0 + u * 2.0));
  // 口ひげ。褐色のまだらで、先は淡い
  if (abs(kind - ${num(BARBEL)}) < 0.08) return vec4(mix(mix(${rgb(0x5e3e20)}, ${rgb(0xb98a56)}, smoothstep(0.35, 0.65, flaw)), ${rgb(0xd2ae7c)}, smoothstep(0.55, 1.0, v)), 1.0);
  if (abs(kind - ${num(NOSTRIL)}) < 0.08) return vec4(mix(${rgb(0x8a7044)}, ${rgb(0xcdb888)}, smoothstep(0.4, 0.9, v)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isUnder = 1.0 - max(isTail, isDorsal);
  vec3 web = mix(${rgb(0xcdb888)}, ${rgb(0xd8b27c)}, isUnder);
  vec3 bone = mix(${rgb(0xa88d58)}, ${rgb(0xc2965a)}, isUnder);
  // 背びれと尾びれには、条の上に小さな黒い点が並び、弧を描く列になる
  float line = v * mix(5.4, 7.5, isTail) + (finNoise(vec2(fin.x * 0.9, v * 3.0 + kind)) - 0.5) * 1.7;
  float cell = floor(line + 0.5);
  float size = mix(0.04, 0.36, finHash(vec2(floor(fin.x + 0.5), cell + kind * 7.0)));
  float across = abs(fract(fin.x + 0.5) - 0.5);
  float dots = (1.0 - smoothstep(size * 0.6, size * 1.2, length(vec2(across * 1.15, fract(line + 0.5) - 0.5)))) * smoothstep(0.1, 0.2, v) * (1.0 - smoothstep(0.93, 0.99, v));
  dots *= 1.0 - 0.75 * isUnder;
  // 遠くで点が細かくなりすぎたら、平均の濃さに溶かす
  dots = mix(dots, 0.16 * (1.0 - 0.75 * isUnder), smoothstep(0.35, 0.8, fwidth(fin.x)));
  vec3 color = mix(mix(web, bone, ray), ${rgb(0x35261a)}, dots * 0.72);
  float film = mix(0.42, 0.56, isTail);
  film = max(film, isTail * (0.94 - 0.4 * smoothstep(0.12, 0.45, v)));
  return vec4(color, max(max(film, ray * 0.78), dots * 0.9));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.14, 1.04, 0.8) + 0.08 * cos(6.2832 * (glance + vec3(0.0, 0.3, 0.55))); }`;

export const DOJO: FishPlan = {
  key: 'dojo',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.88, low: 0.88, eye: 1.4, grown: [0.35, 1], deepen: 0, anal: [1, 1], supple: [1, 0.9], gait: GAITS.eel },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.2, gleam: 0.05 },
  // うろこは見せないので、共通の部品に渡す値だけを置く
  scales: { size: 0.0092, shrink: 0.002 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt, 0.0)', dress: 'bodyColor(vAt, 1.0)' },
  // 婚姻色はない。装いの割合は、個体ごとの色の濃さに使う。多くは点の散った明るい体で、ときどき暗い個体が混じる
  look(_size, quirk) {
    const dark = (quirk * 5.77) % 1;
    return { dress: 0.9 * dark ** 2.2, tone: 0.9 + 0.18 * ((quirk * 7.31) % 1) };
  },
};
