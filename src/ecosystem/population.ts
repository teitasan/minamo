import { CONFIG } from '../config';
import { speciesOf, type SpeciesId, type Life } from '../creatures/species';
import { FOODS } from '../rules/diet';
import data from './population-map.json';

// 水域ごとの地形調査は checks/population-map.ts で前計算。実体化中の個体は n から
// 取り出し、密度には含めるが、抽選で二重に食べられたり産んだりしない。
export const scale = 25;
const dt = 5,
  access = 0.35,
  brake = 0.55;
const pasture = CONFIG.life.pasture;
type Profile = { size: number; food: number[]; prey: Record<string, number[]> };
type Survey = {
  counts: Record<string, number[]>;
  food: number[];
  external: Record<string, number>;
  overlap: Record<string, number>;
};
const { stage, zones }: { stage: Record<string, Profile[]>; zones: Record<string, Survey> } = data;
interface Prey {
  id: string;
  ageClass: number;
  count: number;
  group?: Group;
}
interface Stage extends Prey {
  group: Group;
  profile: Profile;
  hunger: number;
  hunt: number;
  plant: number;
  menu: number[];
  energy: number;
  links: { prey: Prey; weight: number; overlap: number; cumulative: number }[];
  transit: number;
  start: number;
  want: number;
  eat: number;
}
export interface Group {
  speciesId: SpeciesId;
  life: Life;
  stages: Stage[];
  initial: number;
  index: number;
  count: number;
  visible: number;
  /** 個体群側の累計。実体化中の出生・死亡は含めない。 */
  meals: number;
  births: number;
  otherDeaths: number;
  starved: number;
  eaten: number;
  in: number;
  out: number;
}
export interface PopulationArea {
  scale: number;
  groups: Record<string, Group>;
  pool: Stage[];
  external: (Prey & { base: number })[];
  cap: number[];
  stock: number[];
  use: number[];
  regen: number[];
}
const sum = (a: number[]) => a.reduce((a, b) => a + b, 0),
  clip = (x: number) => Math.max(0, Math.min(1, x));
function mix(x: number) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
export class Population {
  readonly areas: Record<string, PopulationArea> = {};
  readonly all: Group[] = [];
  private readonly routes: [Stage, Stage, number][] = [];
  private elapsed = 0;
  private ticks = 0;
  constructor(private readonly seed: number) {
    const { all, areas, routes } = this;
    for (const [id, src] of Object.entries(zones)) {
      const cap = src.food.map((x) => x * scale * access * pasture.stock);
      const a: PopulationArea = {
        scale,
        groups: {},
        pool: [],
        external: [],
        cap,
        stock: [...cap],
        use: [0, 0, 0, 0],
        regen: src.food.map((x, i) => x * scale * access * pasture.growth[FOODS[i]!] * dt),
      };
      areas[id] = a;
      for (const [key, counts] of Object.entries(src.counts)) {
        const k = key as SpeciesId,
          l = speciesOf(k).life!,
          initial = sum(counts) * scale;
        const g: Group = {
          speciesId: k,
          life: l,
          stages: [],
          initial,
          index: all.length,
          count: initial,
          visible: 0,
          meals: 0,
          births: 0,
          otherDeaths: 0,
          starved: 0,
          eaten: 0,
          in: 0,
          out: 0,
        };
        a.groups[k] = g;
        all.push(g);
        for (const [j, count] of counts.entries()) {
          const id = l.larva && j === 0 ? l.larva : k,
            s = stage[id]![id === k ? j : 1]!;
          const species = speciesOf(id),
            h = species.life!.hunger,
            rate = sum(s.food);
          const plant = Math.min(1, rate / h),
            hunt = species.hunt ? Math.max(0.13, 1 - plant) : 0;
          const u: Stage = {
            id,
            ageClass: j,
            profile: s,
            group: g,
            count: count * scale,
            hunger: h,
            hunt,
            plant,
            menu: s.food.map((v) => v / (rate || 1)),
            energy: 0.9,
            links: [],
            transit: 0,
            start: 0,
            want: 0,
            eat: 0,
          };
          g.stages.push(u);
          a.pool.push(u);
        }
      }
      for (const [id, count] of Object.entries(src.external))
        a.external.push({ id, ageClass: 0, count: count * scale, base: count * scale });
      const prey: Prey[] = [...a.pool, ...a.external];
      for (const u of a.pool)
        if (u.hunt)
          for (const v of prey) {
            const fit = u.profile.prey[v.id]?.[v.ageClass];
            if (!fit) continue;
            const overlap = src.overlap[u.id + u.ageClass + '>' + v.id + v.ageClass];
            if (overlap === undefined) throw Error('地形データ不足 ' + id);
            u.links.push({ prey: v, weight: fit * (v.ageClass === 0 ? 0.62 : 1), cumulative: 0, overlap });
          }
    }
    // 本流と支流。上流から下流へ。滝のある渓流1→2は逆移動なし。
    const edges: [string, string][] = [],
      river = Object.keys(zones).slice(6);
    for (let i = 1; i < river.length; i++) edges.push([river[i - 1]!, river[i]!]);
    edges.push(
      ['lake', 'outlet'],
      ['outlet', 'upstream2'],
      ['brook', 'basin'],
      ['basin', 'pond'],
      ['basin', 'farm'],
      ['farm', 'marsh'],
      ['marsh', 'downstream1'],
    );
    function route(x: string, y: string, f: number) {
      for (const [k, g] of Object.entries(areas[x]!.groups)) {
        const other = areas[y]!.groups[k];
        if (!other) continue;
        const mobility =
          speciesOf(g.speciesId).kind === 'fish' ? 1 : speciesOf(g.speciesId).kind === 'crustacean' ? 0.3 : 0.12;
        for (let i = 0; i < g.stages.length; i++)
          routes.push([g.stages[i]!, other.stages[i]!, mobility * f * (i === 0 ? 0.4 : 1)]);
      }
    }
    for (const [x, y] of edges) {
      const f = y === 'pond' ? 0.65 : 1;
      route(x, y, f);
      if (x !== 'ravine1') route(y, x, y === 'pond' ? f : 0.55);
    }
  }
  step(seconds: number) {
    this.elapsed += seconds;
    let changed = false;
    while (this.elapsed >= dt - 1e-9) {
      this.elapsed -= dt;
      this.advance(this.ticks++);
      changed = true;
    }
    return changed;
  }
  private advance(t: number) {
    const { areas, all, routes, seed } = this;
    let rng = 1;
    function rand() {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      return (rng + 0.5) / 4294967296;
    }
    function poisson(x: number) {
      if (x < 0.0000001) return 0;
      if (x > 24) return Math.max(0, Math.round(x + Math.sqrt(-2 * x * Math.log(rand())) * Math.cos(6.283185307 * rand())));
      const stop = Math.exp(-x);
      let u = 1,
        n = 0;
      do {
        u *= rand();
        n++;
      } while (u > stop);
      return n - 1;
    }
    function draw(n: number, p: number): number {
      if (n === 0 || p <= 0) return 0;
      if (p >= 1) return n;
      if (p > 0.5) return n - draw(n, 1 - p);
      let i = -1,
        y = 0,
        log = Math.log1p(-p);
      while ((i += 1 + Math.floor(Math.log(rand()) / log)) < n) y++;
      return y;
    }
    // 付着藻・プランクトン・底生動物・有機物。残量が2割を切ると摂食効率が落ちる。
    for (const a of Object.values(areas)) {
      a.use.fill(0);
      for (const v of a.external) v.count = Math.min(v.base, v.count + (v.base * dt) / 35);
      for (const u of a.pool) {
        u.want = dt * u.hunger * (1 + 0.55 * (1 - u.energy)) * u.plant;
        u.start = u.count;
        u.eat = 0;
        for (let i = 0; i < 4; i++) a.use[i]! += u.count * u.want * u.menu[i]!;
      }
      for (let i = 0; i < 4; i++) {
        const supply = Math.min(a.cap[i]!, a.stock[i]! + a.regen[i]!);
        const take = Math.min(1, supply / (a.use[i]! || 1), supply / (0.2 * a.cap[i]!));
        a.stock[i] = Math.max(0, supply - take * a.use[i]!);
        a.use[i] = take;
      }
      // 回転する開始位置。捕食した分を獲物の残数から即時控除する。
      const pool = a.pool;
      for (let r = 0; r < pool.length; r++) {
        const u = pool[(t + r) % pool.length]!;
        if (!u.count || !u.links.length) continue;
        let density = 0;
        for (const link of u.links) {
          const prey = link.prey.group;
          const availability = prey?.initial ? 0.25 + 0.75 * Math.min(1, prey.count / prey.initial) : 1;
          density += link.prey.count * link.weight * availability * link.overlap;
          link.cumulative = density;
        }
        if (!density) continue;
        rng =
          (Math.imul(seed, 9973) ^
            Math.imul(t + 1, 374761393) ^
            Math.imul(u.group.index * 3 + u.ageClass + 1, 668265263)) >>>
          0;
        rng = mix(rng);
        const freq = (u.hunt * 0.014 + 0.0006) * (0.65 + 0.8 * (1 - u.energy));
        const attempts = poisson((dt * u.count * freq * density) / (density + scale * 11));
        for (let b = 0; b < attempts; b++) {
          const pos = rand() * density;
          let i = 0;
          while (u.links[i]!.cumulative < pos) i++;
          const l = u.links[i]!,
            v = l.prey;
          if (v.count < 1) continue;
          v.count--;
          u.eat++;
          u.group.meals++;
          if (v.group) v.group.eaten++;
        }
      }
      for (const g of Object.values(a.groups)) {
        rng = (Math.imul(seed, 32771) ^ Math.imul(t + 1, 2246822519) ^ Math.imul(g.index + 1, 3266489917)) >>> 0;
        rng = mix(rng);
        // 前段階からの加入を最後に加え、同じ5秒間に二段階進むのを防ぐ。
        const ratio = g.count / g.initial;
        let births = 0,
          previous = 0;
        for (const u of g.stages) {
          let share = 0;
          for (let i = 0; i < 4; i++) share += u.menu[i]! * a.use[i]!;
          const intake = share * u.plant + (u.eat * 28) / (Math.max(1, u.start) * dt * u.hunger);
          u.energy = u.start ? clip(u.energy + ((Math.min(1.35, intake) - u.energy) * dt) / 65) : 0.85;
          const starve = draw(u.count, dt * 0.004 * Math.max(0, 0.52 - u.energy));
          u.count -= starve;
          g.starved += starve;
          const loss = draw(u.count, dt * (0.000085 + 0.000045 * ratio + (u.ageClass === 0 ? 0.00025 : 0)));
          u.count -= loss;
          g.otherDeaths += loss;
          let next = 0;
          if (u.ageClass === 2) {
            const mates = u.count < 2 ? 0 : (u.count - 1) / (u.count - 1 + 0.1 * g.initial);
            const fertile = clip((u.energy - 0.38) / 0.54);
            const chance = ((dt / (2 * g.life.rest)) * fertile * mates) / (1 + (ratio / brake) ** 3);
            births = draw(Math.floor(u.count / 2), Math.min(1, 2 * chance)) * g.life.brood;
          } else {
            const duration = g.life.larva
              ? u.ageClass === 0
                ? speciesOf('tadpole').life!.matureTime
                : g.life.matureTime
              : g.life.matureTime / 2;
            next = draw(u.count, (dt * clip(u.energy / 0.85)) / duration);
          }
          u.count += previous - next;
          previous = next;
        }
        g.stages[0]!.count += births;
        g.births += births;
      }
    }
    // 移動は1分ごと。到着分を退避して二つ先の区間まで同時に動かさない。
    if (t % 12 === 11) {
      rng = (Math.imul(seed, 11939) ^ Math.imul(t + 1, 1597334677)) >>> 0;
      rng = mix(rng);
      for (const [u, v, f] of routes) {
        const p = 0.0025 * f * clip(0.65 + 0.35 * (u.group.count / u.group.initial - v.group.count / v.group.initial));
        const n = draw(u.count, p);
        u.count -= n;
        v.transit += n;
        u.group.out += n;
        v.group.in += n;
      }
    }
    for (const g of all) {
      g.count = g.visible;
      for (const u of g.stages) {
        u.count += u.transit;
        u.transit = 0;
        g.count += u.count;
      }
    }
  }
}
