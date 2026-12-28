import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addBall, addPatch, addTube, joints, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/**
 * カメの形。クサガメ、ミドリガメ、スッポンが、寸法だけを変えて同じ組み立てを使う。
 * 長さ 1 は、首をふだんの長さに伸ばした鼻先（+0.5）から、甲羅の後ろの縁（-0.5）まで。頭と首は、鼻先からの距離 s で書く
 */

const { clamp, lerp, smoothstep } = MathUtils;
const at3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** 部位の番号。aRig の x に入れる */
export const PIECE = {
  /** 甲羅と、その縁の裏。rig は（部位, 前から後ろ, 真ん中から縁, 0） */
  shell: 0, lip: 1,
  belly: 2, bridge: 3,
  /** 甲羅の中の体の皮と、首の付け根の襟 */
  body: 4, collar: 5,
  /** 首から先。rig は（部位, 下あごと一緒に回る割合, 目印, 左右） */
  neck: 6, head: 7, jaw: 8, mouth: 9, eye: 10, lid: 11,
  /** 脚と爪。rig は（部位, 前 0 と後ろ 1, 付け根 0・ひじ 1・手首 2・指先 3, 左右） */
  leg: 12, claw: 13,
  tail: 14,
  /** 舌の先の、ミミズに似た疑似餌。ワニガメだけにある。rig は（部位, 下あごと一緒に回る割合, 根元から先へ, 左右） */
  lure: 15,
} as const;

export interface TurtleShape {
  readonly shell: {
    /** 前の縁の z。後ろの縁は -0.5 */
    readonly front: number;
    /** 上から見た幅の半分。前の縁からの割合で決め、square が小さいほど、丸みの少ない箱形になる */
    readonly half: Curve;
    readonly square: number;
    /** 背の線と縁の高さ。どちらも前の縁からの割合で決まる */
    readonly ridge: Curve;
    readonly rim: Curve;
    /** 真ん中（0）から縁（1）への、高さの落ち方 */
    readonly arch: Curve;
    /** 背の筋の高さ。真ん中と、両脇（幅の半分に対する位置 at） */
    readonly keel: readonly [middle: number, aside: number, at: number];
    /** 鱗板ごとの突起の高さ。前の縁からの割合と、真ん中から縁への割合で決まる */
    readonly knobs?: (f: number, across: number) => number;
    /** 後ろの縁の、鱗板ごとの切れ込み */
    readonly notch: number;
    /** 縁の厚み */
    readonly thick: number;
    /** 体の皮が付く所までの、縁の裏の幅。前と後ろ */
    readonly skirt: readonly [front: number, back: number];
  };
  readonly belly: {
    readonly front: number;
    readonly back: number;
    readonly half: Curve;
    readonly square: number;
    readonly level: Curve;
    /** 硬い橋で甲羅とつながる所の、始まりと終わり。なければ、体の皮が腹から縁の裏までをつなぐ */
    readonly bridge?: readonly [number, number];
    /** 後ろの縁の真ん中の切れ込み */
    readonly notch: number;
    readonly thick: number;
  };
  /** 頭と首の断面。芯の高さと、そこから上、下、横まで */
  readonly head: {
    readonly axis: Curve;
    readonly top: Curve;
    readonly low: Curve;
    readonly wide: Curve;
    /** 断面の丸み。小さいほど角張る。省けば 0.88 */
    readonly round?: number;
    /** 口の線の、芯からの高さ */
    readonly lips: Curve;
    readonly mouth: readonly [from: number, to: number];
    /** 頭の後ろと、甲羅の中の首の付け根 */
    readonly nape: number;
    readonly root: number;
  };
  readonly eye: { readonly s: number; readonly y: number; readonly radius: number; /** 顔の横から、前と上への傾き */ readonly aim: readonly [ahead: number, up: number] };
  readonly fore: Limb;
  readonly hind: Limb;
  readonly tail: { readonly from: Vector3; readonly to: Vector3; readonly radius: number };
}

export interface Limb {
  /** 付け根、ひじ（ひざ）、手首、指先 */
  readonly points: readonly [Vector3, Vector3, Vector3, Vector3];
  /** 手のひらの反対の向き */
  readonly up: Vector3;
  /** 幅と厚みの半分。0〜3 は points の番号 */
  readonly wide: Curve;
  readonly thick: Curve;
  /** 水かきの縁より先へ出る、指の長さ（体長に対する割合） */
  readonly toe: number;
  /** 爪のある指（1 が水かきの一方の端、-1 が反対の端）と、爪の長さ */
  readonly claws: readonly number[];
  readonly claw: number;
}

/** 左右の半分を、縁に沿った長さ u（前 0、後ろ 1）と、真ん中から縁への rho で表した板 */
export interface Disc {
  place(u: number, rho: number): Vector3;
  /** 前の縁からの割合 */
  share(z: number): number;
  /** その u での、真ん中から縁までの隔たり */
  depth(u: number): number;
  /** 片側の縁の長さ */
  readonly rim: number;
}
function discOf(front: number, back: number, halfAt: Curve, square: number, core: number): Disc {
  const [long, middle] = [front - back, (front + back) / 2];
  const width = (f: number) => halfAt(f) * (4 * f * (1 - f)) ** (square / 2);
  const edge = (turn: number) => { const f = (1 - Math.cos(turn)) / 2; return at3(width(clamp(f, 0, 1)), 0, front - f * long); };
  const steps = 240;
  const sums = [0];
  for (let i = 1; i <= steps; i++) sums.push(sums[i - 1]! + edge((i / steps) * Math.PI).distanceTo(edge(((i - 1) / steps) * Math.PI)));
  const rim = sums[steps]!;
  const rimAt = (u: number) => {
    let i = 0;
    while (i < steps - 1 && sums[i + 1]! < u * rim) i++;
    return edge(((i + (u * rim - sums[i]!) / (sums[i + 1]! - sums[i]!)) / steps) * Math.PI);
  };
  return {
    rim,
    share: (z) => (front - z) / long,
    depth: (u) => { const p = rimAt(u); return Math.hypot(p.x, (1 - core) * (p.z - middle)); },
    place(u, rho) {
      const p = rimAt(u);
      return at3(p.x * rho, 0, middle + (p.z - middle) * lerp(core, 1, rho));
    },
  };
}

/** 形から決まる、甲羅と腹甲の面 */
export function shellOf({ shell, belly }: TurtleShape) {
  const top = discOf(shell.front, -0.5, shell.half, shell.square, 0.6);
  const under = discOf(belly.front, belly.back, belly.half, belly.square, 0.55);
  const halfAt = (f: number) => shell.half(f) * (4 * clamp(f, 0, 1) * (1 - clamp(f, 0, 1))) ** (shell.square / 2);
  const rimAt = (u: number, rho: number) => {
    const p = top.place(u, rho);
    // 後ろの縁の鱗板は、継ぎ目で少しへこむ
    const dent = shell.notch * smoothstep(u, 0.6, 0.8) * smoothstep(rho, 0.8, 1) * Math.abs(Math.cos(u * 12 * Math.PI)) ** 3;
    const out = at3(p.x, 0, p.z - (shell.front - 0.5) / 2).normalize();
    return p.addScaledVector(out, -dent).setY(shell.rim(top.share(p.z)));
  };
  const dome = (u: number, rho: number): Vector3 => {
    const p = rimAt(u, rho);
    const f = top.share(p.z);
    const across = clamp(p.x / Math.max(1e-6, halfAt(f)), 0, 1);
    const [middle, aside, where] = shell.keel;
    const tent = (gap: number, wide: number) => Math.max(0, 1 - Math.abs(gap) / wide);
    const fade = smoothstep(f, 0, 0.1) * (1 - smoothstep(f, 0.9, 1));
    const keel = middle * tent(p.x, 0.026) ** 1.3 * fade + aside * tent(across - where, 0.13) ** 1.3 * smoothstep(f, 0.12, 0.22) * (1 - smoothstep(f, 0.62, 0.8));
    return p.setY(lerp(p.y, shell.ridge(f), shell.arch(rho > 0.999 ? 1 : across)) + keel + (shell.knobs?.(f, across) ?? 0));
  };
  /** 縁の裏を、縁から inset だけ内側へ入った点。背に突き抜けない高さに収める */
  const beneath = (u: number, inset: number, drop: number): Vector3 => {
    const rho = Math.max(0, 1 - inset / top.depth(u));
    const p = rimAt(u, rho);
    return p.setY(Math.min(p.y + drop, dome(u, rho).y - Math.min(0.012, inset * 0.4)));
  };
  return {
    top, under, rimAt, dome, beneath,
    skirt: (u: number) => lerp(...shell.skirt, smoothstep(u, 0.2, 0.9)),
    /** 腹甲。rho が 1 を越えると、縁を上へ回り込む */
    plate(u: number, rho: number): Vector3 {
      const p = under.place(u, Math.min(1, rho));
      const f = under.share(p.z);
      const near = Math.max(0, 1 - p.x / 0.05);
      const curl = clamp(rho - 1, 0, 1) * Math.PI * 0.8;
      const out = at3(p.x / 0.04, 0, (p.z - (belly.front + belly.back) / 2) / 0.12).normalize();
      // 橋につながる所では、縁の厚みを出さずになめらかに続ける
      const [from, to] = belly.bridge ?? [2, 3];
      const thick = belly.thick * lerp(1, 0.1, smoothstep(f, from - 0.03, from + 0.05) * (1 - smoothstep(f, to - 0.05, to + 0.03)));
      p.z += belly.notch * near * smoothstep(f, 0.86, 1) * Math.min(1, rho);
      return p.addScaledVector(out, thick * Math.sin(curl)).setY(belly.level(f) + 0.007 * Math.min(1, rho) ** 6 + thick * (1 - Math.cos(curl)));
    },
  };
}

const roundOf = ({ head: { round = 0.88 } }: TurtleShape) => round;

/** 頭と首の断面の点。turn は真上が 0、真下が π で、負なら左側 */
export function headAt(shape: TurtleShape, s: number, turn: number): Vector3 {
  const { head } = shape;
  const soft = (n: number) => Math.sign(n) * Math.abs(n) ** roundOf(shape);
  const rise = Math.cos(turn);
  return at3(head.wide(s) * soft(Math.sin(turn)), head.axis(s) + soft(rise) * (rise > 0 ? head.top(s) : head.low(s)), 0.5 - s);
}
/** 口の線が通る、断面の中での向き。口の始まりより前では真下で、鼻先が閉じる */
export function lipTurn(shape: TurtleShape, s: number): number {
  const { head } = shape;
  const y = head.lips(s);
  if (s <= head.mouth[0]) return Math.PI;
  const part = clamp(y / (y > 0 ? head.top(s) : head.low(s)), -1, 1);
  return Math.acos(Math.sign(part) * Math.abs(part) ** (1 / roundOf(shape)));
}
/** 下あごと一緒に回る割合。口角の皮は、後ろへ向かって少しずつ動かなくなる。deep は唇が 0、あごの下が 1 */
const jawShare = ({ head: { mouth: [, to] } }: TurtleShape, s: number, deep: number) => 1 - smoothstep(s, to - lerp(0.03, 0.022, deep), to + lerp(0.002, 0.03, deep));

/** 色は、どの部位も skin.ts で決める */
const BLANK = new Color(1, 1, 1);
const ORIGIN = new Vector3();

/** 映り方ごとの、面の割り方 */
export interface Detail {
  readonly shell: readonly [along: number, across: number];
  readonly lip: number;
  readonly belly: readonly [along: number, across: number];
  readonly bridge: readonly [along: number, across: number];
  readonly body: readonly [along: number, across: number];
  readonly collar: number;
  readonly neck: readonly [around: number, steps: number];
  readonly head: readonly [around: number, steps: number];
  readonly jaw: readonly [around: number, steps: number];
  readonly mouth: number;
  readonly eye: readonly [around: number, steps: number];
  readonly lid: readonly [around: number, steps: number];
  readonly limb: readonly [around: number, steps: number];
  readonly hand: readonly [around: number, steps: number];
  readonly claw: number;
  readonly tail: readonly [around: number, steps: number];
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { shell: [36, 13], lip: 6, belly: [24, 9], bridge: [16, 6], body: [28, 6], collar: 6, neck: [20, 10], head: [22, 22], jaw: [14, 16], mouth: 8, eye: [14, 8], lid: [16, 4], limb: [20, 11], hand: [40, 8], claw: 3, tail: [10, 10] },
  mid: { shell: [18, 6], lip: 3, belly: [12, 4], bridge: [4, 3], body: [12, 3], collar: 3, neck: [12, 4], head: [12, 9], jaw: [8, 7], mouth: 3, eye: [7, 4], lid: [8, 2], limb: [8, 5], hand: [20, 3], claw: 0, tail: [6, 4] },
  far: { shell: [8, 3], lip: 1, belly: [6, 2], bridge: [1, 1], body: [6, 1], collar: 0, neck: [6, 2], head: [6, 4], jaw: [4, 3], mouth: 0, eye: [4, 2], lid: [0, 0], limb: [4, 3], hand: [4, 1], claw: 0, tail: [4, 2] },
};

/** 甲羅の背と、縁の裏。右半分だけ作る。tint の r に、真ん中から縁までの隔たりを入れて、鱗板の割り付けに使う */
function addShell(mold: Mold, shape: TurtleShape, { shell: [along, across], lip }: Detail): void {
  const { top, dome, beneath, skirt } = shellOf(shape);
  const { thick } = shape.shell;
  const reach = (u: number) => new Color(top.depth(u), 0, 0);
  addPatch(mold, {
    at: dome, columns: along, rows: across, inside: () => at3(0, -0.25, (shape.shell.front - 0.5) / 2),
    rig: (u, v) => [PIECE.shell, u, v, 0], base: ORIGIN, tint: reach,
  });
  // 縁の厚みを丸く回り込み、縁甲板の裏を通って、甲羅の中へ入る
  const inset = curve([[0, 0], [0.16, 0.03], [0.34, 0.17], [0.75, 0.71], [1, 1]]);
  const drop = curve([[0, 0], [0.16, -thick * 0.7], [0.34, -thick], [0.75, -thick * 0.2], [1, 0.035]]);
  addPatch(mold, {
    at: (u, v) => (v === 0 ? dome(u, 1) : beneath(u, inset(v) * skirt(u), drop(v))),
    columns: along, rows: lip, inside: (u, v) => dome(u, 1 - (inset(v) * skirt(u) + 0.012) / top.depth(u)).add(at3(0, 0.02, 0)),
    rig: (u, v) => [PIECE.lip, u, 1 - (inset(v) * skirt(u)) / top.depth(u), 0], base: ORIGIN, tint: reach,
  });
}

/** 腹甲と、それを甲羅につなぐ橋。右半分だけ作る */
function addBelly(mold: Mold, shape: TurtleShape, { belly: [along, across], bridge: [columns, rows] }: Detail): void {
  const { top, under, rimAt, plate } = shellOf(shape);
  const flat = across > 2 ? (across - 2) / across : 0.999;
  addPatch(mold, {
    at: (u, v) => plate(u, v < flat ? v / flat : 1 + (v - flat) / (1 - flat)), columns: along, rows: across,
    inside: (u, v) => plate(u, Math.min(1, v / flat) * 0.96).add(at3(0, shape.belly.thick, 0)),
    rig: (u, v) => [PIECE.belly, u, v, 0], base: ORIGIN, tint: () => BLANK,
  });
  if (!shape.belly.bridge) return;
  const [from, to] = shape.belly.bridge;
  /** 同じ z の、板の縁 */
  const edgeAt = (disc: Disc, z: number) => {
    let [low, high] = [0, 1];
    for (let i = 0; i < 22; i++) { const u = (low + high) / 2; if (disc.place(u, 1).z > z) low = u; else high = u; }
    return (low + high) / 2;
  };
  const cuts = Array.from({ length: 25 }, (_, i) => {
    const z = lerp(shape.belly.front, shape.belly.back, lerp(from, to, i / 24));
    return { inner: plate(edgeAt(under, z), 0.985), outer: rimAt(edgeAt(top, z), 0.95) };
  });
  const cutAt = (part: number) => {
    const i = Math.min(23, Math.floor(clamp(part, 0, 1) * 24));
    const t = clamp(part, 0, 1) * 24 - i;
    return { inner: cuts[i]!.inner.clone().lerp(cuts[i + 1]!.inner, t), outer: cuts[i]!.outer.clone().lerp(cuts[i + 1]!.outer, t) };
  };
  addPatch(mold, {
    at: (u, v) => {
      // 脚の出る切れ込みは、甲羅と腹甲へなだらかに広がる弧になる
      const { inner, outer } = cutAt(lerp(0.5, u, 1 - 0.3 * Math.sin(Math.PI * v) ** 0.8));
      const elbow = at3(lerp(inner.x, outer.x, 0.66), lerp(inner.y, outer.y, 0.13), inner.z);
      const p = inner.lerp(elbow, v).lerp(elbow.lerp(outer, v), v);
      // 両端は丸く回り込んで、体の皮に潜る。甲羅と腹甲に付く所は動かさない
      const curl = columns > 2 ? Math.max(0, 1 - Math.min(u, 1 - u) / 0.12) ** 2 * Math.sin(Math.PI * v) ** 0.7 : 0;
      return p.setX(p.x - 0.035 * curl);
    },
    columns, rows, inside: (u) => cutAt(u).inner.setX(0.05).setY(0.02),
    rig: (u, v) => [PIECE.bridge, u, v, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 甲羅と腹甲の間に見える、体の皮。脚の付け根では、脚へ向かって盛り上がる */
function addBody(mold: Mold, shape: TurtleShape, { body: [along, across] }: Detail): void {
  const { beneath, skirt, plate } = shellOf(shape);
  const roots = [shape.fore, shape.hind].map(({ points: [hip, knee] }) => ({ centre: hip.clone().lerp(knee, 0.25), push: knee.clone().sub(hip).normalize() }));
  addPatch(mold, {
    at: (u, v) => {
      // 硬い甲羅では縁の奥へ引っ込み、柔らかい甲羅では腹から縁の裏へなめらかに続く
      const [high, low] = shape.belly.bridge
        ? [beneath(u, skirt(u) * 0.86, 0.03), plate(u, 0.95).add(at3(0, shape.belly.thick, 0))]
        : [beneath(u, skirt(u) * 0.8, 0), plate(u, 1.62)];
      const deep = shape.belly.bridge ? high.clone().lerp(low, 0.5).multiply(at3(0.86, 1, 0.9)) : high.clone().lerp(low, 0.75);
      const p = high.lerp(deep, v).lerp(deep.lerp(low, v), v);
      for (const { centre, push } of roots) p.addScaledVector(push, 0.045 * Math.exp(-((p.distanceTo(centre) / 0.065) ** 2)) * Math.sin(Math.PI * v));
      return p;
    },
    columns: along, rows: across, inside: () => at3(0, -0.02, (shape.shell.front - 0.5) / 2),
    rig: (u, v) => [PIECE.body, u, v, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 首と、その付け根の襟。襟は首が縮むと広がって、頭を包む */
function addNeck(mold: Mold, shape: TurtleShape, { neck: [around, steps], collar }: Detail): void {
  const { nape, root, axis } = shape.head;
  const s = (v: number) => lerp(nape, root, v);
  addPatch(mold, {
    at: (u, v) => headAt(shape, s(v), (u - 0.5) * 2 * Math.PI), columns: around, rows: steps, inside: (_, v) => at3(0, axis(s(v)), 0.5 - s(v)),
    rig: () => [PIECE.neck, 0, 0, 0], base: ORIGIN, tint: () => BLANK,
  });
  if (!collar) return;
  const { front, rim } = shape.shell;
  const [from, to] = [0.5 - front + 0.1, 0.5 - front - 0.045];
  const floor = shape.belly.level(0) + shape.belly.thick;
  const wall = { y: (rim(0) + floor) / 2, high: (rim(0) - floor) * 0.56, wide: shape.head.wide(from) * 2.6 };
  addPatch(mold, {
    at: (u, v) => {
      const turn = (u - 0.5) * 2 * Math.PI;
      const near = 1 - (1 - v) ** 1.7;
      const skin = headAt(shape, lerp(from, to, v), turn);
      const slack = at3(0, axis(lerp(from, to, v)), skin.z);
      const wide = at3(Math.sin(turn) * wall.wide, wall.y + Math.cos(turn) * wall.high, skin.z);
      return wide.lerp(skin.sub(slack).multiplyScalar(lerp(1.12, 0.995, v)).add(slack), near);
    },
    columns: around, rows: collar, inside: (_, v) => at3(0, axis(lerp(from, to, v)), 0.5 - lerp(from, to, v) - 0.02),
    rig: (_, v) => [PIECE.collar, 0, v, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 頭。口の線で上下に分かれ、口角より後ろでは同じ線で継ぎ目なく合わさる */
function addHead(mold: Mold, shape: TurtleShape, { head: [around, steps], jaw: [jawAround, jawSteps], mouth: cells }: Detail): void {
  const { head } = shape;
  const [from, to] = head.mouth;
  const upper = (v: number) => head.nape * v ** 1.7;
  const core = (s: number) => at3(0, head.axis(s), 0.5 - s);
  addPatch(mold, {
    at: (u, v) => headAt(shape, upper(v), (2 * u - 1) * lipTurn(shape, upper(v))),
    columns: around, rows: steps, inside: (_, v) => core(upper(v) + 0.004),
    rig: () => [PIECE.head, 0, 0, 0], base: ORIGIN, tint: () => BLANK,
  });
  const lower = (v: number) => lerp(from + 0.0005, head.nape, v ** 1.4);
  /** あごの先は丸く、上のくちばしの少し後ろに収まる */
  const chin = (s: number) => Math.sqrt(clamp((s - from) / 0.013, 0, 1));
  const lip = (s: number) => head.axis(s) + head.lips(s);
  addPatch(mold, {
    at: (u, v) => {
      const s = lower(v);
      const turn = lerp(lipTurn(shape, s), 2 * Math.PI - lipTurn(shape, s), u);
      const p = headAt(shape, s, turn);
      return p.set(p.x * chin(s), lerp(lip(s), p.y, chin(s)), p.z);
    },
    columns: jawAround, rows: jawSteps, inside: (_, v) => at3(0, lip(lower(v)), 0.5 - lower(v) - 0.004),
    rig: (u, v) => [PIECE.jaw, jawShare(shape, lower(v), Math.sin(u * Math.PI)), 0, 0], base: ORIGIN, tint: () => BLANK,
  });
  if (!cells) return;
  const half = (s: number) => headAt(shape, s, lipTurn(shape, s)).x;
  // 口の中。上は丸い天井、下は舌の載った床で、奥で合わさって閉じる
  const roof = (v: number) => lerp(from, to, v);
  addPatch(mold, {
    at: (u, v) => {
      const [s, off] = [roof(v), 2 * u - 1];
      return at3(off * half(s), lip(s) + (1 - off * off) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) ** 0.7 * (head.top(s) + head.lips(s)) * 0.36, 0.5 - s);
    },
    columns: cells, rows: cells, inside: (_, v) => at3(0, lip(roof(v)) + 0.05, 0.5 - roof(v)),
    rig: (_, v) => [PIECE.mouth, 0, v, 0], base: ORIGIN, tint: () => BLANK,
  });
  const base = (v: number) => lerp(from + 0.0005, to, v);
  addPatch(mold, {
    at: (u, v) => {
      const [s, off] = [base(v), 2 * u - 1];
      const deep = (head.low(s) + head.lips(s)) * chin(s) * 0.42;
      const tongue = 0.75 * smoothstep(1 - Math.abs(off), 0.35, 0.7) * smoothstep(v, 0.18, 0.4);
      return at3(off * half(s) * chin(s), lip(s) - (1 - off * off) ** 0.7 * deep * Math.sin(Math.PI * v) ** 0.6 * (1 - tongue), 0.5 - s);
    },
    // 縁の急な壁でも上を向くよう、真下の点から測る。真ん中から測ると、縁の面だけ裏返って歯のように見える
    columns: cells, rows: cells, inside: (u, v) => at3((2 * u - 1) * half(base(v)) * chin(base(v)), lip(base(v)) - 0.05, 0.5 - base(v)),
    rig: (_, v) => [PIECE.mouth, jawShare(shape, base(v), 0), 1 + v, 0], base: ORIGIN, tint: () => BLANK,
  });
}

/** 目の中心と、向いている先 */
export function eyeOf(shape: TurtleShape): { readonly centre: Vector3; readonly aim: Vector3 } {
  const { s, y, radius, aim: [ahead, up] } = shape.eye;
  const { axis, top, wide } = shape.head;
  const turn = Math.acos(clamp((y - axis(s)) / top(s), -1, 1) ** (1 / roundOf(shape)));
  const aim = at3(1, up, ahead).normalize();
  return { centre: at3(wide(s) * Math.sin(turn) ** roundOf(shape), y, 0.5 - s).addScaledVector(aim, -radius * 0.6), aim };
}

/** 目と、それを囲むまぶた */
function addEye(mold: Mold, shape: TurtleShape, { eye: [around, steps], lid: [rimAround, rimSteps] }: Detail): void {
  const { centre, aim } = eyeOf(shape);
  const { radius } = shape.eye;
  addBall(mold, { centre, radii: [radius, radius, radius], around, steps, rig: () => [PIECE.eye, 0, 0, 1], base: centre, tint: () => BLANK });
  if (!rimSteps) return;
  const across = new Vector3().crossVectors(at3(0, 1, 0), aim).normalize();
  const rise = new Vector3().crossVectors(aim, across);
  const spread = curve([[0, 1.62], [0.35, 1.32], [0.7, 1.02], [1, 0.84]]);
  const height = curve([[0, 0.28], [0.35, 0.6], [0.7, 0.72], [1, 0.54]]);
  addPatch(mold, {
    at: (u, v) => {
      const turn = u * 2 * Math.PI;
      const wide = radius * spread(v);
      // まぶたの開きは横に長い
      return centre.clone().addScaledVector(aim, radius * height(v)).addScaledVector(across, Math.cos(turn) * wide * 1.06).addScaledVector(rise, Math.sin(turn) * wide * lerp(1, 0.84, v));
    },
    columns: rimAround, rows: rimSteps, inside: () => centre.clone().addScaledVector(aim, -radius),
    rig: (_, v) => [PIECE.lid, 0, v, 1], base: centre, tint: () => BLANK,
  });
}

/** 指の太さ。5本の指の芯で 1、水かきで 0 */
const digit = (off: number) => Math.cos(2.5 * Math.PI * off) ** 2;

/** 脚。上腕から水かきのある手までを一続きにして、指の所だけ細かく割る */
function addLimb(mold: Mold, { points, up, wide, thick, toe, claws, claw }: Limb, order: number, { limb: [around, steps], hand: [handAround, handSteps], claw: clawSteps }: Detail): void {
  const path = joints(points, 0.34);
  const frame = (v: number) => {
    const ahead = path(Math.min(1, v + 0.01)).sub(path(Math.max(0, v - 0.01))).normalize();
    const side = new Vector3().crossVectors(up, ahead).normalize();
    return { ahead, side, rise: new Vector3().crossVectors(ahead, side) };
  };
  /** off は手の幅の中での位置（-1〜1）、face は手の甲が 1、手のひらが -1 */
  const skin = (off: number, face: number, v: number) => {
    const { ahead, side, rise } = frame(v);
    const place = v * 3;
    const fingers = smoothstep(place, 2, 2.65);
    const close = Math.sqrt(Math.max(0, 1 - clamp((place - 2.8) / 0.2, 0, 1) ** 2));
    const round = Math.sqrt(Math.max(0, 1 - off * off));
    const web = (0.32 + 0.68 * digit(off)) * Math.sqrt(1 - Math.abs(off) ** 10);
    return path(v).addScaledVector(side, off * wide(place))
      .addScaledVector(rise, face * thick(place) * lerp(round, web, fingers) * close)
      .addScaledVector(ahead, fingers * (toe * digit(off) - 0.02 * off * off) * smoothstep(place, 2.2, 3));
  };
  const patch = (columns: number, rows: number, from: number, to: number, spread: (u: number) => readonly [off: number, face: number]) => addPatch(mold, {
    at: (u, v) => skin(...spread(u), lerp(from, to, v)), columns, rows,
    inside: (u, v) => skin(spread(u)[0] * 0.9, 0, lerp(from, to, v)).addScaledVector(frame(lerp(from, to, v)).ahead, -0.002),
    rig: (_, v) => [PIECE.leg, order, lerp(from, to, v) * 3, 1], base: points[0], tint: (u, v) => new Color(spread(u)[0], spread(u)[1], lerp(from, to, v) * 3),
  });
  patch(around, steps, 0, 2 / 3, (u) => [Math.cos(u * 2 * Math.PI), Math.sin(u * 2 * Math.PI) >= 0 ? 1 : -1]);
  // 指の芯と水かきの両方に頂点が来るよう、幅を等しく割る
  patch(handAround, handSteps, 2 / 3, 1, (u) => (u < 0.5 ? [1 - 4 * u, 1] : [4 * u - 3, -1]));
  if (!clawSteps) return;
  const { ahead, side, rise } = frame(1);
  for (const off of claws) {
    const root = skin(off, 0, 0.965);
    // 爪は、足の裏より下へ出ないように寝かせる
    const aim = ahead.clone().addScaledVector(side, off * 0.42).multiply(at3(1, 0.35, 1)).normalize();
    addTube(mold, {
      path: (v) => root.clone().addScaledVector(aim, claw * v).addScaledVector(rise, claw * (0.16 * Math.sin(Math.PI * v) - 0.1 * v * v)),
      up: rise, radius: (v) => { const r = claw * 0.17 * Math.sqrt(1 - v * 0.96); return [r, r * 1.15]; },
      around: 4, steps: clawSteps, rig: (_, v) => [PIECE.claw, order, 3 + v, 1], base: points[0], tint: () => BLANK,
    });
  }
}

function addTail(mold: Mold, { tail: { from, to, radius } }: TurtleShape, { tail: [around, steps] }: Detail): void {
  const bow = from.clone().lerp(to, 0.5).add(at3(0, 0.012, 0));
  addTube(mold, {
    path: (v) => from.clone().lerp(bow, v).lerp(bow.clone().lerp(to, v), v),
    radius: (v) => { const r = radius * (1 - v) ** 0.75 + 0.0012; return [r, r * 0.86]; },
    around, steps, rig: (_, v): Rig => [PIECE.tail, 0, v, 0], base: from, tint: () => BLANK,
  });
}

/** finer には、クサガメと違う割り方にする所だけを渡す */
export function buildTurtle(mold: Mold, level: Level, shape: TurtleShape, finer: Partial<Detail> = {}): void {
  const detail = { ...DETAILS[level], ...finer };
  addNeck(mold, shape, detail);
  addHead(mold, shape, detail);
  addTail(mold, shape, detail);
  for (const half of [mold, new Mirror(mold)]) {
    addShell(half, shape, detail);
    addBelly(half, shape, detail);
    addBody(half, shape, detail);
    addEye(half, shape, detail);
    addLimb(half, shape.fore, 0, detail);
    addLimb(half, shape.hind, 1, detail);
  }
}

/** クサガメ。箱形で高い甲羅に3本の筋が通り、頭が大きい */
export const KUSAGAME_SHAPE = {
  shell: {
    front: 0.235, square: 0.72,
    half: curve([[0, 0.228], [0.3, 0.236], [0.6, 0.246], [0.85, 0.244], [1, 0.235]]),
    ridge: curve([[0, 0.05], [0.07, 0.085], [0.2, 0.133], [0.4, 0.16], [0.58, 0.16], [0.75, 0.135], [0.89, 0.083], [1, 0.012]]),
    rim: curve([[0, 0.05], [0.14, 0.018], [0.35, -0.012], [0.62, -0.014], [0.82, 0.004], [0.94, 0.008], [1, 0.006]]),
    arch: curve([[0, 1], [0.25, 0.95], [0.5, 0.82], [0.7, 0.6], [0.85, 0.34], [0.94, 0.13], [1, 0]]),
    keel: [0.012, 0.012, 0.47], notch: 0.002, thick: 0.009, skirt: [0.07, 0.07],
  },
  belly: {
    front: 0.222, back: -0.452, square: 0.44,
    half: curve([[0, 0.12], [0.15, 0.133], [0.3, 0.162], [0.5, 0.168], [0.7, 0.158], [0.85, 0.142], [1, 0.12]]),
    level: curve([[0, -0.086], [0.15, -0.106], [0.5, -0.113], [0.85, -0.109], [1, -0.094]]),
    bridge: [0.25, 0.7], notch: 0.026, thick: 0.009,
  },
  head: {
    axis: curve([[0, -0.006], [0.05, -0.002], [0.16, 0], [0.25, -0.014], [0.36, -0.03], [0.52, -0.034]]),
    top: curve([[0, 0], [0.006, 0.014], [0.02, 0.025], [0.045, 0.036], [0.075, 0.042], [0.11, 0.043], [0.15, 0.038], [0.21, 0.033], [0.3, 0.035], [0.52, 0.04]], true),
    low: curve([[0, 0], [0.006, 0.01], [0.012, 0.018], [0.028, 0.028], [0.05, 0.036], [0.09, 0.044], [0.12, 0.045], [0.155, 0.04], [0.21, 0.035], [0.3, 0.037], [0.52, 0.042]], true),
    wide: curve([[0, 0], [0.006, 0.015], [0.022, 0.027], [0.05, 0.04], [0.085, 0.052], [0.112, 0.056], [0.155, 0.045], [0.21, 0.037], [0.3, 0.04], [0.52, 0.055]], true),
    lips: curve([[0, -0.01], [0.012, -0.0115], [0.03, -0.0105], [0.055, -0.0125], [0.08, -0.018], [0.2, -0.02]]),
    mouth: [0.006, 0.08], nape: 0.155, root: 0.52,
  },
  eye: { s: 0.04, y: 0.0085, radius: 0.0118, aim: [0.42, 0.14] },
  fore: {
    points: [at3(0.105, -0.045, 0.1), at3(0.2, -0.05, 0.155), at3(0.245, -0.094, 0.215), at3(0.278, -0.1225, 0.272)],
    up: at3(0.3, 1, 0.35).normalize(),
    wide: curve([[0, 0.052], [0.6, 0.043], [1, 0.037], [1.6, 0.03], [2, 0.028], [2.5, 0.035], [3, 0.038]]),
    thick: curve([[0, 0.04], [0.6, 0.036], [1, 0.032], [1.6, 0.022], [2, 0.016], [2.5, 0.01], [3, 0.0058]]),
    toe: 0.013, claws: [-0.8, -0.4, 0, 0.4, 0.8], claw: 0.021,
  },
  hind: {
    points: [at3(0.105, -0.05, -0.27), at3(0.19, -0.056, -0.305), at3(0.232, -0.096, -0.372), at3(0.272, -0.1225, -0.438)],
    up: at3(0.25, 1, -0.35).normalize(),
    wide: curve([[0, 0.056], [0.6, 0.048], [1, 0.041], [1.6, 0.032], [2, 0.03], [2.5, 0.04], [3, 0.044]]),
    thick: curve([[0, 0.044], [0.6, 0.04], [1, 0.034], [1.6, 0.023], [2, 0.016], [2.5, 0.01], [3, 0.0058]]),
    toe: 0.013, claws: [0.8, 0.4, 0, -0.4], claw: 0.019,
  },
  tail: { from: at3(0, -0.045, -0.38), to: at3(0, -0.07, -0.6), radius: 0.027 },
} satisfies TurtleShape;
