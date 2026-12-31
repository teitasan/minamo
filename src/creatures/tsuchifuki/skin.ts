import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BARBEL, PECTORAL, SHAPE, TAIL_ROOT } from './form';

/** ツチフキの色と模様。泥に紛れる黄褐色の体に、丸い暗い斑が側線に沿って並び、うろこごとに濃淡が入り混じる。繁殖期の雄は背びれが大きく伸びる */

const { eye } = SHAPE;

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 体側のうろこ。頭と、平たい胸にはない */
float scaled(vec4 q) {
  float nape = past(0.186, 0.01, q.x) * past(0.046, 0.01, q.y);
  float breast = (1.0 - smoothstep(0.3, 0.42, q.x)) * (1.0 - smoothstep(0.03, 0.05, q.w));
  return max(past(0.006, 0.003, gillGap(q)), nape) * (1.0 - breast);
}
/** えらぶたの手前の骨の縁 */
float cheekEdge(float y) { float d = y + 0.004; return 0.152 - (d > 0.0 ? 5.0 : 9.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.034, 0.009, q.y)) * past(0.05, 0.01, q.w) * headBone(q); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { float d = q.y - 0.009; return smoothstep(0.795, 0.83, q.x + 5.0 * d * d + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))); }
/** 下から見た口。蹄の形の溝が、前を厚い上唇、内側を下唇の肉の座に分ける。負が溝の外 */
float hoof(vec4 q) { return (q.x - 0.019 - 26.0 * q.w * q.w) / sqrt(1.0 + pow(52.0 * q.w, 2.0)); }
/** 口の座が続く所。口角より後ろと、あごの横には出ない */
float hoofOn(vec4 q) { return (1.0 - past(0.047, 0.004, q.x)) * (1.0 - past(0.034, 0.004, q.w)); }
/** 上唇。鼻先の裏から口角まで、ひげの付け根へ続く厚い帯 */
float upperLip(vec4 q) { return (1.0 - past(0.0, 0.001, hoof(q))) * past(-0.0135, 0.002, hoof(q)) * hoofOn(q); }
/** 下唇の、丸い肉の座 */
float pad(vec4 q) { return past(0.001, 0.0012, hoof(q)) * (1.0 - past(0.038, 0.003, q.x + 6.0 * q.w * q.w)) * hoofOn(q); }
/** 鼻の穴。額の段のすぐ手前に、前後に2つ */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0345, 0.0105)), size) + ridge(length(q.xy - vec2(0.043, 0.0135)), size * 0.9); }
/** うろこ1枚の中心の、前後の位置と側線からの道のり。模様の縁を、うろこの形に切りそろえる */
vec2 seat(vec4 q, vec4 plate) {
  float size = scaleSize(q.x);
  return vec2(q.x - (plate.x * 2.0 - 1.0) * 0.74 * size, q.z - plate.w * size);
}
/** のどのひだ。左右のえらの膜が、真ん中の1点から放射状に折り重なる */
vec2 folds(vec4 q) {
  float turn = atan(q.w + 0.002, 0.172 - q.x);
  float wave = (noise(vec2(q.x * 26.0, 3.0)) - 0.5) * 0.3;
  float on = past(0.086, 0.028, q.x) * (1.0 - past(0.146 - 0.5 * max(0.0, q.w - 0.03), 0.016, q.x)) * (1.0 - past(0.052, 0.008, q.w));
  return vec2(turn * 5.2 + wave, on);
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.45, t) * (1.0 - smoothstep(0.55, 1.0, t)); }
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float h = (1.0 - tailRoot(q)) * on * 0.0007 * plate.x * smoothstep(0.0, 0.18, plate.y) * smoothstep(0.1, 0.42, plate.x);
  h += on * 0.0005 * ridge(q.z, 0.0015) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  float gill = gillGap(q);
  h -= 0.0012 * ridge(gill - 0.003, 0.0036) * (1.0 - past(0.05, 0.01, q.y)) * past(0.003, 0.004, q.w);
  h -= 0.0007 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q);
  h -= 0.0022 * ridge(hoof(q), 0.0019) * hoofOn(q);
  h += 0.0012 * upperLip(q) + 0.0010 * pad(q);
  h -= 0.0009 * ridge(hoof(q) + 0.0145, 0.0018) * hoofOn(q);
  h -= 0.0012 * min(1.0, nostril(q, 0.0026));
  // 鼻の穴の間に立つ皮のひだ
  h += 0.0008 * ridge(length(q.xy - vec2(0.0388, 0.0135)), 0.002);
  h -= 0.0006 * ridge(eyeGap(q) - 1.2, 0.09);
  // 目は頭の上寄りにあるので、目の下の肌に描いた目が空を映して白けないように、下を向かせる
  h += 0.7 * (q.y - ${num(eye.y)}) * exp(-0.6 * pow(eyeGap(q), 2.0));
  vec2 fold = folds(q);
  h += 0.0009 * foldAt(fold.x) * fold.y;
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。背は砂のようにつやが鈍く、体側の下半分だけが光る */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.5, mix(0.52, 0.36, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.36, 0.58, vLevel) * (1.0 - 0.35 * smoothstep(0.8, 0.95, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.1, 0.03, q.x);
  rough = mix(0.7, rough, smoothstep(0.9, 1.3, eyeGap(q)));
  return vec2(mix(rough, 0.5, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.5 + 0.5 * plate.z) + cover * 0.6));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.004, 0.0045) * (1.0 - past(0.05, 0.012, q.y)) * past(0.003, 0.004, q.w);
  shade *= 1.0 - 0.3 * ridge(q.x - cheekEdge(q.y), 0.0034) * cheekSeen(q);
  shade *= 1.0 - 0.72 * ridge(hoof(q), 0.0018) * hoofOn(q);
  shade *= 1.0 - 0.34 * ridge(hoof(q) + 0.0145, 0.0018) * hoofOn(q);
  shade *= 1.0 - 0.8 * min(1.0, nostril(q, 0.0022));
  shade *= mix(0.5, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  vec2 fold = folds(q);
  shade *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.5, foldAt(fold.x))) * fold.y;
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xb39a5c)}, smoothstep(0.56, 0.66, gap));
  return mix(eye, color, smoothstep(0.82, 0.95, gap));
}
/** 散る黒い点。size は升の細かさ、many は点の入る升の割合 */
float flecks(vec2 at, float size, float many) {
  vec2 p = at * mat2(0.91, 0.41, -0.41, 0.91) * size, cell = floor(p);
  vec2 jitter = vec2(hash(cell), hash(cell + 5.0)) - 0.5;
  float wide = 0.2 + 0.2 * hash(cell + 17.0);
  return (1.0 - smoothstep(wide * 0.6, wide * 1.3, length((fract(p) - 0.5 - jitter * 0.5) * vec2(0.8, 1.15)))) * step(1.0 - many, hash(cell + 11.0));
}
/** 体側の、側線に沿って並ぶ丸い斑。尾の付け根まで8つ。at は（s, 側線からの道のり） */
float blots(vec2 at) {
  float found = -1.0;
  for (float i = 0.0; i < 8.0; i++) {
    float r = hash(vec2(i, 4.0)), r2 = hash(vec2(i, 9.0)), r3 = hash(vec2(i, 15.0));
    vec2 d = at - vec2(0.262 + i * 0.0735 + (r - 0.5) * 0.02, -0.002 + (r2 - 0.5) * 0.008);
    found = max(found, 1.0 - length(d / (vec2(0.0175, 0.021) * (0.86 + 0.3 * vec2(r3, r)))));
  }
  return found;
}
/** 背をまたぐ斑。背びれの前、付け根、後ろに並ぶ */
float saddles(vec4 q) {
  float found = -1.0;
  for (float i = 0.0; i < 6.0; i++) {
    float r = hash(vec2(i, 21.0)), r2 = hash(vec2(i, 27.0));
    float x = 0.21 + i * 0.106 + (r - 0.5) * 0.03;
    found = max(found, 1.0 - length(vec2((q.x - x) / (0.021 + 0.01 * r2), vLevel / (0.2 + 0.14 * r))));
  }
  return found;
}
/** 目から鼻先へ下りる暗い筋 */
float streak(vec4 q) {
  float wave = (cloud(q.xz * 80.0) - 0.5) * 0.008;
  return ridge(q.y - 0.026 + (0.075 - q.x) * 0.42 + wave, 0.0068) * past(0.008, 0.005, q.x) * (1.0 - past(0.08, 0.006, q.x));
}

vec3 plainColor(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0)), fine = cloud(q.xz * vec2(170.0, 190.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.06;
  float head = headBone(q) * (1.0 - on);
  // 背は泥の色。体側は黄褐色で、平たい腹だけが淡い
  vec3 color = mix(${rgb(0x4a3c20)}, ${rgb(0x78653a)}, smoothstep(0.02, 0.24, level));
  color = mix(color, ${rgb(0xa8935f)}, smoothstep(0.24, 0.42, level));
  color = mix(color, ${rgb(0xcdbd92)}, smoothstep(0.52, 0.72, level));
  color = mix(color, ${rgb(0xfbf4e2)}, smoothstep(0.76, 0.9, level));
  // うろこの縁は暗い
  float web = max(1.0 - smoothstep(0.07, 0.24, plate.y), 0.8 * (1.0 - smoothstep(0.34, 0.6, plate.x)));
  color = mix(color, ${rgb(0x4a3a1d)}, web * on * (1.0 - tailRoot(q)) * mix(0.6, 0.0, smoothstep(0.42, 0.76, level)));
  color *= 1.0 + 0.12 * (plate.z - 0.5) * on * (1.0 - smoothstep(0.5, 0.76, vLevel));
  // 大きな斑。縁をうろこの形に欠けさせ、中にも地の色を残す
  vec2 at = mix(q.xz, seat(q, plate), 0.8 * on);
  float ragged = (cloud(q.xz * vec2(70.0, 90.0)) - 0.5) * 1.5 + (plate.z - 0.5) * 0.5 * on;
  float body = max(on, past(0.2, 0.02, q.x) * past(0.02, 0.012, q.y)) * (1.0 - tailRoot(q));
  float back = smoothstep(0.0, 0.62, saddles(q) + ragged * 0.95);
  float side = smoothstep(0.02, 0.4, blots(at) + ragged * 0.6);
  color = mix(color, ${rgb(0x2c2313)}, body * back * 0.7);
  color = mix(color, ${rgb(0x2a2114)}, body * side * 0.88 * (1.0 - smoothstep(0.66, 0.8, vLevel)));
  // うろこの1枚ごとに、暗い縁と明るい真ん中が入り混じる
  float upperBody = body * on * (1.0 - smoothstep(0.6, 0.78, vLevel));
  float heart = 1.0 - smoothstep(0.16, 0.44, length(vec2(plate.x - 0.62, plate.w)));
  color = mix(color, ${rgb(0xdccb9c)}, upperBody * heart * mix(0.25, 1.0, smoothstep(0.3, 0.9, plate.z)) * (1.0 - 0.85 * max(side, back)) * 0.36);
  float corner = max(smoothstep(0.2, 0.42, abs(plate.w)) * smoothstep(0.8, 0.5, plate.x), 1.0 - smoothstep(0.42, 0.6, plate.x));
  color = mix(color, ${rgb(0x271b0b)}, upperBody * corner * smoothstep(0.3, 0.5, fract(plate.z * 7.0) * 0.5 + mottle * 0.7) * 0.9);
  // 斑の間にも、うろこ数枚ぶんの黒ずみが不揃いに散る
  float stain = smoothstep(0.5, 0.62, cloud(at * vec2(62.0, 84.0) + 9.0) + (plate.z - 0.5) * 0.16);
  color = mix(color, ${rgb(0x2d210f)}, upperBody * stain * mix(0.62, 0.4, smoothstep(0.2, 0.6, vLevel)));
  // 頭。上は暗い褐色、頬は銀白に金色が差し、下は白い
  float crown = smoothstep(0.004, 0.03, q.y - 0.2 * (q.x - 0.07) + (mottle - 0.5) * 0.02);
  vec3 face = mix(mix(${rgb(0xb39c66)}, ${rgb(0xd0be92)}, smoothstep(0.03, 0.14, q.x)), ${rgb(0x5f4d29)}, crown);
  face = mix(face, ${rgb(0xcfa94e)}, past(0.13, 0.02, q.x) * smoothstep(0.46, 0.66, broad) * ridge(q.y - 0.006, 0.024) * 0.5);
  face = mix(${rgb(0xf3ece2)}, face, smoothstep(-0.007, 0.008, q.y + 0.034 + (mottle - 0.5) * 0.012));
  color = mix(color, face, head);
  // 鼻先から頭の上、ほおまで細かい点が散る。えらぶたには大きな暗い斑
  // 鼻先の端は絵が縦に引き伸ばされるので、点を打たない
  float upper = head * smoothstep(-0.036, -0.02, q.y) * past(0.014, 0.008, q.x);
  color = mix(color, ${rgb(0x3a2d18)}, upper * max(max(flecks(q.xz, 92.0, 0.3), flecks(q.xz + 0.31, 150.0, 0.36)) * 0.85, crown * smoothstep(0.5, 0.64, fine) * 0.55));
  // ほおの上半分は、点の間も雲のようにくすむ
  color = mix(color, ${rgb(0x6a5836)}, upper * smoothstep(0.44, 0.62, mottle) * smoothstep(-0.022, 0.012, q.y) * 0.62);
  color = mix(color, ${rgb(0x221809)}, head * streak(q) * smoothstep(0.16, 0.42, mottle * 0.5 + fine * 0.5) * 0.92);
  float cover = ridge(length((q.xy - vec2(0.19, 0.012)) * vec2(1.0, 0.8)), 0.021);
  color = mix(color, ${rgb(0x352b1b)}, head * smoothstep(0.3, 0.52, cover * (0.1 + 1.0 * mottle + 0.5 * fine)) * 0.8);
  // 平たい腹には、筋肉の節が薄い山形に透け、内臓のあたりが青白くくすむ
  float belly = smoothstep(0.86, 0.96, vLevel) * past(0.24, 0.03, q.x);
  float knot = abs(fract((q.x + q.w * 0.5) * 40.0) - 0.5);
  color *= 1.0 - 0.1 * belly * smoothstep(0.2, 0.0, knot) * smoothstep(0.004, 0.02, q.w);
  color = mix(color, ${rgb(0xcfd3d0)}, belly * (1.0 - past(0.5, 0.08, q.x)) * smoothstep(0.35, 0.65, broad) * 0.55);
  // のどは、血の色がわずかに透ける
  color = mix(color, ${rgb(0xe6c9bd)}, ridge(q.x - 0.115, 0.05) * smoothstep(0.86, 0.97, vLevel) * 0.42);
    color = mix(color, ${rgb(0xf6dcc6)}, max(upperLip(q) * smoothstep(-0.03, -0.038, q.y), pad(q)) * 0.92);
  color = mix(color, rootColor(q), tailRoot(q) * 0.7);
  // 尾びれの付け根の、暗い斑
  color = mix(color, ${rgb(0x33291a)}, ridge(length((q.xy - vec2(0.795, 0.0095)) * vec2(1.0, 0.8)), 0.0115) * 0.7);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 瞳を金色の細い輪が囲み、その外は暗い褐色。上から目立たない
  vec3 iris = mix(${rgb(0x4d4029)}, ${rgb(0x8d7844)}, 0.5 + 0.5 * sin(angle * 9.0 + sin(angle * 4.0) * 2.0));
  iris = mix(iris, ${rgb(0x2c2415)}, smoothstep(0.1, 0.9, sin(angle)) * 0.8);
  vec3 color = mix(${rgb(0xf0cf6e)}, iris, smoothstep(0.58, 0.68, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.51, r));
  return mix(color, ${rgb(0x3d3220)}, smoothstep(0.95, 1.25, r));
}`;

const FINS = /* glsl */ `
/** 条の上に並ぶ黒い点の列。rows は列の数。細かすぎて見分けられない遠さでは、平均の濃さへ溶かす */
float beads(vec4 fin, float rows, float tilt) {
  float ray = floor(fin.x + 0.5), seed = finHash(vec2(ray, fin.z + 2.0));
  float at = fin.y * rows + fin.w * tilt + (seed - 0.5) * 0.22;
  float cell = finHash(vec2(ray * 3.0 + fin.z, floor(at)));
  float spot = smoothstep(0.36, 0.22, abs(fract(at) - 0.5) * mix(0.85, 1.35, cell)) * smoothstep(0.38, 0.16, abs(fin.x - ray)) ;
  float blur = smoothstep(0.3, 0.8, max(fwidth(fin.y) * rows, fwidth(fin.x)));
  return mix(spot, 0.26, blur) * smoothstep(0.03, 0.12, fin.y);
}
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 口角のひげ
  if (abs(kind - ${num(BARBEL.kind)}) < 0.08) return vec4(mix(${rgb(0xdcb878)}, ${rgb(0xf6ecd6)}, smoothstep(0.05, 0.5, v)), 1.0);
  float isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPectoral = 1.0 - step(0.08, abs(kind - ${num(PECTORAL)})), isPelvic = 1.0 - step(0.08, abs(kind - 4.0));
  float isPaired = max(isPectoral, isPelvic);
  // 膜は透け、胸びれと腹びれだけが付け根から橙褐色を帯びる
  float warm = isPaired * (1.0 - 0.75 * smoothstep(0.3, 1.0, v)) * mix(0.7, 1.0, isPectoral);
  vec3 web = mix(${rgb(0xdccfa2)}, ${rgb(0xc08f4a)}, warm);
  vec3 bone = mix(${rgb(0xb3a47a)}, ${rgb(0xa26c2c)}, warm);
  // 胸びれの前の縁は白く抜ける
  float lead = isPaired * (1.0 - smoothstep(0.02, 0.07, u));
  web = mix(web, ${rgb(0xf2ead4)}, lead);
  bone = mix(bone, ${rgb(0xe8dcbc)}, lead);
  float dots = isDorsal * beads(fin, 7.0, 1.2) + isTail * beads(fin, 6.5, 0.0) + isPectoral * beads(fin, 6.0, 0.0) * 0.8 * (1.0 - lead) + isPelvic * beads(fin, 4.0, 0.0) * 0.5 * (1.0 - lead);
  vec3 color = mix(mix(web, bone, ray), ${rgb(0x241a0d)}, min(1.0, dots) * 0.92);
  float film = 0.26 * isDorsal + 0.36 * isTail + 0.6 * isPaired;
  film = max(max(film, 0.22), ray * 0.66);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.94 - 0.58 * smoothstep(0.1, 0.4, v)));
  // 背びれは、繁殖期の雄だけ条の先まで伸びる。ふだんは先を消して低くする
  float reach = mix(1.0, mix(0.7, 1.0, dress), isDorsal);
  return vec4(color, max(film, min(1.0, dots) * 0.9) * (1.0 - smoothstep(reach - 0.03, reach + 0.001, v * step(0.5, isDorsal))));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.96, 0.98, 1.06), vec3(1.06, 1.02, 0.94), glance); }`;

const { smoothstep } = MathUtils;

export const TSUCHIFUKI: FishPlan = {
  key: 'tsuchifuki',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.9, low: 0.92, eye: 1.3, grown: [0.35, 0.8], deepen: 0, anal: [1, 1], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.18, gleam: 0.1 },
  scales: { size: 0.0192, shrink: 0.005 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'plainColor(vAt) * vec3(0.82, 0.8, 0.8)' },
  // 雄は、繁殖期に背びれが大きく伸び、体が黒ずむ
  look: (size, quirk) => ({ dress: quirk < 0.45 ? smoothstep(size, 6.4, 8) : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
