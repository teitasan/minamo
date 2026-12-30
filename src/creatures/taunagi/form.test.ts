import { expect, test } from 'vitest';
import { describeFish } from '../checks';
import { surfaceOf } from '../fish/form';
import { UNAGI } from '../unagi/skin';
import { PLUG, UNDER, UPPER } from './form';
import { TAUNAGI } from './skin';

describeFish('タウナギ', TAUNAGI);

const { shape } = TAUNAGI;
const plans = shape.fins(surfaceOf(shape));
const depth = ({ top, bottom }: typeof shape, s: number) => top(s) - bottom(s);

test('胸びれも腹びれもなく、背と尻は、尾の先で合わさる低い皮のひだだけ', () => {
  expect(plans.map(({ kind }) => kind)).toEqual([UPPER, UNDER, PLUG]);
  const [upper, under] = plans;
  for (const end of ['base', 'tip'] as const) expect(upper![end](1).distanceTo(under![end](1))).toBeLessThan(1e-6);
  for (const plan of [upper!, under!]) {
    for (let u = 0; u <= 1; u += 0.05) expect(plan.tip(u).distanceTo(plan.base(u).setZ(plan.tip(u).z))).toBeLessThan(0.006);
  }
});

test('頭がふくらんで後ろでくびれ、尾は、ウナギより細くとがる', () => {
  expect(depth(shape, 0.06)).toBeGreaterThan(depth(shape, 0.11) * 1.1);
  expect(shape.width(0.062)).toBeGreaterThan(shape.width(0.12) * 1.1);
  expect(depth(shape, 0.9)).toBeLessThan(depth(UNAGI.shape, 0.9) * 0.75);
});

test('えら穴は1本につながって、のどの真ん中を横切る', () => {
  const { s, apex } = shape.gill;
  expect(s - apex).toBeLessThan(0.005);
});

test('のどの奥の栓は、体の外へはみ出さない', () => {
  const [plan, surface] = [plans.find(({ kind }) => kind === PLUG)!, surfaceOf(shape)];
  for (const end of [plan.base, plan.tip]) {
    for (const u of [0, 0.5, 1]) {
      const p = end(u);
      const s = 0.5 - p.z;
      expect(p.y).toBeGreaterThan(shape.bottom(s));
      expect(p.y).toBeLessThan(shape.top(s));
      expect(Math.abs(p.x)).toBeLessThan(surface.at(s, surface.angleAt(s, p.y)).x - 0.001);
    }
  }
});
