import { MathUtils } from 'three';

const { clamp } = MathUtils;
export type Curve = (at: number) => number;
export type Knot = readonly [at: number, value: number];

/** 点をすべて通り、点の間で行き過ぎない曲線。round なら始まりを丸める（鼻先や口先に使う） */
export function curve(knots: readonly Knot[], round = false): Curve {
  const warp = (at: number) => (round ? Math.sqrt(Math.max(0, at)) : at);
  const xs = knots.map(([at]) => warp(at));
  const ys = knots.map(([, value]) => value);
  const last = knots.length - 1;
  const rise = xs.slice(1).map((x, i) => (ys[i + 1]! - ys[i]!) / (x - xs[i]!));
  const slopes = xs.map((_, i) => {
    if (i === 0) return rise[0]!;
    if (i === last) return rise[last - 1]!;
    const [a, b] = [rise[i - 1]!, rise[i]!];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (at) => {
    const x = clamp(warp(at), xs[0]!, xs[last]!);
    let i = 0;
    while (i < last - 1 && x > xs[i + 1]!) i++;
    const width = xs[i + 1]! - xs[i]!;
    const t = (x - xs[i]!) / width;
    const [t2, t3] = [t * t, t * t * t];
    return (
      ys[i]! * (2 * t3 - 3 * t2 + 1) + slopes[i]! * width * (t3 - 2 * t2 + t) +
      ys[i + 1]! * (3 * t2 - 2 * t3) + slopes[i + 1]! * width * (t3 - t2)
    );
  };
}
