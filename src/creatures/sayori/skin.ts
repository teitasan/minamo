import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { BEAK, BEAK_FROM, BEAK_TO, LIP_FALL, LIP_Y, SHAPE, TAIL_ROOT, UPPER_TIP } from './form';

/** サヨリの色と模様。青緑の背と銀の体側。その境に、明るい銀の帯が尾まで走る。下あごの先だけが朱い。季節や雌雄で色は変わらない */

/** 下あごの根もとの色。皮と管で同じにして、継ぎ目を消す */
const CHIN = 0xd6cfc8;

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.19, 0.01, q.x) * past(0.024, 0.005, q.y);
  return max(past(0.004, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.003, 0.003, gillGap(q)); }
/** 口の線からの高さ。上あごの先より前は糸なので、線はそこから下がる */
float lipGap(vec4 q) { return q.y - ${num(LIP_Y)} + ${num(LIP_FALL)} * max(0.0, q.x - ${num(UPPER_TIP)}); }
/** 口の線を見せる所。形の口は目の前まで続くが、本物の口角はもっと前にある */
float lipSeen(vec4 q) { return 1.0 - past(0.116, 0.005, q.x); }
/** えらぶたの手前の骨の縁 */
float cheekEdge(float y) { float d = y - 0.002; return 0.186 - (d > 0.0 ? 9.0 : 22.0) * d * d; }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.856, 0.88, q.x + 6.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.01); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.88, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 2600.0))); }
/** 背と体側の境から下への隔たり */
float seam(vec4 q) { return mix(0.0178, 0.0072, smoothstep(0.45, 0.88, q.x)) - q.y; }
/** 筋肉の節。皮を通して、く の字の細い線に見える */
float folds(vec4 q) {
  float d = q.y + 0.006;
  float run = past(0.27, 0.03, q.x) * (1.0 - past(0.84, 0.02, q.x)) * smoothstep(0.011, 0.018, seam(q)) * smoothstep(0.004, 0.012, q.w);
  float line = abs(fract((q.x + abs(d) * 0.55) * 62.0) - 0.5) * 2.0;
  return run * smoothstep(0.72, 0.95, line);
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float breast = (1.0 - smoothstep(0.01, 0.028, q.w)) * (1.0 - smoothstep(0.24, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.00026 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h -= 0.00022 * folds(q);
  h -= 0.0006 * ridge(gillGap(q) - 0.0018, 0.0022) * (1.0 - past(0.026, 0.005, q.y));
  h -= 0.0003 * ridge(q.x - cheekEdge(q.y), 0.002) * (1.0 - past(0.02, 0.005, q.y)) * past(-0.022, 0.005, q.y) * headBone(q);
  h -= 0.001 * ridge(lipGap(q), 0.0013) * lipSeen(q);
  // 目の前の、三角にくぼんだ鼻の穴
  h -= 0.0009 * ridge(length((q.xy - vec2(0.1305, 0.0215)) * vec2(0.75, 1.0)), 0.0024);
  h -= 0.0004 * ridge(eyeGap(q) - 1.18, 0.08);
  return h + (1.0 - on) * 0.00016 * (cloud(q.xz * 260.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。背は鈍く、体側は鏡のように返す */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.3, mix(0.4, 0.22, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(-0.002, 0.005, seam(q)) * (1.0 - 0.35 * smoothstep(0.8, 0.98, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.115, 0.012, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.85 + 0.15 * plate.z) + cover * 0.95));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  // えらの縁の陰は、のどの側では淡い
  float shade = 1.0 - mix(0.16, 0.4, smoothstep(0.01, 0.03, q.w)) * ridge(gillGap(q) - 0.002, 0.0024) * (1.0 - past(0.026, 0.006, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.002) * (1.0 - past(0.02, 0.005, q.y)) * past(-0.022, 0.005, q.y) * headBone(q);
  shade *= 1.0 - 0.6 * ridge(lipGap(q), 0.0014) * lipSeen(q);
  shade *= 1.0 - 0.6 * ridge(length((q.xy - vec2(0.1305, 0.0215)) * vec2(0.75, 1.0)), 0.0021);
  return shade * mix(0.55, 1.0, smoothstep(0.92, 1.22, eyeGap(q)));
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xdfe4e2)}, smoothstep(0.46, 0.58, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこの重なり */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.98 + (plate.z - 0.5) * 0.09) * mix(1.0 - 0.2 * deep, 1.07, smoothstep(0.24, 0.7, plate.x)) * mix(1.0 - 0.34 * deep, 1.0, smoothstep(0.0, 0.17, plate.y));
  return mix(1.0, tone, scaled(q));
}
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 50.0, q.z * 80.0)), broad = cloud(vec2(q.x * 14.0 + 4.0, q.z * 26.0));
  float level = vLevel + (broad - 0.5) * 0.05 + (mottle - 0.5) * 0.03;
  // 背は暗い青緑。真ん中に、細い暗い筋が並んで走る
  vec3 color = mix(${rgb(0x143236)}, ${rgb(0x2c6660)}, smoothstep(0.0, 0.17, level));
  // 背の真ん中からの道のり
  float across = acos(clamp(1.0 - 2.0 * vLevel, -1.0, 1.0));
  float line = max(ridge(across, 0.07), ridge(across - 0.36, 0.05)) * past(0.2, 0.02, q.x) * (1.0 - past(0.7, 0.03, q.x));
  color = mix(color, ${rgb(0x12262b)}, line * 0.6);
  float side = past(0.0, 0.0028, seam(q) + (mottle - 0.5) * 0.004);
  color = mix(color, ${rgb(0xb9cdd2)}, side);
  color = mix(color, ${rgb(0xdfe8ec)}, smoothstep(0.007, 0.02, seam(q)));
  color = mix(color, ${rgb(0xf8faf8)}, smoothstep(0.68, 0.88, level));
  // 境のすぐ下を、いちばん明るい銀の帯が尾まで走る。上の縁は青く締まる
  float run = past(0.24, 0.02, q.x) * (1.0 - past(0.872, 0.012, q.x));
  color = mix(color, ${rgb(0x4d7f92)}, ridge(seam(q) - 0.0012, 0.0017) * run * 0.6);
  color = mix(color, ${rgb(0xffffff)}, ridge(seam(q) - 0.0072, 0.0036) * run * 0.9);
  color *= 1.0 - 0.13 * folds(q);
  color *= netting(q, 1.0 - 0.75 * side);
  // 頭の上と上あごは暗い緑。えらぶたと頬は銀の板
  float head = headBone(q) * (1.0 - scaled(q));
  float crown = past(0.021, 0.0035, q.y + 0.06 * max(0.0, q.x - 0.15) - 0.05 * max(0.0, 0.12 - q.x) + (mottle - 0.5) * 0.004);
  vec3 plates = mix(${rgb(0xe4eaec)}, ${rgb(0xb4c6cb)}, smoothstep(0.45, 0.75, cloud(q.xy * vec2(90.0, 110.0) + 3.0)) * 0.45);
  plates = mix(plates, ${rgb(0xe3cdd2)}, ridge(length(q.xy - vec2(0.205, -0.008)), 0.014) * 0.4);
  color = mix(color, mix(plates, mix(${rgb(0x15302f)}, ${rgb(0x35594f)}, mottle), crown), head * 0.92);
  // 下あごの根もとは、うすく桃色を帯びて、管の色へつながる
  color = mix(color, ${rgb(CHIN)}, (1.0 - past(0.104, 0.02, q.x)) * (1.0 - step(0.0, lipGap(q))) * 0.8);
  color = mix(color, rootColor(q), tailRoot(q) * 0.6);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 虹彩は白に近い銀。上の縁だけ暗い
  vec3 iris = mix(${rgb(0xd9dfde)}, ${rgb(0xfbfcf8)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0x4c5f5c)}, smoothstep(0.5, 0.98, sin(angle)) * 0.75);
  vec3 color = mix(${rgb(0xe9e4c4)}, iris, smoothstep(0.53, 0.6, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.51, r));
  return mix(color, ${rgb(0x56605f)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
/** 突き出した下あご。上が黒く、下は根もとほど白っぽい。先だけが朱い */
vec3 beakColor(float v, float around) {
  float s = mix(${num(BEAK_FROM)}, ${num(BEAK_TO)}, v);
  float nearJaw = smoothstep(0.03, 0.082, s);
  float under = 1.0 - smoothstep(mix(-0.7, 0.45, nearJaw), mix(0.3, 0.95, nearJaw), cos(around * 6.28318));
  vec3 color = mix(${rgb(0x20302f)}, mix(${rgb(0x5a4a42)}, ${rgb(CHIN)}, nearJaw), under);
  return mix(${rgb(0xf0561f)}, color, smoothstep(0.014, 0.03, s));
}
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z;
  if (abs(kind - ${num(BEAK)}) < 0.05) return vec4(beakColor(v, fin.w), 1.0);
  float isTail = 1.0 - step(0.1, abs(kind - 2.0)), isPaired = step(2.5, kind) * step(kind, 4.5);
  // 背びれ、しりびれ、尾びれは煤けた灰色で、縁ほど黒い。胸びれと腹びれは透ける
  vec3 web = mix(mix(${rgb(0xa9b5b1)}, ${rgb(0x7f8d8c)}, isTail), ${rgb(0xdfe6e2)}, isPaired);
  vec3 bone = web * mix(0.55, 0.78, isPaired);
  float rim = (1.0 - isPaired) * smoothstep(0.55, 1.0, v);
  web = mix(web, ${rgb(0x39434a)}, rim * 0.65);
  bone = mix(bone, ${rgb(0x283036)}, rim * 0.65);
  float film = mix(mix(0.4, 0.55, isTail), 0.28, isPaired);
  return vec4(mix(web, bone, ray), max(film, ray * 0.7));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return 1.05 + 0.28 * cos(6.2832 * (glance * 1.0 + vec3(0.2, 0.36, 0.52))); }`;

/** 口が小さく、中ほどの細かさの輪切りでは唇の形が出ないので、そこだけ増やす */
const DETAILS: FishPlan['details'] = { ...SHOALING, mid: { ...SHOALING.mid, rings: 28 } };

export const SAYORI: FishPlan = {
  key: 'sayori',
  shape: SHAPE,
  details: DETAILS,
  build: { slim: 0.84, low: 0.84, eye: 1.3, grown: [0.5, 1.8], deepen: 0, anal: [1, 1], supple: [0.8, 0.35], gait: GAITS.long },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.44, gleam: 0.24 },
  scales: { size: 0.0122, shrink: 0.003 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)' },
  look: (_, quirk) => ({ dress: 0, tone: 0.94 + 0.12 * ((quirk * 7.31) % 1) }),
};
