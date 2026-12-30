// npm run population:map で再計測。地形・生息適性・種・食性を変更したときに実行する。
import fs from 'node:fs';
import { Vector3 } from 'three';
import { createWorldLayout, seeded } from '../src/world/layout';
import { createObstacles } from '../src/world/obstacles';
import { createCover } from '../src/world/cover';
import { floorHeight, waterAt } from '../src/world/terrain';
import { createCurrent, surfaceFlow } from '../src/world/current';
import { groundAt } from '../src/world/look/floor';
import { AREAS, settled, stockOf } from '../src/world/areas';
import { SPECIES } from '../src/creatures/species';
import { Ecosystem } from '../src/ecosystem/ecosystem';
import { footing } from '../src/ecosystem/creature';
import { offshore, lakeShelf } from '../src/ecosystem/habitat';
import { FOODS, menuOf, grazeRate } from '../src/rules/diet';
import { fitsMouth } from '../src/rules/fishStages';
import { biteChance } from '../src/rules/bite';
const collect = () => {
  const layout = createWorldLayout(),
    obstacles = createObstacles(layout),
    cover = createCover(layout);
  const spp = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
  const zones = {};
  for (const a of AREAS) {
    const eco = new Ecosystem(obstacles, cover, seeded(1), {}, a, createCurrent(obstacles, cover));
    eco.populate({ position: new Vector3(...a.start), velocity: new Vector3(), size: 10, alive: false });
    while (!eco.larder.survey()) {}
    const food = FOODS.map((k) => eco.larder.bounty[k].reduce((a, b) => a + b, 0));
    zones[a.id] = {
      name: a.name + (a.id.match(/\d+/)?.[0] || ''),
      food,
      initial: eco.creatures.map((c) => [c.species.id, c.size, c.becomes?.id]),
    };
  }
  const stage = {};
  for (const s of SPECIES) {
    const l = s.life;
    stage[s.id] = (
      l
        ? [
            l.birth * 0.85 + l.mature * 0.15,
            l.birth * 0.22 + l.mature * 0.78,
            Math.max(l.mature, (s.size[1] + l.mature) * 0.5),
          ]
        : [(s.size[0] + s.size[1]) / 2]
    ).map((size) => {
      const rate = l ? grazeRate(l.graze, size) : 0,
        menu = l ? menuOf(l.graze, size, l.mature) : {};
      return { size, food: FOODS.map((k) => (menu[k] || 0) * rate), prey: {} };
    });
  }
  for (const s of SPECIES)
    for (const a of stage[s.id])
      if (s.hunt)
        for (const k of s.diet) {
          a.prey[k] = stage[k].map((b) => (fitsMouth(s, a.size, spp[k], b.size) ? biteChance(a.size, b.size) : 0));
        }
  return { zones, spp, stage };
};
const sample = (db) => {
  const layout = createWorldLayout(),
    obs = createObstacles(layout),
    hidden = createCover(layout),
    at = new Vector3(),
    flow = new Vector3();
  const round = (x) => Math.round(x * 1000) / 1000;
  const out = {};
  for (const a of AREAS) {
    const eco = new Ecosystem(obs, hidden, seeded(1), {}, a, createCurrent(obs, hidden));
    const species = SPECIES.filter((s) => stockOf(a, s).population > 0 || s.id === 'tadpole');
    const cols = Math.max(16, Math.ceil(a.width / 3.5)),
      rows = Math.ceil(a.depth / 3.5);
    const cells = [],
      weights = Object.fromEntries(species.map((s) => [s.id, [[], [], []]]));
    const inc = (i, j) => a.place(i / cols - 0.5, j / rows - 0.5);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        let [x, z] = inc(i + 0.5, j + 0.5);
        let f = floorHeight(x, z),
          top = waterAt(x, z),
          depth = top - f;
        if (depth < 0.5 || !settled(x, z)) continue;
        const [a1, b1] = inc(i, j + 0.5),
          [a2, b2] = inc(i + 1, j + 0.5),
          [c1, d1] = inc(i + 0.5, j),
          [c2, d2] = inc(i + 0.5, j + 1);
        const area = Math.abs((a2 - a1) * (d2 - d1) - (b2 - b1) * (c2 - c1));
        if (!(area > 0 && area < 65)) continue;
        const g = groundAt(x, z, f),
          speed = surfaceFlow(x, z, flow).length(),
          weed = Number(hidden(x, f + 1, z));
        const rocks = g.gravel + g.rock;
        cells.push(area);
        for (const s of species)
          for (let h = 0; h < 3; h++) {
            const profile = db.stage[s.id][h] ?? db.stage[s.id][0],
              scale = profile.size / 10,
              clear = 1 + scale * 0.4;
            let score = 0;
            if (!s.life || (s.kind !== 'fish' && s.id !== 'shrimp' && !s.runs)) {
              // 種別の初期配置に準じた水深・底層・遮蔽の近似。落下昆虫は面積比例。
              const plant = weed,
                calm = 1 / (1 + speed),
                shoal = Math.max(0, 1 - depth / 22);
              const cover = Math.max(plant, 1 - Math.min(1, obs.solidDistance(x, f + 1, z) / 6));
              const bed = s.motion === 'bottom' || s.hugs;
              const ok =
                depth >= Math.min(3 * a.shoaling + 0.35 * scale, 3.5) && (!bed || obs.solidDistance(x, f + 0.45, z) > 0.25);
              let val = 0;
              if (s.life) {
                if (s.kind === 'crustacean')
                  val =
                    0.36 * cover +
                    0.2 * calm +
                    0.15 * shoal +
                    0.2 * (s.id === 'streamcrab' || s.id === 'nativecrayfish' ? rocks : g.mud);
                else if (s.id === 'giantsalamander') val = 0.45 * cover + 0.35 * rocks + 0.2 * calm;
                else if (s.id === 'alligatorsnapper' || s.id === 'softshell') val = 0.35 * g.mud + 0.35 * calm + 0.2 * cover;
                else if (s.id === 'tadpole' || s.life.larva) val = 0.45 * shoal + 0.3 * plant + 0.25 * calm;
                else val = 0.3 * cover + 0.3 * calm + 0.25 * shoal;
              }
              if (!s.life || ok) score = area * Math.exp(4 * (val - 0.4));
            } else if (depth >= 3 * a.shoaling + clear && (!s.shallows || f >= eco['levelled'](s.shallows, x, z))) {
              const bottom = s.hugs || s.motion === 'bottom';
              const nearBed = ['cherrysalmon', 'fatminnow', 'crucian', 'barbel', 'carp', 'fieldgudgeon', 'oilybitterling', 'higai'].includes(s.id);
              const surface = ['dace', 'ricefish', 'halfbeak', 'mosquitofish', 'wataka', 'apex'].includes(s.id);
              const lo = Math.max(f + clear, eco['levelled'](s.height[0], x, z)),
                hi = Math.max(lo, eco['levelled'](s.height[1], x, z));
              let y = bottom
                ? f + footing({ species: s, scale })
                : nearBed
                  ? f + clear + Math.min(2, depth * 0.15)
                  : surface
                    ? top - clear - (s.id === 'apex' ? 2.5 : 1.5)
                    : (lo + hi) / 2;
              if (!bottom) y = Math.max(f + clear, Math.min(top - clear * 0.5, y));
              at.set(x, y, z);
              if (
                y <= top - clear * 0.5 &&
                obs.solidDistance(x, y, z) >= (bottom ? 0.5 : clear) &&
                !(s.id === 'apex' && offshore(at, hidden) > 0.6)
              ) {
                const affinityScore =
                  s.id === 'shrimp'
                    ? (hidden(x, y, z) || obs.solidDistance(x, y, z) < 2 ? 0.35 : 0) + 0.3 / (1 + speed)
                    : eco['habitat'](s, scale, at);
                const shelf = a.id === 'lake' && depth > lakeShelf(s.id) ? 0.06 : 1;
                score = area * shelf * Math.exp(5 * (affinityScore - 0.5));
              }
            }
            weights[s.id][h].push(round(score));
          }
      }
    for (const [k, arr] of Object.entries(weights))
      for (let h = 0; h < 3; h++) if (!arr[h].some(Boolean)) console.log('no habitat', a.id, k, h);
    out[a.id] = { cols, rows, cells, weights };
    console.log(a.id, cells.length);
  }
  return out;
};
const { zones, spp, stage } = collect();
const grid = sample({ stage });
for (const [id, z] of Object.entries(zones)) {
  const { weights } = grid[id];
  const counts = {},
    external = {},
    overlap = {};
  for (const { id: k, life } of SPECIES) {
    if (!life || k === 'tadpole' || !weights[k]) continue;
    const init = z.initial.filter(([x, , to]) => (to || x) === k);
    if (!init.length) throw Error(id + '/' + k);
    counts[k] = [0, 0, 0];
    for (const [x, size] of init)
      counts[k][
        x === 'tadpole' ? 0 : size >= life.mature ? 2 : life.larva || size >= (life.birth + life.mature) / 2 ? 1 : 0
      ]++;
  }
  for (const [k] of z.initial) if (!spp[k].life) external[k] = (external[k] || 0) + 1;
  for (const st of Object.values(weights))
    for (const p of st) {
      const sum = p.reduce((a, b) => a + b, 0);
      if (!sum) throw Error(id);
      for (let i = 0; i < p.length; i++) p[i] /= sum;
    }
  for (const [k, st] of Object.entries(weights))
    for (let j = 0; j < stage[k].length; j++) {
      const p = st[j];
      for (const [v, scores] of Object.entries(stage[k][j].prey))
        if (weights[v])
          for (let m = 0; m < scores.length; m++)
            if (scores[m]) {
              const q = weights[v][m];
              let mass = 0;
              for (let i = 0; i < p.length; i++) mass += Math.min(p[i], q[i]);
              overlap[k + j + '>' + v + m] = mass;
            }
    }
  zones[id] = { counts, external, food: z.food, overlap };
}
fs.writeFileSync(process.argv[2] ?? 'src/ecosystem/population-map.json', JSON.stringify({ zones, stage }) + '\n');
