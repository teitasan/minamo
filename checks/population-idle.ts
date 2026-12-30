// 引数は乱数種・分数・任意の旧試験記録。全域を個体群だけで進めて比較する。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Population } from '../src/ecosystem/population';
const [, , seed = '1', minutes = '180', file] = process.argv;
const world = new Population(+seed);
const ref = file ? JSON.parse(fs.readFileSync(file, 'utf8')).zones : null;
const rows = Object.entries(world.areas).flatMap(([id, a]) =>
  Object.values(a.groups).map((g) => ({ id, g, first: null, min: g.count, max: g.count })),
);
assert.equal(rows.length, 509);
for (let t = 1; t <= +minutes * 12; t++) {
  world.step(5);
  for (const row of rows) {
    const { g, id } = row;
    if (!g.count && row.first === null) row.first = t * 5;
    row.min = Math.min(row.min, g.count);
    row.max = Math.max(row.max, g.count);
    assert(
      g.count === g.initial + g.births + g.in - g.out - g.starved - g.otherDeaths - g.eaten &&
        g.stages.every((u) => u.count >= 0 && Number.isSafeInteger(u.count)),
    );
    if (ref && t % 12 === 0) {
      const old = ref[id].gs[g.speciesId];
      assert.equal(g.count, old.series[t / 12], id + '/' + g.speciesId + ' ' + t);
      assert.equal(g.stages[2].count, old.adults[t / 12]);
    }
  }
}
console.log('area,species,initial,min,max,final,adults,firstZero,births,eaten,starved,other,in,out');
for (const { id, g, first, min, max } of rows)
  console.log(
    [
      id,
      g.speciesId,
      g.initial,
      min,
      max,
      g.count,
      g.stages[2].count,
      first,
      g.births,
      g.eaten,
      g.starved,
      g.otherDeaths,
      g.in,
      g.out,
    ].join(','),
  );
