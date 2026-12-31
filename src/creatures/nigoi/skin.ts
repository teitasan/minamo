import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { BARBEL, LIP, SHAPE, TAIL_ROOT } from './form';

/** ニゴイの色と模様。育つと、暗い縁取りのうろこが整然と並ぶ褐色の魚になる。若いうちは銀色で、体側に黒い斑が1列並ぶ */

const SHARED = /* glsl */ `
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.192, 0.01, q.x);
  return max(past(0.006, 0.003, gillGap(q)) * (1.0 - past(0.048, 0.01, q.y) * (1.0 - nape)), nape * past(0.048, 0.01, q.y));
}
/** えらぶたの手前の骨の縁。ほおの後ろを回って、下で前へ曲がる */
float cheekEdge(float y) { float d = y - 0.004; return 0.17 - (d > 0.0 ? 5.0 : 13.0) * d * d; }
/** 頭の骨の線が見える高さ */
float cheekSeen(float y) { return (1.0 - past(0.04, 0.009, y)) * past(-0.054, 0.006, y); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合。うろこの端は、上下から先に終わる */
float tailRoot(vec4 q) { return smoothstep(0.822, 0.86, q.x + 7.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.84, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))); }
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 鼻の穴。目のすぐ前の高い所 */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0665, 0.0165)), size) + ridge(length(q.xy - vec2(0.0735, 0.0195)), size * 0.9); }
/** 口の線からの高さ。形と同じ式 */
float seam(vec4 q) { return overLip(q) - ${num(LIP.rise)} * exp(-q.x / ${num(LIP.near)}); }
/** 唇の厚み。口角へ向かって細くなる */
float lipWide(float s) { return 0.0085 * sqrt(max(0.0, 1.0 - pow(s / 0.0605, 4.0))); }
/** 鼻先から口角まで垂れる、白く厚い上唇 */
float upperLip(vec4 q) { return past(0.0, 0.0008, seam(q)) * (1.0 - past(lipWide(q.x), 0.0012, seam(q))) * past(0.004, 0.002, q.x) * step(q.x, 0.0605); }
/** 下唇。左右の口角の内側に、肉のひだが付く */
float lowerLip(vec4 q) { return past(-0.8 * lipWide(q.x), 0.0012, seam(q)) * (1.0 - past(0.0, 0.0008, seam(q))) * step(q.x, 0.0605); }
/** 下から見た口。鼻先の裏は上唇で、その後ろの U 字の弧から下唇が始まる */
float arch(vec4 q) { return ridge(q.x - 0.0182 - 9.0 * q.w * q.w, 0.0017) * (1.0 - past(0.0, 0.001, seam(q))); }
float underSnout(vec4 q) { return (1.0 - past(0.0, 0.0008, seam(q))) * (1.0 - past(0.0182 + 9.0 * q.w * q.w, 0.001, q.x)); }
/** うろこ1枚の中心の、前後の位置と高さ。模様の縁を、うろこの形に切りそろえる */
vec2 seat(vec4 q, vec4 plate) {
  float size = scaleSize(q.x);
  return vec2(q.x - (plate.x * 2.0 - 1.0) * 0.74 * size, q.y + plate.w * size);
}
/** のどの溝。左右の下あごの骨の縁が、口の下から V 字に開く。後ろは、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.006 - 0.2 * (q.x - 0.03), 0.0022) * past(0.036, 0.007, q.x) * (1.0 - past(0.136, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0125, 0.0018), 0.8 * ridge(gill + 0.0225, 0.0018)) * past(0.146, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.24, 0.42, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0008 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y) * smoothstep(0.1, 0.42, plate.x);
  h += on * 0.0005 * ridge(q.z, 0.0015) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  float gill = gillGap(q);
  h -= 0.0011 * ridge(gill - 0.003, 0.0036) * (1.0 - past(0.05, 0.01, q.y));
  h -= 0.0007 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q.y) * headBone(q);
  // 口の線と、厚い上唇の縁
  float lip = seam(q);
  h -= 0.0022 * ridge(lip, 0.0021) * mouth(q);
  h -= 0.0010 * ridge(lip - lipWide(q.x) - 0.0008, 0.0018) * mouth(q) * past(0.006, 0.003, q.x);
  h -= 0.0008 * ridge(lip + 0.8 * lipWide(q.x), 0.0018) * mouth(q) * past(0.03, 0.006, q.x);
  h -= 0.0016 * arch(q);
  h -= 0.0010 * nostril(q, 0.0028);
  h -= 0.0006 * ridge(eyeGap(q) - 1.2, 0.09);
  h -= 0.0008 * throat(q);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.4, mix(0.48, 0.29, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.16, 0.42, vLevel) * (1.0 - 0.45 * smoothstep(0.75, 0.97, vLevel));
  float bony = headBone(q) * (1.0 - on) * past(0.09, 0.03, q.x);
  return vec2(mix(rough, 0.45, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.86 + 0.28 * (plate.z - 0.5) * (1.0 - smoothstep(0.55, 0.8, vLevel))) + bony * 0.5));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.6 * ridge(gillGap(q) - 0.004, 0.005) * (1.0 - past(0.05, 0.012, q.y));
  shade *= 1.0 - 0.38 * ridge(q.x - cheekEdge(q.y), 0.0036) * cheekSeen(q.y) * headBone(q);
  // 鼻先の裏では、口の線は弧に譲る
  shade *= 1.0 - 0.72 * ridge(seam(q), 0.0021) * mouth(q) * past(0.013, 0.005, q.x);
  shade *= 1.0 - 0.66 * arch(q);
  shade *= 1.0 - 0.3 * ridge(seam(q) - lipWide(q.x) - 0.0008, 0.0016) * mouth(q) * past(0.006, 0.003, q.x);
  shade *= 1.0 - 0.85 * min(1.0, nostril(q, 0.0026));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.28 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xa3916a)}, smoothstep(0.5, 0.62, gap));
  return mix(eye, color, smoothstep(0.85, 0.95, gap));
}
/** うろこを縁取る暗い網目の濃さ。後ろの縁と、前のうろこの下から出てくる所が暗い */
float net(vec4 plate) { return max(1.0 - smoothstep(0.07, 0.25, plate.y), 0.9 * (1.0 - smoothstep(0.36, 0.66, plate.x))); }
/** 頭。上は暗く、口先から頬の下へ斜めに引いた線を境に、下は白い */
vec3 headColor(vec4 q, vec3 dark, vec3 olive, vec3 pale, float mottle) {
  float crown = smoothstep(-0.008, 0.03, q.y - 0.3 * (q.x - 0.06) + (mottle - 0.5) * 0.022);
  crown = max(crown, smoothstep(0.34, 0.12, vLevel) * 0.8);
  vec3 color = mix(olive, dark, crown);
  // 白い所の上の縁。口先でははっきり、頬の下ではぼやける
  float line = mix(-0.0175, -0.04, smoothstep(0.0, 0.17, q.x));
  float soft = mix(0.004, 0.02, smoothstep(0.02, 0.12, q.x));
  color = mix(pale, color, smoothstep(-soft, soft, q.y - line + (mottle - 0.5) * 0.02));
  return mix(color, ${rgb(0xf7d2c2)}, max(max(upperLip(q), underSnout(q)), 0.9 * lowerLip(q)) * 0.92);
}
/** 育った魚の色。背は暗いオリーブ褐色、体側は真鍮がかった銀を暗い網目が覆い、腹は白 */
vec3 plainColor(vec4 q) {
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.08 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x332d1e)}, ${rgb(0x6a5f43)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xcabd94)}, smoothstep(0.12, 0.32, level));
  color = mix(color, ${rgb(0xebe5cd)}, smoothstep(0.34, 0.56, level));
  color = mix(color, ${rgb(0xf8f4e8)}, smoothstep(0.7, 0.86, level));
  // 1枚ごとの濃淡。白い腹では、まだらに見えないように消す
  color *= 1.0 + 0.14 * (plate.z - 0.5) * scaled(q) * (1.0 - smoothstep(0.55, 0.8, vLevel));
  // 網目は背ほど濃く、腹で消える
  float web = net(plate) * scaled(q) * (1.0 - tailRoot(q)) * mix(0.94, 0.0, smoothstep(0.5, 0.86, level));
  color = mix(color, ${rgb(0x241d10)}, web);
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = headColor(q, ${rgb(0x2a2418)}, ${rgb(0x93825e)} * (0.7 + 0.6 * mottle), ${rgb(0xf3ecdf)}, mottle);
  // ほおの後ろとえらぶたに、鈍い金色が差す
  face = mix(face, ${rgb(0xc9a95c)}, past(0.115, 0.02, q.x) * smoothstep(0.45, 0.7, broad) * (1.0 - smoothstep(0.02, 0.05, abs(q.y - 0.012))) * 0.6);
  color = mix(color, face, max(head, (1.0 - scaled(q)) * step(q.x, 0.2)));
  // えらぶたのすぐ後ろの、暗い縁
  color = mix(color, ${rgb(0x342d20)}, ridge(gillGap(q) - 0.008, 0.0052) * smoothstep(0.14, 0.28, vLevel) * (1.0 - smoothstep(0.66, 0.8, vLevel)) * 0.6);
  color = mix(color, rootColor(q), tailRoot(q) * 0.6);
  return underEye(q, color * shadeAt(q));
}
/** 若い魚の、体側に1列並ぶ黒い斑。側線のすぐ上に乗り、縁はうろこの形になる。背にも小さな斑が散る */
float blotches(vec4 q, vec4 plate) {
  // 縁を大きなむらで崩し、丸い点に見えないようにする
  vec2 at = mix(q.xy, seat(q, plate), 0.7) + (vec2(cloud(q.xy * 75.0), cloud(q.xy * 75.0 + 31.0)) - 0.5) * vec2(0.016, 0.02);
  float found = 0.0;
  for (float i = 0.0; i < 9.0; i++) {
    float r = hash(vec2(i, 5.0)), r2 = hash(vec2(i, 11.0));
    vec2 centre = vec2(0.283 + i * 0.0635 + (r - 0.5) * 0.013, mix(0.0135, 0.004, i / 8.0) + (r2 - 0.5) * 0.004);
    vec2 size = vec2(mix(0.0105, 0.0165, r2), mix(0.0155, 0.022, r) * mix(1.0, 0.66, i / 8.0));
    found = max(found, mix(0.7, 1.0, r) * (1.0 - smoothstep(0.55, 1.15, length((at - centre) / size))));
    vec2 upper = vec2(0.268 + i * 0.0615 + (r2 - 0.5) * 0.03, mix(0.056, 0.026, smoothstep(0.35, 0.82, 0.268 + i * 0.0615)) + (r - 0.5) * 0.012);
    found = max(found, 0.62 * (1.0 - smoothstep(0.5, 1.1, length((at - upper) / vec2(0.0105, 0.0065)))));
  }
  return found * scaled(q);
}
/** 若い魚の色。銀色の体に、金色の筋と黒い斑が並ぶ */
vec3 youngColor(vec4 q) {
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.08 + (mottle - 0.5) * 0.04;
  vec3 color = mix(${rgb(0x5a4c2e)}, ${rgb(0x8f8258)}, smoothstep(0.0, 0.2, level));
  color = mix(color, ${rgb(0xb9b596)}, smoothstep(0.14, 0.3, level));
  color = mix(color, ${rgb(0xdedccb)}, smoothstep(0.28, 0.52, level));
  color = mix(color, ${rgb(0xfaf7ee)}, smoothstep(0.58, 0.82, level));
  color *= 1.0 + 0.1 * (plate.z - 0.5) * scaled(q) * (1.0 - smoothstep(0.55, 0.8, vLevel));
  color = mix(color, ${rgb(0x4a4128)}, net(plate) * scaled(q) * (1.0 - tailRoot(q)) * mix(0.55, 0.0, smoothstep(0.3, 0.66, level)));
  // 側線の上に沿う、淡い金色の筋
  color = mix(color, ${rgb(0xd8c878)}, ridge(q.y - mix(0.021, 0.008, smoothstep(0.3, 0.8, q.x)), 0.0085) * scaled(q) * 0.62);
  color = mix(color, ${rgb(0x353b3c)}, blotches(q, plate) * (1.0 - tailRoot(q)) * mix(0.62, 0.86, smoothstep(0.4, 0.8, plate.x)));
  float head = headBone(q) * (1.0 - scaled(q));
  vec3 face = headColor(q, ${rgb(0x5c4c30)}, ${rgb(0xb5a67c)}, ${rgb(0xf4efe4)}, mottle);
  // ほおとえらぶたは銀色。細かい黒い点が散る
  face = mix(face, ${rgb(0xdcd8c4)}, past(0.112, 0.02, q.x) * smoothstep(0.032, 0.006, q.y) * 0.75);
  face = mix(face, ${rgb(0x5a4f38)}, smoothstep(0.52, 0.8, cloud(vec2(q.x * 0.8 + q.y * 0.6, q.y * 0.8 - q.x * 0.6) * 260.0)) * smoothstep(-0.03, 0.0, q.y) * 0.32);
  color = mix(color, face, max(head, (1.0 - scaled(q)) * step(q.x, 0.2)));
  color = mix(color, rootColor(q) * vec3(1.5, 1.42, 1.2), tailRoot(q) * 0.6);
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は下の前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.9 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  vec3 iris = mix(${rgb(0xb9a37a)}, ${rgb(0xd3c49e)}, 0.5 + 0.5 * sin(angle * 23.0 + sin(angle * 7.0) * 2.0));
  iris = mix(iris, ${rgb(0x5f4c28)}, smoothstep(0.1, 0.9, sin(angle)) * 0.8);
  vec3 color = mix(${rgb(0xf4e6b8)}, iris, smoothstep(0.55, 0.62, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.51, r));
  return mix(color, ${rgb(0x3a3324)}, smoothstep(0.98, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 口角のひげ。付け根は橙を帯び、先は白い
  if (abs(kind - ${num(BARBEL.kind)}) < 0.08) return vec4(mix(${rgb(0xd8a868)}, ${rgb(0xf0dfc4)}, smoothstep(0.05, 0.5, v)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0));
  float isPaired = 1.0 - step(0.75, abs(kind - 3.5));
  // 育つと、背びれと尾びれは黒ずんだ灰色、対のひれは付け根が飴色で先が黒ずみ、前の縁が白く抜ける
  float smoke = 0.85 + 0.3 * finNoise(vec2(fin.x * 1.3 + kind * 7.0, v * 5.0));
  vec3 slate = ${rgb(0x7a7362)} * smoke;
  vec3 web = mix(slate, mix(${rgb(0xb08d54)}, slate, smoothstep(0.2, 0.85, v)), isPaired);
  vec3 bone = mix(${rgb(0x575145)}, ${rgb(0x7a6540)}, isPaired);
  float lead = (1.0 - isTail) * (1.0 - isDorsal) * (1.0 - smoothstep(0.05, 0.13, u));
  web = mix(web, ${rgb(0xd8c9a4)}, lead);
  bone = mix(bone, ${rgb(0xc9b88e)}, lead);
  // 若い魚のひれは淡く透け、胸びれと腹びれだけが橙を帯びる
  float warm = isPaired * (1.0 - smoothstep(0.3, 0.95, v));
  vec3 fresh = mix(mix(${rgb(0xd9d3b6)}, ${rgb(0xc9bd8c)}, isTail), ${rgb(0xeba046)}, warm * 0.8);
  vec3 freshBone = mix(mix(${rgb(0x8d8460)}, ${rgb(0x8f8252)}, isTail), ${rgb(0xc98434)}, warm * 0.8);
  web = mix(web, fresh, dress);
  bone = mix(bone, freshBone, dress);
  float film = mix(mix(0.76, 0.8, isTail), mix(0.42, 0.62, max(isTail, isPaired)), dress);
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.94 - 0.4 * smoothstep(0.12, 0.5, v)));
  return vec4(mix(web, bone, ray), max(film, ray * 0.8));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.1, 1.04, 0.9) + 0.14 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

const { smoothstep } = MathUtils;

export const NIGOI: FishPlan = {
  key: 'nigoi',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.88, low: 0.93, eye: 1.32, grown: [0.8, 3], deepen: 0, anal: [1, 1], supple: [0.7, 0.3], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.3, gleam: 0.13 },
  scales: { size: 0.0174, shrink: 0.005 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'youngColor(vAt)' },
  // 雌雄で色は変わらない。装いは、若いうちだけの銀色と黒い斑に使い、育つと消える
  look: (size, quirk) => ({ dress: 1 - smoothstep(size, 14, 24), tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) }),
};
