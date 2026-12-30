import { expect, test } from 'vitest';
import { createDebugLog, type DebugSample } from './debugLog';

const sample: DebugSample = {
  session: 1, elapsed_s: 0.5, fps: 100, mean_ms: 10, worst_ms: 15,
  update_ms: 2, draw_ms: 3, gpu_ms: null, js_heap_MiB: null,
  creatures: 100, geometries: 45, textures: 8, calls: 200, triangles: 40000,
  width: 1920, height: 1080,
};

test('測れない値は空欄にし、保存しても記録を残す', () => {
  const log = createDebugLog(3);
  expect(log.csv()).toBe('');
  log.add(sample);
  expect(log.csv().split('\r\n')[1]).toBe('1,0.5,100,10,15,2,3,,,100,45,8,200,40000,1920,1080');
  expect(log.size).toBe(1);
});

test('上限を超えて再開しても古い順に出し、列の順番を揃える', () => {
  const log = createDebugLog(2);
  log.add(sample);
  log.add({ ...sample, elapsed_s: 1, js_heap_MiB: 500 });
  const { gpu_ms, ...rest } = sample;
  log.add({ gpu_ms: gpu_ms ?? 0, ...rest, session: 2, js_heap_MiB: 450.1234 });
  expect(log.size).toBe(2);
  const [, first, second] = log.csv().split('\r\n');
  expect(first).toMatch(/^1,1,100,10,15,2,3,,500,/);
  expect(second).toMatch(/^2,0.5,100,10,15,2,3,0,450.123,/);
});
