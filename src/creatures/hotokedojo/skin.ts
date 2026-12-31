import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BARBEL, SHAPE, TAIL_ROOT } from './form';

/** ホトケドジョウの色と模様。赤みのある淡い黄褐色の体に、輪郭のくずれた暗い点が散る。腹とえらぶたは、血の色が透けて赤い */

const SHARED = /* glsl */ `
float trunk(vec4 q) { return max(past(0.006, 0.004, gillGap(q)), past(0.14, 0.012, q.x) * past(0.036, 0.01, q.y)); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.816, 0.838, q.x + 3.0 * (q.y - 0.003) * (q.y - 0.003) + (cloud(q.xy * 110.0) - 0.5) * 0.012); }
/** 色素の細かな点。much は点の出やすさ（0〜1） */
float specks(vec4 q, float much) {
  float fine = noise(q.xz * 470.0 + 11.0) * 0.56 + noise(q.xz * 230.0 + 3.0) * 0.44;
  return smoothstep(-0.02, 0.09, fine - 1.0 + 0.72 * much);
}
/** 輪郭のくずれた暗い斑。升目を傾けて散らし、大きさをばらつかせる */
float spots(vec2 at, float fine, float much) {
  vec2 p = mat2(0.88, 0.47, -0.47, 0.88) * (at * fine);
  p += (vec2(cloud(at * 120.0), cloud(at * 120.0 + 31.0)) - 0.5) * 0.7;
  vec2 cell = floor(p);
  float found = 0.0;
  for (float i = -1.0; i <= 1.0; i++) {
    for (float j = -1.0; j <= 1.0; j++) {
      vec2 c = cell + vec2(i, j);
      float size = mix(0.2, 0.44, hash(c + 2.9));
      float d = length(p - c - mix(vec2(0.2), vec2(0.8), vec2(hash(c + 1.7), hash(c + 13.1))));
      found = max(found, step(hash(c + 4.7), much) * (1.0 - smoothstep(size * 0.55, size, d)));
    }
  }
  return found;
}
/** 口先から目を通り、えらぶたまで走る暗い筋 */
float eyeStripe(vec4 q) {
  float y = q.y - mix(0.002, 0.016, smoothstep(0.008, 0.06, q.x)) + 0.12 * max(0.0, q.x - 0.075);
  return min(1.0, 1.25 * ridge(y, 0.0066)) * past(0.012, 0.006, q.x) * (1.0 - past(0.125, 0.02, q.x));
}
/** 後ろの鼻の穴。ひげの付け根のすぐ後ろに開く */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0385, 0.0215)), size); }
float cheekEdge(float y) { float d = y + 0.006; return 0.123 - (d > 0.0 ? 4.0 : 7.0) * d * d; }
float cheek(vec4 q) { return ridge(q.x - cheekEdge(q.y), 0.0036) * (1.0 - past(0.022, 0.01, q.y)) * past(-0.042, 0.008, q.y); }
/** えらのみぞ。のどの真ん中では消える */
float gillLine(vec4 q, float off, float wide) { return ridge(gillGap(q) - off, wide) * (1.0 - past(0.03, 0.014, q.y)) * smoothstep(0.016, 0.045, q.w); }
/** のどの、下あごの縁のみぞ */
float throat(vec4 q) { return ridge(q.w - 0.006 - 0.26 * (q.x - 0.01), 0.0022) * past(0.02, 0.006, q.x) * (1.0 - past(0.1, 0.016, q.x)) * (1.0 - smoothstep(0.026, 0.042, q.w)); }
/** 腹とえらぶたに透ける、血の赤み */
float blush(vec4 q) {
  float cover = (1.0 - past(-0.002, 0.004, gillGap(q))) * past(0.012, 0.012, q.x - cheekEdge(q.y)) * smoothstep(0.42, 0.56, vLevel);
  // 腹の中の、先の細い肝臓と腸。前で広く、後ろへ細る
  float s = q.x + (cloud(q.xw * 45.0) - 0.5) * 0.09;
  float gut = past(0.215, 0.05, s - 0.7 * q.w) * (1.0 - past(0.36, 0.09, s)) * (1.0 - smoothstep(0.03, 0.085, q.w + 0.22 * max(0.0, s - 0.24)));
  return max(cover, gut * mix(0.45, 1.0, cloud(q.xy * 40.0 + 3.0)));
}
/** 表面の高さ。うろこは細かく皮に埋もれて見えないので、彫らない */
float relief(vec4 q) {
  float h = (1.0 - tailRoot(q)) * trunk(q) * 0.0002 * sin((q.x + 0.55 * abs(q.z)) * 200.0) * smoothstep(0.01, 0.035, q.w);
  h -= 0.001 * gillLine(q, 0.002, 0.0034) + 0.0004 * cheek(q);
  float lip = overLip(q);
  h -= 0.0018 * ridge(lip, 0.002) * mouth(q);
  h -= 0.0008 * ridge(lip - 0.0076, 0.002) * mouth(q) + 0.0007 * ridge(lip + 0.0066, 0.0018) * mouth(q);
  h -= 0.0014 * nostril(q, 0.0021);
  h -= 0.0003 * ridge(eyeGap(q) - 1.22, 0.1);
  h -= 0.0006 * throat(q);
  // 目は頭の上寄りにあるので、遠くで目の代わりになる絵が水面を映して白けないように、下を向かせる
  h -= 0.8 * (${num(SHAPE.eye.y)} - q.y) * (1.0 - smoothstep(0.75, 1.0, eyeGap(q)));
  return h + 0.0002 * (cloud(q.xz * 180.0) - 0.5);
}
/** 体側の上半分に散る、金色の細かなきらめき */
float gold(vec4 q) {
  float glint = smoothstep(0.48, 0.74, noise(q.xz * 260.0 + 60.0) * 0.6 + cloud(q.xz * 50.0) * 0.4);
  return glint * smoothstep(0.14, 0.3, vLevel) * (1.0 - smoothstep(0.55, 0.74, vLevel)) * past(0.03, 0.02, q.x);
}
vec2 finish(vec4 q) {
  float belly = smoothstep(0.6, 0.82, vLevel) * 0.22;
  // 平たい背は、つやがあると水面を映して灰色に見える
  float rough = mix(0.62, 0.32, smoothstep(0.06, 0.32, vLevel));
  return vec2(mix(rough, 0.45, tailRoot(q)) + 0.05 * (cloud(q.xz * 60.0) - 0.5), (1.0 - tailRoot(q)) * max(gold(q) * 0.8, belly));
}
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.42 * gillLine(q, 0.003, 0.004);
  shade *= 1.0 - 0.2 * cheek(q);
  shade *= 1.0 - 0.7 * ridge(overLip(q), 0.0021) * mouth(q);
  shade *= 1.0 - 0.24 * ridge(overLip(q) - 0.0076, 0.0022) * mouth(q);
  shade *= 1.0 - 0.7 * nostril(q, 0.002);
  shade *= mix(0.5, 1.0, smoothstep(0.92, 1.34, eyeGap(q)));
  shade *= 1.0 - 0.22 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.006), ${rgb(0xc98a3a)}, 0.85 * ridge(gap - 0.68, 0.12));
  return mix(eye, color, smoothstep(0.9, 1.04, gap));
}
vec3 bodyColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 42.0, q.z * 46.0)), broad = cloud(vec2(q.x * 9.0 + 4.0, q.z * 17.0));
  float level = vLevel + (broad - 0.5) * 0.14 + (mottle - 0.5) * 0.09;
  float on = past(0.004, 0.006, gillGap(q)), head = 1.0 - on;
  // 背は赤褐色、体側は赤みのある黄褐色、腹は淡い肌色
  vec3 color = mix(${rgb(0x7d4c20)}, ${rgb(0xa86a2e)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xd29350)}, smoothstep(0.16, 0.4, level));
  color = mix(color, ${rgb(0xe9b57a)}, smoothstep(0.4, 0.64, level));
  color = mix(color, ${rgb(0xf8dcb6)}, smoothstep(0.62, 0.9, level));
  color *= 0.93 + 0.14 * mottle;
  color = mix(color, ${rgb(0xe8c052)}, gold(q) * 0.4);
  color = mix(color, ${rgb(0xdd6f52)}, blush(q) * 0.55);
  // 尾の付け根の近くは、血が透けて赤みを帯びる
  color = mix(color, ${rgb(0xd97a50)}, past(0.68, 0.09, q.x) * ridge(q.y, 0.026) * 0.34);
  vec3 dark = mix(${rgb(0x24150a)}, ${rgb(0x4a2c14)}, mottle);
  // 細かな点は背で多く、腹で消える
  float fall = 1.0 - smoothstep(0.52, 0.72, level);
  color = mix(color, dark, specks(q, mix(0.7, 0.42, smoothstep(0.12, 0.6, level)) * fall) * 0.72 * on);
  // 大きな斑。背の両わきと体側に散り、腹には出ない。背の真ん中では左右の絵が合わさって蝶の形になるので消す
  float big = spots(q.xz + vec2(0.013, 0.004), 27.0, 0.86 * fall) * smoothstep(0.012, 0.05, vLevel);
  big = max(big, 0.8 * spots(q.xz + 0.31, 48.0, 0.42 * fall));
  color = mix(color, dark, big * on * 0.84 * (1.0 - 0.6 * tailRoot(q)));
  // 頭。上は暗く、頬は淡く、細かな点が散る
  color = mix(color, ${rgb(0x855326)}, head * (1.0 - smoothstep(0.12, 0.34, level)) * 0.55);
  color = mix(color, dark, head * specks(q, mix(0.74, 0.4, smoothstep(0.1, 0.5, vLevel)) * (1.0 - smoothstep(0.52, 0.7, level))) * 0.6);
  color = mix(color, dark, eyeStripe(q) * mix(0.62, 0.86, specks(q, 0.8)));
  color = mix(color, ${rgb(0xf1c79c)}, head * smoothstep(0.6, 0.78, level) * (1.0 - blush(q)) * 0.6);
  // 口先と唇は、淡い赤褐色
  color = mix(color, ${rgb(0xd49a68)}, (1.0 - smoothstep(0.004, 0.022, q.x)) * 0.5);
  color = mix(color, ${rgb(0xe2ac80)}, (ridge(overLip(q) - 0.0036, 0.0032) + ridge(overLip(q) + 0.0034, 0.003)) * mouth(q) * 0.5);
  // 尾の付け根。端に、とぎれた細い暗い弧が通る
  color = mix(color, ${rgb(TAIL_ROOT)}, tailRoot(q) * 0.75);
  color = mix(color, ${rgb(0x5a3418)}, ridge(q.x + 4.0 * (q.y - 0.003) * (q.y - 0.003) - 0.8235, 0.0034) * (0.15 + 0.6 * mottle));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at), angle = atan(at.y, at.x);
  // 瞳のすぐ外を明るい金色の輪が囲み、外は褐色
  vec3 iris = mix(${rgb(0x5a3a18)}, ${rgb(0x8c5c26)}, 0.5 + 0.5 * sin(angle * 13.0 + sin(angle * 6.0) * 2.0));
  vec3 color = mix(${rgb(0xf0ad4a)}, iris, smoothstep(0.66, 0.84, r));
  color = mix(vec3(0.003), color, smoothstep(0.5, 0.55, r));
  return mix(color, ${rgb(0x3a2410)}, smoothstep(0.98, 1.2, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float flaw = finNoise(vec2(v * 9.0, kind * 40.0 + u * 2.0));
  if (abs(kind - ${num(BARBEL)}) < 0.08) return vec4(mix(${rgb(0xb07a48)}, ${rgb(0xf0cfa2)}, smoothstep(0.1, 0.7, v + (flaw - 0.5) * 0.3)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isUnder = 1.0 - max(isTail, isDorsal);
  vec3 web = mix(${rgb(0xe2cda2)}, ${rgb(0xeabf8c)}, isUnder), bone = mix(${rgb(0xc39a62)}, ${rgb(0xd49f68)}, isUnder);
  // 背びれと尾びれは、条の上に黒い点が並び、弧を描く列になる
  float line = v * mix(5.0, 6.6, isTail) + (finNoise(vec2(fin.x * 0.9, v * 3.0 + kind)) - 0.5) * 1.7;
  float size = mix(0.02, 0.33, finHash(vec2(floor(fin.x + 0.5), floor(line + 0.5) + kind * 7.0)));
  float across = abs(fract(fin.x + 0.5) - 0.5);
  float dots = (1.0 - smoothstep(size * 0.6, size * 1.2, length(vec2(across * 1.2, fract(line + 0.5) - 0.5)))) * smoothstep(0.12, 0.22, v) * (1.0 - smoothstep(0.93, 0.99, v));
  dots *= 1.0 - 0.8 * isUnder;
  // 遠くで点が細かくなりすぎたら、平均の濃さに溶かす
  dots = mix(dots, 0.1 * (1.0 - 0.8 * isUnder), smoothstep(0.35, 0.8, fwidth(fin.x)));
  vec3 color = mix(mix(web, bone, ray), ${rgb(0x4a2e18)}, dots * 0.72);
  float film = max(mix(0.36, 0.44, isTail), isTail * (0.9 - 0.46 * smoothstep(0.08, 0.36, v)));
  return vec4(color, max(max(film, ray * 0.74), dots * 0.82));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.16, 1.02, 0.78) + 0.08 * cos(6.2832 * (glance + vec3(0.0, 0.3, 0.55))); }`;

export const HOTOKEDOJO: FishPlan = {
  key: 'hotokedojo',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.86, eye: 1.35, grown: [0.22, 0.6], deepen: 0, anal: [1, 1], supple: [0.8, 0.45], gait: GAITS.long },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.2, gleam: 0.07 },
  // うろこは見せないので、共通の部品に渡す値だけを置く
  scales: { size: 0.0092, shrink: 0.002 },
  coat: { shared: SHARED, plain: 'bodyColor(vAt)' },
  look(_size, quirk) {
    return { dress: 0, tone: 0.82 + 0.28 * ((quirk * 7.31) % 1) };
  },
};
