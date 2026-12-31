import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { rgb } from '../fish/glsl';
import { SHOALING, type FishPlan } from '../fish/plan';
import { SHAPE, TAIL_ROOT } from './form';

/** カワヒガイの色と模様。黄褐色の体に黒い縦帯が走り、背びれに黒い帯が1本入る。繁殖期の雄は縦帯がほどけて体が黒ずみ、ほおが桃色、目が赤くなる */

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** 体側のうろこ。頭にはない */
float scaled(vec4 q) {
  float nape = past(0.142, 0.01, q.x) * past(0.046, 0.01, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
/** えらぶたの手前の骨の縁。目の後ろを回って、口角へ向かう */
float cheekEdge(float y) { float d = y + 0.01; return 0.128 - (d > 0.0 ? 7.0 : 9.0) * d * d; }
float cheekSeen(vec4 q) { return (1.0 - past(0.026, 0.01, q.y)) * past(-0.056, 0.008, q.y) * headBone(q); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.796, 0.838, q.x + 5.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(0.86, 1.0, smoothstep(-0.2, 0.7, sin(q.y * 1400.0))); }
/** 口の線の上の、厚い上唇 */
float upperLip(vec4 q) { return past(0.0, 0.0008, overLip(q)) * (1.0 - past(0.0068, 0.0012, overLip(q))) * (1.0 - past(0.03, 0.003, q.x)); }
/** 鼻の穴。前後に並ぶ2つ */
float nostril(vec4 q, float size) { return ridge(length(q.xy - vec2(0.0325, 0.0135)), size) + ridge(length(q.xy - vec2(0.0395, 0.0165)), size * 0.9); }
/** うろこ1枚の中心の、前後の位置と側線からの道のり。模様の縁を、うろこの形に切りそろえる */
vec2 seat(vec4 q, vec4 plate) {
  float size = scaleSize(q.x);
  return vec2(q.x - (plate.x * 2.0 - 1.0) * 0.74 * size, q.z - plate.w * size);
}
/** のどの溝。左右の下あごの骨の縁と、えらの膜をたたんだ筋 */
float throat(vec4 q) {
  float under = 1.0 - smoothstep(0.045, 0.07, q.w);
  float jaw = ridge(q.w - 0.008 - 0.22 * (q.x - 0.02), 0.0022) * past(0.034, 0.007, q.x) * (1.0 - past(0.094, 0.012, q.x));
  float gill = gillGap(q);
  float folds = max(ridge(gill + 0.0125, 0.0018), 0.8 * ridge(gill + 0.0225, 0.0018)) * past(0.106, 0.008, q.x);
  return max(jaw, folds * 0.75) * under;
}
/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.02, 0.06, q.w)) * (1.0 - smoothstep(0.2, 0.4, q.x));
  float h = (1.0 - tailRoot(q)) * on * 0.0008 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.18, plate.y);
  h += on * 0.0005 * ridge(q.z, 0.0016) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  h -= 0.0011 * ridge(gillGap(q) - 0.003, 0.0036) * (1.0 - past(0.05, 0.01, q.y));
  h -= 0.0005 * ridge(q.x - cheekEdge(q.y), 0.003) * cheekSeen(q);
  float lip = overLip(q);
  h -= 0.002 * ridge(lip, 0.0019) * mouth(q);
  h += 0.0008 * upperLip(q);
  h -= 0.0008 * ridge(lip - 0.0078, 0.0016) * (1.0 - past(0.031, 0.003, q.x));
  h -= 0.0007 * ridge(lip + 0.0055, 0.0016) * mouth(q);
  h -= 0.0014 * min(1.0, nostril(q, 0.0026));
  h -= 0.0006 * ridge(eyeGap(q) - 1.18, 0.09);
  h -= 0.0007 * throat(q);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 体側の黒い縦帯。えらの後ろから尾の付け根まで、側線に沿う。縁はうろこの形に欠ける */
float stripe(vec4 q, vec4 plate) {
  vec2 at = mix(q.xz, seat(q, plate), 0.65);
  float wave = (cloud(vec2(q.x * 60.0, q.z * 130.0)) - 0.5) * 0.013 + (plate.z - 0.5) * 0.004;
  float wide = mix(0.0088, 0.0132, smoothstep(0.2, 0.34, q.x)) - 0.0028 * smoothstep(0.5, 0.74, q.x);
  return (1.0 - smoothstep(wide * 0.7, wide * 1.25, abs(at.y + 0.004 + wave))) * past(0.01, 0.006, gillGap(q)) * (1.0 - past(0.816, 0.006, q.x));
}
/** 帯の上下に散る、うろこ数枚ぶんの雲のような斑 */
float clouds(vec4 q, vec4 plate) {
  vec2 at = mix(q.xz, seat(q, plate), 0.85);
  return smoothstep(0.57, 0.66, cloud(at * vec2(58.0, 46.0) + 3.0) + (plate.z - 0.5) * 0.12);
}
/** えらぶたのすぐ後ろの、青黒い三日月 */
float crescent(vec4 q) { return ridge(gillGap(q) - 0.0095, 0.0062) * past(0.052, 0.008, q.w) * (1.0 - past(0.032, 0.012, q.y)); }
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.42, mix(0.5, 0.32, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.18, 0.44, vLevel) * (1.0 - 0.45 * smoothstep(0.78, 0.97, vLevel)) * (1.0 - 0.8 * stripe(q, plate));
  float cover = headBone(q) * (1.0 - on) * past(0.05, 0.02, q.x);
  return vec2(mix(rough, 0.46, tailRoot(q)), (1.0 - tailRoot(q)) * flank * (on * (0.55 + 0.4 * plate.z) + cover * 0.6));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float lip = overLip(q);
  float shade = 1.0 - 0.5 * ridge(gillGap(q) - 0.004, 0.0046) * (1.0 - past(0.05, 0.012, q.y));
  shade *= 1.0 - 0.24 * ridge(q.x - cheekEdge(q.y), 0.0032) * cheekSeen(q);
  shade *= 1.0 - 0.78 * ridge(lip, 0.0018) * mouth(q);
  shade *= 1.0 - 0.32 * ridge(lip - 0.0078, 0.0016) * (1.0 - past(0.031, 0.003, q.x));
  shade *= 1.0 - 0.26 * ridge(lip + 0.0055, 0.0016) * mouth(q);
  shade *= 1.0 - 0.75 * min(1.0, nostril(q, 0.0023));
  shade *= mix(0.45, 1.0, smoothstep(0.92, 1.25, eyeGap(q)));
  shade *= 1.0 - 0.26 * throat(q);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color, vec3 iris) {
  float gap = eyeGap(q);
  return mix(mix(vec3(0.01), iris, smoothstep(0.6, 0.7, gap)), color, smoothstep(0.88, 0.98, gap));
}
/** うろこを縁取る暗い網目 */
float net(vec4 plate) { return max(1.0 - smoothstep(0.07, 0.25, plate.y), 0.85 * (1.0 - smoothstep(0.34, 0.6, plate.x))); }

/** ふだんの色。背はオリーブ、体側は鈍い金色で、腹は白い */
vec3 plainColor(vec4 q) {
  float on = scaled(q), root = tailRoot(q);
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.08 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x4a4021)}, ${rgb(0x80703a)}, smoothstep(0.02, 0.22, level));
  color = mix(color, ${rgb(0xbdab6c)}, smoothstep(0.16, 0.38, level));
  color = mix(color, ${rgb(0xe3d9b2)}, smoothstep(0.46, 0.6, level));
  color = mix(color, ${rgb(0xf8f4e8)}, smoothstep(0.62, 0.8, level));
  color *= 1.0 + 0.12 * (plate.z - 0.5) * on * (1.0 - smoothstep(0.55, 0.8, vLevel));
  color = mix(color, ${rgb(0x352b13)}, net(plate) * on * (1.0 - root) * mix(0.7, 0.0, smoothstep(0.4, 0.8, level)));
  color = mix(color, ${rgb(0x2a2313)}, clouds(q, plate) * on * (1.0 - root) * (1.0 - smoothstep(0.62, 0.78, vLevel)) * 0.6);
  color = mix(color, ${rgb(0x17130c)}, stripe(q, plate) * on * 0.88);
  // 頭。上は暗く、頬は金色を帯びた銀、あごは白い
  float crown = smoothstep(-0.004, 0.026, q.y - 0.12 * (q.x - 0.06) + (mottle - 0.5) * 0.02);
  vec3 face = mix(${rgb(0xddd3b0)}, ${rgb(0x453a20)}, crown);
  face = mix(face, ${rgb(0xddb352)}, past(0.1, 0.03, q.x) * ridge(q.y + 0.004, 0.022) * smoothstep(0.44, 0.62, broad) * 0.55);
  // えらぶたとほおに、細かい黒い点が散る
  face = mix(face, ${rgb(0x4a3e22)}, smoothstep(0.52, 0.72, cloud(q.xz * 210.0)) * smoothstep(-0.026, 0.004, q.y) * 0.5);
  face = mix(${rgb(0xf6f0e4)}, face, smoothstep(-0.01, 0.012, q.y + 0.03 + 0.12 * q.x + (mottle - 0.5) * 0.014));
  // 鼻先から目の前へ、ぼやけた黒い筋。えらぶたの上にも続く
  float streak = ridge(q.y - 0.004 - 0.12 * q.x, 0.0066) * (past(0.004, 0.004, q.x) * (1.0 - past(0.05, 0.006, q.x)) + 0.8 * past(0.1, 0.008, q.x) * (1.0 - past(0.168, 0.01, q.x)));
  face = mix(face, ${rgb(0x2a2214)}, streak * smoothstep(0.26, 0.5, mottle) * 0.75);
  color = mix(color, face, headBone(q) * (1.0 - on));
  color = mix(color, ${rgb(0xf2dfc8)}, upperLip(q) * 0.7);
  color = mix(color, ${rgb(0x2c4140)}, crescent(q) * 0.62);
  color = mix(color, rootColor(q), root * 0.7);
  // 帯の終わりの黒い斑
  color = mix(color, ${rgb(0x17130c)}, ridge(length((q.xy - vec2(0.808, 0.001)) * vec2(1.0, 0.72)), 0.0125) * 0.8);
  return underEye(q, color * shadeAt(q), ${rgb(0xb59a55)});
}
/** 雄の追星。鼻先と、目の下からえらぶたに出る白い粒 */
float pearls(vec4 q) {
  vec2 p = q.xz * mat2(0.91, 0.41, -0.41, 0.91) * 128.0, cell = floor(p);
  vec2 jitter = vec2(hash(cell), hash(cell + 5.0)) - 0.5;
  float grain = 1.0 - smoothstep(0.16, 0.34, length(fract(p) - 0.5 - jitter * 0.45));
  float where = max((1.0 - past(0.032, 0.008, q.x)) * past(0.008, 0.004, q.x) * past(-0.012, 0.004, q.y) * (1.0 - past(0.012, 0.004, q.y)), 0.0);
  return grain * where * step(0.42, hash(cell + 11.0));
}
/** 繁殖期の雄の色。縦帯はほどけ、うろこごとの黒ずみが縦に連なる。ほおは桃色 */
vec3 dressColor(vec4 q) {
  float on = scaled(q), root = tailRoot(q);
  vec4 plate = scales(lattice(q));
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float level = vLevel + (broad - 0.5) * 0.1 + (mottle - 0.5) * 0.06;
  vec3 color = mix(${rgb(0x1c1b14)}, ${rgb(0x3f3b22)}, smoothstep(0.04, 0.26, level));
  color = mix(color, ${rgb(0x76703a)}, smoothstep(0.24, 0.5, level));
  color = mix(color, ${rgb(0xb5a856)}, smoothstep(0.46, 0.66, level));
  color = mix(color, ${rgb(0xd5d0bd)}, smoothstep(0.74, 0.9, level));
  // うろこの真ん中が、鈍い金色に光る
  float heart = 1.0 - smoothstep(0.14, 0.42, length(vec2(plate.x - 0.64, plate.w)));
  color = mix(color, ${rgb(0xc3b573)}, heart * on * (1.0 - smoothstep(0.5, 0.7, vLevel)) * 0.42 * plate.z);
  color = mix(color, ${rgb(0x14130d)}, net(plate) * on * (1.0 - root) * mix(0.86, 0.1, smoothstep(0.5, 0.88, level)));
  // 不揃いな黒い横縞。上は背の黒に溶け、下は腹の手前で切れる
  vec2 at = mix(q.xz, seat(q, plate), 0.8);
  float bars = smoothstep(0.5, 0.62, cloud(vec2(at.x * 74.0 + 11.0, at.y * 15.0)) + (plate.z - 0.5) * 0.12);
  color = mix(color, ${rgb(0x13130f)}, bars * on * (1.0 - root) * (1.0 - smoothstep(0.76, 0.88, vLevel)) * 0.76);
  color = mix(color, ${rgb(0x13130f)}, stripe(q, plate) * on * 0.42);
  float crown = smoothstep(0.0, 0.03, q.y - 0.14 * (q.x - 0.06) + (mottle - 0.5) * 0.022);
  vec3 face = mix(${rgb(0xdd958d)}, ${rgb(0x3e352c)}, crown);
  face = mix(face, ${rgb(0xc79a90)}, (1.0 - past(0.05, 0.02, q.x)) * (1.0 - crown) * 0.6);
  face *= 1.0 + 0.28 * (mottle - 0.5) - 0.1 * smoothstep(0.5, 0.72, cloud(q.xz * 210.0));
  face = mix(${rgb(0xeac3b6)}, face, smoothstep(-0.012, 0.014, q.y + 0.036 + 0.14 * q.x + (mottle - 0.5) * 0.014));
  color = mix(color, face, headBone(q) * (1.0 - on));
  color = mix(color, ${rgb(0xe9d2c4)}, upperLip(q) * 0.7);
  color = mix(color, ${rgb(0x0b2a33)}, crescent(q) * 0.95);
  color = mix(color, ${rgb(0xf8f4ea)}, pearls(q) * 0.9);
  color = mix(color, rootColor(q) * 0.82, root * 0.7);
  color = mix(color, ${rgb(0x14120d)}, ridge(length((q.xy - vec2(0.806, 0.001)) * vec2(1.0, 0.55)), 0.0145) * 0.8);
  return underEye(q, color * shadeAt(q), ${rgb(0xc8461f)});
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  float grain = 0.5 + 0.5 * sin(angle * 11.0 + sin(angle * 5.0) * 2.0);
  vec3 iris = mix(${rgb(0x9c8a52)}, ${rgb(0xcfc08a)}, grain);
  iris = mix(iris, ${rgb(0x3f3319)}, smoothstep(0.1, 0.9, sin(angle)) * 0.75);
  // 繁殖期の雄は、虹彩が赤く染まる
  iris = mix(iris, mix(${rgb(0xb5301a)}, ${rgb(0xe05a28)}, grain), dress * 0.92);
  vec3 color = mix(mix(${rgb(0xf0dc94)}, ${rgb(0xf0a050)}, dress), iris, smoothstep(0.57, 0.65, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.51, r));
  return mix(color, ${rgb(0x3a3120)}, smoothstep(0.95, 1.25, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  float isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0));
  float isUnder = max(1.0 - step(0.5, abs(kind - 4.0)), step(4.5, kind));
  // 腹びれと尻びれ、背びれの付け根側は橙。尾びれと胸びれは黄色い。繁殖期の雄では、どれも灰色にくすむ
  float warm = max(isUnder * (1.0 - smoothstep(0.55, 1.0, v)), isDorsal * smoothstep(0.08, 0.3, v) * (1.0 - smoothstep(0.5, 0.66, v)) * 0.9);
  vec3 web = mix(mix(${rgb(0xe6dfc6)}, ${rgb(0xd9c367)}, max(isTail, isPectoral) * 0.85), ${rgb(0xee8a33)}, warm);
  vec3 bone = mix(mix(${rgb(0xa99c72)}, ${rgb(0xa8923f)}, max(isTail, isPectoral)), ${rgb(0xc86a22)}, warm);
  float smoke = finNoise(vec2(fin.x * 1.1 + kind * 7.0, v * 4.0));
  web = mix(web, mix(${rgb(0xbfaf9e)}, ${rgb(0x8d8272)}, smoke), dress * 0.85);
  bone = mix(bone, ${rgb(0x6a5f50)}, dress * 0.85);
  // 背びれの黒い帯。先の近くを横切り、後ろへ向かって細く薄くなる。雄が装うと、煤けた影になって消える
  float edge = (finNoise(vec2(fin.x * 2.2, 3.0)) - 0.5) * 0.07;
  float band = isDorsal * smoothstep(0.54, 0.62, v + edge) * (1.0 - smoothstep(0.8, 0.87, v + edge)) * (1.0 - smoothstep(0.55, 0.95, u));
  float ink = band * mix(1.0, 0.3, dress);
  vec3 color = mix(mix(web, bone, ray), ${rgb(0x0f0d0a)}, ink * 0.95);
  float film = mix(0.34, 0.5, max(isTail, isPectoral)) + 0.3 * warm * (1.0 - dress) + 0.12 * dress;
  // 尾の付け根は透かさず、体の端とつなぐ
  film = max(film, isTail * (0.94 - 0.5 * smoothstep(0.12, 0.45, v)));
  return vec4(color, max(max(film, ray * 0.68), ink * 0.94));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return vec3(1.06, 1.02, 0.9) + 0.12 * cos(6.2832 * (glance * 1.1 + vec3(0.0, 0.3, 0.55))); }`;

const { smoothstep } = MathUtils;

export const KAWAHIGAI: FishPlan = {
  key: 'kawahigai',
  shape: SHAPE,
  details: SHOALING,
  build: { slim: 0.88, low: 0.88, eye: 1.36, grown: [0.45, 1.2], deepen: 0.05, anal: [1, 1], supple: [0.6, 0.22], gait: GAITS.trout },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.2, gleam: 0.12 },
  scales: { size: 0.019, shrink: 0.005 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  // 雄だけが、育つと婚姻色になる
  look: (size, quirk) => ({ dress: quirk < 0.42 ? smoothstep(size, 9.5, 12.5) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
