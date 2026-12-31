import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** ニジマスの色と模様。銀色の体に桃色の縦帯が走り、背から尾びれまで黒い点が散る。産卵期の装いでは、体が暗く沈み、帯とほおが紅に染まる */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.172, 0.01, q.x + 0.25 * (q.y - 0.07)) * past(0.052, 0.012, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろをほぼまっすぐ下り、口角の奥へ曲がる */
float cheekEdge(float y) { float d = y + 0.002; return 0.153 - (d > 0.0 ? 4.0 : 7.0) * d * d; }
/** 頭の骨の線が見える高さ */
float cheekSeen(float y) { return (1.0 - past(0.036, 0.01, y)) * past(-0.062, 0.008, y); }
/** えらぶたの骨の継ぎ目。上の大きな板と、下の細い板を分ける */
float coverSeam(vec4 q) { return q.x < cheekEdge(q.y) + 0.003 ? 1.0 : q.y + 0.036 + 0.36 * (q.x - 0.16); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { return smoothstep(0.83, 0.868, q.x + 6.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1350.0))) * mix(0.7, 1.0, smoothstep(0.05, 0.5, vLevel)); }
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.036, 0.0165)), size) + ridge(length(q.xy - vec2(0.0435, 0.0195)), size * 0.9); }
/** 上あごの骨の板。口の線のすぐ上を後ろへ向かって太くなり、目の後ろで丸く終わる */
float plateGap(vec4 q) {
  float x = clamp(q.x, 0.012, 0.099);
  float half_ = mix(0.0024, 0.0062, smoothstep(0.02, 0.092, x));
  vec2 d = vec2(q.x - x, overLip(q) - half_ * 1.05);
  return length(d) - half_;
}
float maxilla(vec4 q) { return 1.0 - past(0.0, 0.0009, plateGap(q)); }
/** 下あごの縁の、淡い唇 */
float lowerLip(vec4 q) { float lip = -overLip(q); return past(0.0004, 0.0008, lip) * (1.0 - past(0.0075, 0.002, lip)) * (1.0 - past(0.09, 0.008, q.x)); }
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.05, 0.076, q.w);
  float jaw = ridge(q.w - 0.007 - 0.2 * (q.x - 0.016), 0.0023) * past(0.026, 0.006, q.x) * (1.0 - past(0.1, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(max(ridge(gill + 0.012, 0.0018), 0.85 * ridge(gill + 0.0215, 0.0018)), 0.7 * ridge(gill + 0.031, 0.0018)) * past(0.11, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 側線から見た、紅の帯の濃さ。帯は側線にかぶさって少し下へ寄り、縁はうろこの粒にほどける */
float band(vec4 q, float wide) {
  float rough = (cloud(vec2(q.x * 34.0, q.z * 60.0)) - 0.5) * 0.016 + (scales(lattice(q)).z - 0.5) * 0.007;
  float grow = mix(0.72, 1.0, smoothstep(0.2, 0.36, q.x)) * mix(1.0, 0.5, smoothstep(0.62, 0.86, q.x));
  float d = (q.z - 0.0055 + rough) / (wide * grow);
  // うろこの後ろの縁には、銀が残る
  return (1.0 - smoothstep(0.42, 1.2, abs(d))) * mix(1.0, 0.72, smoothstep(0.62, 0.9, scales(lattice(q)).x));
}
/** 黒い点。升目を傾け、位置、大きさ、形を崩す。keep は点が残る割合 */
float spots(vec4 q, float cell, float keep, float seed) {
  vec2 at = vec2(q.x, q.z);
  vec2 p = mat2(0.9, 0.436, -0.436, 0.9) * at / cell;
  vec2 home = floor(p);
  float ragged = (noise(at * 420.0) - 0.5) * 0.7;
  float found = 0.0;
  for (float i = -1.0; i <= 1.0; i++) for (float j = -1.0; j <= 1.0; j++) {
    vec2 c = home + vec2(i, j);
    float r = hash(c + seed), r2 = hash(c + seed + 5.0), r3 = hash(c + seed + 13.0);
    vec2 d = p - c - 0.5 - (vec2(r2, r3) - 0.5) * 0.72;
    float size = mix(0.19, 0.33, fract(r * 7.7)) * smoothstep(0.0, 0.08, keep - r);
    // 縦や斜めに、少しだけ長い
    d = vec2(d.x * mix(0.85, 1.3, r3), d.y * mix(1.15, 0.8, r3));
    found = max(found, 1.0 - smoothstep(0.72, 1.18, length(d) / max(size, 0.001) + ragged));
  }
  return found;
}
/** 体の点。背で多く、側線の下でまばらになり、尾の付け根では全体に濃い */
float bodySpots(vec4 q, float low) {
  float rear = smoothstep(0.56, 0.8, q.x);
  float keep = mix(0.98, 0.76, smoothstep(0.36, 0.5, vLevel));
  keep = mix(keep, 0.0, smoothstep(0.52 + low, 0.84 + low, vLevel));
  keep = max(keep, rear * 0.8 * (1.0 - smoothstep(0.72, 0.95, vLevel)));
  return spots(q, 0.0152, keep, 1.0) * scaled(q);
}
/** 頭の上とほおの点。胴より大きく丸い */
float headSpots(vec4 q) {
  float keep = mix(0.95, 0.0, smoothstep(0.32, 0.6, vLevel)) * past(0.045, 0.008, q.x);
  return spots(q, 0.0158, keep, 31.0) * (1.0 - scaled(q)) * headBone(q) * past(1.3, 0.1, eyeGap(q));
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00026 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.22, plate.y);
  h += on * 0.0004 * ridge(q.z, 0.0014) * (0.65 + 0.35 * sin(cell.x * 6.2832));
  h -= 0.001 * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.052, 0.01, q.y));
  h -= 0.0007 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q.y) * headBone(q);
  h -= 0.0004 * ridge(coverSeam(q), 0.0024) * headBone(q);
  // 口の線と、上あごの骨の板の段
  h -= 0.002 * ridge(overLip(q), 0.002) * mouth(q);
  h += 0.0011 * maxilla(q) + 0.0006 * lowerLip(q);
  h -= 0.0009 * nostril(q, 0.0026);
  h -= 0.0006 * ridge(eyeGap(q) - 1.2, 0.09);
  h -= 0.0007 * throat(q);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, mix(0.42, 0.28, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.16, 0.42, vLevel) * (1.0 - 0.5 * smoothstep(0.7, 0.95, vLevel));
  float bony = headBone(q) * (1.0 - on) * past(0.09, 0.025, q.x);
  float black = 1.0 - 0.9 * max(bodySpots(q, 0.0), headSpots(q));
  return vec2(mix(mix(0.62, rough, black), 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * black * (on * (0.7 + 0.3 * plate.z) + bony * 0.8));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.5 * ridge(gillGap(q) - 0.004, 0.0046) * (1.0 - past(0.052, 0.012, q.y));
  shade *= 1.0 - 0.3 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q.y) * headBone(q);
  shade *= 1.0 - 0.2 * ridge(coverSeam(q), 0.0022) * headBone(q);
  shade *= 1.0 - 0.75 * ridge(overLip(q), 0.002) * mouth(q);
  shade *= 1.0 - 0.42 * ridge(plateGap(q) - 0.0012, 0.0014) * past(0.0, 0.002, overLip(q) + 0.004 * past(0.092, 0.004, q.x)) * past(0.02, 0.008, q.x);
  shade *= 1.0 - 0.85 * min(1.0, nostril(q, 0.0025));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.26 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xcdc593)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** 細かいうろこの濃淡。背では、後ろの縁が粒のように光る */
float beading(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.98 + (plate.z - 0.5) * mix(0.06, 0.2, deep)) * mix(1.0 - 0.22 * deep, 1.0 + 0.16 * deep, smoothstep(0.35, 0.8, plate.x)) * mix(1.0 - 0.3 * deep, 1.0, smoothstep(0.0, 0.17, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** えらぶたの紅。後ろの大きな骨の板に広く差し、手前のほおへ薄れる。骨の筋が扇に透ける */
float blush(vec4 q) {
  float patchy = (cloud(q.xy * 55.0) - 0.5) * 0.9;
  vec2 fanned = q.xy - vec2(0.156, 0.03);
  float veins = 0.91 + 0.09 * sin(atan(fanned.y, fanned.x) * 34.0 + patchy * 3.0);
  float cover = 1.0 - smoothstep(0.35, 1.25, length((q.xy - vec2(0.184, -0.003)) / vec2(0.034, 0.042)) + patchy);
  float cheek = 1.0 - smoothstep(0.2, 1.2, length((q.xy - vec2(0.134, -0.008)) / vec2(0.034, 0.026)) + patchy);
  return max(cover * veins * past(0.002, 0.003, q.x - cheekEdge(q.y)), cheek * 0.5);
}
/** ほおとえらぶたの、鈍い金と銀のまだらな照り */
float foil(vec4 q) { return smoothstep(0.38, 0.68, cloud(q.xy * vec2(75.0, 95.0) + 11.0)); }
/** ふだんの色。背は緑がかったオリーブ、体側は銀、腹は白 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.07 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x363d24)}, ${rgb(0x656d42)}, smoothstep(0.0, 0.18, level));
  color = mix(color, ${rgb(0xaeb48c)}, smoothstep(0.16, 0.34, level));
  color = mix(color, ${rgb(0xdadccb)}, smoothstep(0.32, 0.5, level));
  color = mix(color, ${rgb(0xe6e6e4)}, smoothstep(0.5, 0.66, level));
  color = mix(color, ${rgb(0xfaf8f2)}, smoothstep(0.68, 0.86, level));
  float body = scaled(q) * (1.0 - tailRoot(q));
  // 桃色の帯と、そのすぐ下にうすく続く藤色の照り
  color = mix(color, ${rgb(0xcfc3dc)}, ridge(q.z - 0.036, 0.016) * body * 0.4);
  color = mix(color, mix(${rgb(0xe67c8a)}, ${rgb(0xd94c66)}, smoothstep(0.3, 0.7, mottle)), band(q, 0.0225) * body * 0.92);
  color *= beading(q, 1.0 - smoothstep(0.24, 0.6, level) * 0.75);
  color = mix(color, ${rgb(0xf2e6e0)}, ridge(q.z, 0.0011) * body * 0.4);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x474c2e)}, head * (1.0 - smoothstep(0.2, 0.42, level)) * 0.75);
  color = mix(color, ${rgb(0xd8d6bf)}, head * smoothstep(0.36, 0.54, level) * past(0.08, 0.03, q.x) * 0.7);
  color = mix(color, mix(${rgb(0xb7a868)}, ${rgb(0xf4f0e2)}, foil(q)), head * smoothstep(0.34, 0.5, level) * (1.0 - smoothstep(0.62, 0.78, level)) * past(0.095, 0.02, q.x) * 0.5);
  color = mix(color, mix(${rgb(0xd44a60)}, ${rgb(0xee8a96)}, foil(q)), head * blush(q) * 0.9);
  color = mix(color, ${rgb(0xf3f0e8)}, head * smoothstep(0.66, 0.82, level) * 0.8);
  color = mix(color, ${rgb(0x5d5c42)}, (1.0 - smoothstep(0.01, 0.045, q.x)) * (1.0 - smoothstep(0.42, 0.6, vLevel)) * 0.55);
  color = mix(color, ${rgb(0xb9b79a)}, maxilla(q) * 0.75);
  color = mix(color, ${rgb(0xe9e2d6)}, lowerLip(q) * 0.75);
  color = mix(color, rootColor(q) * vec3(1.12, 0.96, 0.92), tailRoot(q) * 0.5);
  color = mix(color, ${rgb(0x14160f)}, max(bodySpots(q, 0.0), headSpots(q)) * 0.9);
  return underEye(q, color * shadeAt(q));
}
/** 産卵期の装い。体は暗いオリーブに沈み、帯とえらぶたが紅に燃え、腹も煤ける */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.09 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x22240f)}, ${rgb(0x4c4a24)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x8c8650)}, smoothstep(0.18, 0.38, level));
  color = mix(color, ${rgb(0xa89d80)}, smoothstep(0.46, 0.64, level));
  color = mix(color, ${rgb(0xcfc4b2)}, smoothstep(0.72, 0.92, level));
  float body = scaled(q) * (1.0 - 0.6 * tailRoot(q));
  // 帯の下の腹側にも、うすく赤みが差す
  color = mix(color, ${rgb(0xc8644e)}, ridge(q.z - 0.045, 0.026) * body * 0.4);
  color = mix(color, mix(${rgb(0xd8303a)}, ${rgb(0xb01c34)}, smoothstep(0.3, 0.7, mottle)), band(q, 0.0255) * body * 0.93);
  color *= beading(q, 1.0 - smoothstep(0.3, 0.7, level) * 0.5);
  float head = headBone(q) * (1.0 - scaled(q));
  color = mix(color, ${rgb(0x2f2e18)}, head * (1.0 - smoothstep(0.2, 0.44, level)) * 0.8);
  color = mix(color, ${rgb(0xa8925c)}, head * smoothstep(0.36, 0.54, level) * past(0.08, 0.03, q.x) * 0.7);
  color = mix(color, mix(${rgb(0x7c6a34)}, ${rgb(0xd0bc80)}, foil(q)), head * smoothstep(0.34, 0.5, level) * (1.0 - smoothstep(0.62, 0.78, level)) * past(0.095, 0.02, q.x) * 0.5);
  color = mix(color, mix(${rgb(0xb81e24)}, ${rgb(0xe8583e)}, foil(q)), head * min(1.0, blush(q) * 1.25) * 0.92);
  color = mix(color, ${rgb(0xb8ac94)}, head * smoothstep(0.68, 0.84, level) * 0.75);
  color = mix(color, ${rgb(0x3b3822)}, (1.0 - smoothstep(0.01, 0.05, q.x)) * (1.0 - smoothstep(0.5, 0.7, vLevel)) * 0.6);
  color = mix(color, ${rgb(0x8f8158)}, maxilla(q) * 0.75);
  color = mix(color, ${rgb(0xcabfa8)}, lowerLip(q) * 0.7);
  color = mix(color, rootColor(q) * vec3(0.95, 0.62, 0.52), tailRoot(q) * 0.6);
  color = mix(color, ${rgb(0x0f0f0a)}, max(bodySpots(q, 0.1), headSpots(q)) * 0.92);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へ尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.84 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xb9ae72)}, ${rgb(0xe6dfb4)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 上と前後に、煤けた影が差す
  iris = mix(iris, ${rgb(0x4a4629)}, smoothstep(0.1, 0.9, sin(angle)) * smoothstep(0.6, 0.85, r) * 0.75);
  iris = mix(iris, ${rgb(0xb07a34)}, dress * 0.4);
  vec3 color = mix(${rgb(0xf0dd84)}, iris, smoothstep(0.57, 0.64, r));
  color = mix(vec3(0.003), color, smoothstep(0.5, 0.54, r));
  return mix(color, ${rgb(0x3c3a26)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
/** ひれの黒い点。条に沿って細長く、列になって並ぶ。遠くで細かくなりすぎたら平均の濃さにする */
float finSpots(vec2 at, vec2 count, float size) {
  vec2 p = at * count;
  p.x += 0.35 * sin(floor(p.y) * 2.4);
  float found = 0.0;
  for (float j = -1.0; j <= 1.0; j++) {
    vec2 c = vec2(floor(p.x), floor(p.y) + j);
    for (float i = -1.0; i <= 1.0; i++) {
      vec2 k = c + vec2(i, 0.0);
      vec2 jitter = vec2(finHash(k + 3.0), finHash(k + 8.0)) - 0.5;
      vec2 d = (p - k - 0.5 - jitter * 0.5) * vec2(1.0, 0.9);
      float wide = size * mix(0.7, 1.15, finHash(k + 21.0)) * step(0.14, finHash(k + 40.0));
      found = max(found, 1.0 - smoothstep(0.7, 1.15, length(d) / max(wide, 0.001)));
    }
  }
  float blur = max(fwidth(p.x), fwidth(p.y));
  return mix(found, 0.3, smoothstep(0.5, 1.1, blur));
}
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  float isAnal = 1.0 - step(0.5, abs(kind - 5.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0));
  vec3 ink = ${rgb(0x17180f)};
  if (kind > 5.5) {
    // あぶらびれ。背と同じ色の肉に、黒い縁と点がある
    vec3 flesh = mix(${rgb(0x8c8f62)}, ${rgb(0xc9c28e)}, smoothstep(0.15, 0.6, v));
    flesh = mix(flesh, ${rgb(0x8c6a3c)}, dress * 0.5);
    float edge = smoothstep(0.8, 0.95, max(v, u * 0.9));
    float dots = 1.0 - smoothstep(0.1, 0.17, length((vec2(u, v) - vec2(0.42, 0.52)) * vec2(1.0, 0.7)));
    return vec4(mix(flesh, ink, max(edge * 0.62, dots * 0.85)), 0.95);
  }
  float isLow = 1.0 - max(isTail, isDorsal);
  // 背びれと尾びれはオリーブを帯びた灰色、下のひれは桃色がかる
  vec3 web = mix(mix(${rgb(0xb4b797)}, ${rgb(0xaeab8e)}, isTail), ${rgb(0xcf9f86)}, isLow);
  vec3 bone = mix(mix(${rgb(0x868a68)}, ${rgb(0x96906e)}, isTail), ${rgb(0xa67a62)}, isLow);
  web = mix(web, ${rgb(0xb8965e)}, isPectoral * 0.6);
  vec3 dressed = mix(mix(${rgb(0x8c7a4e)}, ${rgb(0xa87656)}, isTail), ${rgb(0xc2543a)}, isLow);
  vec3 dressedBone = mix(mix(${rgb(0x5a5030)}, ${rgb(0x7c5638)}, isTail), ${rgb(0x7c3424)}, isLow);
  // 腹びれと尻びれの前の角、背びれの先は白い
  float tipped = (isLow - isPectoral) * (1.0 - smoothstep(0.03, 0.13, u)) * smoothstep(0.2, 0.5, v);
  tipped = max(tipped, isDorsal * (1.0 - smoothstep(0.3, 0.6, u)) * smoothstep(0.86, 0.95, v) * 0.8);
  vec3 color = mix(mix(web, dressed, dress), mix(bone, dressedBone, dress), ray);
  color = mix(color, ${rgb(0xf6f1e6)}, tipped * 0.9);
  // 点は、尾びれでは放射状に、背びれでは段になって並ぶ
  float dots = isTail > 0.5 ? finSpots(vec2(fin.x, v), vec2(0.92, 8.0), 0.31) * smoothstep(0.02, 0.12, v) : 0.0;
  if (isDorsal > 0.5) dots = finSpots(vec2(fin.x, v), vec2(0.9, 5.5), 0.33) * smoothstep(0.05, 0.14, v);
  dots *= 1.0 - tipped;
  color = mix(color, ink, dots * 0.9);
  float film = 0.6 * isTail + 0.5 * isDorsal + 0.62 * isAnal + 0.6 * isPectoral + 0.6 * (isLow - isAnal - isPectoral);
  film = mix(film, film + 0.22, dress);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.94 - 0.34 * smoothstep(0.12, 0.5, v)));
  return vec4(color, max(max(film, ray * 0.78), max(dots * 0.92, tipped * 0.8)));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.08, 1.02, 1.04) + 0.26 * cos(6.2832 * (glance * 1.15 + vec3(0.0, 0.34, 0.62))); }`;

const { smoothstep } = MathUtils;

export const NIJIMASU: FishPlan = {
  key: 'nijimasu',
  shape: SHAPE,
  details: LONE,
  // 尻びれの長さは雌雄でほぼ同じなので、縮めない
  build: { slim: 0.86, low: 0.86, eye: 1.42, grown: [0.8, 3], deepen: 0.04, anal: [1, 1], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.32, gleam: 0.15 },
  scales: { size: 0.0084, shrink: 0.002 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const spawning = quirk < 0.4;
    return { dress: spawning ? smoothstep(size, 28, 36) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
