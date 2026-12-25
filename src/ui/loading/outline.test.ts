import { expect, test } from 'vitest';
import { pack, unpack } from './outline';

test('影絵の線は、文字列にしても元に戻る', () => {
  const outline = [[[10, 20, 14, 18, 40, 60], [639, 0, 600, 319]], [[320, 160, 321, 161, 319, 162]], []];
  const back = unpack(pack(outline));
  expect(back[1]).toEqual(outline[1]);
  expect(back[2]).toEqual([]);
  expect(back[0]![0]).toEqual(outline[0]![0]);
  // 遠い点へは途中の点を足すので、端だけが揃う
  expect(back[0]![1]!.slice(0, 2)).toEqual([639, 0]);
  expect(back[0]![1]!.slice(-2)).toEqual([600, 319]);
});

test('ソースに引用符で書ける文字だけを使う', () => {
  const walk = Array.from({ length: 178 }, (_, i) => (i % 2 ? 160 : 320) + (i % 89) - 44);
  expect(pack([[walk]])).not.toMatch(/['\\`]/);
});
