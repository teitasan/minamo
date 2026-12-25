import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../config';
import { createSight } from './sight';

const { whole, far } = CONFIG.view.reach.creatures;

/** (0, 20, 0) から +Z を見るカメラ */
function look() {
  const camera = new PerspectiveCamera(60, 1.5, 0.1, 250);
  camera.position.set(0, 20, 0);
  camera.lookAt(0, 20, 10);
  const sight = createSight(camera, new Vector3(0, 1, 0));
  sight.refresh();
  return sight;
}

describe('画面に映る生き物', () => {
  it('前のものは描き、後ろと横に外れたものは描かない', () => {
    const { presence } = look();
    expect(presence(new Vector3(0, 20, 20), 1)).toBe(1);
    expect(presence(new Vector3(0, 20, -20), 1)).toBe(0);
    expect(presence(new Vector3(60, 20, 10), 1)).toBe(0);
  });

  it('体が画面の上に外れていても、影が水底に映るなら描く', () => {
    const { presence } = look();
    expect(presence(new Vector3(0, 29, 10), 1)).toBe(1);
  });

  it('体の端だけが映る大きなものも描く', () => {
    const { presence } = look();
    expect(presence(new Vector3(0, 20, -4), 1)).toBe(0);
    expect(presence(new Vector3(0, 20, -4), 4)).toBe(1);
  });

  it('遠ざかるほど、少しずつ小さくなって消える', () => {
    const { presence } = look();
    let before = 1;
    for (let z = whole; z <= far + 1; z += 0.5) {
      const now = presence(new Vector3(0, 20, z), 1);
      expect(before - now).toBeGreaterThanOrEqual(0);
      expect(before - now).toBeLessThan(0.03);
      before = now;
    }
    expect(before).toBe(0);
  });
});
