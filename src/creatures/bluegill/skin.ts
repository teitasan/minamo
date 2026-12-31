import { MathUtils } from 'three';
import { GAITS } from '../fish/gait';
import { num, rgb } from '../fish/glsl';
import { LONE, type FishPlan } from '../fish/plan';
import { EAR, SHAPE, TAIL_ROOT } from './form';

/** ブルーギルの色と模様。黒い耳と暗い横帯が目印で、巣を守る雄は胸が赤橙に、体が青黒く染まる */

const SHARED = /* glsl */ `
/** うろこのある所。えらの後ろから、耳の上を斜めに回って、目の後ろのうなじまで */
float scaled(vec4 q) {
  float ragged = (cloud(q.xz * 90.0) - 0.5) * 0.012;
  float nape = past(0.262, 0.006, q.x + 2.0 * (q.y - 0.083) + ragged) * past(0.146, 0.01, q.x + ragged);
  return max(past(0.007, 0.003, gillGap(q)), nape);
}
float headBone(vec4 q) { return 1.0 - past(-0.004, 0.003, gillGap(q)); }
/** えらの縁の線。耳より上では、皮がつながって消える */
float gillSeen(vec4 q) { return 1.0 - past(${num(EAR.y + EAR.tall)}, 0.01, q.y); }
/** えらぶたの手前の骨の縁。まっすぐ下りてから、口角へ向かって前へ回る */
float cheekEdge(float y) { float d = y - 0.01; return 0.176 - (d > 0.0 ? 3.0 : 11.0) * d * d; }
/** 下あごの骨の下の縁。口角より後ろは、えらぶたの下の縁へ続く。値は腹の真ん中からの道のり */
float chinAt(float s) { return mix(0.004 + 0.45 * s, gillAt(s) + mix(0.034, 0.01, smoothstep(0.12, 0.25, s)), smoothstep(0.055, 0.1, s)); }
/** のどの縁より上。頬の線を、のどまで回さない */
float overChin(vec4 q) { return past(chinAt(q.x) + 0.003, 0.004, q.w); }
float cheekSeen(vec4 q) { return (1.0 - past(0.062, 0.012, q.y)) * overChin(q) * headBone(q); }
/** えらの下に並ぶ細い骨と、間の膜。x は何本目か、y は見える濃さ */
vec2 fanAt(vec4 q) {
  float from = gillAt(q.x), to = chinAt(q.x);
  float across = (to - q.w) / max(0.002, to - from);
  float seen = smoothstep(0.065, 0.12, q.x) * past(0.02, 0.05, across) * (1.0 - past(1.0, 0.04, across)) * (1.0 - past(0.25, 0.012, q.x));
  seen *= mix(past(0.005, 0.003, q.w), 1.0, past(${num(SHAPE.gill.apex)}, 0.012, q.x));
  return vec2(across * 4.6 + (noise(vec2(q.x * 19.0, 3.0)) - 0.5) * 0.3 + 0.3 * sin(across * 8.0), seen);
}
/** 骨の所が高く、次の骨へ向かって膜が沈む */
float foldAt(float x) { float t = fract(x); return smoothstep(0.0, 0.42, t) * (1.0 - smoothstep(0.46, 1.0, t)); }
/** 口の下の、あごの骨の帯 */
float jawBone(vec4 q) { return past(chinAt(q.x), 0.0016, q.w) * smoothstep(0.0, -0.004, overLip(q)) * (1.0 - past(0.07, 0.014, q.x)); }
/** 上あごの骨板の上の縁。後ろほど幅広く、口角の後ろで丸く閉じる。値は口の線からの高さ */
float plateTop(float s) { float t = s / 0.064; return (0.0095 + 0.11 * s) * sqrt(max(0.0, 1.0 - t * t * t * t * t * t)); }
float plateEdge(vec4 q, float w) { return ridge(overLip(q) - plateTop(q.x), w) * (1.0 - past(0.0635, 0.0015, q.x)); }
/** 黒い耳。1 が縁 */
float earGap(vec4 q) { return length((q.xy - vec2(${num(EAR.s)}, ${num(EAR.y)})) / vec2(${num(EAR.long)}, ${num(EAR.tall)})); }
/** 鼻の穴。目の前に2つ並ぶ */
float nostrils(vec4 q, float size) { return ridge(length(q.xy - vec2(0.05, 0.052)), size) + ridge(length(q.xy - vec2(0.062, 0.06)), size * 0.9); }
/** 尾びれの付け根で、ひれの色へ溶け込む割合 */
float tailRoot(vec4 q) { return smoothstep(0.79, 0.832, q.x + 3.0 * q.y * q.y + (cloud(q.xy * 110.0) - 0.5) * 0.014); }
/** 尾びれの付け根の色。ひれの条が、体の端まで続いて見える。光を透かすひれより暗く沈むので、明るくしておく */
vec3 rootColor(vec4 q) { return ${rgb(TAIL_ROOT)} * mix(1.12, 1.4, smoothstep(-0.2, 0.7, sin(q.y * 1000.0))); }
/** 背から下りる暗い横帯。腹へ向かって細り、うろこごとに途切れる */
float bars(vec4 q) {
  float x = q.x - 0.06 * q.y + (cloud(vec2(q.x * 20.0, q.y * 26.0)) - 0.5) * 0.016;
  float found = 0.0;
  for (float i = 0.0; i < 8.0; i++) {
    float r = hash(vec2(i, 5.0)), r2 = hash(vec2(i, 11.0));
    float at = 0.33 + i * 0.0625 + (r - 0.5) * 0.012;
    float reach = smoothstep(0.7 + 0.12 * r2, 0.38, vLevel);
    float wide = mix(0.006, 0.0185, reach) * mix(0.85, 1.1, r2) * (i > 5.5 ? 0.8 : 1.0);
    float gap = abs(x - at);
    // 真ん中がわずかに薄く、2本に割れて見える
    found = max(found, (1.0 - smoothstep(wide * 0.6, wide * 1.25, gap)) * reach * (1.0 - 0.3 * ridge(gap, wide * 0.3)));
  }
  vec4 plate = scales(lattice(q));
  return found * mix(0.62, 1.0, smoothstep(0.15, 0.6, plate.z)) * mix(1.0, 0.72, smoothstep(0.55, 0.9, plate.x)) * scaled(q);
}
/** のどの皮の、薄いしみ */
float stains(vec4 q) { return smoothstep(0.3, 0.75, cloud(vec2(q.x * 130.0, q.w * 170.0))); }
/** 頬の光る筋。x は口角から頬の下へ、y はえらぶたの下の縁に沿う */
vec2 streaks(vec4 q) {
  float torn = (cloud(q.xy * vec2(70.0, 90.0)) - 0.5) * 0.014;
  float under = ridge(q.y + 0.03 + 0.42 * (q.x - 0.05) + torn, 0.0085) * past(0.044, 0.008, q.x) * (1.0 - past(0.128, 0.014, q.x + torn));
  float rim = ridge(gillGap(q) + 0.019 + torn, 0.0095) * (1.0 - past(-0.012, 0.014, q.y)) * past(0.1, 0.02, q.x) * overChin(q);
  return vec2(under, rim);
}
/** 頬とえらぶたに散る、銅色の細かい粒 */
float flecks(vec4 q) {
  float grain = scales(q.xz * 95.0).z * 0.5 + cloud(q.xy * vec2(46.0, 60.0)) * 0.75;
  return smoothstep(0.6, 0.78, grain) * past(0.125, 0.02, q.x) * (1.0 - past(0.05, 0.02, q.y)) * past(-0.06, 0.02, q.y);
}
/** 表面の高さ */
float relief(vec4 q) {
  // 耳は、なめらかな皮
  float bare = smoothstep(0.95, 1.08, earGap(q));
  float on = scaled(q) * bare;
  vec2 cell = lattice(q);
  vec4 plate = scales(cell);
  // 胸のうろこは薄い
  float breast = (1.0 - smoothstep(0.03, 0.09, q.w)) * (1.0 - smoothstep(0.24, 0.42, q.x));
  float h = (1.0 - past(0.832, 0.012, q.x)) * on * mix(0.00055, 0.0008, smoothstep(0.12, 0.34, vLevel)) * (1.0 - 0.6 * breast) * plate.x * smoothstep(0.0, 0.24, plate.y);
  h += on * 0.0006 * ridge(q.z, 0.0017) * (0.55 + 0.45 * sin(cell.x * 6.2832));
  // 頬とえらぶたの、細かいうろこ
  float cheeks = past(0.118, 0.012, q.x) * past(-0.045, 0.014, q.y) * headBone(q) * (1.0 - past(0.075, 0.012, q.y)) * smoothstep(1.3, 1.7, eyeGap(q)) * bare;
  vec4 small = scales(q.xz * 95.0);
  h += cheeks * 0.0004 * small.x * smoothstep(0.0, 0.34, small.y);
  float gill = gillGap(q);
  h -= 0.0015 * ridge(gill - 0.002, 0.003) * gillSeen(q);
  float cheek = q.x - cheekEdge(q.y);
  h -= 0.0009 * ridge(cheek, 0.0026) * cheekSeen(q);
  h += 0.0005 * ridge(cheek + 0.008, 0.006) * cheekSeen(q);
  // 耳は、えらぶたの上でゆるく盛り上がる
  h += 0.0006 * (1.0 - smoothstep(0.6, 1.05, earGap(q)));
  // 厚い唇と、口角へ下りる上あごの骨板
  float lip = overLip(q);
  h -= 0.0022 * ridge(lip, 0.002) * mouth(q);
  h -= 0.0011 * plateEdge(q, 0.0022);
  h += 0.0016 * (ridge(lip - 0.0055, 0.004) + ridge(lip + 0.006, 0.0045)) * mouth(q);
  h -= 0.0009 * ridge(lip + 0.0115, 0.002) * (1.0 - past(0.045, 0.008, q.x));
  // 下あごの骨の縁と、先の合わせ目
  float bone = q.w - chinAt(q.x);
  float underside = smoothstep(0.004, -0.012, lip) * (1.0 - past(0.25, 0.012, q.x));
  h += underside * (0.0008 * ridge(bone - 0.005, 0.0036) - 0.0013 * ridge(bone, 0.0019));
  h -= 0.0008 * ridge(q.w, 0.0014) * (1.0 - smoothstep(0.02, 0.05, q.x));
  vec2 fan = fanAt(q);
  h += 0.0015 * foldAt(fan.x) * fan.y;
  h -= 0.002 * nostrils(q, 0.003);
  h -= 0.0009 * ridge(eyeGap(q) - 1.2, 0.08);
  return h + (1.0 - on) * 0.0003 * (cloud(q.xz * 220.0) - 0.5);
}
/** 粗さと、銀色に照り返す強さ */
vec2 finish(vec4 q) {
  float on = scaled(q);
  vec4 plate = scales(lattice(q));
  float rough = mix(0.42, mix(0.5, 0.29, smoothstep(0.0, 0.3, plate.y)), on) + 0.12 * smoothstep(0.32, 0.12, vLevel);
  float flank = smoothstep(0.14, 0.4, vLevel) * (1.0 - 0.6 * smoothstep(0.72, 0.95, vLevel));
  float cover = headBone(q) * (1.0 - on) * past(0.08, 0.03, q.x) * overChin(q);
  float dull = max(tailRoot(q), 1.0 - smoothstep(0.95, 1.1, earGap(q)));
  return vec2(mix(rough, 0.6, dull), (1.0 - dull) * flank * (on * (0.6 + 0.4 * plate.z) * (1.0 - 0.6 * bars(q)) + cover * 0.75));
}
/** 溝や重なりの陰 */
float shadeAt(vec4 q) {
  float shade = 1.0 - 0.55 * ridge(gillGap(q) - 0.0035, mix(0.0032, 0.0055, smoothstep(0.05, 0.12, q.w))) * gillSeen(q);
  shade *= 1.0 - 0.3 * ridge(q.x - cheekEdge(q.y), 0.0034) * cheekSeen(q);
  float lip = overLip(q);
  shade *= 1.0 - 0.75 * ridge(lip, 0.0022) * mouth(q);
  shade *= 1.0 - 0.34 * plateEdge(q, 0.0028);
  shade *= 1.0 - 0.28 * ridge(lip + 0.0115, 0.0026) * (1.0 - past(0.045, 0.008, q.x));
  float bone = q.w - chinAt(q.x);
  shade *= 1.0 - 0.32 * ridge(bone + 0.0008, 0.0028) * smoothstep(0.004, -0.012, lip) * (1.0 - past(0.25, 0.012, q.x));
  shade *= 1.0 - 0.8 * nostrils(q, 0.003);
  // 胸びれの付け根
  shade *= 1.0 - 0.4 * ridge(length((q.xy - vec2(0.274, -0.07)) * vec2(1.0, 0.5)), 0.014);
  shade *= mix(0.4, 1.0, smoothstep(0.92, 1.28, eyeGap(q)));
  return shade;
}
/** 目の球を作らない遠くの細かさでも目が見えるように、目の下の肌にも虹彩と瞳を描いておく */
vec3 underEye(vec4 q, vec3 color) {
  float gap = eyeGap(q);
  vec3 eye = mix(vec3(0.008), ${rgb(0x744c30)}, smoothstep(0.5, 0.57, gap) * (1.0 - smoothstep(0.68, 0.76, gap)));
  return mix(eye, color, smoothstep(0.8, 0.92, gap));
}
/** うろこ一枚ごとの濃淡。付け根が濃く、縁が明るい */
float netting(vec4 q, float deep) {
  vec4 plate = scales(lattice(q));
  float tone = (0.95 + (plate.z - 0.5) * 0.2) * mix(1.0 - 0.4 * deep, 1.08, smoothstep(0.26, 0.72, plate.x)) * mix(1.0 - 0.42 * deep, 1.0, smoothstep(0.0, 0.16, plate.y));
  return mix(1.0, tone, scaled(q));
}
/** うなじから背の前半のうろこに並ぶ、黒い斑 */
float freckles(vec4 q) {
  vec4 plate = scales(lattice(q));
  return ridge(length(vec2((plate.x - 0.4) * 0.8, plate.w)), 0.19) * scaled(q) * smoothstep(0.42, 0.24, vLevel) * smoothstep(0.62, 0.4, q.x);
}
/** 頭から尾の付け根まで、どちらの装いにも共通の仕上げ。dark は、尾の付け根を暗くする割合 */
vec3 finished(vec4 q, vec3 color, float dark) {
  vec3 ear = mix(${rgb(0x06080b)}, ${rgb(0x101a24)}, smoothstep(0.55, 0.95, earGap(q)));
  color = mix(color, ear, 1.0 - smoothstep(0.9, 1.04, earGap(q) + (cloud(q.xy * 160.0) - 0.5) * 0.12));
  color = mix(color, rootColor(q) * dark * mix(netting(q, 0.8), 1.0, past(0.832, 0.012, q.x)), tailRoot(q));
  return underEye(q, color * shadeAt(q));
}
/** ふだんの色。背はオリーブ、体側は緑がかった灰銀、胸と腹は黄みを帯びる */
vec3 plainColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 16.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x35361c)}, ${rgb(0x5f5f34)}, smoothstep(0.02, 0.22, level));
  color = mix(color, ${rgb(0x96936a)}, smoothstep(0.2, 0.42, level));
  color = mix(color, ${rgb(0xbab39c)}, smoothstep(0.4, 0.62, level));
  color = mix(color, ${rgb(0xddd29c)}, smoothstep(0.62, 0.84, level));
  color = mix(color, ${rgb(0xf0e8c8)}, smoothstep(0.84, 0.98, level) * smoothstep(0.3, 0.5, q.x));
  // 胸は黄色い
  float breast = smoothstep(0.58, 0.78, level) * (1.0 - smoothstep(0.3, 0.46, q.x)) * (1.0 - headBone(q));
  color = mix(color, ${rgb(0xd9a840)}, breast * 0.75);
  color *= netting(q, 1.0 - smoothstep(0.5, 0.85, level) * 0.6);
  color = mix(color, ${rgb(0x22281a)}, freckles(q) * 0.7);
  color = mix(color, color * vec3(0.24, 0.25, 0.22), bars(q) * 0.95);
  // 頭は青みがかった銀緑。あごは灰色で、頬に淡い青の筋が光る
  vec3 face = mix(${rgb(0x3f4628)}, ${rgb(0x76805c)}, smoothstep(0.12, 0.42, level));
  face = mix(face, ${rgb(0x9fae9f)}, smoothstep(0.4, 0.62, level));
  face = mix(face, ${rgb(0xb39a5c)}, flecks(q) * 0.5);
  face = mix(face, ${rgb(0xb9c4b8)}, jawBone(q) * 0.8);
  vec2 fan = fanAt(q);
  face = mix(face, mix(${rgb(0xdcd8c2)}, ${rgb(0xb8bba8)}, stains(q)), (1.0 - overChin(q)) * 0.9);
  face = mix(face, mix(${rgb(0x9fa79e)}, ${rgb(0xe4e0cc)}, smoothstep(0.02, 0.6, foldAt(fan.x))), fan.y * 0.85);
  face *= 0.88 + 0.24 * cloud(q.xy * 130.0);
  vec2 lit = streaks(q);
  face = mix(face, ${rgb(0xa9cfd0)}, max(lit.x, lit.y) * 0.6);
  color = mix(color, face, headBone(q) * (1.0 - scaled(q)));
  return finished(q, color, 1.0);
}
/** 巣を守る雄の色。背は青黒く、胸は赤橙、頬とあごに青緑の筋が光る */
vec3 dressColor(vec4 q) {
  float mottle = cloud(vec2(q.x * 36.0, q.z * 46.0)), broad = cloud(vec2(q.x * 11.0 + 4.0, q.z * 16.0));
  float level = vLevel + (broad - 0.5) * 0.12 + (mottle - 0.5) * 0.05;
  vec3 color = mix(${rgb(0x1b2526)}, ${rgb(0x37474a)}, smoothstep(0.02, 0.24, level));
  color = mix(color, ${rgb(0x5f6c66)}, smoothstep(0.22, 0.46, level));
  color = mix(color, ${rgb(0x8a7a58)}, smoothstep(0.46, 0.68, level));
  color = mix(color, ${rgb(0xa8683c)}, smoothstep(0.66, 0.88, level));
  float breast = smoothstep(0.52, 0.72, level + 0.25 * smoothstep(0.36, 0.2, q.x)) * (1.0 - smoothstep(0.32, 0.5, q.x)) * (1.0 - headBone(q));
  color = mix(color, ${rgb(0xc2481c)}, breast * 0.92);
  color *= netting(q, 1.0 - smoothstep(0.55, 0.9, level) * 0.45);
  color = mix(color, ${rgb(0x0e1518)}, freckles(q) * 0.85);
  color = mix(color, color * vec3(0.3, 0.34, 0.38), bars(q) * 0.85);
  vec3 face = mix(${rgb(0x222d2c)}, ${rgb(0x46574a)}, smoothstep(0.12, 0.42, level));
  face = mix(face, ${rgb(0x5f7567)}, smoothstep(0.42, 0.64, level));
  face = mix(face, ${rgb(0xa06a38)}, flecks(q) * 0.6);
  face = mix(face, ${rgb(0x8fa8a2)}, jawBone(q) * 0.8);
  vec2 fan = fanAt(q);
  face = mix(face, mix(${rgb(0xa3b8b0)}, ${rgb(0x7f958f)}, stains(q)), (1.0 - overChin(q)) * 0.9);
  face = mix(face, mix(${rgb(0x5f7573)}, ${rgb(0xb5cbc2)}, smoothstep(0.02, 0.6, foldAt(fan.x))), fan.y * 0.85);
  face *= 0.88 + 0.24 * cloud(q.xy * 130.0);
  vec2 lit = streaks(q);
  face = mix(face, ${rgb(0x8fe3d6)}, max(lit.x, lit.y) * 0.95);
  color = mix(color, face, headBone(q) * (1.0 - scaled(q)));
  return finished(q, color, 0.6);
}`;

const EYE = /* glsl */ `
vec3 eyeColor(vec3 d, float dress) {
  vec2 at = d.yz / max(0.35, d.x);
  // 瞳は大きく、前へわずかに尖る
  float r = length(at * vec2(at.x > 0.0 ? 0.88 : 1.0, 1.0));
  float angle = atan(at.y, at.x);
  float fibre = 0.5 + 0.5 * sin(angle * 31.0 + sin(angle * 8.0) * 2.0);
  vec3 iris = mix(mix(${rgb(0x4a2415)}, ${rgb(0x8f5430)}, fibre), mix(${rgb(0x6a1610)}, ${rgb(0xc23a1e)}, fibre), dress);
  iris = mix(iris, ${rgb(0x1d1712)}, smoothstep(0.2, 0.95, sin(angle)) * 0.55);
  vec3 color = mix(${rgb(0xc9a468)}, iris, smoothstep(0.61, 0.7, r));
  color = mix(vec3(0.002), color, smoothstep(0.57, 0.61, r));
  return mix(color, ${rgb(0x15140f)}, smoothstep(0.94, 1.14, r));
}`;

const FINS = /* glsl */ `
vec4 finColor(vec4 fin, float ray, float dress) {
  float v = fin.y, kind = fin.z, u = fin.w;
  // 耳。だ円の外は描かない
  if (abs(kind - ${num(EAR.kind)}) < 0.2) {
    float gap = length(vec2(mix(${num(EAR.from)}, ${num(EAR.to)}, v), mix(${num(EAR.root)}, ${num(EAR.tip)}, v) * (1.0 - 2.0 * u)));
    return vec4(mix(${rgb(0x06080b)}, ${rgb(0x101a24)}, smoothstep(0.55, 0.95, gap)), 1.0 - smoothstep(0.94, 1.0, gap));
  }
  float isSoft = 1.0 - step(0.5, abs(kind - 1.0)), isTail = 1.0 - step(0.5, abs(kind - 2.0)), isPectoral = 1.0 - step(0.5, abs(kind - 3.0));
  // 付け根は黄みを帯び、縁へ向かって透ける
  vec3 web = mix(${rgb(0x8c8a4c)}, ${rgb(0xb9bb94)}, smoothstep(0.1, 0.8, v));
  vec3 bone = mix(${rgb(0x62623a)}, ${rgb(0x9a9a6e)}, v);
  web = mix(web, ${rgb(0xc6ac68)}, isPectoral);
  bone = mix(bone, ${rgb(0x8a7444)}, isPectoral);
  float film = mix(0.62, 0.42, smoothstep(0.2, 0.9, v)) * mix(1.0, 0.55, isPectoral);
  // 尾びれの付け根は、体の端と同じ色で、透けない
  float stem = isTail * (1.0 - smoothstep(0.14, 0.46, v));
  // 雄のひれは青黒い
  vec3 dark = mix(${rgb(0x3a4644)}, ${rgb(0x4d5c60)}, v), darkBone = mix(${rgb(0x1f2829)}, ${rgb(0x2e3a3d)}, v);
  float deep = dress * mix(0.9, 0.35, isPectoral);
  web = mix(web, dark, deep);
  bone = mix(bone, darkBone, deep);
  film = mix(film, 0.72, deep);
  vec3 trunk = ${rgb(TAIL_ROOT)} * mix(1.0, 0.3, dress);
  web = mix(web, trunk, stem);
  bone = mix(bone, trunk * 0.86, stem);
  film = mix(film, 1.0, stem);
  // 条の間に、縁へ向かう黒い筋がにじむ
  float smoke = (1.0 - isPectoral) * (1.0 - stem) * (1.0 - ray) * smoothstep(0.3, 0.6, finNoise(vec2(fin.x * 1.7 + kind * 9.0, v * 3.0))) * smoothstep(0.95, 0.5, v);
  web = mix(web, ${rgb(0x2b2f22)}, smoke * 0.5);
  // 背びれの後ろの付け根にある、黒い斑
  float blotch = isSoft * (1.0 - smoothstep(0.55, 1.15, length(vec2((u - 0.8) / 0.2, (v - 0.26) / 0.3)) + (finNoise(vec2(fin.x * 2.0, v * 9.0)) - 0.5) * 0.4));
  web = mix(web, ${rgb(0x0f1214)}, blotch * 0.95);
  bone = mix(bone, ${rgb(0x14181a)}, blotch * 0.9);
  float thick = max(film, max(smoke * 0.7, blotch * 0.95));
  return vec4(mix(web, bone, ray), max(thick, ray * mix(0.8, 0.62, isPectoral)));
}`;

/** 見る角度で、銅色から青紫へ移る */
const FILM = /* glsl */ `
vec3 film(float glance) { return 0.95 + 0.4 * cos(6.2832 * (glance * 0.9 + vec3(0.32, 0.2, 0.02))); }`;

const { smoothstep } = MathUtils;

export const BLUEGILL: FishPlan = {
  key: 'bluegill',
  shape: SHAPE,
  details: LONE,
  build: { slim: 0.84, low: 0.78, eye: 1.3, grown: [0.5, 1.6], deepen: 0.05, anal: [1, 1], supple: [0.5, 0.12], gait: GAITS.deep },
  finish: { eye: EYE, fins: FINS, film: FILM, silver: 0.36, gleam: 0.1 },
  scales: { size: 0.0195, shrink: 0.006 },
  coat: { shared: SHARED, plain: 'plainColor(vAt)', dress: 'dressColor(vAt)' },
  look(size, quirk) {
    const male = quirk < 0.4;
    return { dress: male ? smoothstep(size, 15, 19) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) };
  },
};
