import { expect, test } from 'vitest';
import { CONFIG } from '../config';
import { limbsFrom, limbsOf, settling, stepLimbs, roam, type Going } from './limbs';
import { homeOf, sweepOf } from './shell/limbs';
import { KUSAGAME_SHAPE } from './kusagame/form';
import { MIDORIGAME_SHAPE } from './midorigame/form';
import { SUPPON_SHAPE } from './suppon/form';
import { WANIGAME_SHAPE } from './wanigame/form';
import { speciesOf } from './species';

const DT = 1 / 60;
const newt = limbsOf('newt')!;
const going = (more: Partial<Going>): Going => ({ scale: 1, cruise: 0.9, speed: 0, above: 0, forward: 0, turn: 0, ...more });

test('水底を進んだ長さだけ歩み、ひと歩きで歩幅のぶん進む', () => {
  const l = limbsFrom(newt, 0);
  const speed = newt.walk * 0.9;
  for (let i = 0; i < 300; i++) stepLimbs(l, DT, going({ speed, forward: speed * DT }));
  expect(l.afloat).toBeLessThan(0.01);
  let steps = 0;
  for (let i = 0; i < 600; i++) {
    const before = l.step;
    stepLimbs(l, DT, going({ speed, forward: speed * DT }));
    steps += (l.step - before + 1) % 1;
  }
  expect((speed * 10) / steps).toBeCloseTo(newt.stride, 2);
});

test('水底から離れると、足は歩みを止め、尾や足で掻く', () => {
  const l = limbsFrom(newt, 0);
  for (let i = 0; i < 120; i++) stepLimbs(l, DT, going({ speed: 0.9, above: 1, forward: 0.9 * DT }));
  expect(l.afloat).toBeGreaterThan(0.99);
  const { step, stroke } = l;
  stepLimbs(l, DT, going({ speed: 0.9, above: 1, forward: 0.9 * DT }));
  expect((l.step - step + 1) % 1).toBeLessThan(0.001);
  expect(l.stroke).toBeGreaterThan(stroke);
});

test('止まっている間は、足を動かさない', () => {
  const l = limbsFrom(newt, 0.3);
  for (let i = 0; i < 60; i++) stepLimbs(l, DT, going({}));
  expect(l.step).toBeCloseTo(0.3, 5);
  expect(l.power).toBeLessThan(0.01);
});

test('イモリは、短く泳いでは底にとどまる。オオサンショウウオは、ふだんは泳がない', () => {
  const l = limbsFrom(newt, 0);
  let [swims, rests, still] = [0, 0, 0];
  for (let i = 0; i < 60 * 60; i++) {
    l.stroke += DT * 5;
    if (roam(l, DT, true, true)) swims++;
    else {
      rests++;
      if (settling(l)) still++;
    }
  }
  expect(swims / 60).toBeGreaterThan(10);
  expect(rests / 60).toBeGreaterThan(20);
  expect(still).toBeGreaterThan(rests * 0.3);
  expect(roam(limbsFrom(limbsOf('giantsalamander')!, 0), DT, true, true)).toBe(false);
});

test('どのカメの脚も、歩幅の前の端から後ろの端まで、水底に届く', () => {
  const { pondturtle, slider, softshell, alligatorsnapper } = CONFIG.limbs.kinds;
  for (const [shape, { stride, duty }] of [[KUSAGAME_SHAPE, pondturtle], [MIDORIGAME_SHAPE, slider], [SUPPON_SHAPE, softshell], [WANIGAME_SHAPE, alligatorsnapper]] as const) {
    const sweep = sweepOf(stride, duty);
    for (const { points: [hip, knee, wrist] } of [shape.fore, shape.hind]) {
      const home = homeOf([hip, knee, wrist], sweep, 0.018);
      for (const end of [-sweep, sweep]) {
        const foot = home.clone();
        foot.z += end;
        foot.y -= 0.018;
        expect(foot.distanceTo(hip)).toBeLessThan(hip.distanceTo(knee) + knee.distanceTo(wrist));
      }
    }
  }
});

test('足の動きの値は、水底に足のつく種にだけある', () => {
  for (const id of Object.keys(CONFIG.limbs.kinds)) expect(speciesOf(id as never).kind).toBe('herp');
});
