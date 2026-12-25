import { Vector3, type BufferGeometry } from 'three';
import { describe, expect, test } from 'vitest';
import { createBody, createFins, createPattern } from './fish/form';
import { lipLine } from './fish/jaw';
import { Mold, PART } from './fish/mold';
import { LONE, type FishPlan } from './fish/plan';
import { LEVELS, type Level } from './shoal';
import type { ShellPlan } from './shell/plan';

/** 作り込んだ種の形に、同じ検査をかける。種ごとの form.test.ts から呼ぶ */

/** 面の数の上限（docs/fish-modeling.md） */
type Most = Readonly<Record<Level, number>>;
const SHOALING_MOST: Most = { near: 10000, mid: 2000, far: 500 };
const LONE_MOST: Most = { near: 20000, mid: 3000, far: 700 };
/** 魚でない生き物。体が大きく数の少ない種は、LONE_SHELL を渡す */
const SHELL_MOST: Most = { near: 8000, mid: 2000, far: 500 };
export const LONE_SHELL: Most = { near: 16000, mid: 3000, far: 700 };

export function* points(geometry: BufferGeometry, name = 'position'): Generator<Vector3> {
  const attribute = geometry.getAttribute(name);
  for (let i = 0; i < attribute.count; i++) yield new Vector3().fromBufferAttribute(attribute as never, i);
}
const faces = (geometry: BufferGeometry) => geometry.index!.count / 3;

function checkSound(geometries: readonly BufferGeometry[]) {
  for (const geometry of geometries) {
    for (const n of points(geometry, 'normal')) expect(Math.abs(n.length() - 1)).toBeLessThan(1e-3);
    for (const p of points(geometry)) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    const xs = [...points(geometry)].map((p) => p.x);
    expect(Math.max(...xs)).toBeCloseTo(-Math.min(...xs), 4);
  }
}

export function describeFish(name: string, { shape, details }: FishPlan): void {
  const most = details === LONE ? LONE_MOST : SHOALING_MOST;
  describe.each(LEVELS.map((level) => ({ level, body: createBody(shape, details[level]), fins: createFins(shape, details[level]) })))(`${name}の形（$level）`, ({ level, body, fins }) => {
    test('体長は 1 で、鼻先が +Z、尾びれの先が -Z', () => {
      expect(Math.max(...[...points(body)].map((p) => p.z))).toBeCloseTo(0.5, 2);
      expect(Math.min(...[...points(fins)].map((p) => p.z))).toBeCloseTo(-0.5, 1);
    });

    test('左右が対称で、法線と位置に壊れた値がない', () => checkSound([body, fins]));

    test('肌の面はどれも外を向く', () => {
      const [rig, position, index] = [body.getAttribute('aRig'), body.getAttribute('position'), body.index!];
      const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
      let [inward, all] = [0, 0];
      for (let i = 0; i < index.count; i += 3) {
        if (rig.getZ(index.getX(i)) !== PART.skin) continue;
        [a, b, c].forEach((p, k) => p.fromBufferAttribute(position as never, index.getX(i + k)));
        const face = b.clone().sub(a).cross(c.clone().sub(a));
        if (face.length() < 1e-9) continue;
        const s = 0.5 - (a.z + b.z + c.z) / 3;
        // 体の芯から見て外側か
        if (face.dot(new Vector3(a.x + b.x + c.x, a.y + b.y + c.y - 3 * shape.widest(s), 0)) < 0) inward++;
        all++;
      }
      expect(all).toBeGreaterThan(50);
      expect(inward / all).toBeLessThan(0.01);
    });

    test('面の数は、決めた上限に収まる', () => expect(faces(body) + faces(fins)).toBeLessThan(most[level]));

    // 遠くの形は、口を開かない
    if (details[level].mouth) test('口は、閉じれば上下の唇が合わさり、開けば下あごだけが大きく下がる', () => {
      const { jaw, lip } = shape;
      const line = lipLine(shape);
      const [rig, at] = [body.getAttribute('aRig'), [...points(body)]];
      const lips = at.flatMap((p, i) => {
        const s = 0.5 - p.z;
        return rig.getZ(i) === PART.skin && s < lip.end - 1e-4 && Math.abs(p.y - line(s)) < 1e-4 ? [{ p, turned: rig.getX(i) }] : [];
      });
      const [lower, upper] = [lips.filter(({ turned }) => turned === 1), lips.filter(({ turned }) => turned < 1)];
      expect(lower.length).toBeGreaterThan(2);
      expect(upper.length).toBeGreaterThan(2);
      for (const { p } of lower) expect(Math.min(...upper.map((other) => other.p.distanceTo(p)))).toBeLessThan(1e-3);
      // 関節を支点に回したときの、下唇の先の高さ
      const drop = ({ p, turned }: (typeof lips)[number]) => {
        const [z, y] = [p.z - (0.5 - jaw.joint[0]), p.y - jaw.joint[1]];
        const angle = jaw.open * turned;
        return p.y - (jaw.joint[1] + y * Math.cos(angle) - z * Math.sin(angle));
      };
      const front = (list: typeof lips) => list.reduce((a, b) => (b.p.z > a.p.z ? b : a));
      expect(drop(front(lower))).toBeGreaterThan(0.03);
      expect(drop(front(upper))).toBeLessThan(0.01);
    });
  });

  test(`${name}の肌の型紙は、鼻先から体の終わりまでを順に覆う`, () => {
    const at = createPattern(shape).getAttribute('aAt');
    const s = Array.from({ length: at.count }, (_, i) => at.getX(i));
    expect(Math.min(...s)).toBeCloseTo(0, 5);
    expect(Math.max(...s)).toBeCloseTo(shape.end, 5);
    for (let i = 1; i < s.length; i++) expect(s[i]!).toBeGreaterThanOrEqual(s[i - 1]!);
  });
}

export function castShell({ build }: ShellPlan, level: Level): BufferGeometry {
  const mold = new Mold();
  build(mold, level);
  return mold.cast();
}

export function describeShell(name: string, plan: ShellPlan, most = SHELL_MOST): void {
  describe.each(LEVELS.map((level) => ({ level, body: castShell(plan, level) })))(`${name}の形（$level）`, ({ level, body }) => {
    test('左右が対称で、法線と位置に壊れた値がない', () => checkSound([body]));
    test('面の数は、決めた上限に収まる', () => expect(faces(body)).toBeLessThan(most[level]));
  });
}
