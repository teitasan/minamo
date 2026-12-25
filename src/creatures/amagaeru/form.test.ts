import { type BufferGeometry, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { castShell, describeShell, points } from '../checks';
import { LEVELS } from '../shoal';
import { TONOSAMAGAERU } from '../tonosamagaeru/skin';
import { PART } from './form';
import { AMAGAERU } from './skin';

describeShell('アマガエル', AMAGAERU);

test.each(LEVELS)('胴は鼻先から尻までで 1。脚に付いて動かない皮が、付け根から引き出されていない（%s）', (level) => {
  const body = castShell(AMAGAERU, level);
  const rig = body.getAttribute('aRig');
  const trunk = [...points(body)].filter((_, i) => rig.getX(i) <= PART.fore && rig.getY(i) < 0.02);
  expect(Math.max(...trunk.map((p) => p.z))).toBeCloseTo(0.5, 2);
  expect(Math.min(...trunk.map((p) => p.z))).toBeCloseTo(-0.5, 2);
  expect(Math.max(...trunk.map((p) => p.x))).toBeLessThan(0.26);
});

/** いちばん外の前の指の、付け根から先への割合 from〜to での、太さの半分 */
function plump(body: BufferGeometry, from: number, to: number): number {
  const [rig, base] = [body.getAttribute('aRig'), body.getAttribute('aBase')];
  const finger = [...points(body)].flatMap((p, i) => (rig.getX(i) === PART.finger && rig.getZ(i) === -1 && rig.getW(i) > 0 ? [p.sub(new Vector3().fromBufferAttribute(base as never, i)).setY(0)] : []));
  const ahead = finger.reduce((sum, p) => sum.add(p), new Vector3()).normalize();
  const long = Math.max(...finger.map((p) => p.dot(ahead)));
  return Math.max(...finger.filter((p) => p.dot(ahead) >= from * long && p.dot(ahead) <= to * long).map((p) => p.clone().addScaledVector(ahead, -p.dot(ahead)).length()));
}

test('指の先に、指より太い丸い吸盤がある。トノサマガエルの指は、先が細い', () => {
  const [tree, pond] = [castShell(AMAGAERU, 'near'), castShell(TONOSAMAGAERU, 'near')];
  expect(plump(tree, 0.75, 1)).toBeGreaterThan(1.6 * plump(tree, 0.4, 0.7));
  expect(plump(pond, 0.85, 1)).toBeLessThan(plump(pond, 0.4, 0.7));
});

test('約8割が緑で、残りは灰褐色', () => {
  const green = Array.from({ length: 100 }, (_, i) => AMAGAERU.look(4, i / 100).dress).filter((dress) => dress === 1);
  expect(green.length).toBe(80);
});
