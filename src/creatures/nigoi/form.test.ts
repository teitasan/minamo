import { expect, test } from 'vitest';
import { ABURAHAYA } from '../aburahaya/skin';
import { describeFish, points } from '../checks';
import { createBody, createFins, surfaceOf } from '../fish/form';
import { lipLine } from '../fish/jaw';
import { FIN } from '../fish/mold';
import { GINBUNA } from '../ginbuna/skin';
import { OIKAWA } from '../oikawa/skin';
import { UGUI } from '../ugui/skin';
import { BARBEL, DORSAL_BASE, PELVIC_START } from './form';
import { NIGOI } from './skin';

describeFish('ニゴイ', NIGOI);

const { shape } = NIGOI;
const barbels = shape.fins(surfaceOf(shape)).filter(({ kind }) => kind === BARBEL.kind);

test('馬面。頭も、鼻先から目までも、ウグイやアブラハヤより長い', () => {
  const snout = ({ eye, gill }: typeof shape) => (eye.s - eye.radius) / gill.s;
  for (const { shape: other } of [UGUI, ABURAHAYA]) {
    expect(shape.gill.s).toBeGreaterThan(other.gill.s * 1.1);
    expect(snout(shape)).toBeGreaterThan(snout(other) * 1.2);
  }
});

test('口は、かぶさる鼻先の下に開き、目よりずっと手前で終わる', () => {
  const line = lipLine(shape);
  for (let s = 0.001; s < shape.lip.end; s += 0.001) {
    expect(line(s)).toBeGreaterThan(shape.bottom(s));
    // 口の線は、いつも頭の下半分を通る
    expect(line(s)).toBeLessThan((shape.top(s) + shape.bottom(s)) / 2);
  }
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius * 1.5);
});

test('口ひげは口角の1対だけで、目の直径より短い', () => {
  expect(barbels.map(({ side }) => side).sort()).toEqual([-1, 1]);
  const surface = surfaceOf(shape);
  for (const { base, tip } of barbels) {
    const [root, end] = [base(0).add(base(0.5)).multiplyScalar(0.5), tip(0)];
    const s = 0.5 - root.z;
    expect(Math.abs(s - shape.lip.end)).toBeLessThan(0.01);
    // 付け根は皮の下にあり、先はあごの下へ出る
    expect(Math.abs(root.x)).toBeLessThan(surface.at(s, surface.angleAt(s, root.y)).x);
    expect(end.y).toBeLessThan(shape.bottom(0.5 - end.z));
    expect(end.distanceTo(root)).toBeLessThan(shape.eye.radius * 2);
  }
});

test('背びれは付け根が短く、腹びれより前から始まり、前の角が一番高い', () => {
  const length = DORSAL_BASE[1] - DORSAL_BASE[0];
  const widths = [...points(createBody(shape, NIGOI.details.near))].map((p) => p.x);
  expect(length).toBeLessThan(Math.max(...widths) * 2);
  expect(DORSAL_BASE[0]).toBeLessThan(PELVIC_START);
  // 遠くの細かさでも、尖った角が残る
  for (const detail of [NIGOI.details.near, NIGOI.details.far]) {
    const fins = createFins(shape, detail);
    const rig = fins.getAttribute('aRig');
    const dorsal = [...points(fins)].filter((_, i) => rig.getX(i) === FIN.soft);
    const peak = dorsal.reduce((a, b) => (b.y > a.y ? b : a));
    expect(peak.y).toBeGreaterThan(shape.top(DORSAL_BASE[0]) * 2);
    expect(0.5 - peak.z).toBeLessThan(DORSAL_BASE[1]);
  }
});

test('側線のうろこは42枚ほど。ウグイより大きく、ギンブナより細かい', () => {
  const { size, shrink } = NIGOI.scales;
  const count = Math.log((size - shrink * shape.gill.s) / (size - shrink * shape.end)) / shrink;
  expect(count).toBeGreaterThan(40);
  expect(count).toBeLessThan(48);
  const across = ({ scales }: typeof NIGOI) => scales.size - scales.shrink * 0.4;
  expect(across(NIGOI)).toBeGreaterThan(across(UGUI) * 1.2);
  expect(across(NIGOI)).toBeLessThan(across(GINBUNA) * 0.8);
});

test('尻びれは、オイカワのように長く伸びず、尾の付け根に届かない', () => {
  const reach = ({ shape: of, details }: typeof NIGOI) => {
    const fins = createFins(of, details.near);
    const rig = fins.getAttribute('aRig');
    return Math.max(...[...points(fins)].filter((_, i) => rig.getX(i) === FIN.anal).map((p) => 0.5 - p.z));
  };
  expect(reach(NIGOI)).toBeLessThan(0.78);
  expect(reach(NIGOI)).toBeLessThan(reach(OIKAWA));
});

test('体側の黒い斑は若いうちだけで、どの個体も育つと消える', () => {
  for (const quirk of [0.05, 0.5, 0.95]) {
    expect(NIGOI.look(9, quirk).dress).toBe(1);
    expect(NIGOI.look(19, quirk).dress).toBeCloseTo(0.5, 5);
    expect(NIGOI.look(35, quirk).dress).toBe(0);
  }
});
