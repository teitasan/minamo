import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins, surfaceOf } from '../fish/form';
import { FIN } from '../fish/mold';
import { NAMAZU } from '../namazu/skin';
import { ADIPOSE_BASE, ANAL_BASE, BARBEL, CHIN_BARBEL, DORSAL_BASE, TAIL_FRONT } from './form';
import { AKAZA } from './skin';

describeFish('アカザ', AKAZA);

const { shape, details } = AKAZA;
const surface = surfaceOf(shape);
const plans = shape.fins(surface);
const depth = (s: number) => shape.top(s) - shape.bottom(s);

test('口ひげは4対で、付け根は皮の下にあり、口を開いても離れない', () => {
  const whiskers = plans.filter(({ kind }) => kind === BARBEL || kind === CHIN_BARBEL);
  expect(whiskers).toHaveLength(8);
  for (const { kind, base } of whiskers) {
    const root = base(0).add(base(0.5)).multiplyScalar(0.5);
    const s = 0.5 - root.z;
    expect(Math.abs(root.x)).toBeLessThan(surface.at(s, surface.angleAt(s, root.y)).x);
    if (kind === BARBEL) expect(root.y).toBeGreaterThan(shape.lip.line!(s));
    // 下あごと一緒に回る皮は、関節の1.5倍の所で終わる
    else expect(s).toBeGreaterThan(shape.jaw.joint[0] * 1.45);
  }
});

test('低い脂びれが、丸い尾びれのすぐ前まで長く続く', () => {
  expect(ADIPOSE_BASE[1] - ADIPOSE_BASE[0]).toBeGreaterThan(0.25);
  expect(TAIL_FRONT - ADIPOSE_BASE[1]).toBeLessThan(0.03);
  const tail = plans.find(({ kind }) => kind === FIN.tail)!;
  // 真ん中が一番後ろへ出て、角がない
  expect(tail.tip(0.5).z).toBeLessThan(tail.tip(0.2).z);
  expect(tail.tip(0.2).z).toBeLessThan(tail.tip(0).z);
});

test('背びれは体の前寄りにあり、尻びれはナマズより短い', () => {
  expect(DORSAL_BASE[1]).toBeLessThan(0.32);
  expect(ANAL_BASE[1] - ANAL_BASE[0]).toBeLessThan(0.2);
});

test('頭は平たく、目はごく小さい。尾の付け根は胴と同じくらい高い', () => {
  expect(2 * shape.width(0.05)).toBeGreaterThan(1.25 * depth(0.05));
  expect(shape.eye.radius).toBeLessThan(NAMAZU.shape.eye.radius);
  expect(depth(0.76)).toBeGreaterThan(0.8 * depth(0.3));
});

test('水底に伏せても、ひれとひげが腹より大きく下へ出ない', () => {
  const lowest = Math.min(...[...points(createFins(shape, details.near))].map(({ y }) => y));
  expect(lowest).toBeGreaterThan(-0.095);
});
