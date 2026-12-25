import { Color, MathUtils, Vector3 } from 'three';
import { curve, type Curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addBall, joints, Mirror, type Rig } from '../shell/form';
import type { Level } from '../shoal';

/**
 * カエルの形。トノサマガエルとウシガエルも、寸法を替えてこれで作る。長さ 1 は鼻先から尻まで。
 * 胴と脚は別の面だが、どちらの点も「胴と脚の骨をなめらかにつないだ1枚の皮」の上へ寄せるので、付け根に段も隙間もできない。
 * 脚は、縮めた形と伸ばした形のちょうど間の、半分曲げた姿で作る
 */

const { clamp, degToRad, lerp, smoothstep } = MathUtils;

/** 部位の番号。hind と fore は皮で、付いて動く脚が違う。rig は、皮では（部位, 脚の何番目の節か, 下あごの割合, 左右）、指と水かきでは3つ目が指の並び（-1〜1） */
export const PART = { hind: 0, fore: 1, toe: 2, finger: 3, web: 4, lid: 5, eye: 6, gum: 7, tongue: 8 } as const;

export interface Limb {
  /** 付け根、節、指の付け根。上から見て、真後ろが 0、真横が 90 度 */
  readonly root: Vector3;
  readonly bones: readonly { readonly long: number; readonly heading: number; readonly drop: number }[];
  /** 節の番号ごとの太さ。0 が付け根、1 がひざ（ひじ） */
  readonly girth: Curve;
  /** 胴とのつなぎ目の丸み */
  readonly melt: number;
  readonly digits: {
    /** 後ろ（外）から前（内）への、指の長さ */
    readonly long: readonly number[];
    /** 指を開いた角度（度）と、指の太さ */
    readonly spread: number;
    readonly thick: number;
    /** 指先の吸盤の半径。0 なら、先は細くとがる */
    readonly pad: number;
    /** 水かきが指のどこまで届くか。0 なら無い */
    readonly web: number;
  };
}

export interface FrogShape {
  /** 鼻先からの距離ごとの、幅の半分、背の高さ、腹の高さ、いちばん横へ張り出す高さ。頭では、張り出した所が口の線になる */
  readonly half: Curve;
  readonly top: Curve;
  readonly low: Curve;
  readonly rim: Curve;
  /** 口角の、鼻先からの距離 */
  readonly corner: number;
  readonly eye: { readonly at: Vector3; readonly radius: number; readonly gaze: Vector3 };
  readonly leg: Limb;
  readonly arm: Limb;
  /** 面を増やす割合。大きな種だけ 1 より大きい */
  readonly dense: number;
}

const DOWN = new Vector3(0, -1, 0);
const ORIGIN = new Vector3();
/** 上から見て、真後ろから外へ heading 度の向き */
const towards = (heading: number, drop = 0) => new Vector3(Math.sin(degToRad(heading)), drop, -Math.cos(degToRad(heading))).normalize();

/** 付け根から指の付け根までの、節の位置 */
export function knots({ root, bones }: Limb): readonly Vector3[] {
  const points = [root.clone()];
  for (const { long, heading, drop } of bones) points.push(points.at(-1)!.clone().addScaledVector(towards(heading, drop), long));
  return points;
}

const bent = (x: number, n: number) => Math.sign(x) * Math.abs(x) ** (2 / n);
const [ROOF, FLOOR] = [2.15, 2.1];
/** a と b を、差が k より小さい所でなめらかにつなぐ */
const meld = (a: number, b: number, k: number) => Math.min(a, b) - (Math.max(k - Math.abs(a - b), 0) ** 2) / (4 * k);

/** 皮の面。負が内側 */
class Hide {
  constructor(readonly shape: FrogShape) {}

  /** 胴の面。turn は右の張り出しが 0、背が 90 度、腹が 270 度 */
  at(turn: number, s: number): Vector3 {
    const { half, top, low, rim } = this.shape;
    const [across, rise] = [Math.cos(turn), Math.sin(turn)];
    const n = rise > 0 ? ROOF : FLOOR;
    return new Vector3(half(s) * bent(across, n), rim(s) + (rise > 0 ? top(s) - rim(s) : rim(s) - low(s)) * bent(rise, n), 0.5 - s);
  }

  torso({ x, y, z }: Vector3): number {
    const { half, top, low, rim } = this.shape;
    const s = clamp(0.5 - z, 0.002, 0.998);
    const off = y - rim(s);
    const [wide, tall, n] = [half(s), off > 0 ? top(s) - rim(s) : rim(s) - low(s), off > 0 ? ROOF : FLOOR];
    const share = ((Math.abs(x) / wide) ** n + (Math.abs(off) / tall) ** n) ** (1 / n);
    return share < 1e-4 ? -Math.min(wide, tall) : Math.hypot(x, off) * (1 - 1 / share);
  }

  /** 付け根の骨に沿った長さ（骨の長さが 1）と、骨の皮までの隔たり */
  bone({ x, y, z }: Vector3, { root, bones: [first], girth }: Limb): readonly [along: number, gap: number] {
    const { long, heading, drop } = first!;
    const from = new Vector3(Math.abs(x), y, z).sub(root);
    const along = from.dot(towards(heading, drop)) / long;
    const held = clamp(along, 0, 1);
    return [along, from.addScaledVector(towards(heading, drop), -held * long).length() - girth(held)];
  }

  field(p: Vector3): number {
    const { leg, arm } = this.shape;
    return meld(meld(this.torso(p), this.bone(p, leg)[1], leg.melt), this.bone(p, arm)[1], arm.melt);
  }

  slope(p: Vector3, field = (q: Vector3) => this.field(q)): Vector3 {
    const e = 0.0025;
    const along = (x: number, y: number, z: number) => field(new Vector3(p.x + x, p.y + y, p.z + z)) - field(new Vector3(p.x - x, p.y - y, p.z - z));
    return new Vector3(along(e, 0, 0), along(0, e, 0), along(0, 0, e)).divideScalar(2 * e);
  }

  /** 点を皮の面へ寄せる */
  settle(p: Vector3, field = (q: Vector3) => this.field(q)): Vector3 {
    const q = p.clone();
    for (let i = 0; i < 5; i++) {
      const slope = this.slope(q, field);
      q.addScaledVector(slope, -clamp(field(q), -0.03, 0.03) / Math.max(0.2, slope.lengthSq()));
    }
    return q;
  }

  /**
   * 脚に付いて動く割合と、脚に沿った位置（指の付け根が 1）。割合は骨に沿った長さで決め、輪切りのどこも同じだけ回す。
   * 前脚では、さらに胴の面から離れた所だけが動き、脇腹の皮は引きずられない
   */
  follow(p: Vector3, limb: Limb): readonly [share: number, along: number] {
    const [along, gap] = this.bone(p, limb);
    const close = 1 - smoothstep(gap, 0.01, 0.065);
    const far = along * limb.bones[0]!.long;
    const share = limb === this.shape.arm ? smoothstep(far, 0.045, 0.136) * smoothstep(this.torso(p), 0, 0.02) : smoothstep(far, -0.02, 0.125);
    return [close * share, (close * clamp(along, 0, 1)) / limb.bones.length];
  }

  /** くぼみの暗さ。1 が開けた所 */
  open(p: Vector3, normal: Vector3): number {
    return clamp(this.field(p.clone().addScaledVector(normal, 0.08)) / 0.08, 0, 1);
  }
}

/** 肌の色分けに使う（上を向く度合い, 脚に沿った位置, くぼみの暗さ） */
const shade = (normal: Vector3, along: number, open: number) => new Color(normal.y * 0.5 + 0.5, along, open);

interface Detail {
  /** 胴の背の側と腹の側の列、鼻先から尻までの段 */
  readonly torso: readonly [back: number, belly: number, rows: number];
  readonly leg: readonly [around: number, steps: number, cap: number];
  readonly arm: readonly [around: number, steps: number, cap: number];
  /** 指。先の吸盤と水かきの細かさも、これで決まる */
  readonly digit: readonly [around: number, steps: number];
  readonly lid: readonly [around: number, rows: number];
  readonly eye: readonly [around: number, rows: number];
  /** 口の中の列。0 なら口は開かない */
  readonly gum: number;
  readonly tongue: readonly [around: number, rows: number];
  readonly thick: number;
}
const DETAILS: Readonly<Record<Level, Detail>> = {
  near: { torso: [18, 14, 28], leg: [10, 28, 3], arm: [8, 14, 3], digit: [6, 5], lid: [20, 7], eye: [18, 5], gum: 8, tongue: [8, 6], thick: 1 },
  mid: { torso: [12, 8, 15], leg: [6, 12, 2], arm: [4, 6, 1], digit: [4, 1], lid: [10, 3], eye: [8, 2], gum: 4, tongue: [4, 2], thick: 1.2 },
  far: { torso: [8, 4, 9], leg: [4, 6, 1], arm: [4, 4, 1], digit: [0, 1], lid: [6, 2], eye: [6, 2], gum: 0, tongue: [0, 0], thick: 1.35 },
};

/** 大きな種では、列と段をそろって増やす。左右をそろえるため、偶数にする */
const finer = (count: number, dense: number) => 2 * Math.round((count * dense) / 2);

/** 下あごに付いて下がる割合。のどの深い所ほど長くかけて伸び、皮が折れ重ならない */
const jawAt = (corner: number, s: number, depth: number) => smoothstep(corner + depth * 0.22 - s, 0, 0.05 + depth * 1.3);

/** 鼻先と尻を細かく刻む */
const stations = (rows: number, corner: number) => {
  const spots = Array.from({ length: rows + 1 }, (_, i) => {
    const v = i / rows;
    return v < 0.4 ? lerp(v * v * 1.9, v * 0.76, v / 0.4) : lerp(0.304, 1, 1 - (1 - (v - 0.4) / 0.6) ** 1.12);
  });
  // 口角に、ちょうど段を合わせる
  const near = spots.reduce((best, s, i) => (Math.abs(s - corner) < Math.abs(spots[best]! - corner) ? i : best), 0);
  spots[near] = corner;
  return spots;
};

function addTorso(mold: Mold, hide: Hide, level: Level, rows: readonly number[], [back, belly]: readonly [number, number]): void {
  const { eye, leg, arm, rim, corner } = hide.shape;
  const vertex = (turn: number, s: number, below: boolean) => {
    let at = hide.at(turn, s);
    const last = s < 1e-6 || s > 1 - 1e-6;
    let normal: Vector3;
    let open = 1;
    if (last) normal = new Vector3(0, below ? -0.5 : 0.5, s < 0.5 ? 1 : -1).normalize();
    else {
      const [around, along] = [0.012, Math.min(0.004, s / 2, (1 - s) / 2)];
      normal = hide.at(turn + around, s).sub(hide.at(turn - around, s)).cross(hide.at(turn, s - along).sub(hide.at(turn, s + along))).normalize();
      if (normal.dot(new Vector3(at.x, at.y - rim(s), 0)) < 0) normal.negate();
      const gaps = [leg, arm].map((limb) => hide.bone(at, limb)[1]);
      const near = Math.min(gaps[0]! - leg.melt, gaps[1]! - arm.melt);
      if (near < 0.06) {
        // 前脚の中に入った点は、脚の面に覆われるので寄せない。寄せると、骨に沿って遠くへ引き出されることがある
        if (near < 0 && gaps[0]! > -0.085 && gaps[1]! > -0.012) {
          at = hide.settle(at);
          normal = hide.slope(at).normalize();
        }
        open = hide.open(at, normal);
      }
      // まぶたの面が上に重なる所は、少し沈めておく
      if (level !== 'far') at.addScaledVector(normal, -0.016 * (1 - smoothstep(new Vector3(Math.abs(at.x), at.y, at.z).distanceTo(eye.at) - eye.radius, 0.004, 0.028)));
    }
    const hind = s > 0.6;
    const [share, along] = last ? [0, 0] : hide.follow(at, hind ? leg : arm);
    const jaw = below && level !== 'far' ? jawAt(corner, s, Math.max(0, rim(s) - at.y)) : 0;
    const rig: Rig = [hind ? PART.hind : PART.fore, share, jaw, at.x < 0 ? -1 : 1];
    return mold.add({ at, normal, uv: [turn / (2 * Math.PI), s], rig, base: ORIGIN, tint: shade(normal, along, open) });
  };
  for (const [from, columns] of [[0, back], [Math.PI, belly]] as const) {
    mold.grid(rows.map((s) => Array.from({ length: columns + 1 }, (_, c) => vertex(from + (c / columns) * Math.PI, s, from > 0))));
  }
}

/** 胴から指の付け根までの、1本の脚。付け根は丸く閉じて、胴の皮の中へ溶け込む */
function addLimb(mold: Mold, hide: Hide, limb: Limb, part: number, [around, steps, cap]: Detail['leg'], thick: number): void {
  const points = knots(limb);
  const last = points.length - 1;
  const path = joints(points, 0.18);
  // 前脚は、胴の皮のすぐ内側から始める。骨の付け根から始めると、開いた口の奥に見えてしまう
  const inset = limb === hide.shape.arm ? 0.24 : 0;
  const start = towards(limb.bones[0]!.heading, limb.bones[0]!.drop);
  const up = new Vector3(0, 1, 0);
  const rows: number[][] = [];
  for (let r = -cap; r <= steps + cap; r++) {
    const v = lerp(inset / last, 1, clamp(r / steps, 0, 1));
    // 付け根は丸い蓋で閉じ、先は平たく広がる手のひら（足の裏）になる
    const lean = (Math.max(-r, 0) / cap) * Math.PI * 0.5;
    const palm = Math.max(r - steps, 0) / cap;
    const shut = Math.sqrt(1 - palm ** 2.4);
    const wide = limb.girth(v * last) * (1 + (thick - 1) * smoothstep(v, 0.2, 0.5));
    const ahead = r <= 0 ? start : path(Math.min(1, v + 0.004)).sub(path(v - 0.004)).normalize();
    const side = new Vector3().crossVectors(up, ahead).normalize();
    const rise = new Vector3().crossVectors(ahead, side);
    const core = path(v).addScaledVector(ahead, (palm * 2.6 - Math.sin(lean) * (inset ? 0.4 : 1)) * wide);
    const [flat, tall] = [Math.cos(lean) * shut * lerp(1, 1.35, smoothstep(palm, 0, 0.7)), Math.cos(lean) * shut * lerp(1, 0.66, palm)];
    rows.push(Array.from({ length: around + 1 }, (_, c) => {
      const turn = ((c % around) / around) * Math.PI * 2;
      const outward = side.clone().multiplyScalar(Math.cos(turn)).addScaledVector(rise, Math.sin(turn));
      let at = core.clone().addScaledVector(side, Math.cos(turn) * wide * flat).addScaledVector(rise, Math.sin(turn) * wide * tall);
      let normal = outward.clone().multiplyScalar(Math.cos(lean) * shut + 1e-3).addScaledVector(ahead, 0.8 * palm ** 3 - Math.sin(lean)).normalize();
      let open = 1;
      // 蓋は胴の中に隠れているので、寄せない
      const bodily = r >= 0 && v * last < 0.9 ? hide.torso(at) : 1;
      if (bodily < limb.melt + 0.05) {
        // 面が粗いほど、深い点まで皮へ寄せる。寄せないと、つなぎ目の角が見える
        if (bodily > (thick > 1 ? -0.07 : -0.03) && bodily < limb.melt) {
          at = hide.settle(at);
          normal = hide.slope(at).normalize();
        }
        open = hide.open(at, normal);
      }
      const place = v * last;
      const [share, along] = place < 0.8 ? hide.follow(at, limb) : [1, v];
      // 先の端は、足先に付いて動く
      const bends = Array.from({ length: last + 1 }, (_, k) => (k === last ? smoothstep(place, k - 0.2, k) : k ? smoothstep(place, k - 0.17, k + 0.17) : share));
      return mold.add({
        at, normal, uv: [c / around, v], base: ORIGIN,
        rig: [part, bends.reduce((sum, bend) => sum + bend, 0), 0, 1], tint: shade(normal, along, open),
      });
    }));
  }
  mold.grid(rows);
}

/** 指と、その間の水かき。先は、アマガエルでは丸い吸盤になる */
function addDigits(mold: Mold, limb: Limb, [part, web]: readonly [number, number], [around, steps]: Detail['digit'], thick: number): void {
  const { digits: { long, spread, thick: girth, pad, web: reach }, bones } = limb;
  const base = knots(limb).at(-1)!;
  const { heading } = bones.at(-1)!;
  const count = long.length;
  const order = (i: number) => (2 * i) / (count - 1) - 1;
  const rigOf = (kind: number, i: number): Rig => [kind, bones.length + 1, order(i), 1];
  /** 指の並び i の向きへ、付け根から far だけ進んだ所。先ほど下へ垂れる */
  const out = (i: number, far: number) => towards(heading + (order(i) * spread) / 2).multiplyScalar(far).add(base).addScaledVector(DOWN, 0.5 * far * far);
  const tint = (up: number) => new Color(up, 1, 1);
  if (around === 0) {
    // 遠くでは、開いた足先を1枚の板で見せる
    mold.grid([0, 1].map((r) => long.map((far, i) => mold.add({ at: out(i, r ? far * 0.92 : 0.012), normal: new Vector3(0, 1, 0), uv: [i / (count - 1), r], rig: rigOf(web, i), base, tint: tint(0.6) }))));
    return;
  }
  long.forEach((far, i) => {
    const ahead = towards(heading + (order(i) * spread) / 2);
    const side = new Vector3().crossVectors(new Vector3(0, 1, 0), ahead);
    mold.grid(Array.from({ length: steps + 1 }, (_, r) => {
      const v = r / steps;
      const tip = pad ? 0.62 : 0.3;
      // 指の節がかすかにふくらみ、先は閉じる
      const wide = girth * thick * lerp(1.25, tip, v ** 0.7) * (r === steps ? 0.1 : 1) * (1 + (steps > 3 ? 0.1 * Math.cos(v * Math.PI * 5) : 0));
      return Array.from({ length: around + 1 }, (_, c) => {
        const turn = ((c % around) / around) * Math.PI * 2;
        const normal = side.clone().multiplyScalar(Math.cos(turn)).add(new Vector3(0, Math.sin(turn), 0)).normalize();
        return mold.add({ at: out(i, far * lerp(0.03, 1, v)).addScaledVector(normal, wide), normal, uv: [c / around, v], rig: rigOf(part, i), base, tint: tint(normal.y * 0.5 + 0.5) });
      });
    }));
    if (pad) {
      addBall(mold, {
        centre: out(i, far), radii: [pad * thick, pad * 0.55 * thick, pad * thick], around: around + (steps > 3 ? 4 : 0), steps: steps > 3 ? 5 : 3,
        rig: () => rigOf(part, i), base, tint: (u) => new Color(0.5 + 0.5 * Math.sin(u * Math.PI * 2), 1, 0),
      });
    }
    if (!reach || i + 1 === count) return;
    const next = long[i + 1]!;
    const [here, there] = [reach * Math.min(far, next * 1.18), reach * Math.min(next, far * 1.18)];
    const columns = steps > 3 ? 4 : 2;
    mold.grid(Array.from({ length: columns + 1 }, (_, r) => Array.from({ length: columns + 1 }, (_, c) => {
      const [u, v] = [c / columns, r / columns];
      const edge = lerp(here, there, u) * (1 - 0.24 * Math.sin(Math.PI * u));
      const at = out(i + u, lerp(0.02, edge, v)).addScaledVector(DOWN, 0.012 * Math.sin(Math.PI * u) * v);
      return mold.add({ at, normal: new Vector3(0, 1, 0), uv: [u, v], rig: rigOf(web, i + u), base, tint: tint(0.6) });
    })));
  });
}

/** 盛り上がった目と、それを縁取るまぶた。まぶたの面は、縁から頭の皮の上を歩いて広げる */
function addEye(mold: Mold, hide: Hide, { lid: [around, rows], eye: [columns, rings] }: Detail): void {
  const { at: centre, radius, gaze } = hide.shape.eye;
  const lid = radius * 1.08;
  const across = new Vector3().crossVectors(new Vector3(0, 1, 0), gaze).normalize();
  const above = new Vector3().crossVectors(gaze, across);
  const rim = (turn: number) => across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(above, Math.sin(turn));
  /** 上のまぶたは、下より深くかぶさる */
  const gape = (turn: number) => 1.2 - 0.14 * Math.max(0, Math.sin(turn)) - 0.06 * Math.abs(Math.sin(turn));
  mold.grid(Array.from({ length: rings + 1 }, (_, r) => Array.from({ length: columns + 1 }, (_, c) => {
    const lean = (r / rings) * 1.4;
    const normal = gaze.clone().multiplyScalar(Math.cos(lean)).addScaledVector(rim(((c % columns) / columns) * Math.PI * 2), Math.sin(lean));
    return mold.add({ at: centre.clone().addScaledVector(normal, radius), normal, uv: [c / columns, r / rings], rig: [PART.eye, 0, 0, 1], base: centre, tint: shade(normal, 0, 1) });
  })));
  const ball = (p: Vector3) => meld(hide.torso(p), p.distanceTo(centre) - lid, 0.022);
  const pace = 0.009;
  const lines = Array.from({ length: around }, (_, c) => {
    const turn = (c / around) * Math.PI * 2;
    const [lean, out] = [gape(turn), rim(turn)];
    const inner = gaze.clone().multiplyScalar(Math.cos(lean - 0.05)).addScaledVector(out, Math.sin(lean - 0.05));
    const line = [mold.add({ at: centre.clone().addScaledVector(inner, radius * 0.98), normal: inner, uv: [c / around, 0], rig: [PART.lid, 1, 0, 1], base: centre, tint: shade(inner, 0, 0) })];
    // 盛り上がりが頭に溶け込むまで、皮の上をまっすぐ歩く。口の線は越えない。越えると、下あごが開いたときに取り残される
    const walk = [hide.settle(centre.clone().addScaledVector(gaze, Math.cos(lean + 0.05) * lid).addScaledVector(out, Math.sin(lean + 0.05) * lid), ball)];
    const ahead = out.clone().multiplyScalar(Math.cos(lean)).addScaledVector(gaze, -Math.sin(lean));
    while (walk.length < 24 && walk.at(-1)!.distanceTo(centre) - radius < 0.036) {
      const at = walk.at(-1)!;
      const normal = hide.slope(at, ball).normalize();
      ahead.addScaledVector(normal, -ahead.dot(normal)).normalize();
      const next = hide.settle(at.clone().addScaledVector(ahead, pace), ball);
      if (next.y < hide.shape.rim(0.5 - next.z) + 0.01) break;
      walk.push(next);
    }
    for (let r = 1; r <= rows; r++) {
      const v = (r - 1) / Math.max(1, rows - 1);
      const place = v * (walk.length - 1);
      const near = Math.min(walk.length - 1, Math.floor(place));
      const at = walk[near]!.clone().lerp(walk[Math.min(walk.length - 1, near + 1)]!, place - near);
      const normal = hide.slope(at, ball).normalize();
      // 外の縁は、頭の皮の下へもぐり込ませる
      at.addScaledVector(normal, r === rows ? -0.007 : 0);
      line.push(mold.add({ at, normal, uv: [c / around, v], rig: [PART.lid, 1 - smoothstep(v, 0.1, 0.9), 0, 1], base: centre, tint: shade(normal, 0, 1) }));
    }
    return line;
  });
  mold.grid(Array.from({ length: rows + 1 }, (_, r) => [...lines, lines[0]!].map((line) => line[r]!)));
}

/** 口の中。上あごと下あごの内張りは、唇で皮と合わさり、のどの奥で閉じる */
function addMouth(mold: Mold, { shape: { half, rim, corner } }: Hide, rows: readonly number[], { gum, tongue: [around, steps] }: Detail): void {
  const gullet = corner + 0.07;
  const lips = [...rows.filter((s) => s <= corner + 1e-6), corner + 0.012, corner + 0.035, gullet];
  // 口角より奥は、腕の付け根に当たらないよう急に狭くする
  const wide = (s: number) => (s <= corner ? half(s) : half(corner) * Math.max(0, 1 - ((s - corner) / 0.07) ** 0.6));
  const deep = (s: number) => smoothstep(s, 0, 0.09) * (1 - smoothstep(s, corner, gullet));
  for (const below of [false, true]) {
    mold.grid(lips.map((s) => Array.from({ length: gum + 1 }, (_, c) => {
      const u = 2 * (c / gum) - 1;
      const depth = (below ? 0.034 : 0.024) * deep(s) * (1 - u ** 4);
      const at = new Vector3(u * wide(s), rim(Math.min(s, corner)) + (below ? -depth : depth), 0.5 - s);
      const normal = new Vector3(-u * 0.5, below ? 1 : -1, 0).normalize();
      return mold.add({ at, normal, uv: [c / gum, s / gullet], rig: [PART.gum, 0, below ? jawAt(corner, s, depth) : 0, 1], base: ORIGIN, tint: new Color(Math.abs(u), s / gullet, below ? 1 : 0) });
    })));
  }
  // 舌。根もとは下あごの先にあり、ふだんは先を奥へ向けて寝ている
  const [from, to] = [0.05, corner - 0.015];
  const root = new Vector3(0, rim(from) - 0.016, 0.5 - from);
  mold.grid(Array.from({ length: steps + 1 }, (_, r) => Array.from({ length: around + 1 }, (_, c) => {
    const [v, turn] = [r / steps, ((c % around) / around) * Math.PI * 2];
    const s = lerp(from, to, v);
    const plump = Math.sqrt(Math.max(0.02, 1 - (2 * Math.min(0.5, v) - 1) ** 2)) * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (v - 0.72) / 0.28) ** 2));
    // 先は、浅く二つに分かれる
    const lobe = 0.02 * v ** 5 * Math.cos(turn) ** 2;
    const normal = new Vector3(Math.cos(turn) * 0.35, Math.sin(turn), 0).normalize();
    const at = new Vector3(Math.cos(turn) * half(corner) * lerp(0.3, 0.42, v) * plump, rim(s) - 0.017 * deep(s) + Math.sin(turn) * 0.0085 * plump, 0.5 - s - lobe);
    return mold.add({ at, normal, uv: [c / around, v], rig: [PART.tongue, v, 1, 1], base: root, tint: shade(normal, v, 1) });
  })));
}

export function buildFrog(mold: Mold, level: Level, shape: FrogShape): void {
  const { dense, leg, arm, corner } = shape;
  const plain = DETAILS[level];
  const more = level === 'far' ? 1 : dense;
  const tube = ([around, steps, cap]: Detail['leg']) => [finer(around, more), Math.round(steps * more), cap] as const;
  const hide = new Hide(shape);
  const rows = stations(Math.round(plain.torso[2] * more), corner);
  addTorso(mold, hide, level, rows, [finer(plain.torso[0], more), finer(plain.torso[1], more)]);
  if (plain.gum) addMouth(mold, hide, rows, plain);
  for (const half of [mold, new Mirror(mold)]) {
    addLimb(half, hide, leg, PART.hind, tube(plain.leg), plain.thick);
    addLimb(half, hide, arm, PART.fore, tube(plain.arm), plain.thick);
    addDigits(half, leg, [PART.toe, PART.web], plain.digit, plain.thick);
    addDigits(half, arm, [PART.finger, PART.finger], plain.digit, plain.thick);
    addEye(half, hide, plain);
  }
}

/** アマガエル。鼻先が短く丸い。胴はふっくらして、手足は細く、指先に吸盤がある */
export const TREEFROG: FrogShape = {
  half: curve([[0, 0], [0.02, 0.078], [0.05, 0.118], [0.1, 0.148], [0.18, 0.176], [0.28, 0.194], [0.36, 0.204], [0.48, 0.234], [0.6, 0.24], [0.72, 0.204], [0.83, 0.15], [0.92, 0.1], [0.97, 0.066], [1, 0]], true),
  top: curve([[0, 0], [0.012, 0.04], [0.05, 0.061], [0.14, 0.074], [0.3, 0.082], [0.45, 0.102], [0.58, 0.11], [0.7, 0.097], [0.83, 0.066], [0.93, 0.036], [1, 0.004]], true),
  low: curve([[0, 0], [0.012, -0.03], [0.05, -0.05], [0.14, -0.073], [0.25, -0.092], [0.345, -0.098], [0.42, -0.126], [0.55, -0.15], [0.68, -0.14], [0.8, -0.1], [0.9, -0.058], [1, 0.004]], true),
  rim: curve([[0, 0], [0.05, -0.012], [0.1, -0.019], [0.2, -0.027], [0.3, -0.026], [0.5, -0.014], [0.75, 0], [1, 0.004]]),
  corner: 0.27,
  eye: { at: new Vector3(0.115, 0.058, 0.332), radius: 0.05, gaze: new Vector3(0.9, 0.15, 0.3).normalize() },
  leg: {
    root: new Vector3(0.085, -0.022, -0.395),
    bones: [{ long: 0.36, heading: 75, drop: -0.1 }, { long: 0.37, heading: -5, drop: -0.05 }, { long: 0.17, heading: 65, drop: -0.05 }],
    girth: curve([[0, 0.062], [0.25, 0.066], [0.55, 0.056], [0.85, 0.038], [1, 0.034], [1.15, 0.036], [1.4, 0.039], [1.75, 0.026], [2, 0.022], [2.4, 0.018], [3, 0.017]]),
    melt: 0.06,
    digits: { long: [0.115, 0.165, 0.22, 0.275, 0.225], spread: 62, thick: 0.0095, pad: 0.0165, web: 0.55 },
  },
  arm: {
    root: new Vector3(0.128, -0.055, 0.135),
    bones: [{ long: 0.17, heading: 80, drop: -0.22 }, { long: 0.16, heading: 112, drop: -0.18 }],
    girth: curve([[0, 0.042], [0.4, 0.034], [0.85, 0.026], [1, 0.026], [1.35, 0.029], [1.8, 0.02], [2, 0.018]]),
    melt: 0.045,
    digits: { long: [0.095, 0.13, 0.095, 0.085], spread: 105, thick: 0.0095, pad: 0.0195, web: 0 },
  },
  dense: 1,
};
