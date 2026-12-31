import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { EYESPOT, LIP, SHAPE, TAIL_ROOT } from './form';

/** オヤニラミの色と模様。えらぶたの青緑の目玉と、本物の目から広がる赤い筋が目印。縄張りを守る個体は、背の筋だけを残して黒ずむ */

const { eye, gill } = SHAPE;

const SHARED = /* glsl */ `
/** うろこのある所。えらの後ろから、うなじを通って目の後ろまで */
float scaled(vec4 q) {
  float ragged = (cloud(q.xz * 90.0) - 0.5) * 0.012;
  float nape = past(0.205, 0.008, q.x + 1.2 * (q.y - 0.09) + ragged) * past(0.062, 0.006, q.y);
  return max(past(0.006, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらの縁の線。目玉より上では、皮がつながって消える */
float gillSeen(vec4 q) { return 1.0 - past(${num(EYESPOT.y + EYESPOT.tall)}, 0.01, q.y); }
/** 口の線からの高さ。先で下がる分も合わせる（form.ts の lineAt と同じ式） */
float lipGap(vec4 q) { return overLip(q) + ${num(LIP.dip)} * exp(-pow(q.x / ${num(LIP.wide)}, 2.0)); }
/** えらぶたの手前の骨の縁 */
float cheekEdge(float y) { float d = y - 0.004; return 0.194 - (d > 0.0 ? 5.0 : 9.0) * d * d; }
/** 下あごの骨の下の縁。口角より後ろは、えらぶたの下の縁へ続く。値は腹の真ん中からの道のり */
float chinAt(float s) { return mix(0.003 + 0.36 * s, gillAt(s) + mix(0.026, 0.008, smoothstep(0.14, 0.25, s)), smoothstep(0.08, 0.13, s)); }
/** のどの縁より上。頬の模様を、のどまで回さない */
float overChin(vec4 q) { return past(chinAt(q.x) + 0.003, 0.004, q.w); }
float cheekSeen(vec4 q) { return (1.0 - past(0.05, 0.012, q.y)) * overChin(q) * headBone(q); }
/** えらの下に並ぶ細い骨と、間の膜。x は何本目か、y は見える濃さ */
vec2 fanAt(vec4 q) {
  float from = gillAt(q.x), to = chinAt(q.x);
  float across = (to - q.w) / max(0.002, to - from);
  float seen = smoothstep(0.09, 0.14, q.x) * past(0.02, 0.05, across) * (1.0 - past(1.0, 0.04, across)) * (1.0 - past(0.25, 0.012, q.x));
  seen *= mix(past(0.005, 0.003, q.w), 1.0, past(${num(gill.apex)}, 0.012, q.x));
  return vec2(across * 4.4 + (noise(vec2(q.x * 19.0, 3.0)) - 0.5) * 0.3, seen);
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.42, t) * (1.0 - smoothstep(0.46, 1.0, t)); }
/** 上あごの骨板の上の縁。後ろほど幅広く、目の下で丸く閉じる。値は口の線からの高さ */
float plateTop(float s) { float t = s / 0.109; return (0.008 + 0.13 * s) * sqrt(max(0.0, 1.0 - t * t * t * t * t * t * t * t)); }
float plateEdge(vec4 q, float w) { return ridge(lipGap(q) - plateTop(q.x), w) * (1.0 - past(0.1085, 0.0015, q.x)); }
float inPlate(vec4 q) { return past(0.0, 0.002, lipGap(q)) * (1.0 - past(plateTop(q.x), 0.002, lipGap(q))) * (1.0 - past(0.109, 0.002, q.x)); }
/** えらぶたの目玉。1 が縁 */
float spotGap(vec4 q) { return length((q.xy - vec2(${num(EYESPOT.s)}, ${num(EYESPOT.y)})) / vec2(${num(EYESPOT.long)}, ${num(EYESPOT.tall)})); }
/** 目玉の色。芯は青緑で、暗い輪、淡い金の縁の順に囲む。前は橙に染まる。at はだ円の中での位置（前後, 上下） */
vec3 eyespot(vec2 at) {
  float gap = length(at);
  vec3 core = mix(${rgb(0x2fb4bd)}, ${rgb(0x15606e)}, smoothstep(0.1, 0.55, length(at - vec2(0.12, 0.14))));
  vec3 color = mix(core, ${rgb(0x07161b)}, smoothstep(0.54, 0.7, gap));
  vec3 rim = mix(${rgb(0xe0742c)}, ${rgb(0xe9d79a)}, smoothstep(-0.25, 0.4, at.x));
  return mix(color, rim, smoothstep(0.79, 0.87, gap));
}
/** 鼻の穴。目の前に2つ並ぶ */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.044, 0.0315)), size) + ridge(length(q.xy - vec2(0.06, 0.041)), size * 0.9); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.764, 0.8, q.x + 2.6 * q.y * q.y + (cloud(q.xy * 110.0) - 0.5) * 0.014); }

/** 本物の目から後ろへ広がる筋。x は赤い筋、y はその間の淡い筋。遠いほど切れて、点になる */
vec2 rays(vec4 q) {
  vec2 d = q.xy - vec2(${num(eye.s - 0.012)}, ${num(eye.y)});
  float far = length(d), angle = atan(d.y, d.x) + (cloud(q.xy * 48.0) - 0.5) * 0.2;
  // どの筋も、後ろで下へ流れる
  angle += 2.6 * max(0.0, far - 0.045);
  float turn = (0.3 - angle) / 0.235;
  float seen = past(0.6, 0.12, turn + 0.4) * (1.0 - past(4.6, 0.12, turn)) * past(1.05, 0.06, eyeGap(q)) * headBone(q) * overChin(q) * (1.0 - inPlate(q));
  float wave = cos(turn * 6.2832), broken = smoothstep(0.36, 0.56, cloud(vec2(far * 75.0, floor(turn + 0.5) * 7.0 + 2.0)));
  float thin = mix(1.0, broken, smoothstep(0.05, 0.1, far));
  return vec2(smoothstep(0.2, 0.75, wave) * thin, smoothstep(0.1, 0.85, -wave) * mix(0.5, 1.0, broken)) * seen;
}
/** 背から腹へ下りる暗い横帯。縁はうろこごとにちぎれる */
float bars(vec4 q) {
  vec4 plate = scales(lattice(q));
  float x = q.x + 0.05 * q.y + (cloud(vec2(q.x * 26.0, q.y * 24.0)) - 0.5) * 0.034 + (plate.z - 0.5) * 0.008;
  float found = 0.0;
  for (float i = 0.0; i < 7.0; i++) {
    float r = hash(vec2(i, 5.0)), r2 = hash(vec2(i, 11.0));
    float at = 0.292 + i * 0.081 + (r - 0.5) * 0.012;
    float reach = 1.0 - smoothstep(0.66, 0.92, vLevel + 0.12 * (r2 - 0.5));
    float wide = mix(0.012, 0.0215, reach) * mix(0.85, 1.1, r2);
    // 濃さは1本ごとに違い、背で濃く、下で途切れる
    found = max(found, (1.0 - smoothstep(wide * 0.55, wide * 1.25, abs(x - at))) * reach * mix(0.78, 1.0, r));
  }
  float torn = smoothstep(0.3, 0.52, cloud(vec2(q.x * 44.0, q.y * 30.0) + 3.0) + 0.25 * (1.0 - smoothstep(0.2, 0.6, vLevel)));
  return found * mix(0.65, 1.0, smoothstep(0.1, 0.5, plate.z)) * mix(0.55, 1.0, torn) * scaled(q);
}
/** 口先から背びれまで、背の真ん中を通る淡い筋 */
float crest(vec4 q) { return (1.0 - smoothstep(0.004, 0.03, vLevel + (cloud(q.xz * 60.0) - 0.42) * 0.036)) * (1.0 - past(0.26, 0.04, q.x)) * mix(0.55, 1.0, cloud(q.xz * 130.0)); }
/** 胸のあたりに、うろこの列に沿って並ぶ赤い点 */
float rubies(vec4 q) {
  vec4 plate = scales(lattice(q));
  float spot = ridge(length(vec2((plate.x - 0.55) * 1.3, plate.w)), 0.24) * step(0.45, plate.z);
  return spot * scaled(q) * smoothstep(0.36, 0.5, vLevel) * (1.0 - smoothstep(0.74, 0.88, vLevel)) * (1.0 - smoothstep(0.42, 0.62, q.x));
}
/** 表面の高さ */
float relief(vec4 q) {
  float bare = smoothstep(0.95, 1.08, spotGap(q));
  float on = scaled(q) * bare;
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  float breast = (1.0 - smoothstep(0.03, 0.09, q.w)) * (1.0 - smoothstep(0.26, 0.42, q.x));
  float h = (1.0 - past(0.79, 0.012, q.x)) * on * 0.00068 * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.24, plate.y);
  h += on * 0.0006 * ridge(q.z, 0.0017) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  // 頬とえらぶたの、細かいうろこ
  float cheeks = past(0.13, 0.012, q.x) * overChin(q) * headBone(q) * (1.0 - past(0.07, 0.012, q.y)) * smoothstep(1.2, 1.6, eyeGap(q)) * bare;
  vec4 small = scales(q.xz * 105.0);
  h += cheeks * 0.00035 * small.x * smoothstep(0.0, 0.34, small.y);
  h -= 0.0014 * ridge(gillGap(q) - 0.002, 0.003) * gillSeen(q);
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0009 * ridge(cheek, 0.0026) * cheekSeen(q);
  h += 0.0005 * ridge(cheek + 0.008, 0.006) * cheekSeen(q);
  h += 0.0006 * (1.0 - smoothstep(0.6, 1.05, spotGap(q)));
  // 唇と、目の下まで伸びる上あごの骨板
  float above = lipGap(q);
  h -= 0.0022 * ridge(above, 0.002) * mouth(q);
  h -= 0.0012 * plateEdge(q, 0.0022);
  h += 0.0005 * inPlate(q);
  h += 0.0011 * ridge(above + 0.0055, 0.004) * mouth(q);
  h -= 0.0008 * ridge(above + 0.0115, 0.002) * (1.0 - past(0.085, 0.01, q.x));
  float bone = q.w - chinAt(q.x);
  float underside = smoothstep(0.004, -0.012, above) * (1.0 - past(0.25, 0.012, q.x));
  h += underside * (0.0008 * ridge(bone - 0.005, 0.0036) - 0.0013 * ridge(bone, 0.0019));
  h -= 0.0008 * ridge(q.w, 0.0014) * (1.0 - smoothstep(0.02, 0.06, q.x));
  vec2 fan = fanAt(q);
  h += 0.0014 * foldAt(fan.x) * fan.y;
  h -= 0.0018 * nostrils(q, 0.0028);
  h -= 0.0009 * ridge(eyeGap(q) - 1.2, 0.08);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.42, mix(0.54, 0.34, smoothstep(0.0, 0.3, plate.y)), on) + 0.1 * smoothstep(0.3, 0.1, vLevel);
  float flank = smoothstep(0.2, 0.5, vLevel) * (1.0 - 0.5 * smoothstep(0.75, 0.95, vLevel));
  float dull = max(tailRoot(q), 1.0 - smoothstep(0.95, 1.1, spotGap(q)));
  float cheek = headBone(q) * (1.0 - on) * rays(q).y;
  return vec2(mix(rough, 0.5, dull), (1.0 - dull) * (flank * on * (0.35 + 0.4 * plate.z) * (1.0 - 0.8 * bars(q)) + 0.7 * cheek));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.5 * ridge(gillGap(q) - 0.0035, mix(0.0032, 0.0055, smoothstep(0.04, 0.1, q.w))) * gillSeen(q);
  shade *= 1.0 - 0.28 * ridge(q.x - cheekEdge(q.y), 0.0034) * cheekSeen(q);
  float above = lipGap(q);
  shade *= 1.0 - 0.75 * ridge(above, 0.0022) * mouth(q);
  shade *= 1.0 - 0.4 * plateEdge(q, 0.0028);
  shade *= 1.0 - 0.28 * ridge(above + 0.0115, 0.0026) * (1.0 - past(0.085, 0.01, q.x));
  float bone = q.w - chinAt(q.x);
  shade *= 1.0 - 0.34 * ridge(bone + 0.0008, 0.0028) * smoothstep(0.004, -0.012, above) * (1.0 - past(0.25, 0.012, q.x));
  shade *= 1.0 - 0.8 * nostrils(q, 0.0028);
  // 胸びれの付け根
  shade *= 1.0 - 0.35 * ridge(length((q.xy - vec2(0.3, -0.037)) * vec2(1.0, 0.45)), 0.012);
  shade *= mix(0.4, 1.0, smoothstep(0.92, 1.28, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 iris = mix(vec3(0.008), ${rgb(0xa8482c)}, smoothstep(0.46, 0.54, gap));
  return mix(iris, color, smoothstep(0.8, 0.92, gap));
}
/** うろこ一枚ごとの濃淡。付け根が濃く、縁が明るい */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.95 + (plate.z - 0.5) * 0.22) * mix(1.0 - 0.36 * deep, 1.08, smoothstep(0.26, 0.72, plate.x)) * mix(1.0 - 0.38 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** 側線の、淡い点の並び */
float pores(vec4 q) { return ridge(q.z, 0.0026) * (0.5 + 0.5 * sin(lattice(q).x * 6.2832)) * scaled(q); }
/** 頭から尾の付け根まで、どちらの装いにも共通の仕上げ。dark は、尾の付け根と目玉のまわりを暗くする割合 */
vec3 finished(vec4 q, vec3 color, float dark) {
  // 目玉の前は、肌にも橙がにじむ
  vec2 at = (q.xy - vec2(${num(EYESPOT.s)}, ${num(EYESPOT.y)})) / vec2(${num(EYESPOT.long)}, ${num(EYESPOT.tall)});
  color = mix(color, ${rgb(0xb8401f)}, (1.0 - smoothstep(0.35, 0.95, length((at - vec2(-1.15, 0.05)) * vec2(1.1, 1.3)))) * 0.85);
  color = mix(color, eyespot(at), 1.0 - smoothstep(0.94, 1.04, length(at)));
  color = mix(color, ${rgb(TAIL_ROOT)} * dark * mix(netting(q, 0.8), 1.0, past(0.79, 0.012, q.x)), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}
/** ふだんの色。黄褐色の地に、暗い褐色の横帯 */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 16.0));
  float level = vLevel + (broad - 0.5) * 0.14 + (mottle - 0.5) * 0.06;
  vec3 color = mix(${rgb(0x4a361d)}, ${rgb(0x755a30)}, smoothstep(0.03, 0.24, level));
  color = mix(color, ${rgb(0x9a7f49)}, smoothstep(0.24, 0.5, level));
  color = mix(color, ${rgb(0xbba069)}, smoothstep(0.5, 0.74, level));
  color = mix(color, ${rgb(0xd4c49a)}, smoothstep(0.78, 0.96, level));
  color *= netting(q, 1.0 - smoothstep(0.55, 0.9, level) * 0.5);
  color = mix(color, ${rgb(0x3b2a17)}, smoothstep(0.48, 0.64, mottle * 0.6 + broad * 0.4) * (1.0 - smoothstep(0.36, 0.66, vLevel)) * 0.7);
  color = mix(color, mix(${rgb(0x33220f)}, ${rgb(0x24170b)}, mottle) * netting(q, 0.5), bars(q) * 0.95);
  color = mix(color, ${rgb(0xb4461f)}, rubies(q) * 0.75);
  color = mix(color, ${rgb(0xd9c894)}, pores(q) * 0.55);
  // 頭。金を帯びた黄緑の地に、赤い筋
  vec3 face = mix(${rgb(0x584424)}, ${rgb(0x86733f)}, smoothstep(0.1, 0.38, level));
  face = mix(face, ${rgb(0xb2965a)}, smoothstep(0.38, 0.62, level));
  // あごと頬に、赤褐色の細かい点
  face = mix(face, ${rgb(0x7a4a28)}, smoothstep(0.56, 0.68, cloud(q.xy * vec2(95.0, 110.0))) * smoothstep(0.3, 0.5, vLevel) * 0.6);
  face = mix(face, ${rgb(0x3d2c17)}, smoothstep(0.5, 0.66, mottle) * (1.0 - smoothstep(0.24, 0.4, vLevel)) * 0.75);
  vec2 ray = rays(q);
  face = mix(face, ${rgb(0xc9bd80)}, ray.y * 0.6);
  face = mix(face, ${rgb(0x8a3218)}, ray.x * 0.9);
  face = mix(face, mix(${rgb(0x9c8150)}, ${rgb(0x6f5430)}, smoothstep(0.45, 0.65, mottle)), inPlate(q) * 0.7);
  vec2 fan = fanAt(q);
  face = mix(face, mix(${rgb(0xcdc09a)}, ${rgb(0xa89a70)}, smoothstep(0.35, 0.7, cloud(vec2(q.x * 120.0, q.w * 160.0)))), (1.0 - overChin(q)) * 0.9);
  face = mix(face, mix(${rgb(0x8c8058)}, ${rgb(0xddd2ac)}, smoothstep(0.02, 0.6, foldAt(fan.x))), fan.y * 0.85);
  face *= 0.9 + 0.2 * cloud(q.xy * 130.0);
  color = mix(color, face, headBone(q) * (1.0 - scaled(q)));
  color = mix(color, ${rgb(0xb79c68)}, crest(q) * 0.75);
  return finished(q, color, 1.0);
}
/** 縄張りを守る個体の色。全身が黒褐色に沈み、背の淡い筋、頬の筋、目玉が浮き上がる */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 16.0));
  float level = vLevel + (broad - 0.5) * 0.14 + (mottle - 0.5) * 0.06;
  vec3 color = mix(${rgb(0x1c1610)}, ${rgb(0x2c231a)}, smoothstep(0.05, 0.4, level));
  color = mix(color, ${rgb(0x40362a)}, smoothstep(0.6, 0.92, level));
  color *= netting(q, 0.9);
  color = mix(color, ${rgb(0x120d09)}, bars(q) * 0.75);
  // 帯の間に、淡いうろこが少し残る
  vec4 plate = scales(lattice(q));
  color = mix(color, ${rgb(0x8f8463)}, scaled(q) * (1.0 - bars(q)) * smoothstep(0.62, 0.8, plate.z * 0.45 + broad * 0.7) * smoothstep(0.2, 0.36, vLevel) * 0.5);
  color = mix(color, ${rgb(0x7d2a16)}, rubies(q) * 0.55);
  color = mix(color, ${rgb(0x8d8062)}, pores(q) * 0.5);
  vec3 face = mix(${rgb(0x1f1811)}, ${rgb(0x3b3121)}, smoothstep(0.15, 0.5, level));
  vec2 ray = rays(q);
  face = mix(face, ${rgb(0x8a8550)}, ray.y * 0.75);
  face = mix(face, ${rgb(0x4a170d)}, ray.x * 0.85);
  face = mix(face, ${rgb(0x4a4029)}, inPlate(q) * 0.7);
  vec2 fan = fanAt(q);
  face = mix(face, ${rgb(0x574c38)}, (1.0 - overChin(q)) * 0.9);
  face = mix(face, mix(${rgb(0x352c1f)}, ${rgb(0x7d7156)}, smoothstep(0.02, 0.6, foldAt(fan.x))), fan.y * 0.85);
  face *= 0.88 + 0.24 * cloud(q.xy * 130.0);
  color = mix(color, face, headBone(q) * (1.0 - scaled(q)));
  color = mix(color, ${rgb(0xbfa671)}, crest(q));
  return finished(q, color, 0.42);
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 29.0 + sin(angle * 8.0) * 2.0);
  // 虹彩は赤く、瞳を金色の細い輪が囲む。上のほうは暗い
  vec3 iris = mix(${rgb(0x7c2414)}, ${rgb(0xc4583a)}, fibre * 0.6 + 0.4 * smoothstep(0.6, 0.95, r));
  iris = mix(iris, ${rgb(0x2a1a10)}, smoothstep(0.45, 1.0, sin(angle)) * 0.6);
  vec3 color = mix(${rgb(0xe6c067)}, iris, smoothstep(0.54, 0.61, r));
  color = mix(vec3(0.002), color, smoothstep(0.47, 0.51, r));
  return mix(color, ${rgb(0x1c150d)}, smoothstep(0.96, 1.16, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // えらぶたの目玉。だ円の外は描かない
  if (abs(kind - ${num(EYESPOT.kind)}) < 0.2) {
    vec2 at = vec2(mix(${num(EYESPOT.from)}, ${num(EYESPOT.to)}, v), mix(${num(EYESPOT.root)}, ${num(EYESPOT.tip)}, v) * (1.0 - 2.0 * u));
    float gap = length(at);
    vec3 core = mix(${rgb(0x2fb4bd)}, ${rgb(0x15606e)}, smoothstep(0.1, 0.55, length(at - vec2(0.12, 0.14))));
    vec3 color = mix(core, ${rgb(0x07161b)}, smoothstep(0.54, 0.7, gap));
    color = mix(color, mix(${rgb(0xe0742c)}, ${rgb(0xe9d79a)}, smoothstep(-0.25, 0.4, at.x)), smoothstep(0.79, 0.87, gap));
    return vec4(color, 1.0 - smoothstep(0.95, 1.01, gap));
  }
  float isSpiny = 1.0 - step(0.5, kind), isTail = 1.0 - step(0.5, abs(kind - 2.0));
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  float isFan = 1.0 - max(isSpiny, max(isPectoral, isPelvic));
  vec3 web = mix(${rgb(0x966c34)}, ${rgb(0xb88a48)}, smoothstep(0.1, 0.8, v));
  vec3 bone = mix(${rgb(0x6b4820)}, ${rgb(0x986830)}, v);
  web = mix(web, ${rgb(0x8a5a3c)}, isSpiny);
  bone = mix(bone, ${rgb(0x4e3320)}, isSpiny);
  web = mix(web, ${rgb(0xd2c08a)}, isPectoral);
  bone = mix(bone, ${rgb(0xa58d54)}, isPectoral);
  // 腹びれは、前が暗く、膜が赤橙に染まる
  web = mix(web, mix(${rgb(0x5a3a22)}, ${rgb(0xc2512a)}, smoothstep(0.1, 0.4, u)), isPelvic);
  bone = mix(bone, mix(${rgb(0x4a321e)}, ${rgb(0x8f4a2a)}, smoothstep(0.1, 0.4, u)), isPelvic);
  float film = 0.58 * isFan + 0.68 * isSpiny + 0.2 * isPectoral + 0.62 * isPelvic;
  float stem = isTail * (1.0 - smoothstep(0.12, 0.4, v));
  // 縄張りの個体は、ひれも黒ずみ、縁へ向かって赤みを帯びる
  float deep = dress * mix(0.85, 0.3, isPectoral);
  web = mix(web, mix(${rgb(0x2b221a)}, ${rgb(0x7c4a30)}, smoothstep(0.25, 0.95, v)), deep);
  bone = mix(bone, mix(${rgb(0x1c1610)}, ${rgb(0x6a3a24)}, smoothstep(0.25, 0.95, v)), deep);
  film = mix(film, 0.74, deep);
  // 尾びれの付け根は、体の端と同じ色で、透けない
  vec3 trunk = ${rgb(TAIL_ROOT)} * mix(1.0, 0.42, dress);
  web = mix(web, trunk, stem);
  bone = mix(bone, trunk * 0.86, stem);
  film = mix(film, 1.0, stem);
  // 条の間に、青白い点が列になって並ぶ
  float slip = finHash(vec2(floor(fin.x), kind + 3.0)) * 0.3;
  float dots = smoothstep(0.38, 0.18, length(vec2((fract(fin.x) - 0.5) * 0.95, (fract(v * 6.0 + slip) - 0.5) * 0.9)));
  dots *= isFan * smoothstep(0.2, 0.36, v) * (1.0 - smoothstep(0.86, 0.95, v));
  web = mix(web, ${rgb(0xc9ddd4)}, dots * mix(0.9, 0.6, dress));
  // 棘の先は白く抜ける
  float tip = isSpiny * smoothstep(0.84, 0.97, v);
  web = mix(web, ${rgb(0xe6d8b4)}, tip * 0.8);
  bone = mix(bone, ${rgb(0xe6d8b4)}, tip * 0.8);
  float thick = max(film, dots * 0.85);
  return vec4(mix(web, bone, ray), max(thick, ray * mix(0.84, 0.55, isPectoral)));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.85, 1.06, 0.92), vec3(1.12, 1.0, 0.78), glance); }`;

const { smoothstep } = MathUtils;

export const OYANIRAMI: FishPlan = {
  key: 'oyanirami',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.86, low: 0.86, eye: 1.28, grown: [0.4, 1.1], deepen: 0.02, anal: [1, 1], supple: [0.55, 0.15], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.3, gleam: 0.09 },
  scales: { size: 0.0185, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    // 縄張りを持つのは、育った個体の一部
    const owner = quirk < 0.4;
    return { dress: owner ? smoothstep(size, 7, 10) : 0, tone: 0.9 + 0.2 * ((quirk * 7.31) % 1) };
  },
};
