import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { SHAPE as YOSHINOBORI } from '../yoshinobori/form';
import { SUCKER } from './form';
import { MAHAZE } from './skin';

describeFish('マハゼ', MAHAZE);

const { shape, details } = MAHAZE;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
/** ある種類のひれの付け根が、鼻先からどこからどこまで続くか */
const rootOf = (kind: number) => {
  const at = [...points(fins)].flatMap((p, i) => (rig.getX(i) === kind && rig.getZ(i) === 0 ? [0.5 - p.z] : []));
  return [Math.min(...at), Math.max(...at)] as const;
};

test('背びれは2枚に分かれ、第2背びれのほうがずっと長い', () => {
  const [first, second] = [rootOf(FIN.spiny), rootOf(FIN.soft)];
  expect(second[0]).toBeGreaterThan(first[1] + 0.015);
  expect(second[1] - second[0]).toBeGreaterThan((first[1] - first[0]) * 1.8);
});

test('ヨシノボリより胴が低く長く、吸盤は腹の幅に収まるほど小さい', () => {
  const deep = (s: number, { top, bottom } = shape) => top(s) - bottom(s);
  for (const s of [0.2, 0.35, 0.5, 0.7]) expect(deep(s)).toBeLessThan(deep(s, YOSHINOBORI) * 0.88);
  expect(SUCKER.wide).toBeLessThan(shape.width(SUCKER.s));
  expect(Math.min(...SUCKER.drop)).toBeLessThan(shape.bottom(SUCKER.s));
});
