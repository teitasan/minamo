import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** マハゼの色と模様。砂に紛れる淡い黄褐色に、暗い斑が体側に一列に並び、背びれと尾びれの上側に点の列が入る */

const { eye, lip } = SHAPE;

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.004, gillGap(q)); }
/** 体のうろこ。うなじにもあるが、ほおと胸にはない */
float scaled(vec4 q) {
  float nape = past(0.185, 0.016, q.x) * past(0.03, 0.01, q.y);
  float breast = (1.0 - smoothstep(0.29, 0.38, q.x)) * (1.0 - smoothstep(0.026, 0.044, q.w));
  return max(past(0.012, 0.006, gillGap(q)), nape) * (1.0 - breast);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.79, 0.816, q.x + 3.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
/** 目の縁からの隔たり。側線の線を目の中心に通してあるので、肌をたどった道のりで測れる。1 が目の縁 */
float eyeFar(vec4 q) { return length(vec2(q.x - ${num(eye.s)}, q.z)) / ${num(eye.radius)}; }
/** ほおとえらぶたの境 */
float cheekEdge(float y) { float d = y + 0.012; return 0.178 - (d > 0.0 ? 6.0 : 11.0) * d * d; }
/** 下あごの骨の縁。腹の真ん中からの道のりで、先では左右が合わさる */
float chinAt(float s) { return 0.042 * sqrt(clamp((s - 0.02) / 0.1, 0.0, 1.0)); }
/** 下唇にかぶさる、幅の広い上唇 */
float lipTop(float s) { return mix(0.0072, 0.0118, smoothstep(0.0, 0.05, s)); }
float upperLip(vec4 q) {
  float above = overLip(q);
  return past(0.0, 0.0014, above) * (1.0 - past(lipTop(q.x), 0.0013, above)) * (1.0 - past(${num(lip.end + 0.004)} - 90.0 * (above - 0.004) * (above - 0.004), 0.0025, q.x));
}
float lowerLip(vec4 q) {
  float below = -overLip(q);
  return past(0.0, 0.0014, below) * (1.0 - past(0.007, 0.0015, below)) * mouth(q);
}
/** えらの膜のひだ。のどの両わきに、あごの縁に沿って弧を描いて並ぶ。x は何本目か、y は見える濃さ */
vec2 folds(vec4 q) {
  float across = (q.w - 0.011 - 0.2 * max(0.0, 0.19 - q.x)) / 0.0115;
  return vec2(across + (noise(vec2(q.x * 21.0, 3.0)) - 0.5) * 0.3, past(0.12, 0.02, q.x) * (1.0 - past(0.224, 0.012, q.x)) * past(0.0, 0.15, across) * (1.0 - past(2.1, 0.2, across)));
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.4, t) * (1.0 - smoothstep(0.5, 1.0, t)); }
/** 鼻の穴。前は短い管、後ろは目の手前のくぼみ */
float nostrils(vec4 q, float wide) { return ridge(length(q.xy - vec2(0.05, 0.0165)), wide) + ridge(length(q.xy - vec2(0.074, 0.029)), wide * 0.85); }

/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float h = (1.0 - tailRoot(q)) * on * 0.00055 * plate.x * smoothstep(0.0, 0.22, plate.y);
  float gill = gillGap(q), side = smoothstep(0.018, 0.045, q.w) * (1.0 - past(0.026, 0.012, q.y));
  h -= 0.0012 * ridge(gill - 0.003, 0.0034) * side;
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.0034) * (1.0 - past(0.018, 0.01, q.y)) * past(0.045, 0.01, q.w);
  float above = overLip(q);
  h += 0.0012 * upperLip(q) + 0.0007 * lowerLip(q);
  h -= 0.0022 * ridge(above, 0.002) * mouth(q);
  h -= 0.0009 * ridge(above - lipTop(q.x) - 0.001, 0.002) * (1.0 - past(${num(lip.end)}, 0.006, q.x));
  h -= 0.0006 * ridge(above + 0.0085, 0.002) * mouth(q);
  // 下あごの骨の縁と、のどのひだ
  float under = smoothstep(0.0, -0.012, above) * smoothstep(0.02, 0.036, q.x) * (1.0 - past(0.19, 0.02, q.x));
  h -= 0.0009 * under * ridge(q.w - chinAt(q.x), 0.0024);
  vec2 fold = folds(q);
  h += 0.001 * foldAt(fold.x) * fold.y;
  h -= 0.0014 * min(1.0, nostrils(q, 0.0021));
  h += 0.0008 * ridge(length(q.xy - vec2(0.047, 0.0175)), 0.0024);
  // うなじの真ん中の浅い溝
  h -= 0.0006 * ridge(vLevel, 0.03) * past(0.115, 0.01, q.x) * (1.0 - past(0.2, 0.03, q.x));
  float far = eyeFar(q);
  h -= 0.0006 * ridge(far - 1.22, 0.12);
  // 目は頭の上寄りにあるので、目の下の肌に描いた目が空を映して白けないように、下を向かせる
  h -= 0.6 * q.z * exp(-0.3 * far * far);
  return h + (1.0 - on) * 0.00035 * (cloud(q.xz * 190.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。体側の下半分だけが、うろこごとに青白く光る */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.54, mix(0.54, 0.4, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.4, 0.66, vLevel);
  rough = mix(0.68, rough, smoothstep(1.2, 2.0, eyeFar(q)));
  return vec2(mix(rough, 0.6, tailRoot(q)), (1.0 - tailRoot(q)) * flank * mix(0.4, 0.45 + 0.4 * plate.z, on));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float above = overLip(q), side = smoothstep(0.018, 0.045, q.w) * (1.0 - past(0.026, 0.012, q.y));
  float shade = 1.0 - 0.45 * ridge(gillGap(q) - 0.0035, 0.004) * side;
  shade *= 1.0 - 0.18 * ridge(q.x - cheekEdge(q.y), 0.0036) * (1.0 - past(0.018, 0.01, q.y)) * past(0.045, 0.01, q.w);
  shade *= 1.0 - 0.8 * ridge(above, 0.002) * mouth(q);
  shade *= 1.0 - 0.34 * ridge(above - lipTop(q.x) - 0.001, 0.002) * (1.0 - past(${num(lip.end)}, 0.006, q.x));
  shade *= 1.0 - 0.24 * ridge(above + 0.0085, 0.0022) * mouth(q);
  float under = smoothstep(0.0, -0.012, above) * smoothstep(0.02, 0.036, q.x) * (1.0 - past(0.19, 0.02, q.x));
  shade *= 1.0 - 0.3 * under * ridge(q.w - chinAt(q.x), 0.0028);
  vec2 fold = folds(q);
  shade *= 1.0 - 0.24 * (1.0 - smoothstep(0.0, 0.45, foldAt(fold.x))) * fold.y;
  shade *= 1.0 - 0.7 * min(1.0, nostrils(q, 0.0017));
  shade *= mix(0.55, 1.0, smoothstep(0.92, 1.25, eyeFar(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  // 目のあたりは上を向いていて横からは縦につぶれるので、低めに、縦長に描く
  float gap = length(vec2(q.x - ${num(eye.s)}, (q.z - 0.0035) * 0.86)) / ${num(eye.radius)};
  vec3 eye = mix(vec3(0.01), ${rgb(0xb39c62)}, smoothstep(0.42, 0.5, gap));
  return mix(eye, color, smoothstep(0.56, 0.7, gap));
}

/** 体側に一列に並ぶ斑。横長で、間隔も大きさも揃えない。中ほど正、縁が 0。at は（s, 側線からの道のり） */
float blots(vec2 at) {
  float found = -1.0;
  for (float i = 0.0; i < 9.0; i++) {
    float r = hash(vec2(i, 4.0)), r2 = hash(vec2(i, 9.0)), r3 = hash(vec2(i, 15.0));
    float x = 0.292 + i * 0.0605 + (r - 0.5) * 0.034;
    float slim = 1.0 - 0.32 * smoothstep(0.4, 0.78, x);
    vec2 d = at - vec2(x, 0.004 + (r2 - 0.5) * 0.012);
    d.x += d.y * (r3 - 0.5) * 1.6;
    d /= vec2(0.027, 0.0165) * slim * (0.62 + 0.62 * vec2(r3, r));
    found = max(found, 1.0 - length(d));
  }
  return found;
}
/** 背をまたぐ小さな斑。背びれの付け根に沿って並ぶ */
float saddles(vec4 q) {
  float found = -1.0;
  for (float i = 0.0; i < 9.0; i++) {
    float r = hash(vec2(i, 21.0)), r2 = hash(vec2(i, 27.0));
    float x = 0.272 + i * 0.0625 + (r - 0.5) * 0.05;
    found = max(found, 1.0 - length(vec2((q.x - x) / (0.009 + 0.014 * r2), vLevel / (0.09 + 0.12 * r))));
  }
  return found;
}
/** 散る細かい暗点。size は升の細かさ、many は点の入る升の割合 */
float flecks(vec2 at, float size, float many) {
  vec2 p = at * mat2(0.91, 0.41, -0.41, 0.91) * size, cell = floor(p);
  vec2 jitter = vec2(hash(cell), hash(cell + 5.0)) - 0.5;
  float wide = 0.2 + 0.2 * hash(cell + 17.0);
  return (1.0 - smoothstep(wide * 0.6, wide * 1.3, length((fract(p) - 0.5 - jitter * 0.5) * vec2(0.8, 1.15)))) * step(1.0 - many, hash(cell + 11.0));
}
/** 頭の横の、目から上唇へ下りる薄い筋と、ほおを横切る筋 */
float streaks(vec4 q) {
  float wave = (cloud(q.xz * 80.0) - 0.5) * 0.008;
  float nose = ridge(q.y - 0.0215 + (0.09 - q.x) * 0.5 + wave, 0.0024) * past(0.03, 0.006, q.x) * (1.0 - past(0.088, 0.004, q.x));
  float cheek = ridge(q.y - 0.004 + (q.x - 0.13) * 0.3 + wave, 0.0032) * past(0.118, 0.01, q.x) * (1.0 - past(0.2, 0.016, q.x));
  return max(nose, cheek * 0.7);
}

vec3 plainColor(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * vec2(170.0, 190.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.06;
  float head = headBone(q) * (1.0 - on);
  // 背は砂の色、体側は淡く、腹は白い
  vec3 color = mix(${rgb(0x847253)}, ${rgb(0xa3916b)}, smoothstep(0.02, 0.24, level));
  color = mix(color, ${rgb(0xbfb08b)}, smoothstep(0.26, 0.48, level));
  color = mix(color, ${rgb(0xd8cfb6)}, smoothstep(0.54, 0.72, level));
  color = mix(color, ${rgb(0xf1ecdf)}, smoothstep(0.72, 0.88, level));
  color = mix(color, mix(${rgb(0x85714f)}, ${rgb(0xb09c74)}, smoothstep(0.2, 0.7, level + (mottle - 0.5) * 0.6)), head * (1.0 - smoothstep(0.62, 0.8, vLevel)) * 0.8);
  // うろこの縁は、わずかに暗い
  float tone = (0.96 + 0.08 * plate.z) * mix(0.92, 1.04, smoothstep(0.26, 0.7, plate.x)) * mix(0.8, 1.0, smoothstep(0.0, 0.2, plate.y));
  color *= mix(1.0, tone, on * (1.0 - 0.6 * smoothstep(0.66, 0.86, level)));
  // 斑は、暗いうろこの寄り集まり。縁をうろこの形に欠けさせ、中にも地の色を残す
  vec2 shift = vec2((plate.x - 0.5) * 1.48, plate.w) * scaleSize(q.x) * 0.7 * on;
  float ragged = (cloud(q.xz * vec2(72.0, 104.0)) - 0.5) * 2.0 + (plate.z - 0.5) * 0.7 * on;
  float body = max(on, past(0.2, 0.02, q.x) * past(0.016, 0.012, q.y));
  float side = smoothstep(0.02, 0.45, blots(q.xz - shift) + ragged);
  float back = smoothstep(0.0, 0.5, saddles(q) + ragged * 0.9);
  color = mix(color, ${rgb(0x43331f)}, body * side * 0.86 * (1.0 - smoothstep(0.72, 0.84, vLevel)));
  color = mix(color, ${rgb(0x4d3b24)}, body * back * 0.6);
  // 斑の間も、かすれた暗い帯でところどころつながる
  float band = ridge(q.z - 0.004, 0.012) * smoothstep(0.5, 0.68, cloud(vec2(q.x * 46.0, q.z * 120.0 + 5.0) - shift * 60.0));
  color = mix(color, ${rgb(0x5a472c)}, body * band * 0.55);
  // 腹に近い体側に、筋肉の節が薄い山形に透ける
  float seam = abs(fract((q.x - abs(q.z - 0.012) * 0.55) * 42.0) - 0.5);
  color *= 1.0 - 0.11 * on * smoothstep(0.16, 0.0, seam) * smoothstep(0.46, 0.62, vLevel) * past(0.36, 0.06, q.x);
  // 背から体側の上半分に、細かい暗点が散る
  float upper = 1.0 - smoothstep(0.34, 0.6, vLevel + (mottle - 0.5) * 0.2);
  color = mix(color, ${rgb(0x56442b)}, body * upper * max(flecks(q.xz, 120.0, 0.5), flecks(q.xz + 0.31, 74.0, 0.3)) * 0.62);
  // 体側の下のほうは、うろこが薄い青紫に光る
  color = mix(color, ${rgb(0xa9aec0)}, on * ridge(vLevel - 0.68, 0.1) * smoothstep(0.3, 0.8, plate.z) * 0.4);
  // 頭の上と、ほおの上半分にも細かい点。あごの下は淡い
  float crown = head * (1.0 - smoothstep(0.42, 0.66, vLevel)) * smoothstep(0.02, 0.05, q.x);
  color = mix(color, ${rgb(0x4e3c25)}, crown * max(flecks(q.xz, 135.0, 0.55), smoothstep(0.52, 0.66, mottle) * 0.75) * 0.62);
  // えらぶたの上と目の下に、くすんだ暗い所がある
  float dusk = max(ridge(length((q.xy - vec2(0.212, 0.004)) * vec2(1.0, 1.3)), 0.022), ridge(length((q.xy - vec2(0.112, -0.004)) * vec2(1.1, 0.8)), 0.015));
  color = mix(color, ${rgb(0x6a5538)}, head * dusk * smoothstep(0.26, 0.5, mottle * 0.6 + fine * 0.4) * 0.8);
  color = mix(color, ${rgb(0x9f9170)}, head * smoothstep(0.62, 0.74, vLevel) * past(0.014, 0.012, q.w) * smoothstep(0.42, 0.68, fine) * 0.36);
  // のどから腹びれの前は、血の色がわずかに透ける
  color = mix(color, ${rgb(0xe2c4a8)}, ridge(q.x - 0.225, 0.05) * smoothstep(0.8, 0.95, vLevel) * 0.45);
  color = mix(color, mix(${rgb(0xb2a88f)}, ${rgb(0x80735b)}, smoothstep(0.35, 0.65, mottle)), upperLip(q) * 0.9);
  color = mix(color, ${rgb(0xded6c2)}, lowerLip(q) * 0.7);
  color = mix(color, ${rgb(0x5c472d)}, streaks(q) * 0.75);
  // 尾の付け根の、暗い斑
  color = mix(color, ${rgb(TAIL_ROOT)}, tailRoot(q) * 0.8);
  color = mix(color, ${rgb(0x45351f)}, ridge(length((q.xy - vec2(0.796, 0.002)) * vec2(1.0, 0.85)), 0.0125) * 0.7);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  // 瞳を金色の細い輪が囲み、その外は、頭と同じ褐色のまだら。上は暗い
  vec3 iris = mix(${rgb(0x6d5c3d)}, ${rgb(0xa8956a)}, 0.5 + 0.5 * sin(angle * 9.0 + sin(angle * 4.0) * 2.0));
  iris = mix(iris, ${rgb(0x3f3423)}, smoothstep(0.1, 0.9, sin(angle)) * 0.75);
  vec3 color = mix(${rgb(0xe6d08c)}, iris, smoothstep(0.6, 0.7, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.52, r));
  return mix(color, ${rgb(0x5a4a30)}, smoothstep(0.95, 1.25, r));
}`;

const FINS = /* glsl */ `
/** 条の上に並ぶ暗い点の列。rows は列の数、tilt は列の傾き。細かすぎて見分けられない遠さでは、平均の濃さへ溶かす */
float beads(vec4 fin, float rows, float tilt) {
  float ray = floor(fin.x + 0.5), at = fin.y * rows + fin.w * tilt + (finHash(vec2(ray, fin.z + 2.0)) - 0.5) * 0.3;
  float spot = smoothstep(0.34, 0.2, abs(fract(at) - 0.5)) * smoothstep(0.4, 0.16, abs(fin.x - ray));
  float blur = smoothstep(0.3, 0.8, max(fwidth(fin.y) * rows, fwidth(fin.x)));
  return mix(spot, 0.24, blur) * smoothstep(0.02, 0.1, fin.y);
}
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isSpiny = 1.0 - step(0.5, kind), isSoft = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isDisc = 1.0 - step(0.5, abs(kind - 4.0)), isAnal = step(4.5, kind);
  float isBack = max(isSpiny, isSoft);
  // 尾びれは、上の3分の2だけに点の列があり、下は無地で灰色がかる
  float plainTail = isTail * smoothstep(0.6, 0.72, u);
  vec3 web = mix(${rgb(0xdcd3b8)}, ${rgb(0xd9cba6)}, max(isTail, isPectoral));
  web = mix(web, ${rgb(0xe3cf98)}, isAnal * 0.8);
  vec3 bone = mix(${rgb(0xa8967a)}, ${rgb(0xb7a67f)}, max(isPectoral, isAnal));
  web = mix(web, ${rgb(0x6f6b5c)}, plainTail);
  bone = mix(bone, ${rgb(0x5c5749)}, plainTail);
  float dots = isBack * beads(fin, mix(4.6, 5.4, isSpiny), 0.8) + isTail * (1.0 - plainTail) * beads(fin, 9.0, 0.0);
  // 第1背びれの後ろの端に、黒い斑が1つ。若い魚で濃く、育つと点の列に紛れる
  dots = max(dots, isSpiny * mix(1.0, 0.4, vGrown) * smoothstep(1.0, 0.55, length(vec2((u - 0.84) / 0.18, (v - 0.52) / 0.4))));
  vec3 color = mix(mix(web, bone, ray), ${rgb(0x3d2d1c)}, min(1.0, dots) * 0.9);
  float film = 0.3 * isBack + 0.5 * isTail + 0.28 * isPectoral + 0.36 * isAnal + 0.3 * plainTail;
  float thick = max(max(film, ray * 0.62), min(1.0, dots) * 0.86);
  // 吸盤は、縁の厚い白っぽい皿
  vec3 cup = mix(${rgb(0xbfc0b8)}, ${rgb(0xd9d8cd)}, max(ray * 0.7, smoothstep(0.8, 0.9, v)));
  return mix(vec4(color, thick), vec4(cup, max(0.5, smoothstep(0.78, 0.9, v) * 0.7)), isDisc);
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.94, 0.97, 1.1), vec3(1.06, 1.02, 0.94), glance); }`;

export const MAHAZE: FishPlan = {
  key: 'mahaze',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.9, low: 0.88, eye: 1.28, grown: [0.45, 1.3], deepen: 0, anal: [1, 1], supple: [0.78, 0.38], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.12, gleam: 0.1 },
  scales: { size: 0.0182, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  look: (_, quirk) => ({ dress: 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
