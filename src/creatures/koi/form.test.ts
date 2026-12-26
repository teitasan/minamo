import { expect, test } from 'vitest';
import { BLUEGILL } from '../bluegill/skin';
import { describeFish, points } from '../checks';
import { createFins, surfaceOf } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { GINBUNA } from '../ginbuna/skin';
import { HERABUNA } from '../herabuna/skin';
import { UGUI } from '../ugui/skin';
import { BARBEL, DORSAL, WHISKERS } from './form';
import { KOI } from './skin';

describeFish('コイ', KOI);

const { shape } = KOI;
type Shape = typeof shape;
const steps = Array.from({ length: 81 }, (_, i) => i / 80);
const tallest = ({ top, bottom, end }: Shape) => Math.max(...steps.map((t) => top(t * end) - bottom(t * end)));
const thickest = ({ width, end }: Shape) => 2 * Math.max(...steps.map((t) => width(t * end)));
/** ひれの付け根や先が、鼻先からどこまでの間にあるか */
const span = (of: Shape, kind: number, name: 'position' | 'aBase' = 'aBase') => {
  const fins = createFins(of, KOI.details.near);
  const rig = fins.getAttribute('aRig');
  const places = [...points(fins, name)].filter((_, i) => rig.getX(i) === kind).map((p) => 0.5 - p.z);
  return [Math.min(...places), Math.max(...places)] as const;
};
const surface = surfaceOf(shape);
const barbels = shape.fins(surface).filter(({ kind }) => kind === BARBEL);

test('体は、ウグイより高く、フナの仲間より低い', () => {
  expect(tallest(shape)).toBeGreaterThan(tallest(UGUI.shape) * 1.25);
  expect(tallest(shape)).toBeLessThan(tallest(GINBUNA.shape) * 0.92);
  expect(tallest(shape)).toBeLessThan(tallest(HERABUNA.shape) * 0.8);
});

test('輪切りは、フナの仲間やブルーギルより丸い', () => {
  const roundness = (of: Shape) => thickest(of) / tallest(of);
  expect(roundness(shape)).toBeGreaterThan(0.55);
  for (const other of [GINBUNA, HERABUNA, BLUEGILL]) expect(roundness(shape)).toBeGreaterThan(roundness(other.shape) * 1.15);
});

test('口ひげは左右2対の4本で、口角の1対が上唇の1対より長い。フナにはひげがない', () => {
  expect(barbels).toHaveLength(4);
  expect(barbels.filter(({ side }) => side > 0)).toHaveLength(2);
  const [upper, corner] = WHISKERS;
  expect(upper!.root[0]).toBeLessThan(shape.lip.end);
  expect(Math.abs(corner!.root[0] - shape.lip.end)).toBeLessThan(0.008);
  expect(corner!.long).toBeGreaterThan(upper!.long * 1.4);
  for (const { shape: other } of [GINBUNA, HERABUNA]) expect(other.fins(surfaceOf(other)).some(({ kind }) => kind % 1 !== 0)).toBe(false);
});

test('口ひげは、上あごの皮の下から生え、下あごの輪郭より下へ垂れる', () => {
  const line = lipLine(shape);
  for (const { base, tip, side } of barbels) {
    const turns = [0, 0.25, 0.5, 0.75];
    const middle = (of: (u: number) => ReturnType<typeof base>) => turns.map(of).reduce((sum, p) => sum.add(p)).multiplyScalar(1 / turns.length);
    const [root, end] = [middle(base), middle(tip)];
    const s = 0.5 - root.z;
    expect(root.y).toBeGreaterThan(line(s));
    expect(Math.abs(root.x)).toBeLessThan(surface.at(s, surface.angleAt(s, root.y)).x);
    expect(Math.sign(end.x)).toBe(side);
    expect(end.y).toBeLessThan(shape.bottom(0.5 - end.z) + 0.004);
    // 目の前から垂れ、頭の長さの4分の1を超えない
    expect(end.distanceTo(root)).toBeLessThan(shape.gill.s * 0.25);
  }
});

test('背びれの付け根は、体長の約3分の1とフナの仲間より長く、前だけが高い', () => {
  expect(span(shape, FIN.soft)[0]).toBeCloseTo(DORSAL.from, 2);
  expect(DORSAL.to - DORSAL.from).toBeGreaterThan(0.31);
  for (const { shape: other } of [GINBUNA, HERABUNA]) {
    const [from, to] = span(other, FIN.soft);
    expect(DORSAL.to - DORSAL.from).toBeGreaterThan((to - from) * 1.1);
  }
  const dorsal = shape.fins(surface).find(({ kind }) => kind === FIN.soft)!;
  const height = (u: number) => dorsal.tip(u).y - dorsal.base(u).y;
  expect(height(0.1)).toBeGreaterThan(height(0.5) * 2);
  expect(height(0.5)).toBeGreaterThan(0.03);
});

test('尻びれは短く、背びれの後ろの端の下から始まる。腹びれは背びれの始まりのわずかに後ろ', () => {
  const [dorsal, anal, pelvic] = [span(shape, FIN.soft), span(shape, FIN.anal), span(shape, FIN.pelvic)];
  expect(anal[1] - anal[0]).toBeLessThan((dorsal[1] - dorsal[0]) / 4);
  expect(anal[0]).toBeLessThan(dorsal[1]);
  expect(anal[0]).toBeGreaterThan(dorsal[0] + 0.2);
  expect(pelvic[0]).toBeGreaterThan(dorsal[0]);
  expect(pelvic[0]).toBeLessThan(dorsal[0] + 0.03);
});

test('口は輪郭の内側を通って斜めに下がり、頭の上寄りにある小さな目より手前で終わる', () => {
  const { lip, eye, top, bottom } = shape;
  const line = lipLine(shape);
  for (let s = 0.001; s < lip.end; s += 0.001) {
    expect(line(s)).toBeGreaterThan(bottom(s));
    expect(line(s)).toBeLessThan(top(s));
  }
  expect(lip.end).toBeLessThan(eye.s - eye.radius);
  expect(eye.y).toBeGreaterThan(lerp(bottom(eye.s), top(eye.s), 0.65));
  expect(eye.radius).toBeLessThan(GINBUNA.shape.eye.radius * 0.8);
});
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

test('うろこは大きく、えらの後ろから尾の付け根までに30〜38枚が並ぶ', () => {
  const { size, shrink } = KOI.scales;
  let count = 0;
  for (let s = shape.gill.s; s < shape.end - 0.02; s += size - shrink * s) count++;
  expect(count).toBeGreaterThanOrEqual(30);
  expect(count).toBeLessThanOrEqual(38);
});

test('黒ずんだ真鯉になるのは、大きく育った個体の一部だけ', () => {
  const [dark, brassy] = [0.1, 0.9];
  expect(KOI.look(75, dark).dress).toBe(1);
  expect(KOI.look(30, dark).dress).toBe(0);
  expect(KOI.look(75, brassy).dress).toBe(0);
});
