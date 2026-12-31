import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { GAPE, SHAPE, TAIL_ROOT } from './form';

/** イトウの色と模様。鈍い銀色の体に小さな黒い点が散り、育った雄は春に胴だけが真っ赤に染まる */

const SHARED = /* glsl */ `
const float CORNER = ${num(SHAPE.lip.end)};
/** 口の線の高さ。form.ts の gapeAt と同じ式 */
float gapeAt(float s) { return ${num(GAPE.start)} - ${num(GAPE.fall)} * s - ${num(GAPE.bend)} * s * s; }
/** 口の線から上への隔たり */
float overGape(vec4 q) {
  float lean = ${num(GAPE.fall)} + ${num(GAPE.bend * 2)} * q.x;
  return (q.y - gapeAt(q.x)) / sqrt(1.0 + lean * lean);
}
/** 口角から後ろへの隔たり。口の線に沿って測る */
float behindCorner(vec4 q) { return (q.x - CORNER) * 0.88 - (q.y - gapeAt(CORNER)) * 0.46; }
float jaws(vec4 q) { return 1.0 - past(-0.001, 0.0015, behindCorner(q)); }
/** 上あごの骨の板。目の前から細く始まり、口角へ向かって幅が広がって、後ろの端が丸い。値は縁から外への隔たり */
float maxilla(vec4 q) {
  float half_ = mix(0.0024, 0.0088, smoothstep(0.02, 0.085, q.x));
  float round_ = min(0.0068, half_);
  vec2 d = vec2(abs(overGape(q) - half_) - half_, behindCorner(q) - 0.0055) + round_;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - round_;
}
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.19, 0.014, q.x) * past(0.052, 0.01, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろをゆるい弓なりに下りる */
float cheekEdge(float y) { float d = y + 0.012; return 0.186 - (d > 0.0 ? 3.0 : 7.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.042, 0.01, q.y)) * past(-0.05, 0.008, q.y) * headBone(q); }
/** えらぶたの骨の継ぎ目。上の大きな板と、下の細い板を斜めに分ける */
float coverSeam(vec4 q) { return q.x < cheekEdge(q.y) + 0.003 ? 1.0 : (q.y + 0.032 - 0.5 * (q.x - 0.19)) * 0.89; }
/** あごの裏の、左右の骨の内側の縁。あごの先から V 字に開く */
float chinFold(vec4 q) { return (q.w - 0.002 - 0.2 * q.x) * 0.98; }
float chinSeen(float s) { return past(0.016, 0.008, s) * (1.0 - past(0.118, 0.02, s)); }
/** えらの下に重なる、膜のひだ */
float gillFolds(vec4 q) {
  float gill = gillGap(q) + 0.0012 * (cloud(q.xw * 60.0) - 0.5);
  float found = 0.0;
  for (float i = 1.0; i < 6.0; i++) found += ridge(gill + 0.0082 * i, 0.0022) * (1.0 - 0.13 * i);
  return found * 0.7 * (1.0 - past(0.042, 0.008, q.w)) * past(0.003, 0.003, q.w);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.852, 0.884, q.x + 4.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1500.0))) * mix(0.62, 1.0, smoothstep(0.02, 0.3, vLevel)); }
/** 鼻の穴。口先と目の間に、前後に2つ並ぶ */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.04, 0.0205)), size) + ridge(length(q.xy - vec2(0.047, 0.023)), size * 0.9); }

/** 散らばる黒い点。傾けた升目に1つずつ置いて、位置と大きさを崩す。thick は 0〜1 で、小さいほど点がまばらになる */
float specks(vec2 at, float pitch, float size, float thick, float ragged, float salt) {
  vec2 p = mat2(0.88, -0.47, 0.47, 0.88) * at / pitch;
  vec2 cell = floor(p);
  float found = 0.0;
  for (float i = -1.0; i <= 1.0; i++) for (float j = -1.0; j <= 1.0; j++) {
    vec2 c = cell + vec2(i, j);
    float a = hash(c + salt), b = hash(c + salt + 31.7), keep = hash(c + salt + 57.1);
    vec2 d = (p - c - 0.5 - (vec2(a, b) - 0.5) * 0.78) * pitch;
    float r = size * (0.7 + 0.6 * a * b + 0.2 * b) * smoothstep(keep - 0.1, keep + 0.1, thick * 1.1 - 0.1);
    if (r < size * 0.3) continue;
    found = max(found, 1.0 - smoothstep(r * 0.62, r * 1.3, length(d) + ragged * size));
  }
  return found;
}
/** 体の点。背に多く、側線の下でまばらになって腹で消える。うろこの縁に沿って少しいびつになる */
float bodySpots(vec4 q) {
  float lower = 1.0 - smoothstep(0.34, 0.74, vLevel + (cloud(q.xz * 14.0) - 0.5) * 0.16);
  float ragged = (cloud(q.xz * 260.0) - 0.5) * 1.1;
  return specks(q.xz * vec2(1.0, 0.86), 0.0126, 0.0034, mix(0.0, 0.92, lower) * mix(1.0, 0.72, smoothstep(0.6, 0.8, q.x)), ragged, 3.0);
}
/** 頭の点。丸く、ほおとえらぶたに多い。唇とあごにはない */
float headSpots(vec4 q) {
  float seen = past(0.02, 0.012, q.x) * past(-0.041, 0.009, q.y - 0.05 * (q.x - 0.15)) * past(1.35, 0.12, eyeGap(q));
  // 上あごの板では、まばらに薄い
  seen *= mix(0.45, 1.0, past(0.0, 0.002, maxilla(q))) * past(0.004, 0.003, overGape(q) + 0.03 * past(0.0, 0.004, behindCorner(q)));
  return specks(q.xz, 0.0108, 0.0029, seen * 0.93, (cloud(q.xz * 300.0) - 0.5) * 0.4, 11.0);
}
float spots(vec4 q) { return mix(headSpots(q), bodySpots(q), past(0.002, 0.004, gillGap(q) + 0.02 * past(0.05, 0.01, q.y))); }

/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.24, 0.42, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00034 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.24, plate.y);
  h += on * 0.00035 * ridge(q.z, 0.0014) * (0.6 + 0.4 * sin(cell.x * 6.2832));
  float gill = gillGap(q);
  h -= 0.0013 * ridge(gill - 0.003, 0.0034) * (1.0 - past(0.056, 0.01, q.y));
  h -= 0.0008 * ridge(q.x - cheekEdge(q.y), 0.0028) * cheekSeen(q);
  h -= 0.0004 * ridge(coverSeam(q), 0.002) * headBone(q) * past(-0.05, 0.006, q.y);
  // 口の線と、上あごの板。板は頬の上に被さり、縁が溝になる
  float over = overGape(q), rim = maxilla(q), plateSeen = past(0.022, 0.01, q.x);
  h += 0.0011 * (1.0 - past(-0.0018, 0.002, rim)) * plateSeen - 0.0013 * ridge(rim - 0.0011, 0.0015) * plateSeen;
  h -= 0.0026 * ridge(over, 0.0017) * jaws(q);
  h += 0.0009 * ridge(over + 0.005, 0.0034) * jaws(q);
  h -= 0.0011 * ridge(chinFold(q), 0.0022) * chinSeen(q.x);
  h -= 0.0008 * gillFolds(q);
  h -= 0.0018 * nostrils(q, 0.0022);
  h -= 0.0008 * ridge(eyeGap(q) - 1.2, 0.09);
  // 遠くで目の球を省くと、上を向いた肌が水面を映して瞳が白ける。目の下だけ、真横へ向ける
  h += 0.7 * (q.y - ${num(SHAPE.eye.y)}) * (1.0 - past(0.88, 0.06, eyeGap(q)));
  return h + (1.0 - on) * 0.00025 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.38, mix(0.46, 0.29, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.12, 0.42, vLevel) * (1.0 - 0.5 * smoothstep(0.72, 0.97, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.1, 0.02, q.x) * 0.6;
  // うろこごとに照りが違い、ところどころ粒のように光る
  float glint = mix(0.5 + 0.35 * plate.z + 0.3 * smoothstep(0.8, 0.92, plate.z), 0.8, smoothstep(0.55, 0.8, vLevel));
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * glint + cover) * (1.0 - 0.8 * spots(q)));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q);
  float shade = 1.0 - 0.5 * ridge(gill - 0.0034, 0.0034) * (1.0 - past(0.056, 0.012, q.y));
  shade *= 1.0 - 0.36 * ridge(q.x - cheekEdge(q.y), 0.0028) * cheekSeen(q);
  shade *= 1.0 - 0.38 * ridge(coverSeam(q), 0.0019) * headBone(q) * past(-0.05, 0.006, q.y);
  shade *= 1.0 - 0.3 * ridge(chinFold(q), 0.0024) * chinSeen(q.x);
  shade *= 1.0 - 0.24 * min(1.0, gillFolds(q));
  shade *= 1.0 - 0.75 * min(1.0, nostrils(q, 0.0021));
  shade *= mix(0.42, 1.0, smoothstep(0.92, 1.3, eyeGap(q)));
  return shade;
}
/** 口。上あごの板の後ろの縁が影になり、下唇は淡い */
vec3 mouthed(vec4 q, vec3 color, vec3 bone, vec3 lip) {
  float over = overGape(q), rim = maxilla(q), seen = past(0.022, 0.01, q.x), open = jaws(q);
  color = mix(color, bone, (1.0 - past(0.0, 0.0012, rim)) * seen * 0.55);
  color *= 1.0 - 0.5 * ridge(rim - 0.0011, 0.0017) * seen * past(0.001, 0.001, over + 0.02 * past(-0.002, 0.002, behindCorner(q)));
  color = mix(color, lip, open * past(-0.0085, 0.002, over) * (1.0 - past(0.0, 0.0012, over)) * 0.75);
  color = mix(color, lip, open * (1.0 - past(0.0032, 0.001, over)) * past(0.0, 0.0008, over) * 0.6);
  return mix(color, ${rgb(0x24100d)}, open * ridge(over, 0.0015) * 0.92);
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xc9bd93)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、細かい網目に見える */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (1.0 + (plate.z - 0.5) * mix(0.02, 0.2, deep)) * mix(1.0 - 0.2 * deep, 1.05, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.38 * deep, 1.0, smoothstep(0.0, 0.2, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** 頭の色。上は褐色がかったオリーブ、ほおは黄みのある銀、あごの下は白 */
vec3 headColor(vec4 q, float level, float dark) {
  vec3 color = mix(${rgb(0x4a4428)}, ${rgb(0x716741)}, smoothstep(0.02, 0.24, level));
  color = mix(color, ${rgb(0xb3a67c)}, smoothstep(0.2, 0.42, level));
  color = mix(color, ${rgb(0xd3cab0)}, smoothstep(0.42, 0.62, level));
  color = mix(color, ${rgb(0xf0ebdf)}, smoothstep(0.7, 0.88, level));
  // 口先は褐色で、下あごの先まで回り込む
  color = mix(color, ${rgb(0x6d6240)}, (1.0 - smoothstep(0.004, 0.055, q.x)) * (1.0 - smoothstep(0.62, 0.95, level)) * 0.7);
  // 目の後ろとえらぶたの上が、鈍い金色に光る
  color = mix(color, ${rgb(0xd2b26a)}, ridge(length((q.xy - vec2(0.128, 0.026)) * vec2(0.6, 1.0)), 0.016) * 0.4);
  return color * mix(1.0, 0.72, dark * (1.0 - smoothstep(0.45, 0.8, level)));
}
/** ふだんの色。背は褐色がかったオリーブ、体側は鈍い銀に淡い赤紫が差し、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x4d4a2f)}, ${rgb(0x726c48)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xb1a57d)}, smoothstep(0.16, 0.36, level));
  color = mix(color, ${rgb(0xcfc8b8)}, smoothstep(0.34, 0.56, level));
  color = mix(color, ${rgb(0xfbf8f1)}, smoothstep(0.62, 0.86, level));
  color = mix(color, ${rgb(0xc3a3a8)}, ridge(vLevel - 0.5 + (broad - 0.5) * 0.12, 0.15) * past(0.3, 0.06, q.x) * 0.55);
  color = mix(color, ${rgb(0xe3dcc6)}, ridge(q.z, 0.0012) * scaled(q) * 0.4);
  color *= netting(q, 1.0 - smoothstep(0.3, 0.66, level) * 0.8);
  color = mix(color, headColor(q, level, 0.0), headBone(q) * (1.0 - scaled(q)));
  color = mix(color, rootColor(q), tailRoot(q) * 0.7);
  color = mix(color, ${rgb(0x211d14)}, spots(q) * 0.86);
  color = mouthed(q, color, ${rgb(0xb5a87f)}, ${rgb(0xdcc4b2)});
  return underEye(q, color * shadeAt(q));
}
/** 春の雄。頭は黒ずんだまま、えらの後ろから尾までが赤く染まる */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.06;
  vec3 color = mix(${rgb(0x401a18)}, ${rgb(0x7e2320)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xc92c2e)}, smoothstep(0.16, 0.36, level));
  color = mix(color, ${rgb(0xdf4a3c)}, smoothstep(0.42, 0.68, level));
  color = mix(color, ${rgb(0xe8745c)}, smoothstep(0.78, 0.98, level));
  color = mix(color, ${rgb(0xf08a78)}, ridge(q.z, 0.0012) * scaled(q) * 0.35);
  color *= netting(q, 1.0 - smoothstep(0.3, 0.66, level) * 0.6);
  // 肩では、頭の色から赤へ、うろこ1枚ずつまだらに移る
  float gill = gillGap(q) + 0.01 * past(0.03, 0.03, q.y);
  float red = smoothstep(0.004, 0.034, gill + (cloud(q.xz * 60.0) - 0.5) * 0.024);
  vec3 head = headColor(q, level, 1.0) * mix(1.0, netting(q, 0.8), scaled(q));
  color = mix(head, color, red);
  color = mix(color, ${rgb(0xb8452f)} * mix(0.6, 1.0, smoothstep(0.02, 0.3, vLevel)), tailRoot(q) * 0.7);
  color = mix(color, ${rgb(0x1d1210)}, spots(q) * mix(0.9, 0.62, red));
  color = mouthed(q, color, ${rgb(0x8d8260)}, ${rgb(0xcdb7a2)});
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  // 虹彩は鈍い金茶色で、瞳を淡い金の細い輪が囲む
  vec3 iris = mix(${rgb(0x8d7c4c)}, ${rgb(0xc4b787)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0x4d4229)}, smoothstep(0.5, 1.0, sin(angle)) * 0.6);
  vec3 color = mix(${rgb(0xecdfae)}, iris, smoothstep(0.6, 0.68, r));
  color = mix(vec3(0.003), color, smoothstep(0.5, 0.54, r));
  return mix(color, ${rgb(0x3f3823)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
/** ひれの膜に散る黒い点。条の間ごとに、位置と大きさを崩す */
float finSpots(vec2 at, float rows) {
  float column = floor(at.x + 0.5), row_ = floor(at.y * rows);
  float a = finHash(vec2(column, row_ + 3.0)), b = finHash(vec2(column + 5.0, row_));
  vec2 d = vec2(fract(at.x + 0.5) - 0.5 - (a - 0.5) * 0.3, (fract(at.y * rows) - 0.5 - (b - 0.5) * 0.4) * 0.9);
  return step(0.5, b) * (1.0 - smoothstep(0.2, 0.36, length(d)));
}
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0));
  if (kind > 5.5) {
    // あぶらびれ。背と同じ色の厚い皮に、黒い点が散り、縁は明るい
    vec3 flesh = mix(${rgb(0xa89d6a)}, ${rgb(0xdccf9f)}, smoothstep(0.25, 0.8, v));
    flesh = mix(flesh, ${rgb(0x9c3a2a)}, dress * 0.55);
    return vec4(mix(flesh, ${rgb(0x211d14)}, finSpots(vec2(u * 11.0, v), 7.0) * smoothstep(0.1, 0.3, v) * 0.7), 0.95);
  }
  // 背びれと尾びれは煤けたオリーブ、下側のひれは淡い灰色
  float dusk = max(max(isTail * 0.45, isDorsal * 0.8), isPectoral * 0.85);
  vec3 web = mix(${rgb(0xcfc9ba)}, ${rgb(0x9a9070)}, dusk);
  vec3 bone = mix(${rgb(0xa49d8c)}, ${rgb(0x5f573c)}, dusk);
  // 赤い雄は、胸びれのほかが赤みを帯びる
  float rosy = dress * (1.0 - 0.8 * isPectoral) * mix(1.0, 0.6, isDorsal);
  web = mix(web, ${rgb(0xd8452e)}, rosy * 0.9);
  bone = mix(bone, ${rgb(0xa02c20)}, rosy * 0.9);
  vec3 color = mix(web, bone, ray);
  float film = mix(0.5, 0.64, max(isTail, isPectoral));
  // 尾びれは縁ほど煤ける
  color = mix(color, ${rgb(0x4a4232)}, isTail * smoothstep(0.55, 1.0, v) * 0.3 * (1.0 - 0.6 * dress));
  // 下側のひれは、前の縁が白い
  float lead = (1.0 - dusk) * (1.0 - smoothstep(0.04, 0.12, u));
  color = mix(color, ${rgb(0xf2eee4)}, lead * 0.85);
  float dark = isDorsal * finSpots(fin.xy, 6.0) * (1.0 - smoothstep(0.7, 0.95, v)) + isTail * finSpots(fin.xy, 9.0) * (1.0 - smoothstep(0.2, 0.55, v)) * 0.7;
  color = mix(color, ${rgb(0x1f1b13)}, dark * 0.85);
  return vec4(color, max(max(film, ray * 0.8), max(dark, lead) * 0.85));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return 1.04 + 0.16 * cos(6.2832 * (glance * 1.0 + vec3(0.0, 0.3, 0.12))); }`;

const { smoothstep } = MathUtils;

export const ITOU: FishPlan = {
  key: 'itou',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.86, low: 0.9, eye: 1.5, grown: [1.5, 6], deepen: 0.05, anal: [1, 1], supple: [0.75, 0.35], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.26, gleam: 0.17 },
  scales: { size: 0.0098, shrink: 0.0032 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.4;
    return { dress: male ? smoothstep(size, 42, 56) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
