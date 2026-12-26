import { expect, test } from 'vitest';
import { AYU } from '../ayu/skin';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { OIKAWA } from '../oikawa/skin';
import { ITOU } from './skin';

describeFish('イトウ', ITOU);

const { shape } = ITOU;
const fins = createFins(shape, ITOU.details.near);
const rig = fins.getAttribute('aRig');
const finPoints = (kind: number) => [...points(fins)].filter((_, i) => rig.getX(i) === kind);
const places = (kind: number) => finPoints(kind).map((p) => 0.5 - p.z);

test('口は目の後ろまで裂け、鋭い歯がある', () => {
  expect(shape.lip.end).toBeGreaterThan(shape.eye.s + shape.eye.radius);
  expect(shape.jaw.teeth?.count).toBeGreaterThan(6);
});

test('体は低く細長く、頭はアユやオイカワより長い', () => {
  const tallest = Math.max(...Array.from({ length: 60 }, (_, i) => shape.top((i / 60) * shape.end) - shape.bottom((i / 60) * shape.end)));
  expect(tallest).toBeGreaterThan(0.155);
  expect(tallest).toBeLessThan(0.185);
  expect(shape.gill.s).toBeGreaterThan(Math.max(AYU.shape.gill.s, OIKAWA.shape.gill.s));
});

test('あぶらびれが、背びれと尾びれの間に離れて立つ', () => {
  expect(Math.min(...places(FIN.adipose))).toBeGreaterThan(Math.max(...places(FIN.soft)) + 0.05);
  expect(Math.max(...places(FIN.adipose))).toBeLessThan(Math.min(...places(FIN.tail)));
});

test('腹びれは背びれの下、尻びれはあぶらびれの下から始まる', () => {
  const start = (kind: number) => Math.min(...places(kind));
  expect(start(FIN.pelvic)).toBeGreaterThan(start(FIN.soft));
  expect(start(FIN.pelvic)).toBeLessThan(Math.max(...places(FIN.soft)));
  expect(Math.max(...places(FIN.anal))).toBeGreaterThan(start(FIN.adipose));
});

test('尾びれは幅広く、真ん中が切れ込む', () => {
  const tail = finPoints(FIN.tail);
  const notch = Math.max(...tail.filter((p) => Math.abs(p.y) < 0.004).map((p) => 0.5 - p.z));
  expect(notch).toBeGreaterThan(0.92);
  expect(notch).toBeLessThan(0.95);
  expect(Math.max(...tail.map((p) => p.y))).toBeGreaterThan(0.09);
});

test('赤く染まるのは、大きく育った雄だけ', () => {
  const [male, female] = [0.1, 0.9];
  expect(ITOU.look(70, male).dress).toBe(1);
  expect(ITOU.look(40, male).dress).toBe(0);
  expect(ITOU.look(90, female).dress).toBe(0);
});
