import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { LIP, SHAPE, SHINE, TAIL_ROOT } from './form';

/** アカメの色と模様。暗い銀褐色の大きなうろこに黒いひれ。暗い所では瞳が赤く光る。若いうちは、黒褐色の地に淡いまだらの帯が入る */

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
float behindCorner(vec4 q) { return (q.x - CORNER) * 0.95 - (q.y - lineAt(CORNER)) * 0.31; }
float jaws(vec4 q) { return 1.0 - past(-0.002, 0.002, behindCorner(q)); }
/** 上あごの骨の板。後ろへ大きく広がり、口角の後ろで丸く終わる。値は縁から外への隔たり */
float plateRim(vec4 q) {
  float wide = mix(0.0045, 0.0118, smoothstep(0.03, 0.135, q.x));
  vec2 d = vec2(abs(overLine(q) - wide + 0.005 * past(CORNER - 0.03, 0.02, q.x)) - wide, behindCorner(q) - 0.006) + 0.0075;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.0075;
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 体のうろこ。うなじでは、目の後ろの上まで続く */
float scaled(vec4 q) {
  float ragged = (cloud(q.xz * 80.0) - 0.5) * 0.016;
  float nape = past(0.285, 0.007, q.x + 0.75 * (q.y - 0.095) + ragged) * past(0.17, 0.014, q.x + ragged) * past(0.088, 0.008, q.y);
  return max(past(0.007, 0.003, gillGap(q)), nape);
}
/** えらの縁の線が見える所。うなじでは皮がつながる */
float gillSeen(vec4 q) { return 1.0 - past(0.088, 0.012, q.y); }
/** えらぶたの手前の骨の縁。下で前へ回る */
float cheekEdge(float y) { float d = y - 0.01; return 0.224 - (d > 0.0 ? 5.0 : 8.0) * d * d; }
/** 下あごの骨の下の縁。口角より後ろは、えらぶたの下の縁へ続く。値は腹の真ん中からの道のり */
float chinAt(float s) { return mix(0.0045 + 0.26 * s, gillAt(s) + mix(0.036, 0.011, smoothstep(0.17, 0.3, s)), smoothstep(0.1, 0.16, s)); }
float overChin(vec4 q) { return past(chinAt(q.x) + 0.003, 0.004, q.w); }
float cheekSeen(vec4 q) { return (1.0 - past(0.07, 0.014, q.y)) * overChin(q) * headBone(q); }
/** えらの下に並ぶ細い骨と、間の膜。x は何本目か、y は見える濃さ */
vec2 fanAt(vec4 q) {
  float from = gillAt(q.x), to = chinAt(q.x);
  float across = (to - q.w) / max(0.002, to - from);
  float seen = smoothstep(0.12, 0.19, q.x) * past(0.02, 0.05, across) * (1.0 - past(1.0, 0.04, across)) * (1.0 - past(0.3, 0.014, q.x));
  seen *= mix(past(0.006, 0.003, q.w), 1.0, past(${num(SHAPE.gill.apex)}, 0.012, q.x));
  return vec2(across * 5.0 + (noise(vec2(q.x * 19.0, 3.0)) - 0.5) * 0.3, seen);
}
/** 骨の所が高く、次の骨へ向かって膜が沈む */
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.42, t) * (1.0 - smoothstep(0.46, 1.0, t)); }
/** 下あごの骨の帯 */
float jawBone(vec4 q) { return past(chinAt(q.x), 0.002, q.w) * smoothstep(0.0, -0.003, overLine(q)) * (1.0 - past(0.146, 0.014, q.x)); }
/** 鼻の穴。目のすぐ前に2つ並ぶ */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.054, 0.0165)), size) + ridge(length(q.xy - vec2(0.063, 0.0225)), size * 0.9); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.812, 0.842, q.x + 1.5 * q.y * q.y + (cloud(q.xy * 110.0) - 0.5) * 0.016); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.2, smoothstep(-0.2, 0.7, sin(q.y * 950.0))); }
/** 側線の、管が並ぶ細い筋 */
float lineSeen(vec4 q, float w) { return ridge(q.z, w) * scaled(q) * past(0.285, 0.01, q.x) * (1.0 - tailRoot(q)); }
/** 頬とえらぶたの、大きなうろこ */
vec4 cheekScales(vec4 q) { return scales(vec2(q.x, q.z + 0.12 * q.x) * 82.0); }
float cheeks(vec4 q) { return past(0.108, 0.012, q.x) * past(0.003, 0.004, plateRim(q)) * headBone(q) * (1.0 - scaled(q)) * overChin(q) * smoothstep(1.2, 1.6, eyeGap(q)) * (1.0 - past(0.096, 0.014, q.y)); }
/** 若い魚の淡いまだら。縦の帯がうろこの形に途切れ、額には口先から背びれまで白い筋が通る */
float patches(vec4 q) {
  float torn = (cloud(vec2(q.x * 30.0, q.z * 34.0)) - 0.5) * 0.034 + (scales(lattice(q)).z - 0.5) * 0.011;
  float x = q.x + torn + 0.14 * (q.y - 0.05);
  float found = 0.0;
  for (float i = 0.0; i < 6.0; i++) {
    float r = hash(vec2(i, 6.0)), r2 = hash(vec2(i, 13.0));
    float wide = mix(0.0085, 0.0145, r);
    // 帯ごとに、下まで届くものと途中で消えるものがある
    float reach = 1.0 - smoothstep(0.5 + 0.4 * r2, 0.72 + 0.4 * r2, vLevel);
    float broken = smoothstep(0.36, 0.5, cloud(vec2(i * 7.0 + q.x * 9.0, q.z * 26.0)));
    found = max(found, (1.0 - smoothstep(wide * 0.75, wide * 1.2, abs(x - 0.388 - i * 0.081 + 0.03 * (r2 - 0.5)))) * reach * broken);
  }
  // 帯の間に、小さな斑が散る
  found = max(found, smoothstep(0.66, 0.74, cloud(vec2(q.x * 27.0 + 3.0, q.z * 21.0))) * past(0.36, 0.02, q.x) * (1.0 - smoothstep(0.6, 0.8, vLevel)));
  found *= past(0.33, 0.012, q.x);
  // 目の上からえらぶたの上へ抜ける淡い帯と、額の白い筋
  float brow = ridge(q.y - mix(0.034, 0.108, smoothstep(0.1, 0.34, q.x)) + torn * 0.5, 0.0135) * past(0.125, 0.012, q.x) * (1.0 - past(0.37, 0.012, q.x + torn));
  float blaze = 1.0 - smoothstep(0.035, 0.055, vLevel + torn * 0.3 + 0.06 * (1.0 - smoothstep(0.0, 0.05, q.x)));
  return max(max(found, smoothstep(0.35, 0.65, brow)), blaze * (1.0 - past(0.4, 0.01, q.x)));
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  // 胸のうろこは薄い
  float breast = (1.0 - smoothstep(0.03, 0.09, q.w)) * (1.0 - smoothstep(0.32, 0.46, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00078 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.22, plate.y);
  h += lineSeen(q, 0.0018) * 0.0006 * (0.55 + 0.45 * sin(cell.x * 6.2832));
  vec4 small = cheekScales(q);
  h += cheeks(q) * 0.00062 * small.x * smoothstep(0.0, 0.26, small.y);
  h -= 0.0015 * ridge(gillGap(q) - 0.002, 0.0034) * gillSeen(q);
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0009 * ridge(cheek, 0.003) * cheekSeen(q);
  h += 0.0006 * ridge(cheek + 0.009, 0.007) * cheekSeen(q);
  // 口の線。上あごの骨の板と、厚い下くちびるが盛り上がる
  float lip = overLine(q), open = jaws(q), rim = plateRim(q);
  h += 0.0019 * (1.0 - past(-0.0025, 0.0028, rim)) - 0.0012 * ridge(rim - 0.0014, 0.0018);
  h -= 0.0006 * ridge(rim + 0.0075, 0.0022) * past(0.06, 0.02, q.x);
  h += open * (0.0019 * ridge(lip + 0.0062, 0.0042) - 0.003 * ridge(lip, 0.0019) - 0.001 * ridge(lip + 0.013, 0.0021));
  // 下あごの骨の縁と、先の合わせ目
  float bone = q.w - chinAt(q.x);
  float underside = smoothstep(0.002, -0.012, lip) * (1.0 - past(0.3, 0.014, q.x));
  h += underside * (0.0009 * ridge(bone - 0.006, 0.004) - 0.0013 * ridge(bone, 0.0022));
  h -= 0.0009 * ridge(q.w, 0.0016) * (1.0 - smoothstep(0.04, 0.12, q.x));
  vec2 fan = fanAt(q);
  h += 0.0015 * foldAt(fan.x) * fan.y;
  h -= 0.0019 * nostrils(q, 0.0026);
  h -= 0.0009 * ridge(eyeGap(q) - 1.2, 0.1);
  // 遠くで目の球を省くと、上を向いた肌が水面を映して瞳が白ける。目の下だけ、真横へ向ける
  h += 0.8 * (q.y - ${num(SHAPE.eye.y)}) * (1.0 - past(0.88, 0.06, eyeGap(q)));
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 200.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.42, mix(0.52, 0.3, smoothstep(0.0, 0.3, plate.y)), on) + 0.12 * smoothstep(0.34, 0.12, vLevel);
  float flank = smoothstep(0.2, 0.46, vLevel) * (1.0 - 0.4 * smoothstep(0.76, 0.96, vLevel));
  float cover = cheeks(q) * (0.55 + 0.45 * cheekScales(q).z);
  float dull = max(tailRoot(q), max(jaws(q) * ridge(overLine(q), 0.01), 0.6 * (1.0 - past(0.0, 0.002, plateRim(q)))));
  // のども、腹と同じ明るさで光を返す
  float throat = headBone(q) * (1.0 - overChin(q)) * 0.5;
  return vec2(mix(rough, 0.5, dull), (1.0 - dull) * (flank * (on * (0.5 + 0.4 * plate.z) + cover) + throat));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.6 * ridge(gillGap(q) - 0.004, mix(0.0036, 0.006, smoothstep(0.05, 0.14, q.w))) * gillSeen(q);
  shade *= 1.0 - 0.42 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q);
  float lip = overLine(q);
  shade *= 1.0 - 0.8 * ridge(lip, 0.0023) * jaws(q);
  shade *= 1.0 - 0.5 * ridge(plateRim(q) - 0.0014, 0.002) * past(0.03, 0.02, q.x);
  shade *= 1.0 - 0.32 * jaws(q) * ridge(lip + 0.013, 0.0025);
  float bone = q.w - chinAt(q.x);
  shade *= 1.0 - 0.32 * ridge(bone + 0.0008, 0.003) * smoothstep(0.002, -0.012, lip) * (1.0 - past(0.3, 0.014, q.x));
  shade *= 1.0 - 0.25 * ridge(q.w, 0.0018) * (1.0 - smoothstep(0.04, 0.12, q.x));
  shade *= 1.0 - 0.78 * min(1.0, nostrils(q, 0.0026));
  // 胸びれの付け根
  shade *= 1.0 - 0.45 * ridge(length((q.xy - vec2(0.341, -0.028)) * vec2(1.0, 0.55)), 0.013) * past(0.002, 0.003, gillGap(q));
  shade *= mix(0.4, 1.0, smoothstep(0.92, 1.28, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(${rgb(0x70160c)}, ${rgb(0x6e5a34)}, smoothstep(0.54, 0.64, gap));
  return mix(eye, color, smoothstep(0.84, 0.95, gap));
}
/** うろこ一枚ごとの濃淡。付け根が濃く、縁が明るい */
float netting(vec4 plate, float deep) {
  float tone = (0.96 + (plate.z - 0.5) * mix(0.08, 0.22, deep)) * mix(1.0 - 0.42 * deep, 1.08, smoothstep(0.26, 0.72, plate.x)) * mix(1.0 - 0.5 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return tone;
}
/** 背は黒褐色、体側は暗い銀褐色、腹は灰色がかった白。young は、若い魚の淡いまだら */
vec3 coat(vec4 q, float young) {
  float mottle = cloud(vec2(q.x * 34.0, q.z * 42.0)), broad = cloud(vec2(q.x * 10.0 + 4.0, q.z * 14.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.06;
  vec4 plate = scales(lattice(q));
  float on = scaled(q);
  vec3 color = mix(${rgb(0x1c170e)}, ${rgb(0x443a27)}, smoothstep(0.04, 0.28, level));
  color = mix(color, ${rgb(0x8f8566)}, smoothstep(0.26, 0.5, level));
  color = mix(color, ${rgb(0xbdb7a0)}, smoothstep(0.48, 0.7, level));
  color = mix(color, ${rgb(0xd6d3c4)}, smoothstep(0.72, 0.93, level));
  // えらのすぐ後ろは、頬と同じ鈍い銀を帯びる
  color = mix(color, ${rgb(0xb9b5a2)}, (1.0 - smoothstep(0.33, 0.47, q.x + (mottle - 0.5) * 0.08)) * smoothstep(0.32, 0.5, level) * 0.6);
  // 育っても、体側に帯の名残がうっすら見える
  float faint = 0.5 + 0.5 * sin((q.x + (broad - 0.5) * 0.05) * 78.0 - 1.2);
  color *= mix(1.0, 0.86 + 0.2 * faint, past(0.36, 0.05, q.x) * smoothstep(0.1, 0.3, level) * (1.0 - smoothstep(0.7, 0.9, level)) * (1.0 - young));
  color *= mix(1.0, netting(plate, 1.0 - smoothstep(0.5, 0.88, level) * 0.6), on);
  color = mix(color, ${rgb(0x27221a)}, lineSeen(q, 0.0016) * 0.4);
  // 頭は、上が黒褐色で、頬とえらぶたの大きなうろこが鈍い銀に光る
  float head = headBone(q) * (1.0 - on);
  vec4 small = cheekScales(q);
  vec3 face = mix(${rgb(0x241f15)}, ${rgb(0x4d4534)}, smoothstep(0.04, 0.3, level));
  vec3 bright = mix(${rgb(0xa9a48f)}, ${rgb(0xd6d3c5)}, smoothstep(0.4, 0.75, level)) * (0.86 + 0.24 * cloud(q.xy * vec2(30.0, 20.0)));
  bright *= mix(1.0, netting(small, 0.75), cheeks(q));
  face = mix(face, bright, smoothstep(0.26, 0.42, level + 0.1 * smoothstep(0.12, 0.2, q.x)) * past(0.07, 0.03, q.x));
  // 下あごとのどは淡い
  face = mix(face, ${rgb(0xe0dccb)}, max(jawBone(q) * 0.85, (1.0 - overChin(q)) * 0.9) * past(-0.001, 0.001, -overLine(q)));
  vec2 fan = fanAt(q);
  face = mix(face, mix(${rgb(0xb0ac9a)}, ${rgb(0xece8d8)}, smoothstep(0.02, 0.6, foldAt(fan.x))), fan.y * 0.85);
  face *= 0.88 + 0.24 * cloud(q.xy * 120.0);
  color = mix(color, face, head);
  // 若い魚は、地が黒褐色で、帯だけが淡い
  vec3 ground = mix(${rgb(0x2a2214)}, ${rgb(0x4c412a)}, smoothstep(0.1, 0.6, level)) * mix(1.0, netting(plate, 0.8), on);
  float body = young * mix(1.0 - smoothstep(0.24, 0.4, level), 1.0 - smoothstep(0.74, 0.95, level), on);
  color = mix(color, ground, body * 0.88);
  color = mix(color, ${rgb(0xcbc29f)} * mix(1.0, netting(plate, 0.5), on), patches(q) * young * 0.84);
  // 上あごの骨の板は褐色を帯びる。下あごの先は黄ばむ
  float plate_ = 1.0 - past(0.0, 0.001, plateRim(q));
  color = mix(color, mix(${rgb(0xb0a888)}, ${rgb(0x6b6149)}, smoothstep(0.002, 0.014, overLine(q))), plate_ * past(0.012, 0.006, q.x) * 0.85);
  color = mix(color, ${rgb(0x8f8662)}, jaws(q) * (1.0 - past(-0.011, 0.002, -overLine(q) - 0.022)) * past(0.0005, 0.0008, -overLine(q)) * 0.35);
  color = mix(color, ${rgb(0x160e0a)}, jaws(q) * (1.0 - smoothstep(0.001, 0.0028, abs(overLine(q)))) * 0.92);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

/** 瞳の奥から返る赤い光。暗い所ほど強い。r は瞳の真ん中からの隔たりで、1 が瞳の縁 */
const GLINT = /* glsl */ `
vec3 glint(float r) {
  float dark = max(1.0 - smoothstep(0.2, 0.7, uGlow), 0.16 * smoothstep(14.0, 28.0, waterAt(vWorld.xz) - vWorld.y));
  // 真ん中は橙、縁は深い赤。縁へ向かって暗く落とし、ランプのような平らな円にしない
  vec3 shine = mix(vec3(1.0, 0.16, 0.035), vec3(0.62, 0.035, 0.015), smoothstep(0.0, 0.7, r));
  // 遠いほど強くして、水の濁りに負けないようにする
  float strong = min(70.0, 2.0 + 0.95 * distance(cameraPosition, vWorld));
  return shine * mix(0.26, strong, dark) * (1.0 - 0.86 * smoothstep(0.35, 1.0, r));
}`;

const EYE = /* glsl */ `
${GLINT}
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at * vec2(at.x > 0.0 ? 0.93 : 1.03, 1.0));
  float angle = atan(at.y, at.x);
  // 虹彩は暗い黄褐色で、瞳のすぐ外だけ明るい輪になる
  vec3 iris = mix(${rgb(0x4a3a22)}, ${rgb(0x7d6839)}, 0.5 + 0.4 * sin(angle * 25.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0x211a10)}, smoothstep(0.0, 0.95, sin(angle)) * 0.65);
  vec3 color = mix(${rgb(0xb49a55)}, iris, smoothstep(0.62, 0.7, r));
  color = mix(glint(r / 0.56), color, smoothstep(0.55, 0.6, r));
  return mix(color, ${rgb(0x17140d)}, smoothstep(0.94, 1.16, r));
}`;

const FINS = /* glsl */ `
${GLINT}
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 遠くの細かさで、目の球の代わりになる瞳
  if (abs(kind - ${num(SHINE.kind)}) < 0.1) {
    float r = length(vec2(u, v) * 2.0 - 1.0);
    return vec4(glint(r), 1.0 - smoothstep(0.85, 1.0, r));
  }
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0));
  float cloudy = finNoise(vec2(fin.x * 0.5 + kind * 5.0, v * 2.6));
  // 胸びれだけが淡く透け、ほかは黒褐色
  vec3 web = mix(${rgb(0x4a4333)}, ${rgb(0x211d16)}, smoothstep(0.15, 0.95, v));
  web = mix(web, ${rgb(0x9b9276)}, isPectoral * 0.9);
  vec3 bone = mix(web * 1.35, ${rgb(0x6f6549)}, 0.35);
  web *= 0.8 + 0.4 * cloudy;
  float film = mix(0.86, 0.95, isTail) * mix(1.0, 0.5, isPectoral);
  float stem = isTail * (1.0 - smoothstep(0.12, 0.6, v));
  web = mix(web, ${rgb(TAIL_ROOT)}, stem);
  // 後ろの縁は、わずかに黄ばむ
  web = mix(web, ${rgb(0x6d6140)}, isTail * smoothstep(0.88, 0.98, v) * 0.5);
  return vec4(mix(web, bone, ray * (1.0 - 0.6 * stem)), max(max(film, stem), ray * mix(0.92, 0.7, isPectoral)));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.08, 1.0, 0.88) + 0.14 * cos(6.2832 * (glance * 1.0 + vec3(0.0, 0.26, 0.5))); }`;

const { smoothstep } = MathUtils;

export const AKAME: FishPlan = {
  key: 'akame',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.86, low: 0.94, eye: 1.55, grown: [1.5, 6], deepen: 0, anal: [1, 1], supple: [0.55, 0.15], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.38, gleam: 0.18 },
  scales: { size: 0.0162, shrink: 0.0058 },
  coat: { shared: SHARED, plain: 'coat(vAt, 1.0)', dress: 'coat(vAt, 0.0)' },
  // 雌雄で色は変わらない。装いは、淡いまだらが消えた、育った姿に使う。図鑑は装った姿で描かれるので、一様な色のほうを装いにする
  look: (size, quirk) => ({ dress: smoothstep(size, 26, 52), tone: 0.9 + 0.18 * ((quirk * 7.31) % 1) }),
};
