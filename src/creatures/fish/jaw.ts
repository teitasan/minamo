import { Color, MathUtils, Vector3 } from 'three';
import type { Curve } from './curve';
import type { Shape, Surface } from './form';
import { gillEdge } from './gill';
import { num } from './glsl';
import { PART, type Mold } from './mold';

const { clamp, lerp, smoothstep } = MathUtils;

/**
 * 開く口。口の線で上唇と下唇を分け、その奥に口の中を作る。
 * 下あごは、口角より奥の関節を支点に回り、上あごの先は前へ突き出し、横は上あごの骨と膜がふさぐ
 */
export interface Jaw {
  /** 下あごが開く角度（ラジアン）と、あごの関節の位置。関節は、目の下あたりの頬の中にある */
  readonly open: number;
  readonly joint: readonly [s: number, y: number];
  /** 上あごの先が、前へ突き出す長さと、下がる長さ */
  readonly reach: readonly [ahead: number, down: number];
  /** 下あごが、上あごの先より前へ出る長さ。開くとき、下あごの上に薄く残る上側の皮を、上あごの前へ畳む。なければ、ひさしのように残る */
  readonly under?: number;
  /** 開いた口の横がふさがる割合。大きいほど、筒のように丸い口になる */
  readonly veil: number;
  /** 上あごごと頭が持ち上がる角度、のどの底が下がる長さ、えらぶたが開く長さ */
  readonly lift: number;
  readonly throat: number;
  readonly flare: number;
  /** 口の中の色。手前、横をふさぐ膜と縁、奥 */
  readonly flesh: number;
  readonly rim: number;
  readonly deep: number;
  /** 円すいの歯。片側の数と長さ。なければ、歯は見えない */
  readonly teeth?: { readonly count: number; readonly length: number };
}

/** 口の線の高さ。口角より後ろは、口角の高さのまま */
export function lipLine({ lip }: Shape): Curve {
  const line = lip.line ?? ((s: number) => lip.start - lip.fall * s);
  return (s) => line(Math.min(s, lip.end));
}

/** 体の各点が、口やえらの動きにどれだけ従うか。どれも 0〜1 */
export interface Follow {
  /** 下あごと一緒に回る割合。below は、口の線から腹の真ん中までの位置 */
  lower(s: number, below: number): number;
  /** 上唇が、下あごにつられて下がる割合。above は口の線からの高さ */
  upper(s: number, y: number, above: number): number;
  /** 上あごの先と一緒に突き出す割合。上あごの先より前の皮は、負になって後ろへ畳まれる */
  reach(s: number, above: number): number;
  throat(s: number, y: number): number;
  gill(s: number, y: number, inside: number): number;
  /** えらぶたの縁がすき間を見せる割合 */
  parted(s: number, y: number): number;
}

export function followOf(shape: Shape): Follow {
  const { lip: { end }, jaw, gill, eye, top, bottom } = shape;
  const line = lipLine(shape);
  const deep = line(end) - bottom(gill.s * 0.5);
  const hub = jaw.joint[0];
  /** 口角と、その奥で上下がつながった皮が、下あごと一緒に回る割合 */
  const seam = (s: number) => 1 - smoothstep(s, end, hub * 1.15);
  // えらぶたの上の端。うなじの近くは骨につながっていて開かない
  const hinge = lerp(gill.y, top(gill.s), 0.55);
  /** すき間が見えるのは、えらの下のほうだけ */
  const gap = [lerp(gill.y, top(gill.s), -0.4), lerp(gill.y, top(gill.s), -0.05)] as const;
  const under = jaw.under ?? 0;
  const clearOfEye = (s: number, y: number) => smoothstep(Math.hypot(s - eye.s, y - eye.y) / eye.radius, 0.95, 1.6);
  return {
    lower: (s, below) => (s <= end + 1e-6 ? 1 : lerp(seam(s), 1 - smoothstep(s, hub * 0.95, hub * 1.5), smoothstep(below, 0, 0.4))),
    // 口角では上唇と下唇がつながるので、そろって動く
    upper: (s, y, above) =>
      (s > end ? seam(s) : Math.max(jaw.veil * smoothstep(s, end * 0.08, end * 0.62), smoothstep(s, end * 0.6, end))) *
      (1 - smoothstep(above, end * 0.05, end * 0.4)) * lerp(1, clearOfEye(s, y), smoothstep(above, 0, 0.004)),
    reach: (s, above) => (1 - smoothstep(s, 0, end * 0.95)) * (1 - smoothstep(above, end * 0.08, end * 0.42)) - (s < under ? (under - s) / jaw.reach[0] : 0),
    throat: (s, y) => smoothstep(line(s) - y, 0, deep * 0.6) * smoothstep(s, gill.s * 0.12, gill.s * 0.42) * (1 - smoothstep(s, gill.s * 0.45, gill.s * 0.74)),
    gill: (s, y, inside) => smoothstep(s, gill.s * 0.64, gill.s) * smoothstep(inside, -0.011, 0.002) * (1 - smoothstep(y, lerp(gill.y, hinge, 0.35), hinge)),
    parted: (s, y) => smoothstep(s, gill.s * 0.55, gill.s * 0.75) * (1 - smoothstep(y, ...gap)),
  };
}

/** 口の中の、口角より奥の行と、右から左までの列の数 */
export type MouthDetail = readonly [beyond: number, across: number];

/** 口の中。rings は、口角までの肌の輪切りの位置。閉じているときは唇の裏に隠れる */
export function addMouth(mold: Mold, shape: Shape, surface: Surface, rings: readonly number[], [beyond, across]: MouthDetail): void {
  const { lip: { end }, jaw, gill, top, bottom } = shape;
  const [line, follow] = [lipLine(shape), followOf(shape)];
  const hub = jaw.joint[0];
  const depth = hub + (gill.s - hub) * 0.55;
  const [flesh, rimColor, deep] = [new Color(jaw.flesh), new Color(jaw.rim), new Color(jaw.deep)];
  const places = [...rings, ...Array.from({ length: beyond }, (_, i) => lerp(end, depth, (i + 1) / beyond))];
  for (const roof of [true, false]) {
    mold.grid(places.map((s, i) => {
      const edge = surface.at(s, surface.angleAt(s, line(s)));
      const far = smoothstep(s, end * 0.7, depth);
      // 奥へ行くほど狭まり、のどで閉じる
      const half = Math.max(0, edge.x * 0.985 - far * edge.x * 0.55);
      const room = i === places.length - 1 ? 0 : Math.max(0, roof ? top(s) - edge.y : edge.y - bottom(s)) * 0.6 * (1 - far * 0.65);
      return Array.from({ length: across + 1 }, (_, k) => {
        const turn = (Math.PI * k) / across;
        const rim = Math.abs(k / across - 0.5) * 2;
        const rise = Math.sin(turn) ** 0.7 * room * (roof ? 1 : 1 - 0.3 * (1 - smoothstep(rim, 0.1, 0.4)) * smoothstep(s, end * 0.3, end * 0.7));
        const at = new Vector3(Math.cos(turn) * half, edge.y + (roof ? 0.0006 + rise : -0.0006 - rise), 0.5 - s - 0.0014);
        const normal = new Vector3(-Math.cos(turn) * 0.8, roof ? -1 : 1, 0.25).normalize();
        const turned = roof ? follow.upper(s, edge.y, 0) * rim ** 3 : lerp(1 - smoothstep(s, hub, depth), follow.lower(s, 0), rim ** 3);
        // 奥ほど暗い。縁は、口の横をふさぐ膜として明るさを残す
        const dark = smoothstep(s - rim * end * 0.12, end * 0.1, end * (roof ? 0.95 : 0.8)) * (1 - 0.6 * smoothstep(rim, 0.6, 0.95) * (1 - smoothstep(s, end, end * 1.3)));
        const tint = flesh.clone().lerp(rimColor, smoothstep(rim, 0.55, 1)).lerp(deep, dark);
        return mold.add({
          at, normal, uv: [s, rim], tint, rig: [turned, 0, PART.mouth, 0],
          base: new Vector3(roof ? follow.reach(s, 0) * lerp(0.6, 1, rim) : 0, 0, roof ? 0 : follow.throat(s, at.y)),
        });
      });
    }));
  }
  if (jaw.teeth) addTeeth(mold, shape, surface, jaw.teeth);
}

/** 上下のあごの縁に並ぶ歯。先はわずかに後ろへ傾く */
function addTeeth(mold: Mold, shape: Shape, surface: Surface, { count, length }: NonNullable<Jaw['teeth']>): void {
  const { end } = shape.lip;
  const [line, follow] = [lipLine(shape), followOf(shape)];
  const ivory = new Color(0xe6dcc0);
  for (const side of [1, -1]) {
    for (const roof of [true, false]) {
      for (let k = 0; k < count; k++) {
        const s = end * (0.05 + 0.72 * ((k + (roof ? 0 : 0.5)) / count) ** 1.2);
        const root = surface.at(s, surface.angleAt(s, line(s)));
        root.x = root.x * 0.93 * side;
        // 前から2本目あたりが、牙のように長い
        const long = length * (0.6 + 0.7 * Math.exp(-(((k / count - 0.22) / 0.16) ** 2)));
        const down = roof ? -1 : 1;
        const [turned, reach] = [roof ? follow.upper(s, root.y, 0) : 1, roof ? follow.reach(s, 0) : 0];
        const place = (at: Vector3, normal: Vector3) =>
          mold.add({ at, normal: normal.normalize(), uv: [s, 1], tint: ivory, rig: [turned, 0, PART.mouth, 0], base: new Vector3(reach, 0, 0) });
        const wide = long * 0.3;
        const around = [0, 1, 2].map((i) => {
          const out = new Vector3(Math.cos((i * Math.PI * 2) / 3) * side, 0, Math.sin((i * Math.PI * 2) / 3));
          return place(root.clone().addScaledVector(out, wide).setY(root.y - down * long * 0.15), out);
        });
        const tip = place(root.clone().add(new Vector3(-side * long * 0.12, down * long, -long * 0.2)), new Vector3(side * 0.3, down, 0));
        for (let i = 0; i < 3; i++) mold.triangle(around[i]!, around[(i + 1) % 3]!, tip);
      }
    }
  }
}

/** 口が開くと、上あごごと頭が持ち上がる。頭に生えたひれや皮も、一緒に動かす。aGape は（口, のど, えら, 体の溜め） */
export function headMove(shape: Shape): string {
  const { jaw, gill, top } = shape;
  return /* glsl */ `
/** 頭が持ち上がる支点 */
const vec2 NECK = vec2(${num(0.5 - gill.s * 0.94)}, ${num(clamp(lerp(shape.widest(gill.s), top(gill.s), 0.3), -0.02, 0.08))});
/** at は鼻先からの位置 */
void raiseHead(inout vec3 p, inout vec3 n, float at) {
  mat2 nod = turn((aGape.x * 0.6 + aGape.y * 0.4) * ${num(jaw.lift)} * (1.0 - smoothstep(${num(gill.s * 0.35)}, ${num(gill.s * 1.02)}, at)));
  p.zy = NECK + nod * (p.zy - NECK);
  n.zy = nod * n.zy;
}
/** えらぶたの後ろに付いた皮を、えらぶたと一緒に外へ動かす。base は付け根 */
void flareWith(inout vec3 p, vec3 base) {
  float at = 0.5 - base.z;
  p.x += sign(base.x) * aGape.z * ${num(jaw.flare)} * smoothstep(${num(gill.s * 0.64)}, ${num(gill.s)}, at) * step(at, ${num(gill.s * 1.02)}) * step(${num(gill.y - 0.02)}, base.y);
}
`;
}

/** 口とえらを動かす、頂点シェーダーの部品 */
export function gapeMove(shape: Shape): string {
  const { jaw } = shape;
  const [hub, height] = jaw.joint;
  return /* glsl */ `
varying vec2 vSlit;
/** 下あごの関節 */
const vec2 JOINT = vec2(${num(0.5 - hub)}, ${num(height)});
void gape(inout vec3 p, inout vec3 n) {
  bool isSkin = aRig.z < 0.5, isMouth = aRig.z > 1.5;
  float open = aGape.x, along = 0.5 - position.z;
  // えらぶたの縁までの距離。開いたときに、すき間からえらを見せる
  vSlit = isSkin ? vec2(aTint.x, aGape.z * aTint.y) : vec2(1.0, 0.0);
  if (isMouth) {
    // 口の中は、開くまで唇の裏に縮め、光も届かせない
    p.x *= mix(0.86, 1.0, smoothstep(0.02, 0.2, open));
    vTint = aTint * mix(0.04, 1.0, smoothstep(0.08, 0.7, open));
  }
  if (isSkin || isMouth) {
    if (aRig.x > 0.0) {
      mat2 hinge = turn(-open * ${num(jaw.open)} * aRig.x);
      vec2 held = p.zy;
      p.zy = JOINT + hinge * (p.zy - JOINT);
      n.zy = hinge * n.zy;
      // 関節の近くの皮は、あごにつられて持ち上がらず、後ろへも押されない
      p.y = mix(p.y, min(p.y, held.y), smoothstep(${num(hub * 0.6)}, ${num(hub)}, along));
      p.z = mix(p.z, max(p.z, held.x), smoothstep(${num(hub * 0.5)}, ${num(hub)}, along));
    }
    p.zy += vec2(${num(jaw.reach[0])}, ${num(-jaw.reach[1])}) * open * aBase.x;
    p.y -= aGape.y * ${num(jaw.throat)} * aBase.z;
  }
  if (isSkin) {
    // えらぶたは、前の縁を軸に外へ開く
    p.x += sign(p.x) * aRig.y * aGape.z * ${num(jaw.flare)};
    p.z += aRig.y * aGape.z * ${num(jaw.flare * 0.2)};
  }
  raiseHead(p, n, !isSkin && !isMouth ? 0.5 - aBase.z : along);
}
`;
}

/** 肌の各点に持たせる、動き方の値 */
export function skinRig(shape: Shape): (s: number, at: Vector3, belly: number, lower: number | null) => {
  readonly rig: readonly [number, number, number, number];
  readonly base: Vector3;
  readonly tint: Color;
} {
  const [line, follow] = [lipLine(shape), followOf(shape)];
  const { inside: insideGill } = gillEdge(shape.gill);
  return (s, { y }, belly, lower) => {
    const above = y - line(s);
    const inside = insideGill(s, y, belly);
    return {
      rig: [lower === null ? follow.upper(s, y, above) : follow.lower(s, lower), follow.gill(s, y, inside), PART.skin, 0],
      base: new Vector3(lower === null ? follow.reach(s, above) : 0, 0, follow.throat(s, y)),
      tint: new Color(inside, follow.parted(s, y), 0),
    };
  };
}
