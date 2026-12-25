import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { OIKAWA } from '../oikawa/skin';
import { MEDAKA } from './skin';

describeFish('メダカ', MEDAKA);

const { shape } = MEDAKA;
/** ある種類のひれの点を、鼻先からの距離 s と高さ y で返す */
const finPoints = (kind: number) => {
  const fins = createFins(shape, MEDAKA.details.near);
  const rig = fins.getAttribute('aRig');
  return [...points(fins)].flatMap((p, i) => (rig.getX(i) === kind ? [{ s: 0.5 - p.z, y: p.y, u: rig.getY(i), v: rig.getZ(i) }] : []));
};

test('背びれは、体の後ろ寄りの、尻びれの後ろ半分の上にある', () => {
  const root = (kind: number) => finPoints(kind).filter((p) => p.v === 0).map((p) => p.s);
  const [dorsal, anal] = [root(FIN.soft), root(FIN.anal)];
  expect(Math.min(...dorsal)).toBeGreaterThan(0.6);
  expect(Math.min(...dorsal)).toBeGreaterThan((Math.min(...anal) + Math.max(...anal)) / 2);
  // 尻びれの付け根は、背びれの3倍ほど長い
  expect(Math.max(...anal) - Math.min(...anal)).toBeGreaterThan(3 * (Math.max(...dorsal) - Math.min(...dorsal)));
});

test('雄の尻びれは、後ろの条まで長い平行四辺形で、雌では後ろほど縮む', () => {
  const anal = finPoints(FIN.anal);
  const long = (u: number) => {
    const [root, tip] = [0, 1].map((v) => anal.find((p) => p.u === u && p.v === v)!);
    return Math.hypot(tip!.s - root!.s, tip!.y - root!.y);
  };
  expect(long(1)).toBeGreaterThan(long(0) * 0.9);
  const [front, rear] = MEDAKA.build.anal;
  expect(rear).toBeLessThan(front * 0.7);
});

test('尾びれは二股に分かれず、後ろの縁がほぼまっすぐ', () => {
  const edge = finPoints(FIN.tail).filter((p) => p.v === 1 && Math.abs(p.y) < 0.06).map((p) => p.s);
  expect(Math.max(...edge) - Math.min(...edge)).toBeLessThan(0.025);
});

test('目が大きく、口は上向きで、下あごの先が上あごより前へ出る', () => {
  const { eye, lip, top, bottom } = shape;
  expect(eye.radius).toBeGreaterThan(OIKAWA.shape.eye.radius * 1.25);
  // 鼻先のすぐ後ろでは、口の線より上にほとんど厚みがなく、下あごだけがある
  expect(top(0.002) - lip.start).toBeLessThan((lip.start - bottom(0.002)) * 0.5);
  // 口は、頭の高さの真ん中より上で開く
  expect(lip.start).toBeGreaterThan((top(0.02) + bottom(0.02)) / 2);
});

test('装うのは、育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(MEDAKA.look(3.5, male).dress).toBe(1);
  expect(MEDAKA.look(1.5, male).dress).toBe(0);
  expect(MEDAKA.look(3.5, female).dress).toBe(0);
});
