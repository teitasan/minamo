import { Vector3, type BufferGeometry } from 'three';
import { describe, expect, test } from 'vitest';
import { createBodyGeometry, createFinGeometry, FIN, PART } from './form';

const body = createBodyGeometry();
const fins = createFinGeometry();

function* points(geometry: BufferGeometry, name = 'position') {
  const attribute = geometry.getAttribute(name);
  for (let i = 0; i < attribute.count; i++) yield new Vector3().fromBufferAttribute(attribute as never, i);
}

describe('ブラックバスの形', () => {
  test('体長は 1 で、鼻先が +Z、尾びれの先が -Z', () => {
    const nose = Math.max(...[...points(body)].map((p) => p.z));
    const tail = Math.min(...[...points(fins)].map((p) => p.z));
    expect(nose).toBeCloseTo(0.5, 2);
    expect(tail).toBeCloseTo(-0.5, 2);
  });

  test('左右は対称', () => {
    for (const geometry of [body, fins]) {
      const xs = [...points(geometry)].map((p) => p.x);
      expect(Math.max(...xs)).toBeCloseTo(-Math.min(...xs), 5);
    }
  });

  test('法線は長さ 1 で、欠けた値がない', () => {
    for (const geometry of [body, fins]) {
      for (const n of points(geometry, 'normal')) expect(Math.abs(n.length() - 1)).toBeLessThan(1e-3);
      for (const p of points(geometry)) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
    }
  });

  test('肌の面はどれも外を向く', () => {
    const rig = body.getAttribute('aRig');
    const position = body.getAttribute('position');
    const index = body.index!;
    const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
    let inward = 0;
    let all = 0;
    for (let i = 0; i < index.count; i += 3) {
      if (rig.getZ(index.getX(i)) !== PART.skin) continue;
      [a, b, c].forEach((p, k) => p.fromBufferAttribute(position as never, index.getX(i + k)));
      const middle = a.clone().add(b).add(c).divideScalar(3);
      const face = b.clone().sub(a).cross(c.clone().sub(a));
      // 体の芯から見て外側か。段や溝の壁は横を向くので、わずかな例外を許す
      if (face.dot(new Vector3(middle.x, middle.y, 0)) < 0) inward++;
      all++;
    }
    expect(all).toBeGreaterThan(10000);
    expect(inward / all).toBeLessThan(0.01);
  });

  test('閉じた口では、上唇と下唇がぴったり重なる', () => {
    const rig = body.getAttribute('aRig');
    const position = body.getAttribute('position');
    const key = (i: number) => [position.getX(i), position.getY(i), position.getZ(i)].map((n) => n.toFixed(6)).join();
    const upper = new Set<string>();
    const lower: string[] = [];
    for (let i = 0; i < position.count; i++) {
      if (rig.getZ(i) !== PART.skin) continue;
      if (rig.getX(i) === 1) lower.push(key(i));
      else upper.add(key(i));
    }
    // 下あごの縁の点は、どれも上あご側に同じ位置の点がある
    expect(lower.filter((k) => upper.has(k)).length).toBeGreaterThan(60);
  });

  test('5種類のひれがそろう', () => {
    const rig = fins.getAttribute('aRig');
    const kinds = new Set(Array.from({ length: rig.count }, (_, i) => rig.getX(i)));
    expect([...kinds].sort()).toEqual(Object.values(FIN).sort());
  });
});
