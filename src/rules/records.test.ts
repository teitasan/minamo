import { expect, test } from 'vitest';
import { addCatch, addLure, emptyRecords, parseRecords, reach } from './records';

test('食べた数と最大の体長を種類ごとに残す', () => {
  let r = addCatch(emptyRecords(), 'minnow', 8);
  r = addCatch(r, 'minnow', 6);
  expect(r.eaten).toEqual({ minnow: { count: 2, largest: 8 } });
});

test('体長の最高記録は下がらない', () => {
  expect(reach(reach(emptyRecords(), 20), 12).bestSize).toBe(20);
});

test('保存して読み戻せる。壊れたデータは捨てる', () => {
  const r = addLure(reach(addCatch(emptyRecords(), 'shrimp', 5), 11), 'minnow');
  expect(parseRecords(JSON.stringify(r), ['shrimp', 'minnow'])).toEqual(r);
  expect(parseRecords(null, ['shrimp'])).toEqual(emptyRecords());
  expect(parseRecords('{broken', ['shrimp'])).toEqual(emptyRecords());
  expect(parseRecords('{"eaten":{"shrimp":{"count":"x"}},"bestSize":-1}', ['shrimp'])).toEqual(emptyRecords());
});

test('ルアーの記録がない古いデータも読める', () => {
  const old = parseRecords('{"eaten":{"shrimp":{"count":2,"largest":6}},"bestSize":14}', ['shrimp']);
  expect(old).toEqual({ eaten: { shrimp: { count: 2, largest: 6 } }, bestSize: 14, lures: {} });
});
