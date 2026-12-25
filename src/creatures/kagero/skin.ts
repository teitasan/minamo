import { num, rgb } from '../fish/glsl';
import type { ShellPlan } from '../shell/plan';
import { build, EYE, FORE, HIND, LEGS, limbMotion, PIECE, RINGS } from './form';

/** モンカゲロウの色と動き。装いは、前脚と尾の長い雄 */

const MOTION = /* glsl */ `
${limbMotion(LEGS)}
bool of(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, effort = move.y, side = rig.w;
  float slow = phase * 0.15;
  if (of(rig, ${num(PIECE.wing)}) || of(rig, ${num(PIECE.hindwing)})) {
    // 静かなときは、合わせた翅がかすかに開き閉じする。もがくときは、半ば開いて細かく震わせる
    float late = of(rig, ${num(PIECE.hindwing)}) ? 0.5 : 0.0;
    float beat = smoothstep(0.2, 1.0, effort);
    float open = 0.022 * sin(slow) + beat * (0.42 + 0.3 * sin(phase * 1.6 - late));
    hinge(p, n, base, vec3(1.0, 0.0, 0.0), beat * 0.12 * cos(phase * 1.6 - late));
    hinge(p, n, base, vec3(0.0, 0.0, 1.0), -side * open);
  } else if (of(rig, ${num(PIECE.leg)})) {
    // 左右を互い違いに、水面をかく
    float stroke = phase * 0.5 + side * 1.5708 + rig.y * 2.1;
    float idle = sin(slow * 0.8 + side * 1.1 + rig.y * 2.3);
    float reach = rig.y < 0.5 ? 0.25 : 1.0;
    paddle(p, n, rig, vec4(0.06 * idle + 0.25 * effort * sin(stroke + 1.0), 0.05 * idle + reach * effort * (0.22 + 0.3 * cos(stroke)), 0.04 * idle + reach * effort * 0.4 * sin(stroke), 0.0));
    // 雌の前脚は短い
    if (rig.y < 0.5) p.z = HIP[0].z + (p.z - HIP[0].z) * mix(0.56, 1.0, look.x);
  } else if (of(rig, ${num(PIECE.tail)})) {
    p.z = base.z + (p.z - base.z) * mix(0.68, 1.0, look.x);
    float along = clamp((base.z - p.z) / 1.2, 0.0, 1.0);
    hinge(p, n, base, vec3(0.0, 1.0, 0.0), side * 0.04 * sin(slow * 0.7) + along * (0.03 * sin(slow + side) + effort * 0.16 * sin(phase * 0.5 - along * 3.0)));
  } else if (of(rig, ${num(PIECE.clasp)})) {
    p = base + (p - base) * look.x;
  } else if (of(rig, ${num(PIECE.horn)})) {
    hinge(p, n, base, vec3(0.0, 1.0, 0.0), side * 0.15 * sin(slow * 1.7 + side));
  }
  // 腹は、付け根から先へ向かって曲がる。翅と脚は胸に付いているので動かない。尾が水面の上へ出ると下から見えないので、もがくときは下げる
  if (rig.x < 0.5 || of(rig, ${num(PIECE.tail)}) || of(rig, ${num(PIECE.clasp)})) {
    float t = smoothstep(0.24, -0.5, p.z);
    vec3 waist = vec3(0.0, 0.0, 0.2);
    hinge(p, n, waist, vec3(1.0, 0.0, 0.0), t * (0.007 * sin(slow * 1.3) - effort * (0.045 + 0.045 * sin(phase * 0.5))));
    hinge(p, n, waist, vec3(0.0, 1.0, 0.0), t * (move.z * 0.4 + effort * 0.14 * sin(phase * 0.5 + 1.0)));
  }
  // 水面で体ごと揺れる。もがくと、左右へ首を振りながら滑る
  hinge(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), 0.02 * sin(slow * 0.9) + 0.07 * effort * sin(phase * 0.5));
  hinge(p, n, vec3(0.0), vec3(0.0, 1.0, 0.0), 0.1 * effort * sin(phase * 0.5 - 0.8));
}`;

const SURFACE = /* glsl */ `
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
bool piece(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 頭の先からの距離, 高さ, 中心からの隔たり */
vec3 place(vec3 at) { return vec3(0.5 - at.z, at.y, abs(at.x)); }
float line(float x, float w) { return ridge(x, w); }
/** 腹の節の中での位置（0〜1）と、節の番号 */
vec2 ringAt(float s) { float r = (s - ${num(RINGS.from)}) / ${num(RINGS.wide)}; return vec2(fract(r), floor(r)); }
/** 腹の真ん中が 0、背の真ん中が 1 */
float riseOf(vec2 plate) { return 1.0 - abs(plate.x * 2.0 - 1.0); }

vec3 thoraxColor(vec3 at, vec2 plate, float dress) {
  vec3 q = place(at);
  float h = riseOf(plate), fine = cloud(at.xz * 150.0 + at.y * 60.0), broad = cloud(vec2(q.x * 46.0, h * 9.0));
  vec3 gold = mix(${rgb(0xa05f18)}, ${rgb(0xf0b550)}, 0.6 * broad + 0.4 * fine);
  vec3 dark = mix(${rgb(0x20120b)}, ${rgb(0x4a2d18)}, fine);
  // 背は黒褐色でつやがあり、横は黄褐色の板と暗い継ぎ目のまだら
  vec3 color = mix(gold, dark, past(0.78 - 0.1 * smoothstep(0.13, 0.17, q.x), 0.05, h));
  color = mix(color, gold * 1.05, line(q.z, 0.006) * past(0.85, 0.03, h) * (1.0 - past(0.15, 0.01, q.x)));
  float lean = q.x + (h - 0.5) * 0.09;
  float seams = max(max(line(lean - 0.138, 0.0032), line(lean - 0.186, 0.0036)), line(lean - 0.236, 0.0034));
  seams = max(seams, 0.8 * line(h - 0.52 - 0.04 * sin(q.x * 60.0), 0.022));
  float flank = past(0.24, 0.03, h) * (1.0 - past(0.8, 0.03, h));
  color = mix(color, dark, seams * flank * 0.85);
  color = mix(color, dark, smoothstep(0.52, 0.68, broad) * flank * 0.7);
  // 下は淡い黄褐色。前、中、後ろの脚の間に、褐色の板が並ぶ
  vec3 under = mix(${rgb(0xcf9c56)}, ${rgb(0xf6d794)}, 0.5 * fine + 0.5 * broad) * 1.25;
  float plates = 1.0 - smoothstep(0.55, 1.0, length(vec2((q.x - 0.15) / 0.02, q.z / 0.02)));
  plates = max(plates, 1.0 - smoothstep(0.55, 1.0, length(vec2((q.x - 0.214) / 0.031, (q.z - 0.0135) / 0.0125))));
  plates = max(plates, 0.8 * (1.0 - smoothstep(0.4, 1.0, length(vec2((q.x - 0.272) / 0.022, q.z / 0.03)))));
  under = mix(under, mix(${rgb(0x8a5426)}, ${rgb(0xb87c3e)}, fine), plates * 0.75);
  under *= 1.0 - 0.4 * line(q.z, 0.0028) * past(0.18, 0.01, q.x);
  under *= 1.0 - 0.45 * max(line(q.x - 0.18, 0.0035), line(q.x - 0.245, 0.0035));
  // 脚の付け根の陰
  float socket = min(min(length(q.xz - vec2(0.13, 0.034)), length(q.xz - vec2(0.2, 0.048))), length(q.xz - vec2(0.272, 0.048)));
  under *= mix(0.45, 1.0, smoothstep(0.009, 0.021, socket));
  color = mix(under, color, past(0.24, 0.045, h));
  // 首は細く、陰になる
  return color * mix(0.5, 1.0, smoothstep(0.09, 0.12, q.x));
}

vec3 abdomenColor(vec3 at, vec2 plate, float dress) {
  vec3 q = place(at);
  vec2 ring = ringAt(q.x);
  float h = riseOf(plate), fine = cloud(at.xz * 150.0 + at.y * 60.0), broad = cloud(vec2(q.x * 60.0, h * 7.0));
  float rear = smoothstep(4.5, 9.0, ring.y + ring.x);
  // 地は淡い黄褐色で、先の節ほど赤みを帯びる。雄は背がやや赤い
  vec3 ground = mix(mix(${rgb(0xc88a35)}, ${rgb(0xf2c36c)}, broad), mix(${rgb(0xae5a20)}, ${rgb(0xe28a3a)}, broad), max(rear * 0.85, dress * 0.4));
  vec3 dark = mix(${rgb(0x1c0e08)}, ${rgb(0x43230f)}, fine);
  // 背の板の、節ごとに斜めに切れ上がる大きな暗い斑。先の節ほど大きい
  float slant = 0.47 + 0.24 * ring.x - 0.008 * ring.y;
  float patches = past(slant, 0.035, h) * past(0.1, 0.05, ring.x) * (1.0 - past(0.87, 0.04, ring.x));
  patches *= 1.0 - 0.75 * line(h - 1.0, 0.035);
  vec3 color = mix(ground, dark, patches * 0.92);
  // 節の境の淡い輪と、背と腹の板の間の淡い折り目
  color = mix(color, ${rgb(0xf0d8a4)}, past(0.89, 0.03, ring.x) * 0.75);
  color = mix(color, ${rgb(0xf3dcae)}, line(h - 0.415, 0.026) * 0.6);
  // 下から見る腹。淡い地に、節ごとの斜めの暗い筋が一対。水面を背にして沈むので、明るめにする
  vec3 under = mix(mix(${rgb(0xe0b876)}, ${rgb(0xfbe4b2)}, 0.6 * broad + 0.4 * fine), mix(${rgb(0xc98046)}, ${rgb(0xecab6c)}, broad), rear * 0.75) * 1.3;
  float stripe = line(h - 0.1 - 0.17 * ring.x, 0.022 + 0.022 * (1.0 - ring.x)) * past(0.12, 0.06, ring.x) * (1.0 - past(0.8, 0.06, ring.x));
  under = mix(under, dark * 1.25, stripe * 0.88);
  under *= 1.0 - 0.16 * smoothstep(0.24, 0.4, h);
  color = mix(under, color, past(0.38, 0.03, h));
  // 節の後ろの縁の下に、陰が落ちる
  color *= 1.0 - 0.55 * (1.0 - smoothstep(0.0, 0.13, ring.x)) * calm(at, 0.012);
  return color * mix(0.6, 1.0, smoothstep(0.3, 0.33, q.x));
}

vec3 headColor(vec3 at) {
  vec3 q = place(at);
  float fine = cloud(at.xy * 120.0 + at.z * 50.0);
  vec3 color = mix(${rgb(0xc79a58)}, ${rgb(0xf4dba6)}, fine);
  // 額と頭のてっぺんに、暗い斑
  color = mix(color, ${rgb(0x2b190f)}, past(0.06, 0.006, q.y) * (1.0 - 0.7 * line(q.z, 0.004)) * 0.85);
  color = mix(color, ${rgb(0x2b190f)}, line(q.y - 0.034, 0.004) * line(q.z - 0.012, 0.008) * (1.0 - past(0.03, 0.01, q.x)) * 0.8);
  // 退化した口は、下に小さなくぼみだけが残る
  color *= 1.0 - 0.5 * (1.0 - smoothstep(0.5, 1.0, length(vec2((q.x - 0.045) / 0.017, q.z / 0.015)))) * (1.0 - past(0.012, 0.006, q.y));
  float rim = length((q.xy - vec2(${num(EYE.at[2])}, ${num(EYE.at[1])})) / vec2(${num(EYE.radii[2])}, ${num(EYE.radii[1])}));
  return color * mix(0.5, 1.0, smoothstep(0.9, 1.12, rim)) * (1.0 + 0.2 * (1.0 - past(0.03, 0.01, q.y)));
}

/** 翅脈。wide は縁から縁までの幅、along は付け根からの距離、cells は縦の脈の数 */
float veins(float u, float wide, float along, float cells, float seed) {
  // 前の縁ほど、縦の脈が混む
  float k = pow(u, 0.86) * cells;
  float gap = abs(fract(k + 0.5) - 0.5) * wide / cells;
  // 外の縁の近くでは、間にもう1本ずつ入る
  float extra = abs(fract(k) - 0.5) * wide / cells;
  float soft = fwidth(along) + fwidth(u) * wide;
  float long_ = 1.0 - smoothstep(0.0009, 0.0016 + soft * 0.8, gap);
  long_ = max(long_, (1.0 - smoothstep(0.0004, 0.001 + soft * 0.8, extra)) * smoothstep(0.075, 0.11, along * wide));
  float row = along / 0.036 + 0.8 * hash(vec2(floor(k), seed));
  float cross_ = 1.0 - smoothstep(0.0006, 0.0013 + soft * 0.8, abs(fract(row) - 0.5) * 0.036);
  return max(long_, cross_ * 0.8);
}
vec4 wingColor(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  float u = plate.x, wide = tint.x, along = tint.y;
  bool hind = piece(rig, ${num(PIECE.hindwing)});
  float a = along / (hind ? ${num(HIND.length)} : ${num(FORE.length)}), b = u * wide;
  float clear = calm(at, 0.02);
  float vein = mix(0.2, veins(u, wide, along, hind ? 9.0 : 13.0, hind ? 3.0 : 8.0), clear);
  float cloudy = cloud(vec2(along, b) * 46.0);
  vec3 film = mix(${rgb(0xd8b65c)}, ${rgb(0xfbeab0)}, cloudy) * 1.15;
  vec3 dark = ${rgb(0x241408)};
  // 前翅の中ほどを横切る斑と、その手前の小さな斑。後翅は外の縁が暗い
  float wobble = (cloudy - 0.5) * 0.09;
  float spots;
  if (hind) {
    spots = past(0.86, 0.05, max(a, 0.34 + 0.6 * u) + wobble * 0.5) * 0.7;
  } else {
    float band = line(a - 0.5 - 0.55 * max(0.0, b - 0.05) + wobble, 0.035) * (1.0 - past(0.19, 0.03, b + wobble));
    spots = max(band, 0.85 * (1.0 - smoothstep(0.6, 1.15, length(vec2((a - 0.4 + wobble) / 0.035, (b - 0.055) / 0.03)))));
    spots = max(spots, 0.8 * (1.0 - smoothstep(0.5, 1.2, length(vec2((a - 0.62 + wobble) / 0.03, (b - 0.17) / 0.028)))));
    // 前の縁に沿う、暗い帯
    spots = max(spots, 0.62 * (1.0 - past(0.034, 0.008, b)) * smoothstep(0.0, 0.1, a));
  }
  float edge = max(1.0 - smoothstep(0.0, 0.012, u), smoothstep(0.985, 1.0, u)) * clear;
  float ink = max(max(vein, edge), smoothstep(0.1, 0.75, spots));
  vec3 color = mix(film, dark, ink);
  // 膜は、標本の半分だけを塗って透かす
  return vec4(color, mix(0.75, ink > 0.5 ? 1.0 : 0.5, clear));
}

vec3 legColor(vec4 rig, vec2 plate) {
  float v = plate.y, fine = cloud(vec2(v * 22.0, plate.x * 8.0) + rig.y * 5.0);
  float ends = max(1.0 - smoothstep(0.0, 0.05, v), smoothstep(0.93, 1.0, v));
  if (rig.y < 0.5) {
    // 前脚だけが暗い。節の境は淡い
    vec3 color = mix(${rgb(0x3a2213)}, ${rgb(0x6b452a)}, fine);
    if (rig.z < 0.5) color = mix(${rgb(0xb98850)}, color, smoothstep(0.05, 0.6, v));
    return mix(color, ${rgb(0xb08a5c)}, 0.5 * ends);
  }
  vec3 cream = mix(${rgb(0xd9bd86)}, ${rgb(0xfaeecb)}, fine) * 1.12;
  if (rig.z > 1.5) cream = mix(cream, ${rgb(0x7a5a38)}, smoothstep(0.55, 1.0, v) * 0.8);
  return cream * (1.0 - 0.35 * ends);
}

vec4 coat(vec3 at, vec3 tint, vec4 rig, vec2 plate, float dress) {
  if (piece(rig, ${num(PIECE.trunk)})) return vec4(at.z > ${num(0.5 - RINGS.from)} ? thoraxColor(at, plate, dress) : abdomenColor(at, plate, dress), 1.0);
  if (piece(rig, ${num(PIECE.head)})) return vec4(headColor(at), 1.0);
  if (piece(rig, ${num(PIECE.eye)})) {
    float high = smoothstep(-0.4, 0.8, (at.y - ${num(EYE.at[1])}) / ${num(EYE.radii[1])});
    return vec4(mix(${rgb(0x0d0907)}, ${rgb(0x4a3627)}, high * 0.8), 1.0);
  }
  if (piece(rig, ${num(PIECE.wing)}) || piece(rig, ${num(PIECE.hindwing)})) return wingColor(at, tint, rig, plate, dress);
  if (piece(rig, ${num(PIECE.leg)})) return vec4(legColor(rig, plate), 1.0);
  if (piece(rig, ${num(PIECE.tail)})) {
    float rings = abs(fract(plate.y * 34.0) - 0.5) * 2.0;
    vec3 color = mix(${rgb(0x33200f)}, ${rgb(0x5d4026)}, plate.y);
    return vec4(mix(color, ${rgb(0xa9835a)}, smoothstep(0.7, 0.95, rings) * 0.35 * calm(at, 0.018)), 1.0);
  }
  if (piece(rig, ${num(PIECE.clasp)})) return vec4(mix(${rgb(0xb4793e)}, ${rgb(0x5c3a1e)}, plate.y), 1.0);
  return vec4(${rgb(0x4a3220)}, 1.0);
}

vec2 finish(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.eye)})) return vec2(0.14, 0.0);
  if (piece(rig, ${num(PIECE.wing)}) || piece(rig, ${num(PIECE.hindwing)})) return vec2(0.34, 0.9);
  if (piece(rig, ${num(PIECE.trunk)})) return at.z > ${num(0.5 - RINGS.from)} ? vec2(0.32, 0.08) : vec2(0.42, 0.35);
  return vec2(0.45, 0.25);
}

float relief(vec3 at, vec4 rig, vec2 plate) {
  if (piece(rig, ${num(PIECE.wing)}) || piece(rig, ${num(PIECE.hindwing)})) {
    // 縦の脈ごとに、扇のひだが山と谷をくり返す
    float cells = piece(rig, ${num(PIECE.wing)}) ? 13.0 : 9.0;
    return 0.0035 * abs(fract(pow(plate.x, 0.86) * cells * 0.5) - 0.5) * smoothstep(0.0, 0.3, plate.y) * calm(at, 0.02);
  }
  if (!piece(rig, ${num(PIECE.trunk)})) return 0.0;
  vec3 q = place(at);
  float h = riseOf(plate);
  if (q.x > ${num(RINGS.from)}) return -0.0022 * line(h - 0.4, 0.03) + 0.0008 * cloud(vec2(q.x * 90.0, h * 20.0)) * calm(at, 0.01);
  float lean = q.x + (h - 0.5) * 0.09;
  float seams = max(max(line(lean - 0.138, 0.005), line(lean - 0.186, 0.005)), line(lean - 0.236, 0.005)) * past(0.2, 0.03, h) * (1.0 - past(0.8, 0.03, h));
  return -0.0035 * seams - 0.0025 * max(line(q.x - 0.18, 0.005), line(q.x - 0.245, 0.005)) * (1.0 - past(0.24, 0.04, h));
}`;

export const KAGERO: ShellPlan = {
  key: 'kagero',
  build,
  motion: MOTION,
  surface: SURFACE,
  // 約6割が雄
  look: (_, quirk) => ({ dress: quirk < 0.6 ? 1 : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
