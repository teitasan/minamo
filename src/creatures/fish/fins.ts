import { Color, MathUtils, Vector3 } from 'three';
import type { Curve } from './curve';
import type { Mold } from './mold';

const { lerp } = MathUtils;

export interface FinPlan {
  readonly kind: number;
  /** 条の数。0 番目が前（尾びれでは上） */
  readonly rays: number;
  /** 前から何本が、硬い棘か */
  readonly spines: number;
  /** 棘の間で、膜がどれだけ切れ込むか */
  readonly notch: number;
  /** 先が後ろへ反る量 */
  readonly sweep: number;
  readonly thickness: number;
  readonly tint: Color;
  /** 左右で対になるひれは 1 か -1、体の真ん中のひれは 0 */
  readonly side: number;
  /** 付け根と先。u は 0（前）〜1（後ろ） */
  base(u: number): Vector3;
  tip(u: number): Vector3;
}

/** 面の細かさ。between は条の間の分割で、1 より小さければ条をまたいで粗く張る。sheet なら、厚みのない1枚の膜にする */
export interface FinDetail {
  readonly between: number;
  readonly rows: number;
  readonly sheet: boolean;
}
const FULL: FinDetail = { between: 4, rows: 12, sheet: false };
const WHITE = new Color(1, 1, 1);

export function addFin(mold: Mold, plan: FinPlan, { between: density, rows, sheet } = FULL): void {
  const { kind, rays, spines, notch, sweep, thickness, side, tint } = plan;
  const last = rays - 1;
  /** 膜の上の点。条の間では、先が少し切れ込む */
  const place = (u: number, v: number): Vector3 => {
    const between = (u * last) % 1;
    // 粗く張るときは、切れ込みを追えない
    const cut = density < 2 ? 0 : (u * last < spines - 0.5 ? notch : 0.035) * 4 * between * (1 - between);
    const [base, tip] = [plan.base(u), plan.tip(u)];
    const reach = v * (1 - cut);
    const at = base.clone().lerp(tip, reach);
    // 途中が前へふくらみ、先が後ろへ反る
    at.z += sweep * 4 * reach * (1 - reach);
    return at;
  };
  const columns = Math.max(2, Math.round(last * density));
  const normalAt = (u: number, v: number) => {
    const e = 0.4 / columns;
    const along = place(Math.min(1, u + e), Math.max(v, 0.04)).sub(place(Math.max(0, u - e), Math.max(v, 0.04)));
    const outward = plan.tip(u).sub(plan.base(u));
    const normal = along.cross(outward).normalize();
    return normal.x * (side || 1) < 0 ? normal.negate() : normal;
  };
  // 両面を別々に張り、付け根に厚みを持たせる
  for (const face of sheet ? [1] : [1, -1]) {
    const strips: number[][] = [];
    for (let c = 0; c <= columns; c++) {
      const u = c / columns;
      const base = plan.base(u);
      strips.push(Array.from({ length: rows + 1 }, (_, r) => {
        const v = r / rows;
        const normal = normalAt(u, v).multiplyScalar(face);
        const at = place(u, v).addScaledVector(normal, sheet ? 0 : thickness * (1 - v) ** 1.6 + 0.0003);
        return mold.add({ at, normal, uv: [u * last, v], rig: [kind, u, v, side], base, tint });
      }));
    }
    mold.grid(strips);
  }
  if (sheet) return;
  for (let k = 0; k < spines; k++) addSpine(mold, plan, k / last, place);
}

/** 先の尖った棘 */
function addSpine(mold: Mold, { kind, rays, side, tint, base }: FinPlan, u: number, place: (u: number, v: number) => Vector3): void {
  const [around, segments] = [6, 6];
  const axis = place(u, 1).sub(place(u, 0)).normalize();
  const across = new Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
  const along = new Vector3().crossVectors(axis, across);
  const root = base(u);
  const pale = tint.clone().lerp(WHITE, 0.18);
  const rows = Array.from({ length: segments + 1 }, (_, r) => {
    const v = r / segments;
    const radius = lerp(0.003, 0.0004, v ** 0.8);
    return Array.from({ length: around + 1 }, (_, k) => {
      const turn = (Math.PI * 2 * k) / around;
      const normal = across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(along, Math.sin(turn));
      const at = place(u, v * 1.03).addScaledVector(normal, radius);
      return mold.add({ at, normal, uv: [Math.round(u * (rays - 1)), v], rig: [kind, u, v, side], base: root, tint: pale });
    });
  });
  mold.grid(rows);
}

/** 付け根から扇に開く条。axis は真ん中の条の向き、edge は後ろの条が寄る向き、spread は前後の開き */
export function fan(axis: Vector3, edge: Vector3, spread: readonly [number, number], reach: Curve): (u: number) => Vector3 {
  axis.normalize();
  edge.addScaledVector(axis, -edge.dot(axis)).normalize();
  return (u: number) => {
    const lean = lerp(spread[0], spread[1], u);
    return new Vector3().addScaledVector(axis, Math.cos(lean) * reach(u)).addScaledVector(edge, Math.sin(lean) * reach(u));
  };
}
