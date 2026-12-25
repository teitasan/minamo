import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import { num } from '../fish/glsl';
import type { Mold, Vertex } from '../fish/mold';
import { addBall, joints, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/**
 * イモリとサンショウウオの形。3種で寸法だけを変えて使い回す。
 * 胴の格子に穴をあけ、その縁から脚の管を編み出すので、頭から指の付け根までが1枚の皮になる。右半分だけを作り、左へ写す
 */

const { clamp, lerp, smoothstep } = MathUtils;
const ORIGIN = new Vector3();
const UP = new Vector3(0, 1, 0);
/** 鼻先からの距離 s、高さ、中心からの隔たりで決まる点 */
export const spot = (s: number, y: number, x = 0) => new Vector3(x, y, 0.5 - s);

/** 部位の番号。aRig の x に入れる。皮では、残りが（何番目の脚, 脚に沿った位置, 左右） */
export const PART = { skin: 0, eye: 1, mouth: 2, tooth: 3 } as const;
/** 脚に沿った位置。0 は胴で、付け根を抜けて、ひじ、手首、手のひらの先、指の先へ進む */
export const REACH = { root: 0.6, elbow: 1, wrist: 2, palm: 3, tip: 4 } as const;

export interface LimbShape {
  /** 付け根（胴の中）、ひじ、手首、手のひらの先。右側の位置 */
  readonly path: readonly [hip: Vector3, elbow: Vector3, wrist: Vector3, palm: Vector3];
  /** 位置 0〜3 での、太さ（前後）と厚み（上下） */
  readonly wide: Curve;
  readonly thick: Curve;
  /** 付け根が胴に占める広さ。前後の半分と、背からの角度の範囲 */
  readonly root: { readonly half: number; readonly turns: readonly [upper: number, lower: number] };
  /** 指。手のひらの向きからの開き（外が正）、長さ */
  readonly digits: readonly (readonly [spread: number, long: number])[];
  readonly digit: number;
}

export interface Shape {
  /** 胴の横幅の半分、芯の高さ、芯から背と腹まで。どれも鼻先からの距離で決まる */
  readonly wide: Curve;
  readonly core: Curve;
  readonly back: Curve;
  readonly belly: Curve;
  /** 断面の横と縦のふくらみ。1 で楕円、小さいほど箱形、大きいほど縁の薄いひれ */
  readonly bulge: readonly [across: Curve, tall: Curve];
  /** 皮の細かなふくらみ。turn は背からの角度 */
  swell(s: number, turn: number): number;
  /** 格子の行を、どこに多く置くか */
  readonly crowd: Curve;
  readonly mouth: {
    /** 口角の位置と、唇の線の、背からの角度 */
    readonly corner: number;
    readonly turn: Curve;
    /** あごの関節 */
    readonly joint: readonly [s: number, y: number];
    /** 口の中の天井の高さと、底の深さ */
    readonly roof: number;
    readonly floor: number;
    readonly teeth: number;
    readonly tooth: number;
    /** 上あごの奥に、もう1列の歯が並ぶか */
    readonly inner: boolean;
  };
  /** 口角より後ろで、唇の列がたどる角度（脇腹のひだ） */
  readonly flank: number;
  readonly eye: { readonly s: number; readonly turn: number; readonly radius: number; readonly sink: number; readonly lid: number };
  readonly nostril: { readonly s: number; readonly turn: number };
  /** 頭に散るいぼ。背からの角度と位置、大きさ */
  readonly warts?: readonly (readonly [s: number, turn: number, size: number])[];
  readonly limbs: readonly [front: LimbShape, hind: LimbShape];
  readonly detail: Readonly<Record<Level, Detail>>;
}

/** 映り方ごとの、面の割り方 */
export interface Detail {
  readonly rows: number;
  /** 半身の列の数と、唇の列の番号 */
  readonly columns: number;
  readonly lip: number;
  /** 脚の付け根の穴の、行と列の数。脚の角の数は、その周りの点の数になる */
  readonly root: readonly [rows: number, columns: number];
  readonly limb: number;
  readonly digit: readonly [around: number, steps: number] | null;
  readonly eye: readonly [around: number, steps: number];
  readonly mouth: number;
  readonly thick: number;
}

const bent = (x: number, power: number) => Math.sign(x) * Math.abs(x) ** power;

/** 胴の表面の点。turn は背からの角度 */
function skinAt({ wide, core, back, belly, bulge: [across, tall], swell }: Shape, s: number, turn: number): Vector3 {
  const [x, y] = [wide(s) * bent(Math.sin(turn), across(s)), bent(Math.cos(turn), tall(s)) * (turn < Math.PI / 2 ? back(s) : belly(s))];
  const far = Math.hypot(x, y);
  const out = far > 1e-6 ? (far + swell(s, turn) * smoothstep(far, 0, 0.012)) / far : 0;
  return spot(s, core(s) + y * out, turn > 0 && turn < Math.PI ? Math.max(0, x * out) : 0);
}
const outAt = (shape: Shape, s: number, turn: number) => {
  const e = 0.003;
  return skinAt(shape, s, turn + e * 10).sub(skinAt(shape, s, turn - e * 10)).cross(skinAt(shape, s + e, turn).sub(skinAt(shape, Math.max(0, s - e), turn))).normalize();
};
/** 目の中心と、瞳の向き。瞳は、肌の向きよりも横を見る */
function eyeAt(shape: Shape): readonly [centre: Vector3, look: Vector3, out: Vector3] {
  const { s, turn, radius, sink } = shape.eye;
  const out = outAt(shape, s, turn);
  return [skinAt(shape, s, turn).addScaledVector(out, -radius * sink), out.clone().add(new Vector3(0.7, 0, 0.12)).normalize(), out];
}

/** 鼻の穴の位置を、右側に写して書いた GLSL の vec3 */
export const NOSTRIL = (shape: Shape) => { const { s, turn } = shape.nostril, { x, y, z } = skinAt(shape, s, turn); return `vec3(${[x, y, z].map(num).join()})`; };

/** 唇の列の角度。口角から後ろは、脇腹のひだへ移る */
const lipTurn = ({ mouth: { corner, turn }, flank }: Shape, s: number) => lerp(turn(Math.min(s, corner)), flank, smoothstep(s, corner, corner + 0.07));
/** 下あごに付いて動く割合。口角では 0 に収まり、のどの下では、もう少し後ろまで引かれる */
const jawShare = ({ mouth: { corner, joint } }: Shape, s: number, under: number) =>
  1 - smoothstep(s, lerp(corner * 0.68, corner * 0.75, under), lerp(corner, joint[0] + 0.02, under));
/** のどのふくらむ割合 */
const throatShare = ({ mouth: { corner } }: Shape, s: number, under: number) =>
  smoothstep(under, 0.05, 0.6) * smoothstep(s, corner * 0.25, corner * 0.95) * (1 - smoothstep(s, corner * 1.25, corner * 2.1));

interface Mark { readonly rig: Rig; readonly base: Vector3; readonly uv: readonly [number, number]; readonly tint: Color }

/** 編みかけの皮。点を分け合ってつなぐので、継ぎ目で陰が切れない */
class Hide {
  readonly at: Vector3[] = [];
  private readonly marks: Mark[] = [];
  private readonly faces: (readonly [number, number, number])[] = [];

  add(at: Vector3, mark: Mark): number {
    this.marks.push(mark);
    return this.at.push(at) - 1;
  }

  /** 4つの点に面を張る。way は、a から b、a から c への向きの外積が外を向けば 1、内を向けば -1 */
  quad(a: number, b: number, c: number, d: number, way: number): void {
    if (way < 0) [b, c] = [c, b];
    // 短いほうの対角線で割る
    const [p, q, r, t] = [a, b, c, d].map((i) => this.at[i]!) as [Vector3, Vector3, Vector3, Vector3];
    for (const face of p.distanceTo(t) < q.distanceTo(r) ? [[a, b, d], [a, d, c]] as const : [[a, b, c], [b, d, c]] as const) {
      if (new Set(face).size === 3) this.faces.push(face);
    }
  }

  /** 選んだ点を、隣の点の真ん中へ寄せて、なだらかにする */
  relax(share: ReadonlyMap<number, number>, rounds: number): void {
    const near = new Map([...share.keys()].map((i) => [i, new Set<number>()]));
    for (const face of this.faces) for (const i of face) for (const j of face) if (i !== j) near.get(i)?.add(j);
    for (let round = 0; round < rounds; round++) {
      const moved = [...share].map(([i, by]) => {
        const middle = [...near.get(i)!].reduce((sum, j) => sum.add(this.at[j]!), new Vector3()).divideScalar(near.get(i)!.size);
        return [i, this.at[i]!.clone().lerp(middle, by)] as const;
      });
      for (const [i, at] of moved) this.at[i] = at;
    }
  }

  pour(mold: Mold): void {
    const normals = this.at.map(() => new Vector3());
    for (const face of this.faces) {
      const [a, b, c] = face.map((i) => this.at[i]!) as [Vector3, Vector3, Vector3];
      const out = b.clone().sub(a).cross(c.clone().sub(a));
      for (const i of face) normals[i]!.add(out);
    }
    const ids = this.at.map((at, i) => {
      const normal = normals[i]!;
      if (at.x < 1e-7) normal.x = 0;
      if (normal.lengthSq() < 1e-20) normal.set(0, 0, at.z > 0 ? 1 : -1);
      return mold.add({ at, normal: normal.normalize(), ...this.marks[i]! } satisfies Vertex);
    });
    for (const [a, b, c] of this.faces) mold.triangle(ids[a]!, ids[b]!, ids[c]!);
  }
}

/** 密な所ほど細かく刻んだ、鼻先から尾の先までの行 */
function rowsOf({ crowd, mouth: { corner } }: Shape, count: number): number[] {
  const steps = 600;
  const sums = [0];
  for (let i = 0; i < steps; i++) sums.push(sums[i]! + crowd((i + 0.5) / steps));
  const rows = Array.from({ length: count + 1 }, (_, k) => {
    const goal = (k / count) * sums[steps]!;
    const i = Math.min(steps - 1, sums.findIndex((sum) => sum > goal) - 1);
    return i < 0 ? 1 : (i + (goal - sums[i]!) / (sums[i + 1]! - sums[i]!)) / steps;
  });
  rows[count] = 1;
  // 口角には、必ず行を置く
  rows[nearest(rows, corner)] = corner;
  return rows;
}
const nearest = (list: readonly number[], goal: number) => list.reduce((best, x, i) => (Math.abs(x - goal) < Math.abs(list[best]! - goal) ? i : best), 0);

/** 背から腹までの列の角度。唇の列の近くほど細かい */
const turnOf = (shape: Shape, s: number, j: number, { columns, lip }: Detail) => {
  const middle = lipTurn(shape, s);
  return j <= lip ? middle * (1 - (1 - j / lip) ** 1.18) : middle + (Math.PI - middle) * ((j - lip) / (columns - lip)) ** 1.18;
};

function addSkin(mold: Mold, shape: Shape, detail: Detail): readonly (readonly [upper: Vector3, lower: Vector3])[] {
  const hide = new Hide();
  const { columns, lip } = detail;
  const rows = rowsOf(shape, detail.rows);
  const mouthEnd = rows.indexOf(shape.mouth.corner);
  const exits = shape.limbs.map((limb) => {
    const s = 0.5 - limb.path[0].z;
    const turns = Array.from({ length: columns + 1 }, (_, j) => turnOf(shape, s, j, detail));
    const [tall, long] = detail.root;
    const fromRow = nearest(rows, s - limb.root.half);
    const fromColumn = nearest(turns, limb.root.turns[0]);
    return {
      limb, rows: [fromRow, Math.max(fromRow + tall, tall > 1 ? fromRow + tall : nearest(rows, s + limb.root.half))] as const, columns: [fromColumn, fromColumn + long] as const,
      middle: skinAt(shape, s, (limb.root.turns[0] + limb.root.turns[1]) / 2),
    };
  });
  const markAt = (s: number, turn: number, at: Vector3, lower: boolean): Mark => {
    const under = clamp((turn - lipTurn(shape, s)) / (Math.PI - lipTurn(shape, s)), 0, 1);
    let [order, pull, shade] = [0, 0, 0];
    exits.forEach(({ limb, middle }, k) => {
      const gap = at.distanceTo(middle) / limb.root.half;
      const near = 0.62 * (1 - smoothstep(gap, 0.9, 2.1));
      if (near > pull) [order, pull] = [k + 1, near];
      shade = Math.max(shade, (1 - smoothstep(gap, 0.7, 1.9)) * smoothstep(turn, 1.2, 2.2));
    });
    return {
      rig: [PART.skin, order, pull, 1], base: new Vector3(0, lower ? jawShare(shape, s, under) : 0, throatShare(shape, s, under)),
      uv: [(turn - lipTurn(shape, s)) / Math.PI, s], tint: new Color(turn / Math.PI, 0, shade),
    };
  };
  // 唇の列だけは、上あごと下あごの2つの点に分ける
  const upper: number[][] = [], lower: number[][] = [];
  rows.forEach((s, i) => {
    const cell = (j: number, below: boolean) => {
      const turn = turnOf(shape, s, j, detail);
      const at = skinAt(shape, s, turn);
      if (j === 0 || j === columns) at.x = 0;
      return hide.add(at, markAt(s, turn, at, below));
    };
    if (i === 0 || i === rows.length - 1) {
      // 鼻先と尾の先は、1点に閉じる
      const tip = cell(lip, false);
      upper.push(Array.from({ length: columns + 1 }, () => tip));
      const chin = i === 0 ? cell(lip, true) : tip;
      lower.push(Array.from({ length: columns + 1 }, () => chin));
      return;
    }
    const row = Array.from({ length: columns + 1 }, (_, j) => cell(j, j > lip));
    upper.push(row);
    lower.push(i < mouthEnd ? row.map((id, j) => (j === lip ? cell(j, true) : id)) : row);
  });
  const holes = exits.map(({ rows: [a, b], columns: [c, d] }) => (i: number, j: number) => i >= a && i < b && j >= c && j < d);
  for (let i = 0; i + 1 < rows.length; i++) {
    for (let j = 0; j < columns; j++) {
      if (holes.some((hole) => hole(i, j))) continue;
      const side = j < lip ? upper : lower;
      hide.quad(side[i]![j]!, side[i + 1]![j]!, side[i]![j + 1]!, side[i + 1]![j + 1]!, -1);
    }
  }
  exits.forEach(({ limb, rows: [a, b], columns: [c, d] }, k) => {
    // 穴の縁を、ひと回りたどる
    const rim: number[] = [];
    for (let i = a; i < b; i++) rim.push(upper[i]![c]!);
    for (let j = c; j < d; j++) rim.push(upper[b]![j]!);
    for (let i = b; i > a; i--) rim.push(upper[i]![d]!);
    for (let j = d; j > c; j--) rim.push(upper[a]![j]!);
    weaveLimb(hide, limb, k, rim, detail);
  });
  hide.pour(mold);
  return rows.slice(0, mouthEnd + 1).map((_, i) => [hide.at[upper[i]![lip]!]!, hide.at[lower[i]![lip]!]!] as const);
}

/** 脚の芯と、太さの向き。wide は手のひらの広がる向き */
function limbFrame({ path }: LimbShape) {
  const line = joints(path, 0.3);
  const palm = path[3].clone().sub(path[2]).setY(0).normalize();
  const flat = new Vector3(-palm.z, 0, palm.x);
  if (flat.z > 0) flat.negate();
  return (reach: number) => {
    const v = clamp(reach, 0, 3) / 3, e = 0.01;
    const ahead = line(Math.min(1, v + e)).sub(line(Math.max(0, v - e))).normalize();
    const wide = new Vector3(0, 0, -1).lerp(flat, smoothstep(reach, 1.2, 2.4));
    wide.addScaledVector(ahead, -wide.dot(ahead)).normalize();
    return { at: line(v), ahead, wide, thick: new Vector3().crossVectors(ahead, wide) };
  };
}

/** 胴の穴の縁から、手のひらの先まで管を編む */
function weaveLimb(hide: Hide, limb: LimbShape, order: number, rim: readonly number[], { limb: steps, thick, root }: Detail): void {
  const frame = limbFrame(limb);
  const count = rim.length;
  const middle = rim.reduce((sum, i) => sum.add(hide.at[i]!), new Vector3()).divideScalar(count);
  // 管が胴から出る所。芯の線の上で、穴の真ん中にいちばん近い
  let start = 0;
  for (let reach = 0; reach < 1; reach += 0.02) if (frame(reach).at.distanceTo(middle) < frame(start).at.distanceTo(middle)) start = reach;
  const first = frame(start);
  const angles = rim.map((i) => { const d = hide.at[i]!.clone().sub(middle); return Math.atan2(d.dot(first.thick), d.dot(first.wide)); });
  const way = Math.sign(angles.reduce((sum, a, i) => sum + Math.sin(angles[(i + 1) % count]! - a), 0));
  // 縁の点の角度から、ずれの平均を取り、管の周りに等しく並べ直す
  const [sx, sy] = angles.reduce(([x, y], a, i) => { const d = a - way * (i / count) * Math.PI * 2; return [x + Math.cos(d), y + Math.sin(d)]; }, [0, 0] as [number, number]);
  const shift = Math.atan2(sy, sx);
  const share = new Map<number, number>();
  if (root[0] > 1) for (const i of rim) share.set(i, 0.55);
  let last = rim;
  for (let m = 1; m <= steps; m++) {
    const part = m / steps;
    const reach = lerp(start, 3, part);
    const { at, wide, thick: tall } = frame(reach);
    // 手のひらの先は、丸く閉じる
    const close = m === steps ? 0.3 : 1;
    const settle = smoothstep(part, 0, 0.32);
    const ring = rim.map((_, i) => {
      const turn = shift + way * (i / count) * Math.PI * 2;
      const [a, b] = [limb.wide(reach) * thick * close, limb.thick(reach) * thick * close];
      const out = wide.clone().multiplyScalar(Math.cos(turn) * a).addScaledVector(tall, Math.sin(turn) * b);
      const free = at.clone().add(out);
      const near = hide.at[rim[i]!]!.clone().add(at).sub(first.at);
      const under = 0.5 - 0.5 * out.clone().divide(new Vector3(a, b, a)).normalize().y;
      // わきの下と、脚の後ろの付け根には陰を付ける。畳んだときに、谷の奥だけが光らない
      const along = Math.max(REACH.root * smoothstep(part, -0.12, 0.2), reach);
      return hide.add(near.lerp(free, Math.min(1, settle + 0.35)), {
        rig: [PART.skin, order + 1, along, 1], base: ORIGIN, uv: [lerp(0.62, under, smoothstep(part, 0, 0.3)) - 0.56, 0.5 - at.z],
        tint: new Color(lerp(0.62, under, smoothstep(part, 0, 0.3)), along / REACH.tip, (1 - smoothstep(part, 0, 0.3)) * Math.max(0.8 * smoothstep(under, 0.2, 0.8), 1.5 * smoothstep(-out.z / Math.hypot(a, b), 0.1, 0.8))),
      });
    });
    ring.forEach((id, i) => hide.quad(last[i]!, last[(i + 1) % count]!, id, ring[(i + 1) % count]!, way));
    if (part < 0.34) for (const id of ring) share.set(id, 0.5);
    last = ring;
  }
  const { at, ahead } = frame(3);
  const end = hide.add(at.clone().addScaledVector(ahead, limb.thick(3) * 0.4), { rig: [PART.skin, order + 1, REACH.palm, 1], base: ORIGIN, uv: [0, 0.5 - at.z], tint: new Color(0.5, 0.8, 0) });
  last.forEach((id, i) => hide.quad(id, last[(i + 1) % count]!, end, end, way));
  hide.relax(share, 6);
}

/** 芯に沿った管を1本編む。指とまぶたに使う */
function weaveTube(hide: Hide, path: (v: number) => Vector3, radius: (v: number) => readonly [across: number, rise: number], up: Vector3, around: number, steps: number, mark: (under: number, v: number) => Mark, pace = (part: number) => part): void {
  const rings = Array.from({ length: steps + 1 }, (_, m) => {
    const v = pace(m / steps), e = 0.01;
    const ahead = path(Math.min(1, v + e)).sub(path(Math.max(0, v - e))).normalize();
    const side = new Vector3().crossVectors(up, ahead).normalize();
    const rise = new Vector3().crossVectors(ahead, side);
    const [a, b] = radius(v);
    return Array.from({ length: around }, (__, i) => {
      const turn = (i / around) * Math.PI * 2;
      const at = path(v).addScaledVector(side, Math.cos(turn) * a).addScaledVector(rise, Math.sin(turn) * b);
      return hide.add(at, mark(0.5 - 0.5 * Math.sin(turn), v));
    });
  });
  for (let m = 0; m < steps; m++) {
    for (let i = 0; i < around; i++) hide.quad(rings[m]![i]!, rings[m]![(i + 1) % around]!, rings[m + 1]![i]!, rings[m + 1]![(i + 1) % around]!, 1);
  }
}

/** 指。手のひらの先から扇形に開き、中ほどで少し浮いて、先が地面に着く */
function addDigits(mold: Mold, { limbs }: Shape, { digit, thick }: Detail): void {
  if (!digit) return;
  const hide = new Hide();
  limbs.forEach((limb, order) => {
    const { at, wide } = limbFrame(limb)(3);
    const palm = limb.path[3].clone().sub(limb.path[2]).setY(0).normalize();
    const way = -Math.sign(wide.clone().cross(palm).y);
    limb.digits.forEach(([spread, long], i) => {
      const heading = palm.clone().applyAxisAngle(UP, way * spread);
      const root = limb.digit * 2.4;
      const from = at.clone().addScaledVector(palm, -root).addScaledVector(wide, ((i / (limb.digits.length - 1)) * 2 - 1) * (limb.wide(3) - limb.digit * 0.5));
      weaveTube(
        hide,
        (v) => from.clone().addScaledVector(heading, (long + root) * v).setY(at.y + limb.digit * (Math.sin(Math.PI * v) * 0.55 - v * v * 0.4)),
        (v) => {
          // 付け根は手のひらへ溶け込み、関節で少しふくらみ、先は丸い
          const r = limb.digit * lerp(1.12, 0.72, v) * (1 + 0.09 * Math.cos((v - 0.55) * 14)) * Math.sqrt(Math.max(0.0004, 1 - smoothstep(v, 0.72, 1.001) ** 2)) * thick;
          return [r, r * 0.86];
        },
        UP, digit[0], digit[1],
        (under, v) => ({
          rig: [PART.skin, order + 1, lerp(REACH.palm, REACH.tip, v), 1], base: ORIGIN, uv: [under - 0.56, 0.5 - at.z],
          tint: new Color(under, lerp(0.8, 1, v), 0.5 * (1 - smoothstep(v, 0.2, 0.5))),
        }),
        (part) => 1 - (1 - part) ** 1.55, // 先の丸みが出るよう、先ほど細かく刻む
      );
    });
  });
  hide.pour(mold);
}

/** 口の中。唇の線から内側へ、天井と底を張り、のどの奥で閉じる。lips は半身の唇の点 */
function addMouth(mold: Mold, shape: Shape, detail: Detail, lips: readonly (readonly [Vector3, Vector3])[]): void {
  const { corner, roof, floor, teeth, tooth, inner } = shape.mouth;
  const last = lips.length - 1;
  const depth = 5;
  const throat = spot(corner * 1.75, lips[last]![0].y - floor * 0.1);
  const innerAt = (row: number, q: number, below: boolean) => {
    const i = Math.min(row, last);
    const lip = lips[i]![below ? 1 : 0];
    const s = 0.5 - lip.z;
    // 真ん中の線は、口先より内側から始まる。その分が唇と歯ぐきの厚みになる
    const middle = spot(lerp(corner * 0.16, corner * 1.12, smoothstep(s, 0, corner) * 0.4 + (s / corner) * 0.6), lip.y);
    const at = lip.clone().lerp(middle, q);
    const rise = Math.sin(Math.min(1, q * 1.02) * Math.PI * 0.5) ** 0.62 * smoothstep(s, -corner * 0.5, corner * 0.4);
    at.y += rise * (below ? -floor : roof);
    // 舌。底に張り付いた、低く丸い盛り上がり
    if (below) at.y += floor * 0.42 * Math.exp(-(((0.5 - at.z) / corner - 0.72) ** 2) / 0.24) * smoothstep(q, 0.2, 0.85);
    return row > last ? at.lerp(throat, ((row - last) / depth) ** 1.2) : at;
  };
  const hide = new Hide();
  const { mouth: columns } = detail;
  const shareAt = (s: number, q: number, below: boolean) => new Vector3(0, below ? jawShare(shape, s, 0) : 0, below ? throatShare(shape, s, q * 0.85) : 0);
  for (const below of [false, true]) {
    const cells = Array.from({ length: last + depth + 1 }, (_, i) => Array.from({ length: columns + 1 }, (_, j) => {
      const [at, q] = [innerAt(i, j / columns, below), j / columns];
      if (j === columns) at.x = 0;
      const tongue = below ? smoothstep(q, 0.25, 0.5) * (1 - smoothstep(0.5 - at.z, corner * 0.95, corner * 1.2)) : 0;
      return hide.add(at, { rig: [PART.mouth, below ? 1 : 0, 0, 1], base: shareAt(0.5 - at.z, q, below), uv: [q, i / (last + depth)], tint: new Color(tongue, q, smoothstep(0.5 - at.z, corner * 0.55, corner * 1.5)) });
    }));
    for (let i = 0; i + 1 < cells.length; i++) {
      for (let j = 0; j < columns; j++) hide.quad(cells[i]![j]!, cells[i + 1]![j]!, cells[i]![j + 1]!, cells[i + 1]![j + 1]!, below ? 1 : -1);
    }
  }
  // 歯。唇のすぐ内側に、ごく小さな歯が隙間なく並ぶ。サンショウウオでは、上あごの奥にもう1列ある
  const lines: (readonly [q: number, below: boolean])[] = [[0.045, false], [0.045, true]];
  if (inner) lines.push([0.18, false]);
  for (const [q, below] of lines) {
    const count = detail.mouth > 4 ? teeth : 0;
    // 口先では行が混み合うので、唇に沿った長さで等しく分ける
    const gum = Array.from({ length: last }, (_, i) => innerAt(i, q, below));
    const lengths = gum.reduce<number[]>((sums, at, i) => [...sums, i ? sums[i - 1]! + at.distanceTo(gum[i - 1]!) : 0], []);
    const along = (t: number) => {
      const goal = t * lengths[last - 1]!, i = Math.min(last - 2, Math.max(0, lengths.findIndex((sum) => sum > goal) - 1));
      return gum[i]!.clone().lerp(gum[i + 1]!, (goal - lengths[i]!) / (lengths[i + 1]! - lengths[i]!));
    };
    for (let k = 0; k < count; k++) {
      const [a, b] = [along(k / count), along((k + 0.9) / count)];
      const tip = a.clone().lerp(b, 0.5).add(new Vector3(-0.15 * tooth, below ? tooth : -tooth, -0.25 * tooth));
      const mark = { rig: [PART.tooth, 0, 0, 1], base: shareAt(0.5 - tip.z, q, below), uv: [0, 0] } as const;
      const ids = [a, b, tip].map((at, i) => hide.add(at, { ...mark, tint: new Color(i === 2 ? 1 : 0, 0, 0) }));
      hide.quad(ids[0]!, ids[1]!, ids[2]!, ids[2]!, 1);
    }
  }
  hide.pour(mold);
}

function addEye(mold: Mold, shape: Shape, { eye: [around, steps], lip }: Detail): void {
  const { radius, lid } = shape.eye;
  const [centre, look, out] = eyeAt(shape);
  const ahead = new Vector3(0, 0, 1).addScaledVector(look, -look.z).normalize();
  const up = new Vector3().crossVectors(ahead, look);
  addBall(mold, {
    centre, radii: [radius, radius, radius], around, steps, rig: () => [PART.eye, 0, 0, 1], base: look,
    // 目の中での向き。瞳の向き、前、上
    tint(u, v) {
      const d = new Vector3(Math.cos(u * Math.PI * 2) * Math.sin(v * Math.PI), Math.sin(u * Math.PI * 2) * Math.sin(v * Math.PI), Math.cos(v * Math.PI));
      return new Color(d.dot(look), d.dot(ahead), d.dot(up));
    },
  });
  if (!lid || lip < 6) return;
  // まぶた。肌に沿って目を囲む、柔らかい輪
  const [fore, over] = [new Vector3(0, 0, 1).addScaledVector(out, -out.z).normalize(), new Vector3()];
  over.crossVectors(fore, out);
  const ring = (v: number) => {
    const turn = v * Math.PI * 2;
    return centre.clone().addScaledVector(out, radius * 0.4).addScaledVector(fore, Math.cos(turn) * radius * 0.95).addScaledVector(over, Math.sin(turn) * radius * 0.9);
  };
  const hide = new Hide();
  weaveTube(hide, (v) => ring(v % 1), () => [lid, lid], out, 6, 16, () => ({ rig: [PART.skin, 0, 0, 1], base: ORIGIN, uv: [-0.3, 0.5 - centre.z], tint: new Color(0.3, 0, 0.12) }));
  hide.pour(mold);
}

/** いぼ。裾は肌の向きに合わせて溶け込ませる */
function addWarts(mold: Mold, shape: Shape): void {
  const hide = new Hide();
  for (const [s, turn, size] of shape.warts ?? []) {
    const [centre, out] = [skinAt(shape, s, turn), outAt(shape, s, turn)];
    const ahead = new Vector3(0, 0, 1).addScaledVector(out, -out.z).normalize();
    const side = new Vector3().crossVectors(out, ahead);
    const middle = lipTurn(shape, s), under = clamp((turn - middle) / (Math.PI - middle), 0, 1);
    const base = new Vector3(0, turn > middle ? jawShare(shape, s, under) : 0, throatShare(shape, s, under));
    const ring = (wide: number, high: number, count: number) => Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const at = centre.clone().addScaledVector(ahead, Math.cos(a) * wide * size).addScaledVector(side, Math.sin(a) * wide * size).addScaledVector(out, high * size);
      return hide.add(at, { rig: [PART.skin, 0, 0, 1], base, uv: [(turn - middle) / Math.PI, s], tint: new Color(turn / Math.PI, 0, -clamp(high + 0.3, 0, 1)) });
    });
    const [low, high, top] = [ring(1.25, -0.3, 6), ring(0.8, 0.5, 6), ring(0, 0.85, 1)[0]!];
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      hide.quad(low[i]!, low[j]!, high[i]!, high[j]!, -1);
      hide.quad(high[i]!, high[j]!, top, top, -1);
    }
  }
  hide.pour(mold);
}

export function build(shape: Shape): (mold: Mold, level: Level) => void {
  return (mold, level) => {
    const detail = shape.detail[level];
    for (const half of [mold, new Mirror(mold)]) {
      const lips = addSkin(half, shape, detail);
      addDigits(half, shape, detail);
      if (detail.mouth) addMouth(half, shape, detail, lips);
      addEye(half, shape, detail);
      if (level === 'near') addWarts(half, shape);
    }
  };
}

/** 群れの小さな種の、面の割り方。近く8千、中ほど2千、遠く500に収める */
export const SMALL: Shape['detail'] = {
  near: { rows: 50, columns: 16, lip: 8, root: [3, 3], limb: 11, digit: [6, 5], eye: [14, 9], mouth: 6, thick: 1 },
  mid: { rows: 26, columns: 8, lip: 4, root: [2, 1], limb: 6, digit: [4, 2], eye: [8, 5], mouth: 2, thick: 1.1 },
  far: { rows: 15, columns: 4, lip: 2, root: [1, 1], limb: 4, digit: null, eye: [4, 3], mouth: 0, thick: 1.45 },
};

export const DEG = Math.PI / 180;
export const bell = (x: number, width: number) => Math.exp(-((x / width) ** 2));

/** イモリの形。写真から測った割合で、前脚は 0.19、後ろ脚は 0.475、残りの半分が縦に平たい尾 */
export const IMORI_SHAPE: Shape = {
  wide: curve([[0, 0], [0.006, 0.02], [0.02, 0.0325], [0.045, 0.0395], [0.075, 0.0435], [0.105, 0.046], [0.14, 0.0385], [0.18, 0.043], [0.25, 0.051], [0.33, 0.054], [0.41, 0.05], [0.47, 0.04], [0.52, 0.029], [0.58, 0.021], [0.68, 0.0145], [0.82, 0.009], [0.93, 0.0045], [1, 0]], true),
  core: curve([[0, 0.004], [0.05, 0.004], [0.13, 0.003], [0.25, 0], [0.5, 0], [0.7, -0.002], [1, -0.006]]),
  back: curve([[0, 0], [0.006, 0.0135], [0.02, 0.023], [0.05, 0.034], [0.085, 0.039], [0.13, 0.039], [0.2, 0.046], [0.32, 0.051], [0.44, 0.045], [0.52, 0.037], [0.6, 0.038], [0.72, 0.042], [0.84, 0.037], [0.93, 0.024], [0.98, 0.01], [1, 0]], true),
  belly: curve([[0, 0], [0.006, 0.0125], [0.02, 0.021], [0.05, 0.03], [0.085, 0.036], [0.13, 0.038], [0.2, 0.046], [0.32, 0.05], [0.42, 0.047], [0.49, 0.041], [0.54, 0.035], [0.62, 0.034], [0.72, 0.037], [0.84, 0.033], [0.93, 0.021], [0.98, 0.009], [1, 0]], true),
  bulge: [curve([[0, 0.9], [0.1, 0.82], [0.3, 0.78], [0.46, 0.85], [0.56, 1.05], [0.66, 1.35], [1, 1.5]]), curve([[0, 0.95], [0.1, 0.9], [0.3, 0.88], [0.56, 1], [1, 1]])],
  swell: (s, turn) =>
    // 目の上の張り出し、頭の横へ張り出した耳腺、背の中央の低い稜、背と脇の境の稜
    0.0075 * bell(s - 0.054, 0.017) * bell(turn - 62 * DEG, 0.42)
    + 0.0085 * bell(s - 0.118, 0.02) * bell(turn - 78 * DEG, 0.42)
    + 0.0045 * bell(turn, 0.16) * smoothstep(s, 0.1, 0.2) * (1 - smoothstep(s, 0.5, 0.6))
    + 0.0035 * bell(turn - 62 * DEG, 0.2) * smoothstep(s, 0.16, 0.22) * (1 - smoothstep(s, 0.4, 0.48))
    // のどの後ろの横じわ
    - 0.0035 * bell(s - 0.145, 0.008) * smoothstep(turn, 1.7, 2.4),
  crowd: curve([[0, 9], [0.02, 3.4], [0.1, 1.9], [0.15, 1.5], [0.19, 2], [0.24, 0.9], [0.4, 0.8], [0.475, 2], [0.54, 0.9], [0.8, 0.6], [0.95, 0.8], [1, 1.6]]),
  mouth: { corner: 0.09, turn: curve([[0, 98 * DEG], [0.03, 108 * DEG], [0.06, 114 * DEG], [0.09, 112 * DEG]]), joint: [0.106, -0.006], roof: 0.014, floor: 0.017, teeth: 16, tooth: 0.0022, inner: false },
  flank: 100 * DEG,
  eye: { s: 0.053, turn: 64 * DEG, radius: 0.0128, sink: 0.66, lid: 0.0026 },
  nostril: { s: 0.006, turn: 55 * DEG },
  limbs: [
    {
      path: [spot(0.19, -0.016, 0.026), spot(0.214, -0.012, 0.084), spot(0.18, -0.049, 0.111), spot(0.158, -0.0565, 0.12)],
      wide: curve([[0, 0.019], [0.6, 0.0135], [1.2, 0.0105], [1.6, 0.0108], [2, 0.0075], [2.6, 0.0105], [3, 0.0095]]),
      thick: curve([[0, 0.018], [0.6, 0.0125], [1.2, 0.01], [1.6, 0.0095], [2, 0.0065], [2.6, 0.0045], [3, 0.0034]]),
      root: { half: 0.019, turns: [92 * DEG, 134 * DEG] },
      digits: [[-0.62, 0.02], [-0.18, 0.031], [0.2, 0.033], [0.62, 0.022]], digit: 0.0035,
    },
    {
      path: [spot(0.475, -0.016, 0.022), spot(0.452, -0.01, 0.08), spot(0.49, -0.049, 0.108), spot(0.468, -0.0565, 0.12)],
      wide: curve([[0, 0.022], [0.6, 0.0155], [1.2, 0.0115], [1.6, 0.0115], [2, 0.008], [2.6, 0.0125], [3, 0.012]]),
      thick: curve([[0, 0.019], [0.6, 0.0135], [1.2, 0.011], [1.6, 0.0098], [2, 0.0068], [2.6, 0.0046], [3, 0.0034]]),
      root: { half: 0.021, turns: [92 * DEG, 134 * DEG] },
      digits: [[-0.8, 0.018], [-0.38, 0.03], [0, 0.036], [0.36, 0.033], [0.8, 0.02]], digit: 0.0034,
    },
  ],
  detail: SMALL,
};
