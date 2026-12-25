import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { FORE, HIND, PART, skinAt } from './form';
import { OTAMAJAKUSHI } from './skin';

describeShell('オタマジャクシ', OTAMAJAKUSHI);

const body = castShell(OTAMAJAKUSHI, 'near');
const rig = body.getAttribute('aRig');
const of = (part: number) => [...points(body)].filter((_, i) => rig.getX(i) === part);
const span = (list: readonly number[]) => Math.max(...list) - Math.min(...list);

test('体長は 1 で、口の先が +Z、尾の先が -Z', () => {
  const z = [...points(body)].map((p) => p.z);
  expect(Math.max(...z)).toBeCloseTo(0.5, 1);
  expect(Math.max(...z)).toBeLessThan(0.51);
  expect(Math.min(...z)).toBeCloseTo(-0.5, 3);
});

test('胴は丸くふくらみ、尾は胴と同じくらい高いひれをもつ', () => {
  const trunk = of(PART.skin).filter((p) => p.z > 0.1);
  expect(span(trunk.map((p) => p.x))).toBeGreaterThan(0.2);
  expect(span(of(PART.fin).map((p) => p.y))).toBeGreaterThan(span(trunk.map((p) => p.y)) * 0.85);
  for (const p of of(PART.fin)) expect(p.x).toBe(0);
});

test('脚は、縮んでいる間は胴の中に隠れる', () => {
  for (const root of [HIND[0], FORE[0]]) {
    const s = 0.5 - root.z;
    const skin = Array.from({ length: 65 }, (_, i) => skinAt(s, (i / 64) * Math.PI));
    const out = skin.reduce((a, b) => (Math.abs(b.y - root.y) < Math.abs(a.y - root.y) ? b : a));
    expect(out.x).toBeGreaterThan(root.x);
  }
});

test('カエルになって離れる 3.6cm までに、脚が生えそろう', () => {
  expect(OTAMAJAKUSHI.look(1.5, 0).dress).toBe(0);
  for (const quirk of [0, 0.5, 1]) expect(OTAMAJAKUSHI.look(3.5, quirk).dress).toBe(1);
  expect(OTAMAJAKUSHI.look(2.6, 0.5).dress).toBeGreaterThan(0.2);
});
