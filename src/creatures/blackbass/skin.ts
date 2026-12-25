import * as THREE from 'three';
import { gillGlsl } from '../fish/gill';
import { NOISE, num, rgb, SCALES } from '../fish/glsl';
import { paintLayers } from '../fish/paint';
import { CHIN, createPattern, EYE, GILL, JAW, LIP, PLATE, PLATE_ROUND } from './form';

export interface Skin {
  /** 色。a は体側の黒い帯の濃さ（育つと薄れるので、描くときに混ぜる） */
  readonly color: THREE.Texture;
  /** xy は面の傾き、b は粗さ、a は銀色に照り返す強さ */
  readonly relief: THREE.Texture;
}

/** うろこの並びと体の作り。q は（s, 高さ, 側線からの道のり, 腹の真ん中からの道のり） */
const ANATOMY = /* glsl */ `
${NOISE}

${gillGlsl(GILL)}
/** 下あごの骨の下の縁。口角より後ろは、えらぶたの下の縁へ続く */
float chinAt(float s) {
  float rear = gillAt(s) + mix(${num(CHIN.band)}, ${num(CHIN.rear)}, smoothstep(0.14, 0.28, s));
  return mix(${num(CHIN.start)} + ${num(CHIN.spread)} * s, rear, smoothstep(0.11, 0.17, s));
}
/** えらの下に扇に並ぶ細い骨（鰓条骨）と、間の膜。x は何本目か、y は見える濃さ */
vec2 fanAt(vec4 q) {
  float from = gillAt(q.x), to = chinAt(q.x);
  float across = (to - q.w) / max(0.002, to - from);
  float seen = smoothstep(0.07, 0.15, q.x + across * 0.02) * past(0.02, 0.05, across) * (1.0 - past(1.0, 0.04, across)) * (1.0 - past(0.283, 0.008, q.x));
  // 切れ込みより前では、真ん中に平らな皮が残る
  seen *= mix(past(0.0055, 0.003, q.w), 1.0, past(${num(GILL.apex)}, 0.012, q.x));
  // 間隔は揃わない
  float wander = (noise(vec2(q.x * 17.0, 3.0)) - 0.5) * 0.3 + 0.32 * sin(across * 9.0);
  return vec2(across * 5.0 + wander, seen);
}
/** 一本ごとに、骨の所が高く、次の骨へ向かって膜が沈む */
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.42, t) * (1.0 - smoothstep(0.46, 1.0, t)) * (0.7 + 0.3 * hash(vec2(floor(x), 4.0))); }
/** えらぶたの手前の骨の縁。下は、口角へ向かって前へ回り込む */
float cheekEdge(float y) { float d = y + 0.012; return 0.22 - (d > 0.0 ? 4.6 : 6.4 - 160.0 * d) * d * d; }
/** あごの裏の下の縁より上。頬の線を、のどまで回さない */
float overChin(vec4 q) { return past(chinAt(q.x) + 0.003, 0.004, q.w); }
/** 口の線から下の、あごの骨の帯 */
float jawBone(vec4 q) { return past(chinAt(q.x), 0.0016, q.w) * smoothstep(0.0, -0.004, q.y - (${num(LIP.start)} - ${num(LIP.fall)} * q.x)) * (1.0 - past(${num(JAW.s + 0.012)}, 0.014, q.x)); }
/** 下あごの骨に沿って並ぶ、感覚の穴 */
float poresAt(vec4 q, float size) {
  float found = 0.0;
  for (float i = 0.0; i < 5.0; i++) {
    float s = 0.014 + i * 0.027;
    found += ridge(length(vec2(q.x - s, q.w - chinAt(s) - 0.0075 - i * 0.0006)), size);
  }
  return found;
}
float lipAt(float s) { return ${num(LIP.start)} - ${num(LIP.fall)} * s; }
float plateAt(float s) { float t = clamp(s / ${num(JAW.s)}, 0.0, 1.0); return mix(${num(PLATE.front)}, ${num(PLATE.rear)}, t * t); }
float plateEnd(float above) { float d = above - ${num(PLATE.rear * 0.45)}; return ${num(JAW.s + 0.006)} - ${num(PLATE_ROUND)} * d * d; }

/** うろこの列。尾へ向かって小さくなる */
const float SHRINK = 0.0085;
float scaleSize(float s) { return 0.0172 - SHRINK * s; }
vec2 lattice(vec4 q) { return vec2(-log(scaleSize(q.x)) / SHRINK, q.z / scaleSize(q.x)); }

${SCALES}

/** うろこのある所。頬とえらぶたは細かいうろこで、口先とあごにはない */
float scaled(vec4 q) {
  // のどの切れ込みの間は皮で、胸へ向かってうろこが現れる
  float body = past(0.0075, 0.0025, gillGap(q)) * mix(smoothstep(0.155, 0.215, q.x), 1.0, smoothstep(0.05, 0.09, q.w));
  float nape = past(0.19, 0.03, q.x) * past(0.082, 0.012, q.y);
  return max(body, nape);
}
float cheeks(vec4 q) {
  float behindEye = past(${num(EYE.s + 0.045)}, 0.012, q.x) * past(-0.052, 0.01, q.y) * (1.0 - past(0.05, 0.012, q.y));
  return behindEye * (1.0 - past(-0.012, 0.006, gillGap(q))) * (1.0 - ridge(q.x - cheekEdge(q.y), 0.009));
}
float eyeGap(vec4 q) { return length(q.xy - vec2(${num(EYE.s)}, ${num(EYE.y)})) / ${num(EYE.radius)}; }

/** 表面の高さ。長さの単位は体長 */
float relief(vec4 q) {
  float h = 0.0;
  vec4 plate = scales(lattice(q));
  float on = scaled(q);
  // 胸のうろこは薄い
  float breast = (1.0 - smoothstep(0.03, 0.08, q.w)) * (1.0 - smoothstep(0.24, 0.42, q.x));
  h += on * 0.0013 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.16, plate.y);
  // うろこの筋
  h += on * 0.00002 * sin(plate.y * 42.0) * smoothstep(0.1, 0.3, plate.y);
  // 側線の管
  vec2 cell = lattice(q);
  h += on * 0.0007 * ridge(q.z, 0.0016) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  vec4 small = scales(vec2(q.x, q.z) * 125.0);
  h += cheeks(q) * 0.00045 * small.x * smoothstep(0.0, 0.2, small.y);
  // えらぶたの縁と、その手前の骨
  float gill = gillGap(q);
  h -= 0.0016 * ridge(gill - 0.002, 0.0028) * (1.0 - past(0.085, 0.012, q.y));
  float cheek = q.x - cheekEdge(q.y);
  float cheekSeen = (1.0 - past(0.05, 0.015, q.y)) * overChin(q);
  h -= 0.0009 * ridge(cheek, 0.0022) * cheekSeen;
  h += 0.0006 * ridge(cheek + 0.007, 0.005) * cheekSeen;
  // えらぶたの上を走る骨の筋
  h += 0.0003 * sin(atan(q.y + 0.01, q.x - 0.186) * 26.0) * past(0.0, 0.012, cheek - 0.008) * past(0.0, 0.012, -gill - 0.006) * (1.0 - past(0.07, 0.02, q.y)) * overChin(q);
  // 上あごの骨板の縁と溝
  float above = q.y - lipAt(q.x);
  float plateTop = plateAt(q.x);
  float jaws = 1.0 - past(${num(JAW.s)}, 0.006, q.x);
  h -= 0.0009 * ridge(above - plateTop, 0.0018) * (1.0 - past(plateEnd(above), 0.002, q.x)) * past(0.02, 0.01, q.x);
  h -= 0.0012 * ridge(above, 0.0013) * jaws;
  h -= 0.001 * ridge(q.x - plateEnd(above) - 0.001, 0.002) * past(-0.002, 0.003, above) * (1.0 - past(plateTop + 0.002, 0.004, above));
  // 下あごの骨。下の縁が盛り上がって、のどの皮との間に溝ができる
  float bone = q.w - chinAt(q.x);
  float underside = smoothstep(0.004, -0.012, above) * (1.0 - past(0.29, 0.01, q.x));
  h += underside * (0.0008 * ridge(bone - 0.0045, 0.0032) - 0.0014 * ridge(bone, 0.0017));
  // 縁に沿う、もう一段の浅い段。穴はその間に並ぶ
  h -= 0.0004 * ridge(bone - 0.0135 - q.x * 0.04, 0.0016) * jawBone(q);
  h -= 0.0011 * poresAt(q, 0.0014) - 0.0004 * poresAt(q, 0.0027);
  // あごの先の合わせ目
  h -= 0.0009 * ridge(q.w, 0.0012) * (1.0 - smoothstep(0.02, 0.05, q.x));
  // えらの下のひだ
  vec2 fan = fanAt(q);
  h += 0.0016 * foldAt(fan.x) * fan.y;
  // 舌を支える骨が、のどの皮の下で左右に盛り上がる
  h += 0.0016 * ridge(q.w - chinAt(q.x) * 0.52, 0.0045) * smoothstep(0.045, 0.085, q.x) * (1.0 - smoothstep(0.11, 0.15, q.x));
  // のどの皮の、前後に走る細かなしわ
  float gular = (1.0 - past(0.0, 0.002, bone)) * (1.0 - past(0.0, 0.004, gill));
  h += 0.0005 * gular * (cloud(vec2(q.x * 34.0, q.w * 300.0)) - 0.5);
  // 鼻の穴と、目の周り
  h -= 0.002 * (ridge(length((q.xy - vec2(0.048, 0.029)) * vec2(1.0, 1.3)), 0.0022) + ridge(length((q.xy - vec2(0.059, 0.034)) * vec2(1.0, 1.3)), 0.0026));
  float eye = eyeGap(q);
  h -= 0.0011 * ridge(eye - 1.22, 0.07) + 0.0005 * ridge(eye - 1.55, 0.09);
  // 頭の皮の細かなしぼ
  h += (1.0 - on) * (1.0 - gular) * 0.0003 * (cloud(q.xz * 260.0) - 0.5);
  return h;
}
`;

const COLOR = /* glsl */ `
varying vec4 vAt;
varying float vLevel;
${ANATOMY}
void main() {
  vec4 q = vAt;
  float s = q.x, down = vLevel;
  float on = scaled(q);
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float mottle = cloud(vec2(s * 34.0, q.z * 46.0));
  float broad = cloud(vec2(s * 11.0 + 4.0, q.z * 17.0));

  // 背は暗いオリーブ、体側は緑がかった金、腹は白
  float level = down + (broad - 0.5) * 0.13 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x2a3816)}, ${rgb(0x4b6320)}, smoothstep(0.02, 0.26, level));
  color = mix(color, ${rgb(0x87923a)}, smoothstep(0.24, 0.44, level));
  color = mix(color, ${rgb(0xcdc484)}, smoothstep(0.44, 0.64, level));
  color = mix(color, ${rgb(0xf3eedb)}, smoothstep(0.62, 0.82, level));
  // 背のまだら
  color = mix(color, ${rgb(0x1e2811)}, smoothstep(0.5, 0.68, mottle) * (1.0 - smoothstep(0.2, 0.42, down)) * 0.6);

  // 一枚ごとの濃淡。付け根が濃く、縁が細く光る
  float tone = 0.86 + 0.22 * plate.z;
  tone *= mix(0.72, 1.12, smoothstep(0.28, 0.72, plate.x));
  tone *= mix(0.62, 1.0, smoothstep(0.0, 0.13, plate.y));
  color *= mix(1.0, tone, on * mix(1.0, 0.45, smoothstep(0.5, 0.8, level)));
  // 腹側のうろこには、列に沿って黒い点が並ぶ
  float dots = ridge(length(vec2(plate.x - 0.42, plate.w)), 0.2) * on * step(0.42, plate.z);
  color = mix(color, ${rgb(0x4d5228)}, dots * smoothstep(0.52, 0.6, level) * (1.0 - smoothstep(0.7, 0.82, level)) * 0.55);

  // 頭
  float head = 1.0 - on;
  float gill = gillGap(q);
  float lip = q.y - lipAt(s);
  color = mix(color, mix(${rgb(0x5d6a33)}, ${rgb(0x9aa056)}, smoothstep(0.28, 0.62, down)), head * 0.55 * (1.0 - smoothstep(0.55, 0.72, down)));
  color *= 1.0 - 0.28 * head * (1.0 - smoothstep(0.6, 0.78, down)) * (cloud(q.xy * 120.0) - 0.4);
  // のどの皮。薄く、血の色がわずかに透ける
  float bone = q.w - chinAt(s);
  float front = 1.0 - past(0.0, 0.003, gill);
  float throat = front * (1.0 - past(0.0, 0.002, bone));
  color = mix(color, mix(${rgb(0xf6ece6)}, ${rgb(0xeed9d2)}, smoothstep(0.3, 0.8, cloud(vec2(s * 40.0, q.w * 90.0)))), throat);
  // あごの骨。銀がかった白に、口の縁と先から灰緑がにじむ
  float jaw = jawBone(q);
  float speck = cloud(vec2(s * 85.0, q.w * 130.0));
  color = mix(color, mix(${rgb(0xf3f0e6)}, ${rgb(0xdddccc)}, smoothstep(0.35, 0.65, broad)), jaw);
  float stain = max((1.0 - smoothstep(0.0, 0.06, s)) * 0.8, 1.0 - smoothstep(0.004, 0.02, -lip + (speck - 0.5) * 0.016) * (1.0 - 0.25 * smoothstep(0.5, 0.65, speck)));
  color = mix(color, ${rgb(0x6d7443)}, jaw * stain * (0.4 + 0.6 * smoothstep(0.36, 0.6, speck)) * 0.8);
  // 口角の後ろ、えらぶたの下の縁はクリーム色
  float cream = front * past(0.001, 0.003, bone) * (1.0 - smoothstep(0.014, 0.034, bone)) * past(${num(JAW.s)}, 0.02, s) * (1.0 - past(0.245, 0.03, s));
  color = mix(color, ${rgb(0xefe2b4)}, cream * 0.7);
  // えらの下のひだ。骨は白く、膜の沈む所は青みがかって陰る
  vec2 fan = fanAt(q);
  float fold = foldAt(fan.x);
  color = mix(color, mix(${rgb(0xc2bebf)}, ${rgb(0xf7f4ea)}, smoothstep(0.02, 0.6, fold)), fan.y * 0.85);
  // 目からえらぶたへ流れる、頬の黒い筋
  float away = max(0.0, s - ${num(EYE.s)});
  float bars = ridge(q.y - ${num(EYE.y)} + away * 0.12, 0.0062 + away * 0.02) + ridge(q.y - 0.012 + away * 0.36, 0.0048) * 0.85 + ridge(q.y + 0.006 + away * 0.5, 0.004) * 0.7;
  bars *= past(${num(EYE.s + 0.012)}, 0.014, s) * (1.0 - past(-0.012, 0.01, gill)) * smoothstep(0.3, 0.55, cloud(q.xy * 60.0));
  // 目から口先へも一筋
  bars += ridge(q.y - ${num(EYE.y)} + (${num(EYE.s)} - s) * 0.3, 0.004) * (1.0 - past(${num(EYE.s - 0.01)}, 0.01, s)) * past(0.03, 0.02, s) * 0.55;
  // えらぶたの角の黒い点
  float spot = ridge(length((q.xy - vec2(${num(GILL.s - 0.015)}, 0.018)) * vec2(1.0, 0.72)), 0.0105);
  color = mix(color, ${rgb(0x20270f)}, clamp(bars * 0.72 + spot * 0.9, 0.0, 0.92));

  // 尾びれの付け根は、ひれの色へ溶け込む
  color = mix(color, ${rgb(0x4c582b)}, smoothstep(0.815, 0.858, s + (mottle - 0.5) * 0.03));

  // 溝や重なりの陰
  float shade = 1.0;
  shade *= 1.0 - 0.62 * ridge(gill - 0.0035, 0.0045) * (1.0 - past(0.085, 0.015, q.y));
  shade *= 1.0 - 0.3 * ridge(s - cheekEdge(q.y), 0.003) * (1.0 - past(0.05, 0.015, q.y)) * overChin(q);
  // あごの骨の下の溝、先の合わせ目、感覚の穴
  float underside = smoothstep(0.004, -0.012, lip) * (1.0 - past(0.285, 0.01, s));
  shade *= 1.0 - 0.5 * ridge(bone + 0.0008, 0.0021) * underside;
  shade *= 1.0 - 0.45 * ridge(q.w, 0.0013) * (1.0 - smoothstep(0.02, 0.05, s));
  shade *= 1.0 - 0.6 * min(1.0, poresAt(q, 0.0014));
  float above = lip;
  float jaws = 1.0 - past(${num(JAW.s)}, 0.006, s);
  shade *= 1.0 - 0.75 * ridge(above, 0.0017) * jaws;
  float plateTop = plateAt(s);
  shade *= 1.0 - 0.34 * ridge(above - plateTop, 0.0022) * (1.0 - past(plateEnd(above), 0.002, s)) * past(0.02, 0.01, s);
  shade *= 1.0 - 0.34 * ridge(s - plateEnd(above) - 0.001, 0.0028) * past(-0.002, 0.003, above) * (1.0 - past(plateTop + 0.002, 0.004, above));
  shade *= 1.0 - 0.85 * (ridge(length((q.xy - vec2(0.048, 0.029)) * vec2(1.0, 1.3)), 0.0022) + ridge(length((q.xy - vec2(0.059, 0.034)) * vec2(1.0, 1.3)), 0.0026));
  float eye = eyeGap(q);
  shade *= mix(0.3, 1.0, smoothstep(0.92, 1.3, eye));
  // ひれの付け根
  shade *= 1.0 - 0.4 * ridge(length((q.xy - vec2(0.317, -0.047)) * vec2(1.0, 0.6)), 0.014);
  color *= shade;

  // 体側の帯。形の揃わない斑が、尾へ向かってつながる
  float wander = (cloud(vec2(s * 24.0, 1.7)) - 0.5) * 0.02;
  float half_ = (0.012 + 0.013 * cloud(vec2(s * 30.0, 8.0))) * mix(1.0, 0.72, smoothstep(0.55, 0.85, s));
  float ragged = (cloud(vec2(s * 90.0, q.z * 120.0)) - 0.5) * 0.02;
  float band = 1.0 - smoothstep(half_ * 0.55, half_ * 1.25, abs(q.z - 0.006 + wander) + ragged);
  band *= past(0.3, 0.02, s) * mix(0.62, 1.0, smoothstep(0.25, 0.5, cloud(vec2(s * 21.0, 3.0)) + smoothstep(0.55, 0.8, s) * 0.3));
  band *= mix(1.0, 0.72 + 0.28 * plate.x, on);
  gl_FragColor = vec4(color, clamp(band, 0.0, 1.0));
}`;

const RELIEF = /* glsl */ `
varying vec4 vAt;
varying float vLevel;
${ANATOMY}
void main() {
  vec4 q = vAt;
  // 高さ y は、体の周りをたどると一緒に変わる
  float fall = clamp(dFdy(vAt.y) / max(1e-6, abs(dFdy(vAt.z))), -1.0, 0.0);
  const float e = 0.00035;
  float here = relief(q);
  float back = relief(q + vec4(e, 0.0, 0.0, 0.0));
  float under = relief(q + vec4(0.0, fall * e, e, -e));
  vec2 slope = clamp(vec2(here - back, here - under) / e, -1.6, 1.6);
  vec3 normal = normalize(vec3(slope, 1.0));

  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.44, mix(0.5, 0.3, smoothstep(0.0, 0.3, plate.y)), on);
  float side = smoothstep(0.2, 0.42, vLevel) * (1.0 - smoothstep(0.72, 0.95, vLevel) * 0.5);
  float gillPlate = past(cheekEdge(q.y) + 0.006, 0.008, q.x) * (1.0 - on);
  float silver = side * (on * (0.55 + 0.45 * plate.z) + gillPlate * overChin(q) * 0.8 + jawBone(q) * 0.5 + 0.15);
  gl_FragColor = vec4(normal.xy * 0.5 + 0.5, rough, clamp(silver, 0.0, 1.0));
}`;

export const paintSkin = (renderer: THREE.WebGLRenderer): Skin => paintLayers(renderer, createPattern(), [2048, 1024], {
  color: { shader: COLOR, colorSpace: THREE.SRGBColorSpace },
  relief: { shader: RELIEF, colorSpace: THREE.NoColorSpace },
});
