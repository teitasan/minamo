import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { OIKAWA } from '../oikawa/skin';
import { KAWAMUTSU } from './skin';

describeFish('カワムツ', KAWAMUTSU);

test('オイカワより体が丸く、頭も尾の付け根も太い', () => {
  const [mutsu, oikawa] = [KAWAMUTSU.shape, OIKAWA.shape];
  const plump = ({ width, top, bottom }: typeof mutsu, s: number) => (2 * width(s)) / (top(s) - bottom(s));
  expect(plump(mutsu, 0.33)).toBeGreaterThan(plump(oikawa, 0.33) * 1.1);
  expect(mutsu.width(0.09)).toBeGreaterThan(oikawa.width(0.09) * 1.15);
  expect(mutsu.top(0.79) - mutsu.bottom(0.79)).toBeGreaterThan(oikawa.top(0.79) - oikawa.bottom(0.79));
});

test('口はオイカワより大きく、目の前の縁の下まで裂ける', () => {
  const { lip, eye } = KAWAMUTSU.shape;
  expect(lip.end).toBeGreaterThan(OIKAWA.shape.lip.end);
  expect(lip.end).toBeGreaterThan(eye.s - eye.radius);
  expect(lip.end).toBeLessThan(eye.s);
});

test('雄の尻びれは長く伸びるが、尾の付け根には届かない', () => {
  const fins = createFins(KAWAMUTSU.shape, KAWAMUTSU.details.near);
  const rig = fins.getAttribute('aRig');
  const anal = [...points(fins)].filter((_, i) => rig.getX(i) === FIN.anal);
  const reach = 0.5 - Math.min(...anal.map((p) => p.z));
  expect(reach).toBeGreaterThan(0.8);
  expect(reach).toBeLessThan(KAWAMUTSU.shape.end);
});

test('色づくのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(KAWAMUTSU.look(13, male).dress).toBe(1);
  expect(KAWAMUTSU.look(9, male).dress).toBe(0);
  expect(KAWAMUTSU.look(13, female).dress).toBe(0);
});
