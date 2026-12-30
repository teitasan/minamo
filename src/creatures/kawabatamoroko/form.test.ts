import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { MOTSUGO } from '../motsugo/skin';
import { TAMOROKO } from '../tamoroko/skin';
import { KEEL } from './form';
import { KAWABATAMOROKO } from './skin';

describeFish('カワバタモロコ', KAWABATAMOROKO);

const { shape, details, look, build } = KAWABATAMOROKO;
const fins = createFins(shape, details.near);
const rig = fins.getAttribute('aRig');
const front = (kind: number) => Math.min(...[...points(fins)].filter((_, i) => rig.getX(i) === kind).map((p) => 0.5 - p.z));

test('体はタモロコより高く、腹は背より大きく張り出す', () => {
  const along = Array.from({ length: 81 }, (_, i) => (i / 80) * shape.end);
  const tall = ({ top, bottom }: typeof shape) => Math.max(...along.map((s) => top(s) - bottom(s)));
  expect(tall(shape)).toBeGreaterThan(tall(TAMOROKO.shape) * 1.12);
  expect(-Math.min(...along.map(shape.bottom))).toBeGreaterThan(Math.max(...along.map(shape.top)));
});

test('目は、モツゴやタモロコより大きい', () => {
  for (const other of [MOTSUGO, TAMOROKO]) expect(shape.eye.radius).toBeGreaterThan(other.shape.eye.radius * 1.15);
});

test('背びれは腹びれより後ろから、尻びれは背びれの後ろから始まる', () => {
  expect(front(FIN.soft)).toBeGreaterThan(front(FIN.pelvic) + 0.04);
  expect(front(FIN.anal)).toBeGreaterThan(front(FIN.soft) + 0.08);
});

test('腹の縁の張りは、腹びれから尻びれの手前まで続く', () => {
  expect(KEEL[0]).toBeGreaterThan(front(FIN.pelvic));
  expect(KEEL[1]).toBeLessThan(front(FIN.anal) + 0.01);
});

test('金色に染まるのは、4cm 以上の雄だけ。雄は体が低い', () => {
  const [male, female] = [0.1, 0.9];
  expect(look(4, male).dress).toBe(1);
  expect(look(3, male).dress).toBe(0);
  expect(look(6, female).dress).toBe(0);
  expect(build.deepen).toBeLessThan(0);
});
