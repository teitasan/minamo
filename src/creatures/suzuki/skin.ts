import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { LIP, SHAPE, TAIL_ROOT } from './form';

/** スズキの色と模様。暗い背と銀色の体側に、細く黒い側線が通る。若いうちだけ、背に小さな黒い点が散る */

const SHARED = /* glsl */ `
const float CORNER = ${num(SHAPE.lip.end)};
/** 口の線の高さ。form.ts の lineAt と、同じ式にする */
float lineAt(float s) { return ${num(LIP.start)} - ${num(LIP.fall)} * s - ${num(LIP.dip)} * ridge(s, ${num(LIP.wide)}); }
/** 口の線から上への隔たり。急に下がる所でも同じ幅に見えるよう、傾きで割る */
float overLine(vec4 q) {
  float lean = (lineAt(q.x + 0.001) - lineAt(q.x - 0.001)) * 500.0;
  return (q.y - lineAt(q.x)) / sqrt(1.0 + lean * lean);
}
/** 口角から後ろへの隔たり。口の線に沿って測る */
float behindCorner(vec4 q) { return (q.x - CORNER) * 0.91 - (q.y - lineAt(CORNER)) * 0.41; }
float jaws(vec4 q) { return 1.0 - past(-0.002, 0.002, behindCorner(q)); }
/** 上あごの骨の板。後ろほど幅広く、口角の少し後ろで角ばって終わる。値は縁から外への隔たり */
float plateRim(vec4 q) {
  float wide = mix(0.0042, 0.0092, smoothstep(0.015, 0.1, q.x));
  vec2 d = vec2(abs(overLine(q) - wide + 0.003 * past(CORNER - 0.02, 0.015, q.x)) - wide, behindCorner(q) - 0.006) + 0.0045;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.0045;
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 体側のうろこ。うなじから、目の後ろまで続く */
float scaled(vec4 q) {
  float ragged = (cloud(q.xz * 90.0) - 0.5) * 0.012;
  float nape = past(0.232, 0.006, q.x + 0.9 * (q.y - 0.07) + ragged) * past(0.17, 0.014, q.x + ragged) * past(0.062, 0.006, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
/** えらの縁の線が見える所。うなじでは皮がつながる */
float gillSeen(vec4 q) { return 1.0 - past(0.066, 0.012, q.y); }
/** えらぶたの手前の骨の縁。まっすぐ下り、下で前へ回る */
float cheekEdge(float y) { float d = y - 0.004; return 0.18 - (d > 0.0 ? 2.6 : 9.0) * d * d; }
/** 下あごの骨の下の縁。口角より後ろは、えらぶたの下の縁へ続く。値は腹の真ん中からの道のり */
float chinAt(float s) { return mix(0.0035 + 0.27 * s, gillAt(s) + mix(0.03, 0.009, smoothstep(0.13, 0.24, s)), smoothstep(0.075, 0.12, s)); }
float overChin(vec4 q) { return past(chinAt(q.x) + 0.003, 0.004, q.w); }
float cheekSeen(vec4 q) { return (1.0 - past(0.064, 0.01, q.y)) * overChin(q) * headBone(q); }
/** えらの下に並ぶ細い骨と、間の膜。x は何本目か、y は見える濃さ */
vec2 fanAt(vec4 q) {
  float from = gillAt(q.x), to = chinAt(q.x);
  float across = (to - q.w) / max(0.002, to - from);
  float seen = smoothstep(0.09, 0.15, q.x) * past(0.02, 0.05, across) * (1.0 - past(1.0, 0.04, across)) * (1.0 - past(0.236, 0.012, q.x));
  seen *= mix(past(0.005, 0.003, q.w), 1.0, past(${num(SHAPE.gill.apex)}, 0.012, q.x));
  return vec2(across * 5.0 + (noise(vec2(q.x * 19.0, 3.0)) - 0.5) * 0.3, seen);
}
/** 骨の所が高く、次の骨へ向かって膜が沈む */
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.42, t) * (1.0 - smoothstep(0.46, 1.0, t)); }
/** 下あごの骨の帯 */
float jawBone(vec4 q) { return past(chinAt(q.x), 0.002, q.w) * smoothstep(0.0, -0.003, overLine(q)) * (1.0 - past(0.108, 0.012, q.x)); }
/** 鼻の穴。目の前に2つ並ぶ */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.05, 0.026)), size) + ridge(length(q.xy - vec2(0.058, 0.03)), size * 0.9); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこは、上下で尾びれの上まで伸びる */
float tailRoot(vec4 q) { return smoothstep(0.836, 0.86, q.x - 6.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.1, smoothstep(-0.2, 0.7, sin(q.y * 1300.0))); }
/** 側線の、管が並ぶ細い筋 */
float lineSeen(vec4 q, float w) { return ridge(q.z, w) * scaled(q) * past(0.225, 0.008, q.x) * (1.0 - tailRoot(q)); }
/** 頬とえらぶたの、細かいうろこ */
float cheeks(vec4 q) { return past(0.112, 0.012, q.x) * past(-0.05, 0.012, q.y) * headBone(q) * (1.0 - scaled(q)) * (1.0 - past(0.075, 0.012, q.y)) * smoothstep(1.25, 1.6, eyeGap(q)) * past(0.004, 0.003, plateRim(q)); }
/** 若い魚の、背に散る小さな黒い点。側線のすぐ下にも少し混じる。大きさも間隔もそろわない */
float spots(vec4 q) {
  float found = 0.0;
  for (float i = 0.0; i < 26.0; i++) {
    float a = hash(vec2(i, 4.0)), b = fract(i * 0.618 + a * 0.25), c = hash(vec2(i, 15.0));
    float s = 0.265 + i * 0.0205 + (a - 0.5) * 0.022;
    vec2 at = vec2(s, mix(-0.072, 0.012, b) * mix(1.0, 0.5, smoothstep(0.45, 0.75, s)));
    float gap = length((q.xz - at) * vec2(1.0, 1.0 + 0.3 * (c - 0.5)));
    found = max(found, 1.0 - smoothstep(0.55, 1.1, gap / mix(0.0032, 0.0052, c)));
  }
  return found * past(0.05, 0.02, vLevel);
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  // 胸のうろこは薄い
  float breast = (1.0 - smoothstep(0.03, 0.08, q.w)) * (1.0 - smoothstep(0.24, 0.42, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00044 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.2, plate.y);
  h += lineSeen(q, 0.0016) * 0.0005 * (0.55 + 0.45 * sin(cell.x * 6.2832));
  vec4 small = scales(q.xz * 110.0);
  h += cheeks(q) * 0.0003 * small.x * smoothstep(0.0, 0.34, small.y);
  h -= 0.0014 * ridge(gillGap(q) - 0.002, 0.0032) * gillSeen(q);
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0009 * ridge(cheek, 0.0026) * cheekSeen(q);
  h += 0.0005 * ridge(cheek + 0.008, 0.006) * cheekSeen(q);
  // 口の線。上あごの骨の板と、厚い下くちびるが盛り上がる
  float lip = overLine(q), open = jaws(q), rim = plateRim(q);
  h += 0.0015 * (1.0 - past(-0.002, 0.0024, rim)) - 0.0011 * ridge(rim - 0.0012, 0.0016);
  h += open * (0.0015 * ridge(lip + 0.005, 0.0034) - 0.0028 * ridge(lip, 0.0017) - 0.0009 * ridge(lip + 0.0105, 0.0018));
  // 下あごの骨の縁と、先の合わせ目
  float bone = q.w - chinAt(q.x);
  float underside = smoothstep(0.002, -0.01, lip) * (1.0 - past(0.236, 0.012, q.x));
  h += underside * (0.0008 * ridge(bone - 0.005, 0.0036) - 0.0012 * ridge(bone, 0.002));
  h -= 0.0008 * ridge(q.w, 0.0014) * (1.0 - smoothstep(0.03, 0.09, q.x));
  vec2 fan = fanAt(q);
  h += 0.0013 * foldAt(fan.x) * fan.y;
  h -= 0.0018 * nostrils(q, 0.0026);
  h -= 0.0008 * ridge(eyeGap(q) - 1.2, 0.09);
  // 遠くで目の球を省くと、上を向いた肌が水面を映して瞳が白ける。目の下だけ、真横へ向ける
  h += 0.7 * (q.y - ${num(SHAPE.eye.y)}) * (1.0 - past(0.88, 0.06, eyeGap(q)));
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.38, mix(0.48, 0.27, smoothstep(0.0, 0.3, plate.y)), on) + 0.1 * smoothstep(0.3, 0.1, vLevel);
  float flank = smoothstep(0.16, 0.4, vLevel) * (1.0 - 0.5 * smoothstep(0.74, 0.96, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.06, 0.03, q.x) * past(0.95, 0.05, eyeGap(q)) * overChin(q);
  float dull = max(tailRoot(q), max(jaws(q) * ridge(overLine(q), 0.008), 1.0 - past(0.0, 0.002, plateRim(q))));
  // のども、腹と同じ明るさで光を返す
  float throat = headBone(q) * (1.0 - overChin(q)) * 0.5;
  return vec2(mix(rough, 0.46, dull), (1.0 - dull) * (flank * (on * (0.68 + 0.32 * plate.z) + cover * 0.85) + throat));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.6 * ridge(gillGap(q) - 0.0035, mix(0.0032, 0.0052, smoothstep(0.05, 0.12, q.w))) * gillSeen(q);
  shade *= 1.0 - 0.45 * ridge(q.x - cheekEdge(q.y), 0.0028) * cheekSeen(q);
  float lip = overLine(q);
  shade *= 1.0 - 0.8 * ridge(lip, 0.002) * jaws(q);
  shade *= 1.0 - 0.45 * ridge(plateRim(q) - 0.0012, 0.0018) * past(0.03, 0.02, q.x);
  shade *= 1.0 - 0.3 * jaws(q) * ridge(lip + 0.0105, 0.0022);
  float bone = q.w - chinAt(q.x);
  shade *= 1.0 - 0.3 * ridge(bone + 0.0008, 0.0026) * smoothstep(0.002, -0.01, lip) * (1.0 - past(0.236, 0.012, q.x));
  shade *= 1.0 - 0.25 * ridge(q.w, 0.0016) * (1.0 - smoothstep(0.03, 0.09, q.x));
  shade *= 1.0 - 0.75 * min(1.0, nostrils(q, 0.0026));
  // 胸びれの付け根の黒ずみ
  shade *= 1.0 - 0.62 * ridge(length((q.xy - vec2(0.268, -0.026)) * vec2(1.0, 0.55)), 0.0125) * past(0.002, 0.003, gillGap(q));
  shade *= mix(0.4, 1.0, smoothstep(0.92, 1.26, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.004), ${rgb(0xa08a58)}, smoothstep(0.52, 0.62, gap));
  return mix(eye, color, smoothstep(0.84, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。背では縁が暗く、真ん中が鈍く光る */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.97 + (plate.z - 0.5) * mix(0.06, 0.2, deep)) * mix(1.0 - 0.36 * deep, 1.07, smoothstep(0.26, 0.7, plate.x)) * mix(1.0 - 0.45 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** 背は暗いオリーブ灰、体側は銀、腹は白。spotted は、若い魚の黒い点 */
vec3 coat(vec4 q, float spotted) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 16.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x24281f)}, ${rgb(0x4c5143)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0x8b9186)}, smoothstep(0.18, 0.4, level));
  color = mix(color, ${rgb(0xd3d9d4)}, smoothstep(0.36, 0.58, level));
  color = mix(color, ${rgb(0xfaf9f2)}, smoothstep(0.6, 0.82, level));
  color *= netting(q, 1.0 - smoothstep(0.34, 0.74, level) * 0.7);
  // 背のうろこに、金色の照りが散る
  vec4 plate = scales(lattice(q));
  color = mix(color, ${rgb(0xb0a272)}, ridge(length(vec2(plate.x - 0.62, plate.w)), 0.16) * scaled(q) * smoothstep(0.35, 0.8, plate.z) * smoothstep(0.08, 0.2, level) * (1.0 - smoothstep(0.36, 0.52, level)) * 0.5);
  // 細く黒い側線と、そのすぐ上の淡い筋
  color = mix(color, ${rgb(0xc9cbbd)}, ridge(q.z + 0.0075, 0.004) * scaled(q) * past(0.24, 0.02, q.x) * (1.0 - past(0.8, 0.04, q.x)) * 0.32);
  color = mix(color, ${rgb(0x23261f)}, lineSeen(q, 0.0017) * 0.72);
  color = mix(color, ${rgb(0x14170f)}, spots(q) * scaled(q) * 0.92 * spotted);
  // 尾の付け根は、うろこが白く光る
  color = mix(color, ${rgb(0xdfe2dd)}, ridge(q.x - 0.822, 0.02) * smoothstep(0.2, 0.45, level) * 0.55);
  // 頭は、上が暗く、頬とえらぶたが鏡のような銀
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = mix(${rgb(0x24271f)}, ${rgb(0x4b4f42)}, smoothstep(0.02, 0.24, level));
  vec4 small = scales(q.xz * 110.0);
  vec3 bright = ${rgb(0xdadeda)} * (0.88 + 0.2 * cloud(q.xy * vec2(34.0, 22.0)));
  bright *= mix(1.0, mix(0.8, 1.06, smoothstep(0.1, 0.5, small.y)) * (0.92 + 0.16 * small.z), cheeks(q));
  face = mix(face, bright, smoothstep(0.24, 0.46, level) * past(0.05, 0.03, q.x));
  // 下あごとのどは白い
  face = mix(face, ${rgb(0xeae8df)}, max(jawBone(q) * 0.9, (1.0 - overChin(q)) * 0.9) * past(-0.001, 0.001, -overLine(q)));
  vec2 fan = fanAt(q);
  face = mix(face, mix(${rgb(0xc3c3b9)}, ${rgb(0xf4f2ea)}, smoothstep(0.02, 0.6, foldAt(fan.x))), fan.y * 0.85);
  face *= 0.9 + 0.2 * cloud(q.xy * 130.0);
  color = mix(color, face, head);
  // 上あごの骨の板は灰褐色で、下の縁だけ淡い。下あごの先は黒ずむ
  float plate_ = 1.0 - past(0.0, 0.001, plateRim(q));
  color = mix(color, mix(${rgb(0xa29b88)}, ${rgb(0x5a5a4c)}, smoothstep(0.001, 0.008, overLine(q))), plate_ * past(0.012, 0.006, q.x) * 0.85);
  color = mix(color, ${rgb(0x4a4a3e)}, (1.0 - smoothstep(0.004, 0.03, q.x)) * smoothstep(-0.02, -0.006, q.y) * 0.75);
  color = mix(color, ${rgb(0x1a1310)}, jaws(q) * (1.0 - smoothstep(0.0009, 0.0024, abs(overLine(q)))) * 0.9);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at * vec2(at.x > 0.0 ? 0.92 : 1.04, 1.0));
  float angle = atan(at.y, at.x);
  // 瞳を細い金色の輪が囲み、外は黄褐色で、上が暗い
  vec3 iris = mix(${rgb(0x6f4f31)}, ${rgb(0x9c7c4c)}, 0.5 + 0.35 * sin(angle * 27.0 + sin(angle * 8.0) * 2.0));
  iris = mix(iris, ${rgb(0x33271a)}, smoothstep(0.0, 0.95, sin(angle)) * 0.65);
  vec3 color = mix(${rgb(0xe2c878)}, iris, smoothstep(0.6, 0.68, r));
  color = mix(vec3(0.003), color, smoothstep(0.54, 0.58, r));
  return mix(color, ${rgb(0x24241d)}, smoothstep(0.96, 1.18, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isSpiny = 1.0 - step(0.5, kind), isTail = 1.0 - step(0.5, abs(kind - 2.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0));
  float isPelvic = 1.0 - step(0.5, abs(kind - 4.0)), isAnal = step(4.5, kind);
  vec3 web = mix(${rgb(0x8d8e7e)}, ${rgb(0x5d5f56)}, smoothstep(0.1, 0.95, v));
  web = mix(web, ${rgb(0x4b4e46)}, isTail * smoothstep(0.25, 0.8, v));
  web = mix(web, ${rgb(0x4b4c42)}, isPectoral);
  web = mix(web, ${rgb(0xc4c3b8)}, isPelvic * 0.85);
  web = mix(web, ${rgb(0x7f7f73)}, isAnal * 0.6);
  vec3 bone = mix(web * 0.62, ${rgb(0x9c9a86)}, 0.3);
  // 前の背びれの膜は、棘の手前に小さな黒い点が並び、先が黒ずむ
  float dash = isSpiny * ridgeAt(fract(fin.x) - 0.42, 0.13) * (ridgeAt(v - 0.3, 0.06) + ridgeAt(v - 0.56, 0.05));
  web = mix(web, ${rgb(0x15170f)}, max(dash * 0.85, isSpiny * smoothstep(0.7, 1.0, v) * 0.6));
  // 尾びれの後ろの縁は黒い
  web = mix(web, ${rgb(0x1a1c1a)}, isTail * smoothstep(0.78, 0.98, v) * 0.7);
  float film = 0.5 * isSpiny + 0.94 * isTail + 0.8 * isPectoral + 0.55 * isPelvic + 0.62 * isAnal;
  film = max(film, 0.6 * (1.0 - step(0.5, abs(kind - 1.0))));
  float stem = isTail * (1.0 - smoothstep(0.12, 0.62, v));
  web = mix(web, ${rgb(TAIL_ROOT)}, stem);
  return vec4(mix(web, bone, ray * (1.0 - 0.6 * stem)), max(max(film, stem), max(dash * 0.8, ray * 0.82)));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.18 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.28, 0.52))); }`;

const { smoothstep } = MathUtils;

export const SUZUKI: FishPlan = {
  key: 'suzuki',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.84, low: 0.93, eye: 1.4, grown: [1.2, 5], deepen: 0, anal: [1, 1], supple: [0.65, 0.25], gait: GAITS.trout },
  finish: { eye: EYE, fins: `float ridgeAt(float x, float w) { return exp(-x * x / (w * w)); }\n${FINS}`, film: FILM, silver: 0.46, gleam: 0.26 },
  scales: { size: 0.0122, shrink: 0.0044 },
  coat: { shared: SHARED, plain: 'coat(vAt, 1.0)', dress: 'coat(vAt, 0.0)' },
  // 雌雄で色は変わらない。装いは、背の黒い点が消えた、育った姿に使う。図鑑は装った姿で描かれるので、点のないほうを装いにする
  look: (size, quirk) => ({ dress: smoothstep(size, 24, 38), tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
