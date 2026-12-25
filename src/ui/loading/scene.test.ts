import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SPECIES } from '../../creatures/species';
import { LoadingScene, type Order, type Signal } from './scene';
import { byDepth, dwellerOf, TINTS } from './screen';
import { SILHOUETTES } from './silhouettes';
import { gatherTips } from './tips';

/** 何も描かない、絵の口だけの代わり */
const blank = () =>
  new Proxy({}, { get: (_, key) => (key === 'canvas' ? { width: 1, height: 1 } : /^[A-Z0-9_]+$/.test(String(key)) ? 1 : () => ({})) });

beforeEach(() => {
  vi.stubGlobal('OffscreenCanvas', class { getContext() { return { fillRect() {}, scale() {}, fill() {} }; } });
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} closePath() {} });
});
afterEach(() => vi.unstubAllGlobals());

function start(dive = false) {
  const heard: Signal[] = [];
  const scene = new LoadingScene({ getContext: blank } as unknown as OffscreenCanvas, { tint: TINTS.day, dive }, (signal) => heard.push(signal));
  scene.obey({ kind: 'size', width: 1600, height: 900 });
  let now = 0;
  /** 60コマ毎秒で進める。fps を下げると、遅い端末の動きになる */
  const run = (seconds: number, each: (n: number) => Order | null = () => null, fps = 60) => {
    for (let n = 0; n < seconds * fps; n++) {
      const order = each(n);
      if (order) scene.obey(order);
      scene.frame((now += 1000 / fps));
    }
  };
  return { scene, heard, run, inside: scene as unknown as { grains: object[]; swimmers: object[]; eye: number } };
}
const wakeAll = SPECIES.map((species): Order => ({ kind: 'wake', dweller: dwellerOf(species) }));

test('長く待っても、魚が餌を食べ続けても、粒は増えすぎない', () => {
  const { run, inside } = start();
  run(2, (n) => wakeAll[n] ?? null);
  const crowd = inside.swimmers.length;
  run(90, (n) => ({ kind: 'point', x: 0.7 * Math.sin(n / 40), y: 0.4 * Math.sin(n / 27) }));
  expect(inside.grains.length).toBeLessThan(420);
  expect(inside.swimmers).toHaveLength(crowd);
  for (const thing of [...inside.grains, ...inside.swimmers]) {
    for (const value of Object.values(thing)) if (value !== Infinity && typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
  }
});

test('起動では、すぐに覆い終えて、進んだ分だけ昇る', () => {
  const { heard, run, inside } = start();
  run(0.1);
  expect(heard).toEqual(['covered']);
  const bottom = inside.eye;
  run(3);
  expect(inside.eye).toBeCloseTo(bottom, 2);
  run(6, () => ({ kind: 'rise', to: 0.6 }));
  const middle = inside.eye;
  expect(middle).toBeGreaterThan(bottom + 0.5);
  run(6, () => ({ kind: 'rise', to: 1 }));
  expect(inside.eye).toBeGreaterThan(middle + 1);
  expect(heard).toEqual(['covered']);
});

test.each([60, 8])('用意が済めば、水底からでも2.5秒ほどで水面を出る（毎秒%iコマ）', (fps) => {
  const { heard, run } = start();
  run(0.5, undefined, fps);
  run(fps > 15 ? 2.5 : 5, (n) => (n ? null : { kind: 'leave' }), fps);
  expect(heard).toEqual(['covered', 'left']);
});

test('潜って始めるときは、水が画面を覆ってから知らせる', () => {
  const { heard, run } = start(true);
  run(0.1);
  expect(heard).toEqual([]);
  run(1.5);
  expect(heard).toEqual(['covered']);
});

test('どの種にも影絵があり、水底の種から水面の種の順に用意する', () => {
  for (const { id } of SPECIES) expect(SILHOUETTES[id].split('!')[0]!.length).toBeGreaterThan(100);
  const homes = byDepth(SPECIES).map((s) => dwellerOf(s).home);
  expect(homes).toHaveLength(SPECIES.length);
  expect(homes.lastIndexOf('bed')).toBeLessThan(homes.indexOf('water'));
  expect(homes.lastIndexOf('water')).toBeLessThan(homes.indexOf('surface'));
});

test('待つ間の言葉で、まだ食べていない種の名前は明かさない', () => {
  const names = new Set(SPECIES.map((s) => s.name));
  const told = (saved: string | null) => gatherTips(saved).map((tip) => tip.title).filter((title) => names.has(title));
  expect(gatherTips(null).length).toBeGreaterThan(8);
  expect(told(null)).toEqual([]);
  expect(told(JSON.stringify({ eaten: { minnow: { count: 2, largest: 9 } } }))).toEqual(['オイカワ']);
});
