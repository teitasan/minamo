import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { CLEFT, PARR, SHAPE, SPOTS, TAIL_ROOT } from './form';

/** ヤマメの色と模様。銀と淡い紅の体側に、青黒いパーマークが並ぶ。アマゴにある朱の点は、決して入れない。育った雄は、秋の黒ずんだ赤褐色（さび）を装う */

const list = (name: string, rows: readonly (readonly number[])[]) => {
  const type = `vec${rows[0]!.length}`;
  return `const ${type} ${name}[${rows.length}] = ${type}[${rows.length}](${rows.map((row) => `${type}(${row.map(num).join()})`).join()});`;
};

const SHARED = /* glsl */ `
${list('PARR', PARR)}
${list('SPOTS', SPOTS)}
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.152 - 0.35 * (q.y - 0.07), 0.01, q.x) * past(0.056, 0.01, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらぶたの手前の骨の縁。目の後ろを、ほぼまっすぐ下りる */
float cheekEdge(float y) { float d = y + 0.012; return 0.157 - (d > 0.0 ? 3.2 : 26.0) * d * d; }
float cheekSeen(float y) { return (1.0 - past(0.046, 0.008, y)) * past(-0.044, 0.006, y); }
/** えらぶたの骨の継ぎ目。上の丸い板と、下の細い板を分ける */
float coverSeam(vec4 q) { return q.x < cheekEdge(q.y) ? 1.0 : q.y + 0.045 - 0.6 * (q.x - 0.15); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.812, 0.856, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))); }
/** 曲がった口の線からの高さ */
float lipGap(vec4 q) { return q.y - ${num(CLEFT.start)} + ${num(CLEFT.fall)} * q.x + ${num(CLEFT.bend)} * q.x * q.x; }
/** 上あごの骨の板。口の線に沿って、目の後ろの縁の下まで届く */
float jawPlate(vec4 q) {
  float wide = mix(0.0055, 0.0105, smoothstep(0.01, 0.075, q.x)) * sqrt(max(0.0, 1.0 - pow(q.x / 0.106, 6.0)));
  float lip = lipGap(q);
  return past(0.0008, 0.0008, lip) * (1.0 - past(wide, 0.0012, lip)) * step(q.x, 0.106);
}
float jawRim(vec4 q) {
  float wide = mix(0.0055, 0.0105, smoothstep(0.01, 0.075, q.x)) * sqrt(max(0.0, 1.0 - pow(q.x / 0.106, 6.0)));
  return ridge(lipGap(q) - wide - 0.0006, 0.0015) * past(0.018, 0.008, q.x) * step(q.x, 0.106);
}
/** 下唇の細い帯。あごの真ん中では消える */
float lowerLip(vec4 q) { float lip = -lipGap(q); return past(0.0008, 0.0008, lip) * (1.0 - past(0.0052, 0.0014, lip)) * (1.0 - past(0.094, 0.006, q.x)) * smoothstep(0.004, 0.012, q.w); }
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0245, 0.0225)), size) + ridge(length(q.xy - vec2(0.0315, 0.0255)), size * 0.9); }
/** うろこ1枚の中心の位置。斑の縁を、うろこの形に少しだけ寄せる */
vec2 seat(vec4 q, vec4 plate) {
  float size = scaleSize(q.x);
  return mix(q.xy, vec2(q.x - (plate.x * 2.0 - 1.0) * 0.74 * size, q.y + plate.w * size), 0.45);
}
/** パーマーク。値は濃さで、下半分ほど濃い */
float parr(vec2 at) {
  float ragged = (cloud(at * 110.0) - 0.5) * 0.34, found = 0.0;
  for (int i = 0; i < ${PARR.length}; i++) {
    vec4 mark = PARR[i];
    vec2 d = abs(at - mark.xy) / mark.zw;
    float r = length(d);
    float deep = mix(0.72, 1.0, smoothstep(0.6, -0.4, (at.y - mark.y) / mark.w));
    found = max(found, (1.0 - smoothstep(0.78, 1.12, r + ragged)) * deep);
  }
  return found;
}
/** パーマークの間の、背寄りにかすむ丸い影 */
float cloudy(vec2 at) {
  float ragged = (cloud(at * 150.0) - 0.5) * 0.4, found = 0.0;
  for (int i = 0; i < 6; i++) {
    float s = 0.5 * (PARR[i].x + PARR[i + 1].x);
    vec2 d = (at - vec2(s, 0.076 - 0.075 * max(0.0, s - 0.36))) / vec2(0.0175, 0.0165 - 0.012 * max(0.0, s - 0.3));
    found = max(found, 1.0 - smoothstep(0.55, 1.2, length(d) + ragged));
  }
  return found;
}
/** 腹の側の、濃い小さな斑 */
float spots(vec2 at) {
  float ragged = (cloud(at * 170.0) - 0.5) * 0.3, found = 0.0;
  for (int i = 0; i < ${SPOTS.length}; i++) {
    float r = length((at - SPOTS[i].xy) * vec2(1.08, 0.94)) / SPOTS[i].z + ragged;
    found = max(found, 1.0 - smoothstep(0.74, 1.12, r));
  }
  return found;
}
/** 背に散る黒い点。頭にはない。升目を傾け、位置と大きさを崩す */
float pepper(vec4 q) {
  vec2 p = mat2(0.84, 0.54, -0.54, 0.84) * vec2(q.x, q.z) / 0.0172;
  float found = 0.0;
  for (float i = -1.0; i <= 1.0; i++) for (float j = -1.0; j <= 1.0; j++) {
    vec2 cell = floor(p) + vec2(i, j);
    vec2 d = p - cell - 0.5 - (vec2(hash(cell + 2.0), hash(cell + 6.0)) - 0.5) * 0.7;
    float size = mix(0.17, 0.29, hash(cell + 11.0)) * step(0.2, hash(cell + 17.0));
    found = max(found, 1.0 - smoothstep(size * 0.75, size * 1.15, length(d)));
  }
  float foot = mix(0.062, 0.02, smoothstep(0.3, 0.8, q.x));
  return found * past(foot, 0.006, q.y) * past(0.158, 0.008, q.x) * (1.0 - past(0.83, 0.012, q.x));
}
/** 側線に沿う、淡い紅の帯。値は、縁へ向かって薄れる濃さ */
float blush(vec4 q, float wide) {
  float d = (q.y - mix(0.021, 0.004, smoothstep(0.25, 0.8, q.x))) / (wide * mix(1.0, 0.6, smoothstep(0.35, 0.8, q.x)));
  return exp(-d * d) * past(0.004, 0.006, gillGap(q));
}
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.0065 - 0.16 * q.x, 0.0022) * past(0.03, 0.012, q.x) * (1.0 - past(0.104, 0.012, q.x));
  float gill = gillGap(q);
  float folds = (ridge(gill + 0.0115, 0.0016) + ridge(gill + 0.0195, 0.0016) + 0.8 * ridge(gill + 0.0275, 0.0016)) * past(0.102, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** えらの縁は、のどの側では薄い膜になり、陰も淡い */
float beside(vec4 q) { return mix(0.35, 1.0, smoothstep(0.015, 0.06, q.w)) * (1.0 - past(0.06, 0.01, q.y)); }
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float h = (1.0 - tailRoot(q)) * on * 0.00016 * plate.x * smoothstep(0.0, 0.25, plate.y);
  h += on * 0.00028 * ridge(q.z, 0.0014);
  h -= 0.0009 * ridge(gillGap(q) - 0.003, 0.0032) * beside(q);
  h -= 0.0006 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q.y) * headBone(q);
  h -= 0.0003 * ridge(coverSeam(q), 0.0024) * headBone(q);
  // 口の線と、その上に重なる上あごの骨
  h -= 0.0022 * ridge(lipGap(q), 0.0019) * mouth(q);
  h += 0.0007 * jawPlate(q) + 0.0005 * lowerLip(q);
  h -= 0.0006 * jawRim(q);
  h -= 0.0018 * nostril(q, 0.0025);
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.08);
  h -= 0.0007 * throat(q);
  return h + (1.0 - on) * 0.00022 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。斑の所は照りが弱い */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.36, 0.31, on);
  float flank = smoothstep(0.2, 0.44, vLevel) * (1.0 - 0.55 * smoothstep(0.62, 0.92, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.08, 0.02, q.x);
  float marked = 1.0 - 0.8 * max(max(parr(q.xy), spots(q.xy)), cloudy(q.xy) * 0.6);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - 0.8 * tailRoot(q)) * flank * (on * marked * (0.7 + 0.24 * plate.z) + cover));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.5 * ridge(gillGap(q) - 0.0035, 0.0044) * beside(q);
  shade *= 1.0 - 0.34 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q.y) * headBone(q);
  shade *= 1.0 - 0.2 * ridge(coverSeam(q), 0.0022) * headBone(q);
  shade *= 1.0 - 0.8 * ridge(lipGap(q), 0.0019) * mouth(q);
  shade *= 1.0 - 0.34 * jawRim(q);
  shade *= 1.0 - 0.8 * min(1.0, nostril(q, 0.0023));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.26 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xb59a55)}, smoothstep(0.52, 0.64, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** 細かいうろこの濃淡。背では、縁が金色の細かい点に光る */
float stipple(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = mix(1.0 - 0.3 * deep, 1.0 + 0.14 * deep, smoothstep(0.05, 0.5, plate.y)) * (1.0 + (plate.z - 0.5) * mix(0.08, 0.16, deep));
  return mix(1.0, tone, scaled(q));
}
/** ふだんの色。背は黄褐色、体側は銀に淡い紅の帯、腹は白 */
vec3 plainColor(vec4 q) {
  vec4 plate = scales(lattice(q));
  vec2 at = seat(q, plate);
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.06 + (mottle - 0.5) * 0.03;
  vec3 color = mix(${rgb(0x3f3f20)}, ${rgb(0x6d6836)}, smoothstep(0.0, 0.17, level));
  color = mix(color, ${rgb(0xb3a673)}, smoothstep(0.16, 0.34, level));
  color = mix(color, ${rgb(0xefe2d2)}, smoothstep(0.3, 0.48, level));
  color = mix(color, ${rgb(0xfffaf5)}, smoothstep(0.5, 0.74, level));
  color = mix(color, ${rgb(0xf28868)}, blush(q, 0.027) * (0.54 + 0.36 * broad));
  color *= stipple(q, 1.0 - smoothstep(0.24, 0.56, level) * 0.75);
  color = mix(color, ${rgb(0xc98f7c)}, ridge(q.z, 0.0012) * scaled(q) * 0.25);
  // 斑。背寄りの影、パーマーク、腹側の斑、背の黒い点の順に重ねる
  float body = scaled(q) * (1.0 - tailRoot(q)), marks = parr(at);
  color = mix(color, ${rgb(0x262d25)}, cloudy(at) * body * 0.78);
  color = mix(color, mix(${rgb(0x4b5350)}, ${rgb(0x28323f)}, smoothstep(0.7, 1.0, marks)) * mix(0.86, 1.14, plate.z), marks * body * 0.92);
  color = mix(color, ${rgb(0x28303c)}, spots(mix(q.xy, at, 0.3)) * body * 0.88);
  color = mix(color, ${rgb(0x0e0e0a)}, pepper(q) * 0.96);
  // 頭。上は濃いオリーブ、ほおとえらぶたは紅を帯びた銀
  float head = headBone(q) * (1.0 - scaled(q));
  float cheek = head * smoothstep(0.3, 0.44, vLevel) * past(0.062, 0.02, q.x);
  color = mix(color, ${rgb(0x4b4a2b)}, head * (1.0 - smoothstep(0.22, 0.4, vLevel)) * 0.88);
  color = mix(color, ${rgb(0x6a6440)}, head * (1.0 - smoothstep(0.03, 0.07, q.x)) * (1.0 - smoothstep(0.42, 0.58, vLevel)) * 0.7);
  color = mix(color, ${rgb(0xfff0ea)}, cheek * (1.0 - smoothstep(0.8, 0.94, vLevel)) * 0.92);
  color = mix(color, ${rgb(0xe8a897)}, head * (0.4 * ridge(length((q.xy - vec2(0.18, 0.014)) * vec2(1.0, 0.7)), 0.019) + 0.3 * ridge(length((q.xy - vec2(0.122, 0.004)) * vec2(0.8, 1.0)), 0.02)));
  color = mix(color, ${rgb(0xd8c06a)}, head * ridge(length((q.xy - vec2(0.115, 0.044)) * vec2(0.55, 1.2)), 0.012) * 0.6);
  color = mix(color, ${rgb(0x6f6a5e)}, head * smoothstep(0.6, 0.95, noise(q.xy * 420.0)) * past(0.05, 0.02, q.x) * smoothstep(0.42, 0.55, vLevel) * (1.0 - smoothstep(0.8, 0.9, vLevel)) * 0.18);
  color = mix(color, ${rgb(0x5f5a45)}, head * ridge(length((q.xy - vec2(0.148, -0.018)) * vec2(1.0, 0.45)), 0.0055) * 0.4);
  color = mix(color, ${rgb(0xd9cdb6)}, jawPlate(q) * past(0.02, 0.015, q.x) * 0.6);
  color = mix(color, ${rgb(0xcfc4b2)}, lowerLip(q) * 0.6);
  color = mix(color, rootColor(q), tailRoot(q) * 0.8);
  return underEye(q, color * shadeAt(q));
}
/** 秋に育ちきった雄の「さび」。全身が黒ずんだ赤褐色になり、体側の紅が濃くなる。パーマークは残る */
vec3 dressColor(vec4 q) {
  vec4 plate = scales(lattice(q));
  vec2 at = seat(q, plate);
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.08 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x241c14)}, ${rgb(0x4a3722)}, smoothstep(0.0, 0.18, level));
  color = mix(color, ${rgb(0x82593a)}, smoothstep(0.16, 0.36, level));
  color = mix(color, ${rgb(0xa9714f)}, smoothstep(0.36, 0.6, level));
  color = mix(color, ${rgb(0xb79e88)}, smoothstep(0.66, 0.88, level));
  color = mix(color, ${rgb(0xb93a2a)}, blush(q, 0.031) * (0.5 + 0.45 * mottle));
  color *= stipple(q, 1.0 - smoothstep(0.3, 0.7, level) * 0.6);
  color = mix(color, ${rgb(0x7a3a2c)}, ridge(q.z, 0.0012) * scaled(q) * 0.4);
  float body = scaled(q) * (1.0 - tailRoot(q)), marks = parr(at);
  color = mix(color, ${rgb(0x2a231b)}, cloudy(at) * body * 0.45);
  color = mix(color, mix(${rgb(0x352c28)}, ${rgb(0x1b1c22)}, smoothstep(0.7, 1.0, marks)) * mix(0.86, 1.14, plate.z), marks * body * 0.88);
  color = mix(color, ${rgb(0x1c1b1e)}, spots(mix(q.xy, at, 0.3)) * body * 0.85);
  color = mix(color, ${rgb(0x0c0b08)}, pepper(q) * 0.9);
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x2a2118)}, ${rgb(0x6b4330)}, smoothstep(0.2, 0.5, level));
  face = mix(face, ${rgb(0x9a6a50)}, ridge(length((q.xy - vec2(0.176, 0.006)) * vec2(1.0, 0.7)), 0.022) * 0.7);
  face = mix(face, ${rgb(0x3a251c)}, ridge(length((q.xy - vec2(0.118, 0.002)) * vec2(0.8, 0.7)), 0.017) * 0.6);
  face = mix(face, ${rgb(0x8a7a68)}, smoothstep(0.72, 0.92, level) * 0.8);
  // 口先と唇は白っぽく抜ける
  face = mix(face, ${rgb(0xc9b7a2)}, max(jawPlate(q) * 0.45, lowerLip(q) * 0.6));
  face = mix(face, ${rgb(0xd6cbb8)}, (1.0 - smoothstep(0.004, 0.016, q.x)) * 0.6);
  color = mix(color, face, head);
  color = mix(color, rootColor(q) * vec3(0.72, 0.42, 0.3), tailRoot(q) * 0.75);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0x6f5726)}, ${rgb(0xb0935a)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  // 虹彩の前と後ろ、上に、黒ずんだ影が差す
  iris = mix(iris, ${rgb(0x2b2413)}, max(smoothstep(0.75, 1.0, abs(cos(angle))), smoothstep(0.3, 0.95, sin(angle))) * smoothstep(0.62, 0.8, r) * 0.75);
  iris = mix(iris, ${rgb(0xd8d2c0)}, smoothstep(0.2, 0.9, -sin(angle)) * smoothstep(0.8, 1.0, r) * 0.35);
  iris *= mix(1.0, 0.72, dress);
  vec3 color = mix(${rgb(0xe9bf55)}, iris, smoothstep(0.6, 0.68, r));
  color = mix(vec3(0.003), color, smoothstep(0.52, 0.56, r));
  return mix(color, ${rgb(0x36321f)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = 1.0 - step(0.5, abs(kind - 5.0));
  float isPelvic = 1.0 - step(0.5, abs(kind - 4.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0));
  if (kind > 5.5) {
    // あぶらびれ。背と同じオリーブで、丸い先の縁が黒ずむ
    vec3 flesh = mix(${rgb(0x8d8450)}, ${rgb(0xcdbf8c)}, smoothstep(0.15, 0.6, v));
    flesh = mix(flesh, ${rgb(0x8a4a2c)}, dress * 0.8);
    return vec4(mix(flesh, ${rgb(0x2f2d20)}, smoothstep(0.82, 0.95, v) * 0.75), 0.95);
  }
  // 背びれと尾びれは、くすんだ黄褐色の透ける膜。下のひれは黄から橙
  vec3 web = mix(${rgb(0xb5ab86)}, ${rgb(0xb8a87c)}, isTail);
  web = mix(web, ${rgb(0xe6cc8a)}, isPectoral);
  web = mix(web, ${rgb(0xe8d6b8)}, max(isPelvic, isAnal));
  vec3 bone = mix(${rgb(0x6b6448)}, ${rgb(0x6f6446)}, isTail);
  bone = mix(bone, ${rgb(0xc09a4e)}, isPectoral);
  bone = mix(bone, ${rgb(0xc99c66)}, max(isPelvic, isAnal));
  // 橙は、尾びれの上下の縁と、腹びれ、尻びれの前寄りに差す
  float edge = max(smoothstep(0.7, 0.97, u), 0.6 * (1.0 - smoothstep(0.03, 0.2, u)));
  float warm = isTail * edge * smoothstep(0.1, 0.4, v) + max(isPelvic, isAnal) * smoothstep(0.25, 0.7, v) * (1.0 - smoothstep(0.45, 0.9, u));
  vec3 orange = mix(${rgb(0xf5812a)}, ${rgb(0xb8301e)}, dress);
  web = mix(web, orange, warm * 0.8);
  bone = mix(bone, orange * 0.85, warm * 0.75);
  float film = mix(0.42, 0.6, isTail);
  film = max(film, warm * 0.72);
  // 背びれの付け根に、黒い斑が4つほど並ぶ
  float dots = isDorsal * (1.0 - smoothstep(0.6, 1.0, length(vec2((fract(fin.x / 3.3) - 0.45) / 0.24, (v - 0.075) / 0.06))));
  // 装いでは、膜が赤黒く濁る
  vec3 dusk = mix(${rgb(0x5c3524)}, ${rgb(0x33241d)}, max(isDorsal, isTail) * smoothstep(0.2, 0.8, v));
  dusk = mix(dusk, ${rgb(0x5e3628)}, max(isPelvic, isAnal) * 0.7);
  dusk = mix(dusk, ${rgb(0x9c5230)}, isPectoral * 0.7);
  float red = max(warm * mix(1.0, 0.55, isPelvic), isDorsal * smoothstep(0.6, 0.9, v) * smoothstep(0.3, 0.7, u) * 0.7);
  web = mix(web, mix(dusk, orange, min(1.0, red)), dress * 0.92);
  bone = mix(bone, mix(dusk * 0.7, orange * 0.8, min(1.0, red)), dress * 0.9);
  film = mix(film, 0.84, dress);
  web = mix(web, ${rgb(0x1f1e16)}, dots * 0.85);
  film = max(film, dots * 0.85);
  // 背びれ、腹びれ、尻びれの前の先は、白く抜ける
  float white = (0.75 * isDorsal + isPelvic + isAnal) * smoothstep(0.74, 0.86, v) * (1.0 - smoothstep(0.26, 0.48, u));
  web = mix(web, ${rgb(0xfdfaf2)}, min(1.0, white));
  bone = mix(bone, ${rgb(0xf2ede0)}, min(1.0, white));
  film = max(film, white * 0.86);
  return vec4(mix(web, bone, ray), max(film, ray * 0.76));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.08, 1.02, 1.0) + 0.2 * cos(6.2832 * (glance * 1.05 + vec3(0.0, 0.3, 0.52))); }`;

const { smoothstep } = MathUtils;

export const YAMAME: FishPlan = {
  key: 'yamame',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.86, low: 0.86, eye: 1.32, grown: [0.5, 1.6], deepen: 0.04, anal: [1, 1], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.28, gleam: 0.17 },
  scales: { size: 0.0078, shrink: 0.0018 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.42;
    return { dress: male ? smoothstep(size, 16, 21) : 0, tone: 0.93 + 0.14 * ((quirk * 7.31) % 1) };
  },
};
