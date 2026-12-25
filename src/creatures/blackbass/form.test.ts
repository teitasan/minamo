import { Vector3, type BufferGeometry } from 'three';
import { describe, expect, test } from 'vitest';
import { FIN, PART } from '../fish/mold';
import { createBodyGeometry, createFinGeometry, GILL, JAW, throatShare } from './form';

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

  test('吸い込むときに下がるのは、のどの底だけ。えらの後ろの胸は膨らまない', () => {
    const at = Array.from({ length: 400 }, (_, i) => i / 1000);
    const deepest = at.reduce((best, s) => (throatShare(s, -0.13) > throatShare(best, -0.13) ? s : best));
    expect(throatShare(deepest, -0.13)).toBeCloseTo(1, 2);
    expect(deepest).toBeLessThan(JAW.s);
    for (const s of at.filter((s) => s >= GILL.s - 0.075)) expect(throatShare(s, -0.13)).toBe(0);
    // 口の線より上の頬も動かない
    for (const s of at) expect(throatShare(s, 0)).toBe(0);
  });

  test('えらの縁は、側面では後ろへ張り出し、のどの真ん中では V 字に切れ込む', () => {
    const [rig, tint, position] = [body.getAttribute('aRig'), body.getAttribute('aTint'), body.getAttribute('position')];
    // 肌の tint の1つ目は、えらの縁から前への隔たり
    const edge = (near: (x: number, y: number) => boolean) => {
      const inside: number[] = [];
      for (let i = 0; i < rig.count; i++) {
        if (rig.getZ(i) === PART.skin && tint.getX(i) > 0 && near(position.getX(i), position.getY(i))) inside.push(0.5 - position.getZ(i));
      }
      return Math.max(...inside);
    };
    expect(edge((x, y) => Math.abs(x) < 1e-6 && y < 0)).toBeCloseTo(GILL.apex, 1);
    expect(edge((x, y) => x > 0.05 && Math.abs(y - GILL.y) < 0.01)).toBeCloseTo(GILL.s, 1);
    expect(edge((x, y) => Math.abs(x) < 0.02 && y < -0.05)).toBeLessThan(edge((x, y) => x > 0.05 && y < 0) - 0.08);
  });

  test('口の奥は、上あごと下あごがつながって閉じている', () => {
    const [rig, position, index] = [body.getAttribute('aRig'), body.getAttribute('position'), body.index!];
    let back = Infinity;
    for (let i = 0; i < rig.count; i++) if (rig.getZ(i) === PART.mouth) back = Math.min(back, position.getZ(i));
    const heights = new Set<string>();
    for (const i of new Set(index.array)) {
      if (rig.getZ(i) === PART.mouth && position.getZ(i) < back + 0.0015) heights.add(position.getY(i).toFixed(4));
    }
    expect(heights.size).toBe(1);
  });

  test('5種類のひれがそろう', () => {
    const rig = fins.getAttribute('aRig');
    const kinds = new Set(Array.from({ length: rig.count }, (_, i) => rig.getX(i)));
    expect([...kinds].sort()).toEqual([FIN.spiny, FIN.soft, FIN.tail, FIN.pectoral, FIN.pelvic]);
  });
});
