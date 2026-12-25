import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { KAWAMUTSU } from '../kawamutsu/skin';
import { OIKAWA } from '../oikawa/skin';
import { MOTSUGO } from './skin';

describeFish('モツゴ', MOTSUGO);

const { shape } = MOTSUGO;
const fins = createFins(shape, MOTSUGO.details.near);
const finPoints = (kind: number) => {
  const rig = fins.getAttribute('aRig');
  return [...points(fins)].filter((_, i) => rig.getX(i) === kind);
};

test('口はごく小さく、目のずっと手前で終わる', () => {
  expect(shape.lip.end).toBeLessThan(OIKAWA.shape.lip.end * 0.6);
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius * 2);
});

test('口は上を向く。前の端が口角より高く、オイカワの倍より急に下りる', () => {
  const line = lipLine(shape);
  const front = 0.009;
  const steep = (line(front) - line(shape.lip.end)) / (shape.lip.end - front);
  expect(line(front)).toBeGreaterThan(0);
  expect(steep).toBeGreaterThan(OIKAWA.shape.lip.fall * 2);
});

test('下あごの先が前へ出て、その後ろで上あごが段になって立ち上がる', () => {
  const rise = (from: number, to: number) => (shape.top(to) - shape.top(from)) / (to - from);
  expect(rise(0.0095, 0.0125)).toBeGreaterThan(3 * rise(0.0065, 0.0095));
});

test('尾の付け根は、オイカワやカワムツより太い', () => {
  const root = ({ top, bottom }: typeof shape) => top(0.79) - bottom(0.79);
  expect(root(shape)).toBeGreaterThan(root(KAWAMUTSU.shape) * 1.05);
  expect(root(shape)).toBeGreaterThan(root(OIKAWA.shape) * 1.15);
});

test('側線は、オイカワのように腹へ下がらず、ほぼまっすぐ通る', () => {
  const heights = Array.from({ length: 30 }, (_, i) => shape.lateral(0.21 + i * 0.02));
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.01);
});

test('背びれは高い扇で、尻びれは小さく、尾の付け根に届かない', () => {
  const [dorsal, anal] = [finPoints(FIN.soft), finPoints(FIN.anal)];
  expect(Math.max(...dorsal.map((p) => p.y)) - shape.top(0.41)).toBeGreaterThan(0.09);
  expect(0.5 - Math.min(...anal.map((p) => p.z))).toBeLessThan(0.75);
});

test('黒ずむのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(MOTSUGO.look(9, male).dress).toBe(1);
  expect(MOTSUGO.look(6, male).dress).toBe(0);
  expect(MOTSUGO.look(9, female).dress).toBe(0);
});
