import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { KUSAFUGU } from './skin';

describeFish('クサフグ', KUSAFUGU);

const { shape, details } = KUSAFUGU;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
/** ある種類のひれの付け根が、鼻先からどこからどこまで続くか */
const rootOf = (kind: number) => {
  const at = [...points(fins)].flatMap((p, i) => (rig.getX(i) === kind && rig.getZ(i) === 0 ? [0.5 - p.z] : []));
  return [Math.min(...at), Math.max(...at)] as const;
};

test('腹びれがなく、棘の背びれもない', () => {
  const kinds = new Set(Array.from({ length: rig.count }, (_, i) => rig.getX(i)));
  expect([...kinds].sort()).toEqual([FIN.soft, FIN.tail, FIN.pectoral, FIN.anal].sort());
});

test('小さな背びれとしりびれが、体の後ろで向かい合う', () => {
  const [dorsal, anal] = [rootOf(FIN.soft), rootOf(FIN.anal)];
  for (const [from, to] of [dorsal, anal]) {
    expect(from).toBeGreaterThan(0.5);
    expect(to - from).toBeLessThan(0.1);
  }
  expect(Math.abs(dorsal[0] - anal[0])).toBeLessThan(0.03);
});

test('胴は丸太のように太く、尾の付け根は細い', () => {
  const deep = (s: number) => shape.top(s) - shape.bottom(s);
  expect(deep(0.3)).toBeGreaterThan(0.22);
  expect((shape.width(0.25) * 2) / deep(0.25)).toBeGreaterThan(0.85);
  expect(deep(0.75)).toBeLessThan(deep(0.3) * 0.36);
});
