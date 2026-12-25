import { Color, MathUtils, Vector3 } from 'three';
import type { Mold } from '../fish/mold';

/** 殻をもつ生き物の形の部品。u は管の周りや板の横、v は根元から先へ、どちらも 0〜1 */

/** 動きと色分けに使う4つの数。意味は種ごとに決める（部位の番号、足の番号、先へ向かう割合、左右など） */
export type Rig = readonly [number, number, number, number];

interface Dressing {
  rig(u: number, v: number): Rig;
  /** 動くときの支点 */
  readonly base: Vector3;
  tint(u: number, v: number): Color;
}

export interface Patch extends Dressing {
  at(u: number, v: number): Vector3;
  readonly columns: number;
  readonly rows: number;
  /** 面の内側にある点。法線をその反対へ向ける。薄い板なら省く */
  inside?(u: number, v: number): Vector3;
}

/** 曲面を1枚張る。羽、尾の扇、頭の甲など */
export function addPatch(mold: Mold, { at, columns, rows, inside, rig, base, tint }: Patch): void {
  const normalAt = (u: number, v: number) => {
    const e = 0.004;
    const across = at(Math.min(1, u + e), v).sub(at(Math.max(0, u - e), v));
    const along = at(u, Math.min(1, v + e)).sub(at(u, Math.max(0, v - e)));
    const normal = across.cross(along);
    const outward = inside && at(u, v).sub(inside(u, v));
    // 先が一点に閉じる所では、内側の点から外へ向ける
    if (normal.lengthSq() < 1e-16) return outward && outward.lengthSq() > 1e-14 ? outward.normalize() : along.normalize();
    normal.normalize();
    return outward && normal.dot(outward) < 0 ? normal.negate() : normal;
  };
  mold.grid(Array.from({ length: rows + 1 }, (_, r) =>
    Array.from({ length: columns + 1 }, (_, c) => {
      const [u, v] = [c / columns, r / rows];
      return mold.add({ at: at(u, v), normal: normalAt(u, v), uv: [u, v], rig: rig(u, v), base, tint: tint(u, v) });
    })));
}

export interface Tube extends Dressing {
  /** 芯の線。v は根元が 0、先が 1 */
  path(v: number): Vector3;
  /** 横と縦の半径 */
  radius(v: number): readonly [across: number, rise: number];
  /** 縦の向き。芯と平行にしない。初めは上 */
  readonly up?: Vector3;
  readonly around: number;
  readonly steps: number;
}

/** 芯に沿って太さの変わる管。胴、足、触角など。u は真横（up に対して右）から始まり、0.25 で上、0.75 で下 */
export function addTube(mold: Mold, { path, radius, up = new Vector3(0, 1, 0), around, steps, rig, base, tint }: Tube): void {
  const at = (u: number, v: number) => {
    const e = 0.004;
    const ahead = path(Math.min(1, v + e)).sub(path(Math.max(0, v - e))).normalize();
    const side = new Vector3().crossVectors(up, ahead).normalize();
    const rise = new Vector3().crossVectors(ahead, side);
    const [across, tall] = radius(v);
    const turn = u * Math.PI * 2;
    return path(v).addScaledVector(side, Math.cos(turn) * across).addScaledVector(rise, Math.sin(turn) * tall);
  };
  addPatch(mold, { at: (u, v) => at(u % 1, v), columns: around, rows: steps, inside: (_, v) => path(v), rig, base, tint });
}

export interface Ball extends Dressing {
  readonly centre: Vector3;
  readonly radii: readonly [x: number, y: number, z: number];
  readonly around: number;
  readonly steps: number;
}

/** 楕円の玉。目など。v は前（+Z）が 0、後ろが 1 */
export function addBall(mold: Mold, { centre, radii: [x, y, z], around, steps, ...rest }: Ball): void {
  const at = (u: number, v: number) => {
    const [turn, lean] = [u * Math.PI * 2, v * Math.PI];
    return new Vector3(Math.cos(turn) * Math.sin(lean) * x, Math.sin(turn) * Math.sin(lean) * y, Math.cos(lean) * z).add(centre);
  };
  addPatch(mold, { at, columns: around, rows: steps, inside: () => centre, ...rest });
}

/** 折れ線を、角を少し丸めてたどる。節のある足に使う */
export function joints(points: readonly Vector3[], round = 0.12): (v: number) => Vector3 {
  const last = points.length - 1;
  return (v) => {
    const place = MathUtils.clamp(v, 0, 1) * last;
    const near = Math.round(place);
    const gap = place - near;
    const i = Math.min(last - 1, Math.floor(place));
    if (near === 0 || near === last || Math.abs(gap) >= round) return points[i]!.clone().lerp(points[i + 1]!, place - i);
    const [a, b, c] = [points[near]!.clone().lerp(points[near - 1]!, round), points[near]!, points[near]!.clone().lerp(points[near + 1]!, round)];
    const t = (gap + round) / (2 * round);
    return a.lerp(b, t).lerp(b.clone().lerp(c, t), t);
  };
}
