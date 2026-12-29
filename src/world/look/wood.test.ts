import { expect, it } from 'vitest';
import type { Limb } from '../layout';
import { limbGeometry } from './wood';

it('幹、枝、根、切り株のどれも、両端までふさがっていて、中が透けない', () => {
  for (const kind of ['trunk', 'branch', 'root', 'stump'] as const) {
    const limb: Limb = { points: [[0, 5, 0], [3, 6, 1], [6, 5, 0]], radii: [1, 0.8, 0.5], kind };
    const geometry = limbGeometry(limb, 1);
    const [position, index] = [geometry.getAttribute('position'), geometry.index!];
    const at = (i: number) => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(4)).join(' ');
    // どの辺も、隣の面が逆向きにたどる。相手のない辺は、開いた縁か、裏返った面
    const edges = new Set<string>();
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => at(index.getX(i + k)));
      corners.forEach((from, k) => edges.add(`${from}|${corners[(k + 1) % 3]}`));
    }
    const open = [...edges].filter((edge) => !edges.has(edge.split('|').reverse().join('|')));
    expect(open, kind).toEqual([]);
  }
});
