import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { CLEFT, SHAPE, TAIL_ROOT } from './form';

/** オショロコマの色と模様。鋼色の体側に青黒いパーマークが並び、鮮やかな朱点が散る。秋の装いでは、体が黒ずんで腹とひれが赤橙に染まる */

const SHARED = /* glsl */ `
/** 体側のうろこ。ごく細かい。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.164, 0.014, q.x) * past(0.054, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 口の線からの高さ。線は奥ほど急に下がる */
float lipGap(vec4 q) { float s = min(q.x, ${num(CLEFT.end)}); return q.y - ${num(CLEFT.start)} + s * (${num(CLEFT.fall)} + ${num(CLEFT.sag)} * s); }
/** 上あごの骨。口の線の上に沿い、目の後ろまで続く細長い板で、後ろほど幅が広い */
float maxillaWide(float s) { return mix(0.0046, 0.0112, smoothstep(0.03, 0.092, s)); }
float maxilla(vec4 q) {
  float up = lipGap(q), wide = maxillaWide(q.x);
  float tip = 0.108 - 95.0 * (up - 0.0045) * (up - 0.0045);
  return past(-0.0004, 0.0008, up) * (1.0 - past(wide, 0.0011, up)) * (1.0 - past(tip, 0.0016, q.x));
}
/** 上あごの骨の、上と後ろの縁の溝 */
float maxillaEdge(vec4 q) {
  float up = lipGap(q);
  float over = ridge(up - maxillaWide(q.x) - 0.0006, 0.0016) * (1.0 - past(0.099, 0.004, q.x)) * past(0.014, 0.006, q.x);
  float behind = ridge(q.x - 0.1092 + 95.0 * (up - 0.0045) * (up - 0.0045), 0.0017) * past(-0.004, 0.002, up) * (1.0 - past(0.0135, 0.002, up));
  return max(over, behind);
}
/** 下あごの骨の縁 */
float lowerLip(vec4 q) { float down = -lipGap(q); return past(0.0004, 0.0008, down) * (1.0 - past(0.0068, 0.0016, down)) * (1.0 - past(0.094, 0.006, q.x)); }
/** えらぶたの手前の骨の縁 */
float cheekEdge(float y) { float d = y + 0.012; return 0.158 - (d > 0.0 ? 4.5 : 8.0) * d * d; }
float cheekSeen(float y) { return (1.0 - past(0.034, 0.01, y)) * past(-0.056, 0.008, y); }
/** えらぶたの骨の継ぎ目。上の板と、下の板を分ける */
float coverSeam(vec4 q) { return q.x < cheekEdge(q.y) ? 1.0 : q.y + 0.034 + 0.3 * (q.x - 0.166); }
/** 目の前に2つ並ぶ鼻の穴 */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0335, 0.0165)), size) + ridge(length(q.xy - vec2(0.0395, 0.0185)), size * 0.85); }
/** のど。左右の下あごの骨の間の溝と、えらの膜のひだ */
float throat(vec4 q) {
  float jaw = ridge(q.w - 0.008 - 0.2 * (q.x - 0.012), 0.0022) * past(0.024, 0.008, q.x) * (1.0 - past(0.108, 0.012, q.x));
  float gill = gillGap(q), folds = 0.0;
  for (float i = 1.0; i < 6.0; i++) folds += ridge(gill + 0.0085 * i, 0.0019) * (1.0 - 0.13 * i);
  return max(jaw, folds * past(0.09, 0.01, q.x) * (1.0 - smoothstep(0.042, 0.062, q.w)) * past(0.003, 0.002, q.w));
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.852, 0.885, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.82, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))); }
/** えらの縁は、のどの側では薄い膜になり、陰も淡い */
float beside(vec4 q) { return mix(0.35, 1.0, smoothstep(0.015, 0.06, q.w)); }

/**
 * 散らばる斑。升目を1列ごとにずらし、位置、大きさ、形を崩して、格子に見えないようにする。
 * x は濃さ、y はまわりのにじみの濃さ
 */
vec2 dots(vec4 q, float cell, float salt, vec2 span, vec2 radius, float stretch, float rare) {
  // 尾へ向かって体が細くなるのに合わせ、斑も寄せる
  float shrink = 0.42 * cell, size = cell - shrink * q.x;
  vec2 p = vec2(-log(size) / shrink, q.z / size), base = floor(p);
  float best = -9.0;
  for (float j = -1.0; j <= 1.0; j++) for (float i = -1.0; i <= 1.0; i++) {
    vec2 c = base + vec2(i, j);
    float a = hash(c + salt), b = hash(c + salt + 5.7), r = hash(c + salt + 11.3);
    vec2 centre = c + 0.5 + vec2((mod(c.y, 2.0) - 0.5) * 0.5, 0.0) + (vec2(a, b) - 0.5) * vec2(0.42, 0.62);
    float high = centre.y * size;
    if (r < rare || high < span.x || high > span.y) continue;
    vec2 d = p - centre;
    float turn = (b - 0.5) * 2.4;
    d = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d;
    d.x /= 1.0 + stretch * a;
    best = max(best, 1.0 - length(d) / mix(radius.x, radius.y, fract(r * 7.7)));
  }
  // 縁は、細かいうろこの形に、わずかにほつれる
  return vec2(smoothstep(-0.12, 0.2, best + (noise(q.xz * 560.0) - 0.5) * 0.24), smoothstep(-0.75, -0.2, best));
}
/** 体側の朱点。瞳より小さく、側線の少し上から、腹の色の変わり目まで散る */
vec2 redDots(vec4 q) { return dots(q, 0.0295, 23.0, vec2(-0.025, 0.066), vec2(0.145, 0.215), 0.15, 0.14); }
/** 背の黄みがかった細かい点。ところどころ伸びて、短い筋になる */
vec2 backDots(vec4 q) { return dots(q, 0.0195, 41.0, vec2(-0.2, -0.016), vec2(0.12, 0.2), 1.1, 0.12); }
/** 斑が見える所。頭と尾びれの付け根にはない */
float dotted(vec4 q) { return scaled(q) * past(0.012, 0.006, gillGap(q)) * (1.0 - smoothstep(0.5, 1.0, tailRoot(q))); }
/** パーマーク。側線をまたぐ縦長の暗い帯で、育っても残る。幅も丈もそろわず、縁はぼける */
float parr(vec4 q) {
  float ragged = (cloud(q.xz * 90.0) - 0.5) * 0.4, found = 0.0;
  for (float i = 0.0; i < 11.0; i++) {
    float a = hash(vec2(i, 3.0)), b = hash(vec2(i, 9.0));
    float s = 0.262 + i * 0.0575 + (a - 0.5) * 0.012, shrink = 1.0 - 0.45 * smoothstep(0.45, 0.85, s);
    vec2 d = vec2(q.x - s, q.z - mix(0.004, 0.012, b)) / vec2(mix(0.0135, 0.0185, a) * mix(1.0, 0.85, smoothstep(0.5, 0.85, s)), mix(0.04, 0.05, b) * shrink);
    found = max(found, 1.0 - smoothstep(0.45, 1.3, length(d) + ragged));
  }
  return found * scaled(q) * (1.0 - tailRoot(q));
}

/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float h = (1.0 - tailRoot(q)) * on * 0.00012 * plate.x * smoothstep(0.0, 0.25, plate.y);
  h -= on * 0.00045 * ridge(q.z, 0.0013) * (1.0 - tailRoot(q));
  float gill = gillGap(q);
  h -= 0.0013 * ridge(gill - 0.003, 0.0032) * (1.0 - past(0.056, 0.01, q.y)) * beside(q);
  h -= 0.0008 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q.y) * headBone(q);
  h -= 0.0004 * ridge(coverSeam(q), 0.0026) * headBone(q) * past(-0.06, 0.008, q.y);
  // 上あごの骨は、頬から盛り上がる
  h += 0.0009 * maxilla(q) + 0.0005 * lowerLip(q);
  h -= 0.0024 * ridge(lipGap(q), 0.0019) * mouth(q);
  h -= 0.0012 * maxillaEdge(q);
  h -= 0.001 * throat(q);
  h -= 0.002 * nostril(q, 0.0024);
  h -= 0.0007 * ridge(eyeGap(q) - 1.18, 0.09);
  return h + (1.0 - on) * 0.00024 * (cloud(q.xz * 210.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。ぬめりが強く、銀色は体側の下寄りにだけわずかに差す */
vec2 finish(vec4 q) {
  float on = scaled(q);
  float flank = smoothstep(0.3, 0.6, vLevel) * (1.0 - 0.5 * smoothstep(0.8, 0.97, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.09, 0.02, q.x);
  return vec2(mix(mix(0.38, 0.33, on), 0.5, tailRoot(q)), (1.0 - 0.8 * tailRoot(q)) * flank * (on * 0.62 + cover * 0.6));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.0035, 0.0042) * (1.0 - past(0.056, 0.012, q.y)) * beside(q);
  shade *= 1.0 - 0.36 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q.y) * headBone(q);
  shade *= 1.0 - 0.22 * ridge(coverSeam(q), 0.0024) * headBone(q) * past(-0.06, 0.008, q.y);
  shade *= 1.0 - 0.88 * ridge(lipGap(q), 0.0023) * mouth(q);
  shade *= 1.0 - 0.55 * maxillaEdge(q);
  shade *= 1.0 - 0.26 * throat(q);
  shade *= 1.0 - 0.8 * min(1.0, nostril(q, 0.0022));
  shade *= mix(0.42, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.008), ${rgb(0xb5a468)}, smoothstep(0.56, 0.66, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** 背の細かいうろこの、金色の点と暗い縁 */
float stipple(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  return mix(1.0, mix(1.0 - 0.24 * deep, 1.0 + 0.12 * deep, smoothstep(0.06, 0.5, plate.y)) * (1.0 + (plate.z - 0.5) * 0.1 * deep), scaled(q));
}
/** 顔。上は暗く、頬は赤銅色のまだら、あごとのどは淡い */
vec3 faced(vec4 q, vec3 color, vec3 crown, vec3 cheek, vec3 bronze, vec3 chin, vec3 bone, float level, float mottle) {
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(crown, cheek, smoothstep(0.2, 0.42, level));
  // 頬とえらぶたの、赤銅色に光るむら
  float patchy = mix(0.45, smoothstep(0.3, 0.75, cloud(vec2(q.x * 95.0 + 3.0, q.y * 80.0))), 0.6);
  face = mix(face, bronze, patchy * smoothstep(0.24, 0.42, level) * (1.0 - smoothstep(0.68, 0.82, level)) * past(0.078, 0.02, q.x) * 0.75);
  face = mix(face, chin, smoothstep(0.74, 0.88, level + (mottle - 0.5) * 0.05));
  face = mix(face, chin * 0.92, past(0.001, 0.003, -lipGap(q)) * (1.0 - past(0.1, 0.02, q.x)) * 0.62);
  face = mix(face, crown * 1.25, (1.0 - smoothstep(0.004, 0.026, q.x)) * step(0.0, lipGap(q)) * 0.6);
  face = mix(face, bone, maxilla(q) * 0.78);
  face = mix(face, bone * 1.06, lowerLip(q) * 0.6);
  // 頭の上のかすかな斑。はっきり出るのは別の型（ゴギ）なので、薄くとどめる
  float speck = smoothstep(0.6, 0.85, noise(q.xz * 330.0)) * (1.0 - smoothstep(0.22, 0.36, level)) * past(0.05, 0.03, q.x);
  face = mix(face, bronze, speck * 0.24);
  return mix(color, face, head);
}
/** ふだんの色。背は青みのあるオリーブ、体側は鋼色、腹の脇は山吹色で、真下は白い */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.07 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x2b332c)}, ${rgb(0x4e5a4c)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x82908c)}, smoothstep(0.18, 0.42, level));
  color = mix(color, ${rgb(0xb4b8a8)}, smoothstep(0.46, 0.66, level));
  color = mix(color, ${rgb(0x2f3d49)}, parr(q) * 0.82 * (1.0 - 0.55 * smoothstep(0.62, 0.76, level)));
  // 腹の脇の山吹色。真下へ向かって白く抜ける
  color = mix(color, ${rgb(0xffa62e)}, smoothstep(0.65, 0.79, level) * past(0.2, 0.06, q.x) * 0.95);
  color = mix(color, ${rgb(0xf8ecd2)}, smoothstep(0.84, 0.965, level));
  color *= stipple(q, 1.0 - 0.72 * smoothstep(0.3, 0.7, level));
  color = mix(color, ${rgb(0xc9cfc2)}, ridge(q.z, 0.0012) * scaled(q) * 0.45);
  float where = dotted(q);
  vec2 red = redDots(q);
  color = mix(color, ${rgb(0xd6cc8e)}, backDots(q).x * where * 0.72);
  color = mix(color, ${rgb(0xe9d3b0)}, red.y * where * 0.3);
  color = mix(color, ${rgb(0xff6a22)}, red.x * where);
  color = faced(q, color, ${rgb(0x353b2d)}, ${rgb(0x7c7a5c)}, ${rgb(0xb79c6c)}, ${rgb(0xefe8d4)}, ${rgb(0xddd2ae)}, level, mottle);
  color = mix(color, rootColor(q), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q));
}
/** 秋の装い。体は黒ずみ、腹は赤橙に染まる。朱点は残って、いっそう目立つ */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.06 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x141a16)}, ${rgb(0x27332b)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x3c4a42)}, smoothstep(0.2, 0.5, level));
  color = mix(color, ${rgb(0x161f24)}, parr(q) * 0.7);
  color = mix(color, ${rgb(0xf2551a)}, smoothstep(0.66, 0.75, level));
  color = mix(color, ${rgb(0xf77a34)}, smoothstep(0.88, 0.99, level) * 0.7);
  // のどは淡く抜ける
  color = mix(color, ${rgb(0xd8b48c)}, (1.0 - smoothstep(0.22, 0.32, q.x)) * smoothstep(0.66, 0.82, level) * 0.75);
  color *= stipple(q, 1.0 - 0.72 * smoothstep(0.3, 0.7, level));
  color = mix(color, ${rgb(0x8b9384)}, ridge(q.z, 0.0012) * scaled(q) * 0.4);
  float where = dotted(q);
  vec2 red = redDots(q);
  color = mix(color, ${rgb(0x8f9468)}, backDots(q).x * where * 0.62);
  color = mix(color, ${rgb(0x7f9094)}, red.y * where * 0.3);
  color = mix(color, ${rgb(0xff3c16)}, red.x * where);
  color = faced(q, color, ${rgb(0x181b15)}, ${rgb(0x39392a)}, ${rgb(0x7d5c34)}, ${rgb(0xc2a680)}, ${rgb(0xb09a6c)}, level, mottle);
  color = mix(color, rootColor(q) * vec3(0.72, 0.6, 0.55), tailRoot(q) * 0.7);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は大きく、前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.86 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0x5b4a28)}, ${rgb(0x94793f)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 上と下は暗い
  iris = mix(iris, ${rgb(0x2c2516)}, smoothstep(0.45, 1.0, abs(sin(angle))) * 0.7);
  // 瞳を、金色の細い輪が囲む
  vec3 color = mix(${rgb(0xe6c878)}, iris, smoothstep(0.64, 0.7, r));
  color = mix(vec3(0.003), color, smoothstep(0.57, 0.605, r));
  return mix(color, ${rgb(0x2b2518)}, smoothstep(0.98, 1.2, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  float isLow = 1.0 - max(isTail, isDorsal);
  if (kind > 5.5) {
    // あぶらびれ。背の色で、縁が淡い
    vec3 flesh = mix(mix(${rgb(0x59604a)}, ${rgb(0x8a9068)}, smoothstep(0.2, 0.8, v)), ${rgb(0x4a3a20)}, dress * 0.6);
    return vec4(mix(flesh, mix(${rgb(0xc3c391)}, ${rgb(0xc4622c)}, dress), smoothstep(0.66, 0.92, max(v, u * 0.9))), 0.95);
  }
  // 背びれと尾びれはくすんだオリーブで、下のひれは橙。装うと、下のひれが赤く、上は黒ずむ
  vec3 web = mix(mix(${rgb(0x848467)}, ${rgb(0x85846a)}, isTail), ${rgb(0xf0902e)}, isLow);
  vec3 bone = mix(mix(${rgb(0x4a4a35)}, ${rgb(0x4e4d38)}, isTail), ${rgb(0xb8601c)}, isLow);
  web = mix(web, mix(${rgb(0x47392c)}, ${rgb(0xe2401a)}, isLow), dress * 0.85);
  bone = mix(bone, mix(${rgb(0x26211a)}, ${rgb(0x98240f)}, isLow), dress * 0.85);
  float film = mix(mix(0.66, 0.84, isTail), 0.66, isLow);
  // 背びれは、条の間に暗い斑がにじむ
  web = mix(web, ${rgb(0x4a412c)}, isDorsal * smoothstep(0.5, 0.8, finNoise(vec2(fin.x * 0.9, v * 7.0))) * 0.5);
  // 尾びれは、縁へ向かって暗く、下の縁には橙が差す
  web = mix(web, ${rgb(0x3c3423)}, isTail * smoothstep(0.55, 0.95, v) * 0.55);
  float below = isTail * smoothstep(0.84, 0.95, u);
  web = mix(web, ${rgb(0xf08a34)}, below * mix(0.5, 0.9, dress));
  bone = mix(bone, ${rgb(0xcc6a24)}, below * mix(0.5, 0.9, dress));
  // 胸びれ、腹びれ、尻びれの前の縁は、白くくっきり抜ける。尻びれの後ろ半分は、暗いオリーブに沈む
  float isAnal = 1.0 - step(0.5, abs(kind - 5.0)), wide = mix(0.12, 0.15, isAnal);
  float front = isLow * (1.0 - smoothstep(wide, wide + 0.035, u)) * smoothstep(0.02, 0.16, v);
  float behind = isAnal * smoothstep(0.45, 0.8, u);
  web = mix(web, ${rgb(0x4e5038)}, behind * mix(0.62, 0.3, dress));
  bone = mix(bone, ${rgb(0x3a3a28)}, behind * mix(0.6, 0.3, dress));
  vec3 color = mix(mix(web, bone, ray), ${rgb(0xfffcf2)}, front);
  film = max(max(film, ray * 0.84), max(front * 0.99, behind * 0.78));
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.95 - 0.35 * smoothstep(0.12, 0.5, v)));
  return vec4(color, film);
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.08, 1.0, 0.9) + 0.14 * cos(6.2832 * (glance + vec3(0.0, 0.2, 0.5))); }`;

const { smoothstep } = MathUtils;

export const OSHOROKOMA: FishPlan = {
  key: 'oshorokoma',
  shape: SHAPE,
  // 渓流の最上流に数匹だけいる魚なので、単独の細かさにする
  details: LONE,
  // 尻びれの長さは雌雄でほぼ同じなので、縮めない
  build: { slim: 0.88, low: 0.88, eye: 1.4, grown: [0.6, 1.9], deepen: 0.04, anal: [1, 1], supple: [0.75, 0.35], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.18, gleam: 0.09 },
  scales: { size: 0.0072, shrink: 0.0015 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    // 秋に染まるのは、育った個体の一部
    const spawning = quirk < 0.4;
    return { dress: spawning ? smoothstep(size, 14, 19) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
