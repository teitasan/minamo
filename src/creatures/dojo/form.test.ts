import { expect, test } from 'vitest';
import { ABURAHAYA } from '../aburahaya/skin';
import { describeFish, points } from '../checks';
import { createFins, surfaceOf } from '../fish/form';
import { FIN } from '../fish/mold';
import { KAMURUCHI } from '../kamuruchi/skin';
import { BARBEL, DORSAL_BASE, PELVIC_START } from './form';
import { DOJO } from './skin';

describeFish('ドジョウ', DOJO);

const { shape } = DOJO;
const places = Array.from({ length: 160 }, (_, i) => 0.005 * (i + 1));
const depth = ({ top, bottom }: typeof shape, s: number) => top(s) - bottom(s);
const deepest = (of: typeof shape) => Math.max(...places.map((s) => depth(of, s)));
const fins = createFins(shape, DOJO.details.near);
const rig = fins.getAttribute('aRig');
const finPoints = (kind: number) => [...points(fins)].filter((_, i) => Math.abs(rig.getX(i) - kind) < 0.01);
const barbels = shape.fins(surfaceOf(shape)).filter(({ kind }) => kind === BARBEL);

test('体は、アブラハヤやカムルチーより、ずっと細長い', () => {
  expect(deepest(shape)).toBeGreaterThan(0.09);
  for (const { shape: other } of [ABURAHAYA, KAMURUCHI]) expect(deepest(shape)).toBeLessThan(deepest(other) * 0.75);
});

test('頭の後ろから尾の付け根まで、太さがほとんど変わらない', () => {
  const trunk = places.filter((s) => s > shape.gill.s).map((s) => depth(shape, s));
  expect(Math.min(...trunk)).toBeGreaterThan(deepest(shape) * 0.75);
});

test('口ひげは左右5対の10本。シマドジョウは3対、ホトケドジョウは4対', () => {
  expect(barbels).toHaveLength(10);
  expect(barbels.filter(({ side }) => side > 0)).toHaveLength(5);
});

test('口ひげは口の周りの皮の下から生え、頭より前か下へ出る', () => {
  const surface = surfaceOf(shape);
  for (const { base, tip } of barbels) {
    const [root, end] = [base(0).add(base(0.5)).multiplyScalar(0.5), tip(0)];
    const s = 0.5 - root.z;
    expect(s).toBeLessThan(shape.lip.end + 0.005);
    expect(Math.abs(root.x)).toBeLessThan(surface.at(s, surface.angleAt(s, root.y)).x);
    expect(end.z > 0.5 || end.y < shape.bottom(0.5 - end.z)).toBe(true);
    // 頭の長さの4割まで。長いひげは、カラドジョウの目印
    expect(end.distanceTo(root)).toBeLessThan(shape.gill.s * 0.4);
  }
});

test('口は口先の下側にあり、小さな目よりずっと手前で終わる', () => {
  const { lip, eye } = shape;
  expect(lip.start).toBeLessThan((shape.top(0.01) + shape.bottom(0.01)) / 2);
  expect(lip.end).toBeLessThan(eye.s - eye.radius * 2);
  expect(eye.radius).toBeLessThan(ABURAHAYA.shape.eye.radius / 2);
});

test('背びれは体の真ん中から始まり、腹びれはそのわずかに後ろに付く', () => {
  expect(DORSAL_BASE[0]).toBeCloseTo(0.5, 1);
  expect(PELVIC_START).toBeGreaterThan(DORSAL_BASE[0]);
  expect(PELVIC_START).toBeLessThan(DORSAL_BASE[1]);
});

test('尾びれは、切れ込みのない丸い形', () => {
  const tail = finPoints(FIN.tail);
  const reach = (near: (y: number) => boolean) => 0.5 - Math.min(...tail.filter((p) => near(Math.abs(p.y))).map((p) => p.z));
  const [middle, between, edge] = [reach((y) => y < 0.012), reach((y) => y > 0.03 && y < 0.045), reach((y) => y > 0.056)];
  expect(middle).toBeGreaterThan(between);
  expect(between).toBeGreaterThan(edge);
});

test('色の濃さは個体ごとに違い、大きさでは変わらない', () => {
  const quirks = Array.from({ length: 50 }, (_, i) => i / 50);
  const darks = quirks.map((quirk) => DOJO.look(12, quirk).dress);
  expect(Math.min(...darks)).toBeLessThan(0.05);
  expect(Math.max(...darks)).toBeGreaterThan(0.6);
  expect(Math.max(...darks)).toBeLessThanOrEqual(1);
  expect(quirks.map((quirk) => DOJO.look(4, quirk).dress)).toEqual(darks);
});
