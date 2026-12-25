import type { Vector3 } from 'three';
import { num, rgb } from '../fish/glsl';
import { JOINT, PIECE, type Dragonfly } from './form';

/** トンボの2種で使う、動きと、翅と、模様の部品 */

const vec = ({ x, y, z }: Vector3) => `vec3(${num(x)}, ${num(y)}, ${num(z)})`;
const floats = (items: readonly number[]) => `float[${items.length}](${items.map(num).join(', ')})`;
const vecs = (items: readonly Vector3[]) => `vec3[${items.length}](${items.map(vec).join(', ')})`;

export function motionOf({ legs, seams, waist, face }: Dragonfly): string {
  // ひざの曲がる軸。右の脚を、腿の向きからすねの向きへ回す
  const hinges = legs.map(({ hip, knee, ankle }) => knee.clone().sub(hip).cross(ankle.clone().sub(knee)).normalize());
  const root = seams[1]!;
  return /* glsl */ `
const vec3 HIP[3] = ${vecs(legs.map((leg) => leg.hip))};
const vec3 KNEE[3] = ${vecs(legs.map((leg) => leg.knee))};
const vec3 BEND[3] = ${vecs(hinges)};
bool sort(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 腹を、付け根から先へ向かって少しずつ曲げる。bow は先での角度（上, 左）で、curl は先だけを巻く角度 */
void arch(inout vec3 p, inout vec3 n, vec2 bow, float curl) {
  const float LONG = ${num(1 - root)};
  float k = max(0.0, ${num(0.5 - root)} - p.z) / LONG;
  vec3 core = vec3(0.0, ${num(waist(0.6))}, p.z);
  float up = bow.x * k + curl * k * k * k;
  hinge(p, n, core, vec3(1.0, 0.0, 0.0), up);
  hinge(p, n, core, vec3(0.0, 1.0, 0.0), bow.y * k);
  p.y += LONG * (bow.x * k * k * 0.5 + curl * k * k * k * k * 0.25);
  p.x -= LONG * bow.y * k * k * 0.5;
}
void pose(inout vec3 p, inout vec3 n, vec4 rig, vec3 base, vec3 move, vec2 look, vec4 feed) {
  float phase = move.x, effort = move.y, side = rig.w;
  if (sort(rig, ${num(PIECE.wing)})) {
    // 強いほど、細かく速く打つ。後ろの翅は、前の翅から半拍ずれる
    float beat = phase * 2.3 + rig.y * 3.14159 + side * 0.35;
    // 止まっているときは、時々思い出したように震える。水面より上へは出さない
    float fit = smoothstep(0.1, 0.9, sin(phase * 0.21 + rig.y * 0.9));
    float lift = (0.001 + 0.003 * fit) * sin(phase * 2.6 + rig.y * 2.0 + side) + 0.062 * smoothstep(0.1, 1.0, effort) * sin(beat) - 0.03 * effort;
    float bend = lift * (0.45 + 0.65 * rig.z);
    hinge(p, n, base, vec3(0.0, 0.0, 1.0), side * bend);
    hinge(p, n, vec3(p.x, base.y, base.z - 0.02), vec3(1.0, 0.0, 0.0), 0.1 * effort * cos(beat) * rig.z);
    hinge(p, n, base, vec3(0.0, 1.0, 0.0), side * 0.035 * effort * sin(phase * 0.7 + rig.y));
    return;
  }
  // 弱いときの、かすかな動き
  float idle = sin(phase * 0.31 + side * 1.3 + rig.y * 2.1);
  if (sort(rig, ${num(PIECE.leg)}) || sort(rig, ${num(PIECE.spine)})) {
    int leg = int(rig.y + 0.5);
    vec3 mirror = vec3(side, 1.0, 1.0);
    // 左右を互い違いに、水をかく
    float stroke = phase * 0.6 + side * 1.5708 + rig.y * 2.2;
    if (rig.z > ${num(JOINT.tibia - 0.5)}) hinge(p, n, KNEE[leg] * mirror, BEND[leg] * vec3(1.0, side, side), 0.1 * idle + 0.32 * effort * cos(stroke));
    if (rig.z > ${num(JOINT.femur - 0.5)}) {
      hinge(p, n, HIP[leg] * mirror, vec3(0.0, 1.0, 0.0), side * (0.06 * idle + 0.36 * effort * sin(stroke)) + move.z * 0.16);
      hinge(p, n, HIP[leg] * mirror, vec3(0.0, 0.0, 1.0), side * (0.03 * idle + 0.12 * effort * cos(stroke)));
    }
  } else if (rig.x > ${num(PIECE.trunk + 0.5)} && rig.x < ${num(PIECE.horn + 0.5)}) {
    // 頭は、細い首の上で小さく傾く
    vec3 neck = vec3(0.0, -0.03, ${num(0.5 - face.core * 1.9)});
    hinge(p, n, neck, vec3(0.0, 0.0, 1.0), 0.05 * sin(phase * 0.17) + 0.09 * effort * sin(phase * 0.43));
    hinge(p, n, neck, vec3(0.0, 1.0, 0.0), 0.04 * sin(phase * 0.13 + 1.0) + 0.1 * move.z);
  } else {
    // 腹は、ゆるく上下する。もがくときは反らしては、先を下へ巻く。水面の上へ出ると下から見えないので、下寄りにする
    float heave = sin(phase * 0.24), writhe = sin(phase * 0.5);
    arch(p, n, vec2(0.05 * heave + effort * (0.2 * writhe - 0.07), 0.03 * sin(phase * 0.15) + 0.2 * effort * sin(phase * 0.37) - 0.5 * move.z), effort * (0.1 - 0.42 * smoothstep(-0.2, 1.0, -writhe)));
  }
  // もがくと、翅を残して体だけが小さく揺れる
  hinge(p, n, vec3(0.0), vec3(0.0, 0.0, 1.0), 0.012 * sin(phase * 0.27) + 0.05 * effort * sin(phase * 0.8));
}`;
}

/** 模様に使う部品 */
export const kitOf = ({ seams, eye }: Dragonfly) => /* glsl */ `
/** 細かさ size の模様を、1画素がそれより粗くなったら消す */
float calm(vec3 at, float size) { return 1.0 - smoothstep(size * 0.45, size * 1.3, length(fwidth(at))); }
bool piece(vec4 rig, float kind) { return abs(rig.x - kind) < 0.5; }
/** 頭の先からの距離, 高さ, 中心からの隔たり */
vec3 place(vec3 at) { return vec3(0.5 - at.z, at.y, abs(at.x)); }
vec2 spread(vec3 at) { return vec2(at.z + 0.65 * at.x, at.y + 0.8 * at.x); }
/** 幅 w の筋。縁を soft でぼかす */
float bar(float d, float w, float soft) { return 1.0 - smoothstep(w - soft, w + soft, abs(d)); }
const float SEAM[${seams.length}] = ${floats(seams)};
/** 腹の節の中での位置（0〜1）, 節の番号（1〜10）, 節の長さ */
vec3 nodeAt(float s) {
  int i = 0;
  for (int k = 1; k < ${seams.length - 1}; k++) if (s > SEAM[k]) i = k;
  float size = SEAM[i + 1] - SEAM[i];
  return vec3((s - SEAM[i]) / size, float(i + 1), size);
}
/** 腹の真下に並ぶ細い板。x は板の縁までの割合（1 が縁）で、板は節の境で広く、中ほどでくびれる。y は板の上の淡い斑 */
vec2 sternite(float x, vec3 node, float wide) {
  float middle = abs(2.0 * node.x - 1.0);
  float slot = x / (wide * (0.68 + 0.5 * middle * middle));
  return vec2(slot, bar(slot - 0.48, 0.2, 0.14) * smoothstep(0.12, 0.3, node.x) * (1.0 - smoothstep(0.62, 0.85, node.x)));
}
/** 複眼の中心から見た向き。x は外、y は上、z は前 */
vec3 gaze(vec3 at) {
  vec3 e = vec3(abs(at.x), at.y, at.z) - ${vec(eye.at)};
  return normalize(vec3(e.x * ${num(Math.cos(eye.lean))} + e.y * ${num(Math.sin(eye.lean))}, e.y * ${num(Math.cos(eye.lean))} - e.x * ${num(Math.sin(eye.lean))}, e.z) / vec3(${eye.radii.map(num).join()}));
}
/** 個眼の並び。近くでだけ見える */
float facets(vec3 at, vec3 d) {
  vec2 p = vec2(atan(d.y, d.x) * 26.0, d.z * 30.0);
  return (abs(fract(p.x + 0.5 * mod(floor(p.y), 2.0)) - 0.5) + abs(fract(p.y) - 0.5)) * calm(at, 0.0035);
}`;

interface Membrane {
  /** 網目の細かさと、前の縁の脈の太さ */
  readonly cell: number;
  readonly bold: number;
  /** 前と後ろの翅の、結節と縁紋の位置。付け根から先までを 1 とする */
  readonly nodus: readonly [number, number];
  readonly stigma: readonly [from: number, to: number];
  /** 結節より付け根の側で、前の縁に並ぶ横脈の数 */
  readonly rungs: number;
  /** 色。脈、前の縁、縁紋、膜 */
  readonly ink: number;
  readonly costa: number;
  readonly mark: number;
  readonly film: number;
  /** 付け根を染める色と、染まる幅（装いが 0 のときと 1 のとき） */
  readonly stain: number;
  readonly stained: readonly [number, number];
}

/** 翅。w は（付け根からの距離, 前の縁からの距離, その所の幅）で、縦の脈は付け根から後ろの縁へ扇のように開く */
export const wingOf = ({ wings: [fore, hind] }: Dragonfly, { cell, bold, nodus, stigma, rungs, ink, costa, mark, film, stain, stained }: Membrane) => /* glsl */ `
/** 1画素が size より粗くなったら 0 */
float calmBy(float px, float size) { return 1.0 - smoothstep(size * 0.4, size, px); }
/** 太さ w の脈。遠くでも消えないよう、1画素より細くしない */
float rod(float d, float w, float px) { w = max(w, px * 0.7); return 1.0 - smoothstep(w - px * 0.5, w + px * 0.5, abs(d)); }
/** 細かい脈。1画素より細くなったら、その分だけ薄くする */
float thread(float d, float w, float px) { return rod(d, w, px) * min(1.0, w / (px * 0.55)); }
vec4 wingCoat(vec3 w, float order, float dress) {
  float span = mix(${num(fore.length)}, ${num(hind.length)}, order), t = w.x / span;
  float knot = mix(${num(nodus[0])}, ${num(nodus[1])}, order);
  float px = max(length(fwidth(w.xy)) * 0.7, 1e-5);
  const float CELL = ${num(cell)}, BOLD = ${num(bold)};
  // 前の縁に並ぶ、三本の太い脈。亜前縁脈は結節で終わる
  float rail = BOLD * mix(9.5, 6.4, smoothstep(0.0, 0.45, t)) * (1.0 - 0.2 * smoothstep(0.6, 0.95, t));
  rail = min(rail, w.z * 0.45);
  float inner = rail * 0.52 * (1.0 - smoothstep(knot - 0.06, knot, t));
  float edge = rod(w.y, BOLD, px);
  float vein = max(rod(w.y - rail, BOLD * 0.72, px), thread(w.y - inner, BOLD * 0.6, px) * step(t, knot));
  // 結節
  vein = max(vein, rod(w.x - knot * span - (w.y - rail * 0.5) * 0.7, BOLD * 0.95, px) * step(w.y, rail));
  // 前の縁の、はしごのような横脈
  float gap = knot * span / ${num(rungs)};
  float rung = (abs(fract(w.x / gap) - 0.5) - 0.5) * gap;
  vein = max(vein, thread(rung, BOLD * 0.4, px) * step(w.y, rail) * step(t, ${num(stigma[0])}));

  // 後ろへ開いて曲がり落ちる扇の脈。lane の整数が主な脈で、間が広がるほど枝分かれする
  float down = max(w.y - rail, 1e-4), along = w.x + 0.045 * span;
  float lane = 1.25 * log2(pow(along / span, 2.2) / down * span) + 0.4;
  float wide = 0.5545 / length(vec2(2.2 / along, 1.0 / down));
  float split = exp2(clamp(floor(log2(wide / CELL) + 0.5), -2.0, 3.0));
  float below = step(rail, w.y);
  vein = max(vein, rod((0.5 - abs(fract(lane) - 0.5)) * wide, BOLD * 0.36, px) * below * smoothstep(CELL * 0.35, CELL * 0.8, wide) * mix(0.5, 1.0, min(1.0, BOLD * 0.5 / px)));
  // 網目。主な脈の間が狭い所は、はしご。広い所は、六角に組み合う
  // 横脈は、扇の脈と直角に交わる曲線に沿わせる
  vec2 net = vec2(length(vec2(along, 1.4832 * down)) / (CELL * 1.05), lane * split);
  net.x += 0.8 * noise(net * vec2(0.28, 0.3) + 17.0 * order);
  net.y -= 0.12 * cos(net.x * 6.28318) * cos(net.y * 3.14159) * abs(sin(lane * 3.14159)) * step(1.5, split);
  float row = floor(net.y);
  net.x += 0.5 * mod(row, 2.0);
  float mesh = max(thread((0.5 - abs(fract(net.x) - 0.5)) * CELL * 1.05, BOLD * 0.21, px), thread((0.5 - abs(fract(net.y) - 0.5)) * wide / split, BOLD * 0.23, px));
  vein = max(vein, mesh * below * 0.85);
  // 後ろの縁
  vein = max(vein, rod(w.z - w.y, BOLD * 0.45, px));

  float seed = hash(vec2(row, floor(net.x)));
  vec3 film = ${rgb(film)} * (0.9 + 0.2 * mix(0.5, seed, calmBy(px, CELL * 0.4)));
  float amber = 1.0 - smoothstep(0.0, mix(${num(stained[0])}, ${num(stained[1])}, dress), t + 0.3 * w.y / span);
  film = mix(film, ${rgb(stain)}, amber * 0.85);
  vec3 color = mix(film, ${rgb(ink)}, vein);
  color = mix(color, mix(${rgb(ink)}, ${rgb(costa)}, 1.0 - smoothstep(knot, knot + 0.05, t)), edge);
  // 縁紋。前の縁の、先寄りの色の付いた室
  float ends = ${num(stigma[0])} + 0.012 * step(0.5, order);
  float block = smoothstep(-px, px, w.x - ends * span) * smoothstep(-px, px, (ends + ${num(stigma[1] - stigma[0])}) * span - w.x) * (1.0 - smoothstep(-px, px, w.y - max(rail, px * 1.6)));
  color = mix(color, ${rgb(mark)} * (1.0 - 0.6 * rod(w.y - rail, BOLD * 0.6, px)), block);
  float solid = max(max(vein, edge), block);
  return vec4(color, mix(0.5, 1.0, smoothstep(0.25, 0.6, solid)));
}`;
