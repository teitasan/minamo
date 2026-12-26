import { expect, test } from 'vitest';
import { describeFish, points } from '../checks';
import { createFins } from '../fish/form';
import { FIN } from '../fish/mold';
import { KAWAMUTSU } from '../kawamutsu/skin';
import { MOTSUGO } from '../motsugo/skin';
import { OIKAWA } from '../oikawa/skin';
import { ANAL_BASE, DORSAL_BASE, PELVIC_START } from './form';
import { ABURAHAYA } from './skin';

describeFish('アブラハヤ', ABURAHAYA);

const { shape } = ABURAHAYA;
const others = [KAWAMUTSU, OIKAWA, MOTSUGO].map((plan) => plan.shape);
const places = Array.from({ length: 160 }, (_, i) => 0.005 * (i + 1));
const depth = ({ top, bottom }: typeof shape, s: number) => top(s) - bottom(s);
const fins = createFins(shape, ABURAHAYA.details.near);
const rig = fins.getAttribute('aRig');
const finPoints = (kind: number) => [...points(fins)].filter((_, i) => rig.getX(i) === kind);

test('体は、オイカワ、カワムツ、モツゴより細長い', () => {
  const deepest = (of: typeof shape) => Math.max(...places.map((s) => depth(of, s)));
  expect(deepest(shape)).toBeGreaterThan(0.15);
  for (const other of others) expect(deepest(shape)).toBeLessThan(deepest(other) * 0.92);
});

test('尾の付け根は細く長い。高さは頭の長さの 48% 以下で、これより高ければタカハヤ', () => {
  const root = Math.min(...places.filter((s) => s > 0.6).map((s) => depth(shape, s)));
  expect(root).toBeLessThan(shape.gill.s * 0.48);
  // 尻びれの終わりから、体の端までの長さ
  expect(shape.end - ANAL_BASE[1]).toBeGreaterThan(root * 2.4);
});

test('背びれは腹びれより後ろから始まり、背びれが終わる真下から尻びれが始まる', () => {
  expect(DORSAL_BASE[0]).toBeGreaterThan(PELVIC_START + 0.03);
  expect(Math.abs(ANAL_BASE[0] - DORSAL_BASE[1])).toBeLessThan(0.01);
});

test('尻びれは短く、尾の付け根に届かない', () => {
  const reach = 0.5 - Math.min(...finPoints(FIN.anal).map((p) => p.z));
  expect(reach).toBeGreaterThan(ANAL_BASE[1]);
  expect(reach).toBeLessThan(0.7);
});

test('尾びれは、はっきり二股に切れ込む', () => {
  const tail = finPoints(FIN.tail);
  const reach = (near: (y: number) => boolean) => 0.5 - Math.min(...tail.filter((p) => near(p.y)).map((p) => p.z));
  expect(reach((y) => Math.abs(y) > 0.08) - reach((y) => Math.abs(y - 0.003) < 0.008)).toBeGreaterThan(0.06);
});

test('口は小さく、目の前の縁の手前で終わる', () => {
  expect(shape.lip.end).toBeLessThan(shape.eye.s - shape.eye.radius);
  expect(shape.lip.end).toBeLessThan(KAWAMUTSU.shape.lip.end);
});

test('うろこは、オイカワやカワムツより細かい', () => {
  for (const { scales } of [OIKAWA, KAWAMUTSU]) expect(ABURAHAYA.scales.size).toBeLessThan(scales.size * 0.8);
});

test('雌雄の色の差は作らず、どの個体も装わない', () => {
  for (const quirk of [0.1, 0.5, 0.9]) expect(ABURAHAYA.look(13, quirk).dress).toBe(0);
});
