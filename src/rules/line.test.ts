import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { noShake, shake, wearRate } from './line';

const pulled = { taut: true, against: 1, dash: false, rubbing: false };

test('糸は、張っている間に逆らうと傷み、ダッシュならもっと傷む', () => {
  expect(wearRate(pulled)).toBeGreaterThan(0);
  expect(wearRate({ ...pulled, dash: true })).toBeGreaterThan(wearRate(pulled) * 2);
  expect(wearRate({ ...pulled, against: -1, dash: true })).toBe(0);
});

test('岩にこすれれば、逆らわなくても傷む。緩んでいれば何をしても傷まない', () => {
  expect(wearRate({ ...pulled, against: 0, rubbing: true })).toBeGreaterThan(0);
  expect(wearRate({ taut: false, against: 1, dash: true, rubbing: true })).toBe(0);
});

/** 間隔 gap 秒で左右に切り返したときに、数えられた回数 */
function hits(gap: number, seconds: number): number {
  const dt = 1 / 60;
  let state = noShake;
  let count = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const result = shake(state, Math.floor((i * dt) / gap) % 2 === 0 ? 1 : -1, dt);
    state = result.next;
    count += Number(result.hit);
  }
  return count;
}

test('首振りは切り返しで数える。押し続けや遅い切り返しは数えず、連打にも上限がある', () => {
  expect(hits(0.2, 2)).toBeGreaterThan(7);
  expect(hits(100, 2)).toBe(0);
  expect(hits(0.8, 4)).toBe(0);
  expect(hits(1 / 60, 2)).toBeLessThanOrEqual(2 / CONFIG.angling.shakeGap[0]);
});
