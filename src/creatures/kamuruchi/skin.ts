import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { NOSTRIL, SHAPE, TAIL_ROOT } from './form';

/** カムルチーの色と模様。くすんだ黄土色の地に、大きな黒褐色の斑が2列に並ぶ */

const SHARED = /* glsl */ `
float headBone(vec4 q) { return 1.0 - past(0.0, 0.003, gillGap(q)); }
/** 体のうろこ。えらより後ろと、首の後ろにある */
float scaled(vec4 q) {
  float nape = past(0.215, 0.02, q.x) * past(0.05, 0.012, q.y);
  // のどの切れ込みの間は皮
  return max(past(0.007, 0.003, gillGap(q)) * mix(smoothstep(0.17, 0.23, q.x), 1.0, smoothstep(0.03, 0.06, q.w)), nape);
}
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.836, 0.856, q.x + 4.0 * q.y * q.y + (cloud(q.xy * 130.0) - 0.5) * 0.012); }
/** 尾びれの付け根の色。ひれの14本の条が、体の端まで続いて見える */
vec3 rootColor(vec4 q) {
  float gap = abs(fract((0.041 - q.y) / 0.00623 + 0.5) - 0.5);
  return mix(${rgb(TAIL_ROOT)} * 0.66, ${rgb(0x453e2c)}, 1.0 - smoothstep(0.1, 0.34, gap));
}

/** 下あごの骨の下の縁。腹の真ん中からの道のりで表し、先で左右が合わさって U 字になる */
float chinAt(float s) { return 0.046 * sqrt(clamp((s - 0.014) / 0.092, 0.0, 1.0)); }
/** 上唇の上の縁。口角の後ろまで続く、幅の広い帯になる */
float lipTop(float s) { return mix(0.0075, 0.0125, smoothstep(0.0, 0.08, s)); }
float lipEnd(float above) { return ${num(SHAPE.lip.end + 0.006)} - 90.0 * (above - 0.004) * (above - 0.004); }
/** 口の線から下の、あごの骨の帯 */
float jawBone(vec4 q) { return smoothstep(0.003, -0.004, overLip(q)) * past(chinAt(q.x), 0.0025, q.w) * (1.0 - past(0.098, 0.012, q.x)); }
/** えらの下に扇に並ぶ細い骨と、間の膜。x は何本目か、y は見える濃さ */
vec2 fanAt(vec4 q) {
  float from = gillAt(q.x), to = chinAt(q.x);
  float across = (to - q.w) / max(0.002, to - from);
  float seen = smoothstep(0.105, 0.19, q.x + across * 0.03) * past(0.03, 0.05, across) * (1.0 - past(1.0, 0.05, across)) * smoothstep(0.004, 0.016, to - from);
  return vec2(across * 3.6 + (noise(vec2(q.x * 19.0, 3.0)) - 0.5) * 0.35, seen);
}
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.42, t) * (1.0 - smoothstep(0.46, 1.0, t)); }
/** 頬とえらぶたの境 */
float cheekEdge(float y) { float d = y + 0.004; return 0.186 - (d > 0.0 ? 5.0 : 9.0) * d * d; }
/** 頬と頭の上の境。ここから上は、板のように大きいうろこになる */
const float CROWN = 0.037;
/** その点を覆ううろこ。値は scales と同じで、size に1枚の幅を返す。頭と体で大きさが違う */
vec4 plateAt(vec4 q, float on, out float size) {
  size = on > 0.5 ? scaleSize(q.x) : q.y > CROWN ? 0.029 : 0.0172;
  return scales(on > 0.5 ? lattice(q) : q.xz / size);
}
/** 大きさの違ううろこの境目では、段が食い違って見えないように消す */
float seamless(vec4 q, float on) { return abs(2.0 * on - 1.0) * (1.0 - (1.0 - on) * ridge(q.y - CROWN, 0.004)); }
/** 目の縁からの隔たり。頭の上が平たいので、高さではなく、肌をたどった道のりで測る。1 が目の縁 */
float eyeFar(vec4 q) { return length(q.xz - vec2(${num(SHAPE.eye.s)}, -0.0038)) / ${num(SHAPE.eye.radius)}; }
/** 頭のうろこのある所。口先、唇、あごにはない */
float shielded(vec4 q) {
  float cheek = past(0.094, 0.01, q.x) * past(chinAt(q.x) + 0.004, 0.004, q.w);
  float crown = past(0.062, 0.012, q.x) * past(0.03, 0.006, q.y);
  return max(cheek, crown) * headBone(q) * (1.0 - scaled(q)) * smoothstep(1.3, 1.7, eyeFar(q));
}
/** 頭の感覚の穴。口先、目の周り、下あごに並ぶ */
float pores(vec4 q, float wide) {
  float found = ridge(length(q.xy - vec2(0.034, 0.0235)), wide) + ridge(length(q.xy - vec2(0.064, 0.0345)), wide) + ridge(length(q.xy - vec2(0.047, 0.001)), wide)
    + ridge(length(q.xy - vec2(0.072, 0.007)), wide) + ridge(length(q.xy - vec2(0.1, 0.0415)), wide);
  for (float i = 0.0; i < 5.0; i++) {
    float s = 0.024 + i * 0.016;
    found += ridge(length(vec2(q.x - s, q.w - chinAt(s) - 0.0055)), wide);
  }
  return found;
}
/** 目のすぐ前に開く、後ろの鼻の穴 */
float nostril(vec4 q, float wide) { return ridge(length((q.xy - vec2(0.0345, 0.0135)) * vec2(1.0, 1.2)), wide); }

/** 表面の高さ */
float relief(vec4 q) {
  float on = scaled(q), size;
  vec4 plate = plateAt(q, on, size);
  float breast = (1.0 - smoothstep(0.02, 0.07, q.w)) * (1.0 - smoothstep(0.26, 0.44, q.x));
  float thick = on * 0.0009 * (1.0 - 0.5 * breast) * (1.0 - tailRoot(q)) + shielded(q) * mix(0.0003, 0.0002, past(CROWN, 0.004, q.y));
  float h = thick * seamless(q, on) * plate.x * smoothstep(0.0, 0.36, plate.y);
  h += on * 0.0004 * ridge(q.z, 0.0016) * (0.55 + 0.45 * sin(lattice(q).x * 6.2832)) * (1.0 - tailRoot(q));
  float gill = gillGap(q), over = 1.0 - past(0.058, 0.01, q.y);
  h -= 0.0015 * ridge(gill - 0.0025, 0.0028) * over;
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0007 * ridge(cheek, 0.0026) * (1.0 - past(0.03, 0.01, q.y)) * past(chinAt(q.x), 0.005, q.w);
  // 唇の帯と、口の線
  float above = overLip(q);
  float band = past(-0.001, 0.0015, above) * (1.0 - past(lipTop(q.x), 0.0012, above)) * (1.0 - past(lipEnd(above), 0.002, q.x));
  h += 0.0009 * band;
  h -= 0.0022 * ridge(above, 0.0017) * mouth(q);
  h -= 0.0012 * ridge(above - lipTop(q.x) - 0.0008, 0.0016) * (1.0 - past(lipEnd(above), 0.003, q.x));
  h -= 0.0006 * ridge(above + 0.0062, 0.0016) * mouth(q) * past(0.02, 0.01, q.x);
  // 下あごの骨の縁と、のどの皮のしわ、えらの下のひだ
  float bone = q.w - chinAt(q.x);
  float under = smoothstep(0.004, -0.01, above) * smoothstep(0.014, 0.028, q.x) * (1.0 - past(0.215, 0.012, q.x));
  h += under * (0.0007 * ridge(bone - 0.0042, 0.003) - 0.0013 * ridge(bone, 0.0018));
  float gular = (1.0 - past(0.0, 0.002, bone)) * (1.0 - past(0.0, 0.004, gill));
  h += 0.0009 * gular * (cloud(vec2(q.x * 26.0, q.w * 210.0)) - 0.5);
  vec2 fan = fanAt(q);
  h += 0.001 * foldAt(fan.x) * fan.y;
  h -= 0.0012 * pores(q, 0.0013) + 0.0024 * nostril(q, 0.0019);
  float eye = eyeFar(q);
  h -= 0.0009 * ridge(eye - 1.2, 0.09);
  // 目は頭の上寄りにあるので、遠くで目の代わりになる絵が空を映して白けないように、下を向かせる
  h -= 0.8 * (q.z + 0.0038) * (1.0 - smoothstep(0.6, 0.9, eye));
  return h + (1.0 - on) * 0.00022 * (cloud(q.xz * 240.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ。ぬめりが強く、銀色はほとんどない */
vec2 finish(vec4 q) {
  float on = scaled(q), size;
  vec4 plate = plateAt(q, on, size);
  float rough = mix(0.36, mix(0.46, 0.3, smoothstep(0.0, 0.3, plate.y)), on);
  float flank = smoothstep(0.2, 0.42, vLevel) * (1.0 - 0.4 * smoothstep(0.75, 0.97, vLevel));
  return vec2(mix(rough, 0.7, tailRoot(q)), (1.0 - tailRoot(q)) * flank * mix(0.35, 0.4 + 0.5 * plate.z, on));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float gill = gillGap(q), above = overLip(q), bone = q.w - chinAt(q.x);
  float shade = 1.0 - 0.52 * ridge(gill - 0.0028, 0.003) * (1.0 - past(0.058, 0.012, q.y));
  shade *= 1.0 - 0.3 * ridge(q.x - cheekEdge(q.y), 0.0028) * (1.0 - past(0.03, 0.01, q.y)) * past(chinAt(q.x), 0.005, q.w);
  shade *= 1.0 - 0.8 * ridge(above, 0.0019) * mouth(q);
  shade *= 1.0 - 0.42 * ridge(above - lipTop(q.x) - 0.0008, 0.002) * (1.0 - past(lipEnd(above), 0.003, q.x));
  shade *= 1.0 - 0.45 * ridge(bone + 0.0006, 0.0022) * smoothstep(0.004, -0.01, above) * smoothstep(0.014, 0.028, q.x) * (1.0 - past(0.215, 0.012, q.x));
  shade *= 1.0 - 0.65 * min(1.0, pores(q, 0.0013));
  shade *= 1.0 - 0.85 * nostril(q, 0.0021);
  shade *= mix(0.4, 1.0, smoothstep(0.92, 1.25, eyeFar(q)));
  // 胸びれの付け根
  shade *= 1.0 - 0.35 * ridge(length((q.xy - vec2(0.287, -0.02)) * vec2(1.0, 0.55)), 0.013);
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeFar(q);
  vec3 eye = mix(vec3(0.01), ${rgb(0xb98d3c)}, smoothstep(0.38, 0.46, gap));
  return mix(eye, color, smoothstep(0.66, 0.78, gap));
}

/** 尾へ向かって体が細くなるのに合わせ、模様の列を寄せる割合 */
float narrow(float s) { return mix(1.0, 0.64, smoothstep(0.42, 0.82, s)); }
/** 角の丸い斑を、間隔も大きさも揃えずに一列に並べる。中ほど正、縁が 0。at は（s, 側線からの道のり） */
float blots(vec2 at, float row, float mid, vec2 half_, float pitch, float from, float to) {
  float x = (at.x - from) / pitch;
  float found = -1.0;
  for (float j = -1.0; j <= 1.0; j++) {
    float i = floor(x + 0.5) + j;
    if (i < 0.0 || from + i * pitch > to) continue;
    float r = hash(vec2(i, row)), r2 = hash(vec2(i, row + 7.0)), r3 = hash(vec2(i, row + 13.0));
    vec2 d = vec2((x - i - (r - 0.5) * 0.24) * pitch, at.y - mid - (r2 - 0.5) * 0.01);
    // 上下にわずかに傾く
    d.x += d.y * (r3 - 0.5) * 0.5;
    d = abs(d) / (half_ * (0.82 + 0.28 * vec2(r3, r)));
    found = max(found, 1.0 - pow(pow(d.x, 2.6) + pow(d.y, 2.6), 0.3846));
  }
  return found;
}
/** 体の斑。上下2列の大きな斑と、背の鞍形の斑、腹の小さな点 */
float blotches(vec2 at) {
  float k = narrow(at.x);
  float upper = blots(at, 1.0, -0.027 * k, vec2(0.0235, 0.0245), 0.052, 0.296, 0.8);
  float lower = blots(at, 2.0, 0.031 * k, vec2(0.0215, 0.0245), 0.051, 0.318, 0.8);
  float saddle = blots(at, 3.0, -0.078 * k, vec2(0.018, 0.014), 0.054, 0.27, 0.8);
  float small = blots(at, 4.0, 0.069 * k, vec2(0.0085, 0.0085), 0.026, 0.3, 0.56);
  return max(max(upper, lower), max(saddle, small * 0.8));
}
/** 頭の筋。目の後ろからえらぶたの上へ太く続く筋と、目の下からえらぶたへ途切れて続く筋 */
float streaks(vec2 at) {
  float t = clamp((at.x - 0.062) / 0.2, 0.0, 1.0);
  float main = 1.0 - abs(at.y - mix(0.0205, 0.031, t)) / mix(0.0065, 0.0135, smoothstep(0.0, 0.6, t));
  main = min(main, (at.x - 0.056) * 90.0);
  float front = 1.0 - length(vec2((at.x - 0.094) / 0.028, (at.y + 0.006 + (at.x - 0.094) * 0.45) / 0.0068));
  float rear = 1.0 - length(vec2((at.x - 0.222) / 0.046, (at.y + 0.007 + (at.x - 0.22) * 0.12) / 0.0098));
  // 目から口先へも、細い筋
  float nose = min(1.0 - abs(at.y - 0.016 - (at.x - 0.045) * 0.35) / 0.0034, (0.042 - at.x) * 120.0);
  return max(max(main, nose * 0.7), max(front, rear));
}
/** 頭の上の斑。目の間の帯と、その後ろに左右で対になる斑 */
float crowns(vec4 q) {
  // 背の真ん中が 0、真横が 0.5
  float turn = acos(clamp(1.0 - 2.0 * vLevel, -1.0, 1.0)) / 3.1416;
  float band = 1.0 - length(vec2((q.x - 0.063 + turn * 0.02) / 0.0085, turn / 0.24));
  float pair = 1.0 - length(vec2((q.x - 0.103) / 0.013, (turn - 0.13) / 0.07));
  float wing = 1.0 - length(vec2((q.x - 0.158) / 0.026, (turn - 0.16) / 0.075));
  float nape = 1.0 - length(vec2((q.x - 0.218) / 0.022, turn / 0.13));
  return max(max(band, pair), max(wing, nape));
}
/** 斑を、うろこの形に合わせてぎざぎざにする。at はその点を覆ううろこの中心に寄せた位置。中ほど正、縁が 0 */
float marks(vec4 q, vec2 shift) {
  float ragged = cloud(q.xz * vec2(75.0, 90.0)) - 0.5;
  float body = blotches(q.xz - shift) + ragged * 0.36;
  float head = max(streaks(q.xy + vec2(-shift.x, shift.y) * 0.45), crowns(q)) + ragged * 0.9;
  return mix(head, body, past(0.0, 0.006, gillGap(q) + 0.02 * past(0.05, 0.02, q.y)));
}

vec3 coat(vec4 q) {
  float on = scaled(q), size;
  vec4 plate = plateAt(q, on, size);
  float shell = max(on, shielded(q)) * seamless(q, on);
  float mottle = cloud(vec2(q.x * 40.0, q.z * 52.0)), broad = cloud(vec2(q.x * 12.0 + 4.0, q.z * 18.0));
  float fine = cloud(q.xz * vec2(150.0, 170.0));
  // 尾へ向かうほど、白い腹は狭くなる
  float down = vLevel - 0.16 * smoothstep(0.42, 0.68, q.x);
  float level = down + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.06;
  float head = headBone(q) * (1.0 - on);
  // 背は暗いオリーブ、体側は黄土、腹は灰色がかった白
  vec3 color = mix(${rgb(0x4e4729)}, ${rgb(0x70653d)}, smoothstep(0.02, 0.2, level));
  color = mix(color, ${rgb(0xab9561)}, smoothstep(0.16, 0.36, level));
  color = mix(color, ${rgb(0xd0b98b)}, smoothstep(0.4, 0.62, level));
  color = mix(color, ${rgb(0xf1ead6)}, smoothstep(0.7, 0.92, level));
  color = mix(color, ${rgb(0xe2d6b6)}, head * smoothstep(0.42, 0.62, vLevel) * 0.7);
  // 一枚ごとの濃淡。縁が暗く沈む。頭では、板の境がかすかに見えるだけ
  float tone = (0.9 + 0.2 * plate.z) * mix(0.8, 1.08, smoothstep(0.28, 0.72, plate.x)) * mix(0.68, 1.0, smoothstep(0.0, 0.2, plate.y));
  float plain = (0.95 + 0.1 * plate.z) * mix(mix(0.78, 0.9, past(CROWN, 0.004, q.y)), 1.0, smoothstep(0.0, 0.14, plate.y));
  tone = mix(1.0, mix(plain, tone, on), shell);
  color *= mix(tone, 1.0, 0.45 * smoothstep(0.7, 0.9, level));

  // 斑。縁が一番濃く、中ほどは少し明るい。すぐ外側の地は明るく抜ける
  float mark = marks(q, vec2((plate.x - 0.5) * 1.48, plate.w) * size * 0.8 * shell);
  float inside = smoothstep(-0.05, 0.07, mark);
  float halo = smoothstep(-0.55, -0.1, mark) * (1.0 - inside) * smoothstep(0.03, 0.25, vLevel + 0.1 * head);
  color = mix(color, color * 1.22 + 0.012, halo * 0.8);
  vec3 blotch = mix(${rgb(0x1d180f)}, ${rgb(0x3d3522)}, smoothstep(0.1, 0.7, mark + (mottle - 0.5) * 0.5) * (1.0 - 0.6 * head));
  blotch *= mix(1.0, mix(0.72, 1.18, smoothstep(0.3, 0.75, plate.x)) * mix(0.6, 1.0, smoothstep(0.0, 0.18, plate.y)), shell * mix(0.5, 1.0, on));
  // 腹へ下りるほど、斑は薄い
  color = mix(color, blotch, inside * mix(0.94, 0.55, smoothstep(0.6, 0.86, down)));

  // のどの皮と、あごの骨
  float bone = q.w - chinAt(q.x);
  float front = 1.0 - past(0.0, 0.003, gillGap(q));
  float throat = front * (1.0 - past(0.0, 0.002, bone));
  color = mix(color, mix(${rgb(0xf3ecdb)}, ${rgb(0xe6d5c3)}, smoothstep(0.3, 0.75, cloud(vec2(q.x * 34.0, q.w * 80.0)))), throat);
  float jaw = jawBone(q);
  color = mix(color, mix(${rgb(0xddd2b2)}, ${rgb(0xa3976d)}, smoothstep(0.35, 0.68, broad)), jaw * 0.85);
  // 下あごの縁の左右に、くすんだ暗い斑がある
  color = mix(color, ${rgb(0x544b31)}, jaw * smoothstep(0.35, 0.6, mottle) * ridge(q.x - 0.034, 0.017) * ridge(overLip(q) + 0.007, 0.0065) * 0.75);
  vec2 fan = fanAt(q);
  color = mix(color, mix(${rgb(0xb5ab95)}, ${rgb(0xefe6cf)}, smoothstep(0.02, 0.6, foldAt(fan.x))), fan.y * 0.4);
  // あごと、のどと、腹の、灰褐色の細かなまだら
  float under = max(max(jaw, throat * 0.55), smoothstep(0.55, 0.75, down) * mix(0.75, 0.3, smoothstep(0.86, 1.0, down)));
  color = mix(color, ${rgb(0x6a6047)}, smoothstep(0.52, 0.7, fine * 0.6 + mottle * 0.4) * under * 0.7);
  // 唇は暗いオリーブで、縁に沿って明るい筋が入る
  float above = overLip(q);
  float lip = past(-0.0005, 0.0015, above) * (1.0 - past(lipTop(q.x), 0.0012, above)) * (1.0 - past(lipEnd(above), 0.002, q.x));
  color = mix(color, mix(${rgb(0x5d5535)}, ${rgb(0x8d8158)}, smoothstep(0.35, 0.65, mottle)), lip * 0.85);
  float snout = (1.0 - smoothstep(0.02, 0.07, q.x)) * (1.0 - smoothstep(-0.004, 0.002, -above));
  color = mix(color, ${rgb(0x544c2e)} * (0.8 + 0.4 * mottle), snout * 0.7);
  color = mix(color, ${rgb(0xb3a47c)}, ridge(above - lipTop(q.x) - 0.0026, 0.0012) * past(0.012, 0.006, q.x) * (1.0 - past(0.08, 0.006, q.x)) * 0.5);

  // 尾の付け根に、淡い横帯が1本入る
  float ring = ridge(q.x + 3.0 * q.y * q.y - 0.834 + (mottle - 0.5) * 0.008, 0.0068);
  color = mix(color, ${rgb(0xc9b67f)} * tone, ring * 0.85);
  color = mix(color, rootColor(q), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}`;

const EYE = /* glsl */ `
float bar(float x, float w) { return exp(-x * x / (w * w)); }
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  float r = length(at);
  float angle = atan(at.y, at.x);
  // 虹彩は暗い金茶色で、瞳のすぐ外に明るい金の輪がある
  vec3 iris = mix(${rgb(0x5e4a20)}, ${rgb(0x9c7c38)}, 0.5 + 0.5 * sin(angle * 19.0 + sin(angle * 5.0) * 2.0));
  // 体の筋が、目の中を横切って続く
  iris = mix(iris, ${rgb(0x261e10)}, bar(at.y, 0.3) * 0.75);
  vec3 color = mix(${rgb(0xd9a53c)}, iris, smoothstep(0.55, 0.64, r));
  color = mix(vec3(0.003), color, smoothstep(0.47, 0.51, r));
  return mix(color, ${rgb(0x3a3322)}, smoothstep(1.0, 1.25, r));
}`;

const FINS = /* glsl */ `
float row(float x, float w) { return exp(-x * x / (w * w)); }
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  if (abs(kind - ${num(NOSTRIL)}) < 0.1) return vec4(mix(${rgb(0x5a5133)}, ${rgb(0xb8a878)}, smoothstep(0.55, 0.9, v)), 1.0);
  float isTail = 1.0 - step(0.5, abs(kind - 2.0)), isDorsal = 1.0 - step(0.5, abs(kind - 1.0)), isAnal = step(4.5, kind);
  float isPectoral = 1.0 - step(0.5, abs(kind - 3.0)), isPelvic = 1.0 - step(0.5, abs(kind - 4.0));
  // 背びれと尻びれは、張った条の間にもう1本ずつ条がある
  float fold = max(isDorsal, isAnal);
  float bone = max(ray, fold * rayAt(vec2(fin.x + 0.5, v), 1.0));
  float patchy = finNoise(vec2(fin.x * 1.5 + v * 1.2, v * 3.0 + kind * 7.0)), cloudy = finNoise(vec2(fin.x * 0.35, v * 2.0 + kind));
  // 若いうちは、ひれが明るい琥珀色に透ける
  float young = 1.0 - vGrown;
  vec3 web = mix(${rgb(0x4a4230)}, ${rgb(0x37322a)}, max(isAnal, isTail));
  web = mix(web, ${rgb(0x574c36)}, isPectoral);
  web = mix(web, ${rgb(0xa89b76)}, isPelvic);
  vec3 stick = mix(${rgb(0x7d7150)}, ${rgb(0x6d6752)}, max(isAnal, isTail));
  stick = mix(stick, ${rgb(0x6f6245)}, isPectoral);
  stick = mix(stick, ${rgb(0xc2b690)}, isPelvic);
  web = mix(web, ${rgb(0xa8793c)}, young * 0.65 * (1.0 - isPelvic));
  stick = mix(stick, ${rgb(0xc08f4a)}, young * 0.5 * (1.0 - isPelvic));
  vec3 color = mix(web, stick, bone * 0.75);
  color *= 0.82 + 0.36 * cloudy;
  // 背びれと尻びれに、斜めに並ぶ暗い斑
  float spots = smoothstep(0.5, 0.72, patchy) * fold * (1.0 - 0.5 * smoothstep(0.75, 1.0, v));
  color = mix(color, ${rgb(0x1b1710)}, spots * 0.75);
  // 縁は細く明るい
  color = mix(color, ${rgb(0x8d8058)}, fold * smoothstep(0.88, 0.95, v) * 0.55);
  // 尾びれは、付け根に淡い点が2列に並び、先へ向かって黒ずむ
  float speck = finHash(vec2(floor(fin.x), 3.0));
  float dots = (row(v - 0.17 - 0.07 * speck, 0.03) + row(v - 0.35 - 0.1 * speck, 0.026) * step(0.35, speck)) * row(fract(fin.x) - 0.5, 0.24);
  color = mix(color, ${rgb(0xa8986a)}, isTail * dots * 0.75);
  color = mix(color, ${rgb(0x1f1b15)}, isTail * smoothstep(0.5, 0.95, v) * 0.55);
  // 胸びれは、付け根に黒い斑があり、うすい横縞が入る
  color = mix(color, ${rgb(0x1c1810)}, isPectoral * (1.0 - smoothstep(0.1, 0.22, v)) * 0.7);
  color = mix(color, ${rgb(0x2a2419)}, isPectoral * smoothstep(0.1, 0.8, sin(v * 21.0 + patchy * 2.0)) * 0.4);
  float film = 0.86 * isDorsal + 0.9 * isAnal + 0.95 * isTail + 0.74 * isPectoral + 0.62 * isPelvic;
  return vec4(color, max(film * mix(1.0, 0.78, young), bone * 0.95));
}`;

const FILM = /* glsl */ `
vec3 film(float glance) { return mix(vec3(0.92, 0.95, 1.1), vec3(1.08, 1.02, 0.86), glance); }`;

export const KAMURUCHI: FishPlan = {
  key: 'kamuruchi',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.88, low: 0.88, eye: 1.55, grown: [0.9, 3.4], deepen: 0, anal: [1, 1], supple: [0.85, 0.5], gait: GAITS.long },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.1, gleam: 0.03 },
  scales: { size: 0.0142, shrink: 0.0045 },
  coat: { shared: SHARED, plain: 'coat(vAt)' },
  // 雌雄で姿は変わらない。若い個体ほど色が明るい
  look: (size, quirk) => ({ dress: 0, tone: 0.9 + 0.16 * ((quirk * 7.31) % 1) + 0.12 * Math.max(0, 1 - size / 30) }),
};
