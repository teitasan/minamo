import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { CLEFT, SHAPE, TAIL_ROOT } from './form';

/** イワナの色と模様。暗い茶の地に淡い斑が散り、側線から下では橙を帯びる。秋の装いでは、体が黒ずんで腹が橙に染まる */

const SHARED = /* glsl */ `
/** 体側のうろこ。ごく細かい。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.15, 0.014, q.x) * past(0.05, 0.012, q.y);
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
float cheekEdge(float y) { float d = y + 0.012; return 0.142 - (d > 0.0 ? 4.5 : 8.0) * d * d; }
float cheekSeen(float y) { return (1.0 - past(0.034, 0.01, y)) * past(-0.056, 0.008, y); }
/** えらぶたの骨の継ぎ目。上の板と、下の板を分ける */
float coverSeam(vec4 q) { return q.x < cheekEdge(q.y) ? 1.0 : q.y + 0.034 + 0.3 * (q.x - 0.15); }
/** 目の前に2つ並ぶ鼻の穴 */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0325, 0.0135)), size) + ridge(length(q.xy - vec2(0.0385, 0.0155)), size * 0.85); }
/** のど。左右の下あごの骨の間の溝と、えらの膜のひだ */
float throat(vec4 q) {
  float jaw = ridge(q.w - 0.008 - 0.2 * (q.x - 0.012), 0.0022) * past(0.024, 0.008, q.x) * (1.0 - past(0.108, 0.012, q.x));
  float gill = gillGap(q), folds = 0.0;
  for (float i = 1.0; i < 6.0; i++) folds += ridge(gill + 0.0085 * i, 0.0019) * (1.0 - 0.13 * i);
  return max(jaw, folds * past(0.09, 0.01, q.x) * (1.0 - smoothstep(0.042, 0.062, q.w)) * past(0.003, 0.002, q.w));
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.838, 0.872, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.82, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))); }
/** えらの縁は、のどの側では薄い膜になり、陰も淡い */
float beside(vec4 q) { return mix(0.35, 1.0, smoothstep(0.015, 0.06, q.w)); }

/**
 * 散らばる斑。升目を1列ごとにずらし、位置、大きさ、形を崩して、格子に見えないようにする。
 * x は濃さ、y は斑の中心の高さ（側線からの道のり。下が正）、z は一つごとの乱数
 */
vec3 dots(vec4 q, float cell, float salt, vec2 span, vec2 radius, float stretch, float rare) {
  // 尾へ向かって体が細くなるのに合わせ、斑も寄せる
  float shrink = 0.42 * cell, size = cell - shrink * q.x;
  vec2 p = vec2(-log(size) / shrink, q.z / size), base = floor(p);
  float best = -9.0;
  vec3 found = vec3(0.0);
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
    float in_ = 1.0 - length(d) / mix(radius.x, radius.y, fract(r * 7.7));
    if (in_ <= best) continue;
    best = in_;
    found = vec3(in_, high, fract(r * 17.3));
  }
  // 縁は、細かいうろこの形に、わずかにほつれる
  found.x = smoothstep(-0.12, 0.2, best + (noise(q.xz * 560.0) - 0.5) * 0.24);
  return found;
}
/** 体側の大きな斑 */
vec3 flankDots(vec4 q) { return dots(q, 0.0295, 3.0, vec2(-0.044, 0.078), vec2(0.17, 0.275), 0.25, 0.05); }
/** 背の細かい斑。ところどころ伸びて、短い虫食いの筋になる */
vec3 backDots(vec4 q) { return dots(q, 0.0225, 41.0, vec2(-0.2, -0.047), vec2(0.12, 0.22), 1.5, 0.08); }
/** 斑が見える所。腹へ向かって薄れ、頭と尾びれの付け根にはない */
float dotted(vec4 q) { return scaled(q) * past(0.012, 0.006, gillGap(q)) * (1.0 - smoothstep(0.74, 0.85, vLevel)) * (1.0 - smoothstep(0.5, 1.0, tailRoot(q))); }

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
  vec3 eye = mix(vec3(0.008), ${rgb(0x9c8448)}, smoothstep(0.56, 0.66, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** 背の細かいうろこの、金色の点と暗い縁 */
float stipple(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  return mix(1.0, mix(1.0 - 0.24 * deep, 1.0 + 0.12 * deep, smoothstep(0.06, 0.5, plate.y)) * (1.0 + (plate.z - 0.5) * 0.1 * deep), scaled(q));
}
/** 若い頃の横縞の名残。側線をまたぐ、縁のぼけた暗い帯 */
float parr(vec4 q, float broad) {
  float wave = 0.5 + 0.5 * cos((q.x - 0.262) / 0.062 * 6.2832 + (broad - 0.5) * 1.6);
  return smoothstep(0.42, 0.95, wave) * exp(-pow((q.z - 0.002) / 0.032, 2.0)) * past(0.225, 0.015, q.x) * (1.0 - past(0.8, 0.02, q.x));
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
/** ふだんの色。背は暗いオリーブ褐色、体側は灰褐色、腹は白く、脇にうっすら橙が差す */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.07 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x2c2818)}, ${rgb(0x50432c)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x7f6649)}, smoothstep(0.18, 0.44, level));
  color = mix(color, ${rgb(0xaf9173)}, smoothstep(0.44, 0.68, level));
  color = mix(color, ${rgb(0xe2d0a8)}, smoothstep(0.66, 0.8, level));
  color = mix(color, ${rgb(0xf6efe0)}, smoothstep(0.78, 0.92, level));
  // 腹の脇の橙
  color = mix(color, ${rgb(0xe6a75c)}, ridge(level - 0.8, 0.06) * past(0.24, 0.05, q.x) * (1.0 - past(0.8, 0.05, q.x)) * 0.4);
  color *= 1.0 - 0.24 * parr(q, broad);
  color *= stipple(q, 1.0 - 0.75 * smoothstep(0.24, 0.62, level));
  color = mix(color, color * 0.6, ridge(q.z, 0.0011) * scaled(q) * 0.5);
  // 斑。側線より上は黄みのある白、下では橙を帯びるものが混じる
  float where = dotted(q);
  vec3 flank = flankDots(q), back = backDots(q);
  vec3 pale = mix(${rgb(0xe9dfb8)}, ${rgb(0xfff8e2)}, flank.z);
  vec3 warm = mix(${rgb(0xffd894)}, ${rgb(0xffb256)}, flank.z);
  color = mix(color, mix(pale, warm, smoothstep(-0.002, 0.012, flank.y) * step(0.3, fract(flank.z * 5.3))), flank.x * where * 0.94);
  color = mix(color, ${rgb(0xb9ab78)}, back.x * where * 0.74);
  color = faced(q, color, ${rgb(0x322c1b)}, ${rgb(0x70593b)}, ${rgb(0x9f7a4a)}, ${rgb(0xe9dfc8)}, ${rgb(0xd6c599)}, level, mottle);
  color = mix(color, rootColor(q), tailRoot(q) * 0.5);
  return underEye(q, color * shadeAt(q));
}
/** 秋の装い。体は黒ずみ、腹は橙に染まり、体側の下の斑は朱を帯びる */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.08 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x1b1710)}, ${rgb(0x352b1b)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x5a4427)}, smoothstep(0.2, 0.48, level));
  color = mix(color, ${rgb(0x8c5f2c)}, smoothstep(0.46, 0.66, level));
  color = mix(color, ${rgb(0xe87a22)}, smoothstep(0.64, 0.78, level));
  // のどと腹の真ん中は、白く抜ける
  color = mix(color, ${rgb(0xf3d3a4)}, smoothstep(0.9, 0.985, level) * 0.8);
  color = mix(color, ${rgb(0xd9b98a)}, (1.0 - smoothstep(0.22, 0.32, q.x)) * smoothstep(0.66, 0.82, level) * 0.7);
  color *= 1.0 - 0.2 * parr(q, broad);
  color *= stipple(q, 1.0 - 0.75 * smoothstep(0.24, 0.62, level));
  color = mix(color, color * 0.55, ridge(q.z, 0.0011) * scaled(q) * 0.5);
  float where = dotted(q);
  vec3 flank = flankDots(q), back = backDots(q);
  vec3 pale = mix(${rgb(0xdccb98)}, ${rgb(0xf6ebca)}, flank.z);
  vec3 warm = mix(${rgb(0xf58a2c)}, ${rgb(0xf0671c)}, flank.z);
  color = mix(color, mix(pale, warm, smoothstep(-0.006, 0.008, flank.y)), flank.x * where * 0.94);
  color = mix(color, ${rgb(0x97844f)}, back.x * where * 0.72);
  color = faced(q, color, ${rgb(0x1a160f)}, ${rgb(0x43331f)}, ${rgb(0x96612a)}, ${rgb(0xcdb48a)}, ${rgb(0xae9259)}, level, mottle);
  color = mix(color, rootColor(q) * vec3(0.85, 0.66, 0.5), tailRoot(q) * 0.7);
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
    vec3 flesh = mix(mix(${rgb(0x5e5437)}, ${rgb(0x8b7a4e)}, smoothstep(0.2, 0.8, v)), ${rgb(0x4a3a20)}, dress * 0.6);
    return vec4(mix(flesh, mix(${rgb(0xb5a271)}, ${rgb(0xd2823a)}, dress), smoothstep(0.66, 0.92, max(v, u * 0.9))), 0.95);
  }
  // 背びれと尾びれは煤けた褐色で、下のひれは黄みを帯びる。装うと、下のひれが橙に、上は黒ずむ
  vec3 web = mix(mix(${rgb(0x877a58)}, ${rgb(0x8f7f5a)}, isTail), ${rgb(0xb79c62)}, isLow);
  vec3 bone = mix(mix(${rgb(0x4a412b)}, ${rgb(0x54492f)}, isTail), ${rgb(0x7a6336)}, isLow);
  web = mix(web, mix(${rgb(0x4d3a24)}, ${rgb(0xb5642a)}, isLow), dress * 0.85);
  bone = mix(bone, mix(${rgb(0x2a2015)}, ${rgb(0x6b3a1a)}, isLow), dress * 0.85);
  float film = mix(mix(0.66, 0.84, isTail), 0.66, isLow);
  // 背びれは、条の間に暗い斑がにじむ
  web = mix(web, ${rgb(0x4a412c)}, isDorsal * smoothstep(0.5, 0.8, finNoise(vec2(fin.x * 0.9, v * 7.0))) * 0.5);
  // 尾びれは、縁へ向かって暗く、下の縁には橙が差す
  web = mix(web, ${rgb(0x3c3423)}, isTail * smoothstep(0.55, 0.95, v) * 0.55);
  float below = isTail * smoothstep(0.84, 0.95, u);
  web = mix(web, ${rgb(0xd98a3e)}, below * mix(0.5, 0.9, dress));
  bone = mix(bone, ${rgb(0xc07432)}, below * mix(0.5, 0.9, dress));
  // 胸びれ、腹びれ、尻びれの前の縁は、白くくっきり抜ける。すぐ後ろに暗い帯が沿う
  float isAnal = 1.0 - step(0.5, abs(kind - 5.0)), wide = mix(0.09, 0.13, isAnal);
  float front = isLow * (1.0 - smoothstep(wide, wide + 0.035, u)) * smoothstep(0.02, 0.16, v);
  float behind = isLow * smoothstep(wide, wide + 0.05, u) * (1.0 - smoothstep(0.2, 0.42, u));
  web = mix(web, ${rgb(0x3b3120)}, behind * mix(0.5, 0.75, dress));
  bone = mix(bone, ${rgb(0x2f2718)}, behind * 0.6);
  vec3 color = mix(mix(web, bone, ray), ${rgb(0xfffcf2)}, front);
  film = max(max(film, ray * 0.84), max(front * 0.99, behind * 0.78));
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.95 - 0.35 * smoothstep(0.12, 0.5, v)));
  return vec4(color, film);
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.08, 1.0, 0.9) + 0.14 * cos(6.2832 * (glance + vec3(0.0, 0.2, 0.5))); }`;

const { smoothstep } = MathUtils;

export const IWANA: FishPlan = {
  key: 'iwana',
  shape: SHAPE,
  // 渓流で1匹ずつ岩陰に構える魚なので、単独の細かさにする
  details: LONE,
  // 尻びれの長さは雌雄でほぼ同じなので、縮めない
  build: { slim: 0.88, low: 0.88, eye: 1.4, grown: [0.7, 2.2], deepen: 0.04, anal: [1, 1], supple: [0.75, 0.35], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.16, gleam: 0.05 },
  scales: { size: 0.0072, shrink: 0.0015 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    // 秋に染まるのは、育った個体の一部
    const spawning = quirk < 0.4;
    return { dress: spawning ? smoothstep(size, 17, 23) : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) };
  },
};
