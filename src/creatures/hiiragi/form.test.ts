import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createBody, createFins } from '../fish/form';
import { FIN, PART } from '../fish/mold';
import { KONOSHIRO } from '../konoshiro/skin';
import { HIIRAGI } from './skin';

describeFish('ヒイラギ', HIIRAGI);

const { shape, details } = HIIRAGI;
const along = Array.from({ length: 81 }, (_, i) => (i / 80) * shape.end);
const tall = Math.max(...along.map((s) => shape.top(s) - shape.bottom(s)));

test('体は薄く、体高は体長の 0.34〜0.38。尾の付け根は急に細い', () => {
  expect(tall).toBeGreaterThan(0.34);
  expect(tall).toBeLessThan(0.38);
  expect(2 * Math.max(...along.map(shape.width))).toBeLessThan(tall * 0.33);
  expect(shape.top(0.78) - shape.bottom(0.78)).toBeLessThan(tall * 0.18);
});

test('目は大きく、コノシロの1.5倍を超える', () => {
  expect(shape.eye.radius).toBeGreaterThan(KONOSHIRO.shape.eye.radius * 1.5);
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
});

test('口を開くと、上唇も下唇も前と下へ伸びて、筒になる', () => {
  const { jaw } = shape;
  const body = createBody(shape, details.near);
  const [rig, base] = [body.getAttribute('aRig'), body.getAttribute('aBase')];
  const lips = [...points(body)].flatMap((p, i) => {
    if (rig.getZ(i) !== PART.skin || 0.5 - p.z > shape.lip.end * 0.3) return [];
    const [z, y] = [p.z - (0.5 - jaw.joint[0]), p.y - jaw.joint[1]];
    const angle = jaw.open * rig.getX(i);
    const moved = [z * Math.cos(angle) + y * Math.sin(angle) - z + jaw.reach[0] * base.getX(i), y * Math.cos(angle) - z * Math.sin(angle) - y - jaw.reach[1] * base.getX(i)] as const;
    return [{ lower: rig.getX(i) === 1, ahead: moved[0], up: moved[1] }];
  });
  for (const lower of [true, false]) {
    const most = lips.filter((lip) => lip.lower === lower).reduce((a, b) => (b.ahead > a.ahead ? b : a));
    expect(most.ahead).toBeGreaterThan(0.03);
    expect(most.up).toBeLessThan(-0.015);
  }
});

test('背びれは前の棘だけが高く、後ろは低い帯になって尾の付け根まで続く', () => {
  const fins = createFins(shape, details.near);
  const rig = fins.getAttribute('aRig');
  const rises = (kind: number) => [...points(fins)].filter((_, i) => rig.getX(i) === kind).map((p) => ({ s: 0.5 - p.z, up: p.y - shape.top(0.5 - p.z) }));
  const [spiny, soft] = [rises(FIN.spiny), rises(FIN.soft)];
  expect(Math.max(...spiny.map(({ up }) => up))).toBeGreaterThan(0.09);
  expect(Math.max(...soft.map(({ up }) => up))).toBeLessThan(0.075);
  expect(Math.max(...soft.map(({ s }) => s))).toBeGreaterThan(0.7);
});
