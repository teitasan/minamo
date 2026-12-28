import { Color, ShaderMaterial, Texture, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { createWater } from './water';

function setup() {
  const light = {
    direction: new Vector3(), color: new Color(), sky: new Color(), deep: new Color(),
    glow: { value: 1 }, sea: { value: new Vector3() }, above: { value: 0 },
  };
  const water = createWater(light, { web: new Texture(), slope: new Texture(), render() {} });
  const { uniforms } = water.pond.material as ShaderMaterial;
  const active = () => (uniforms.uRipples!.value as Vector4[]).slice(0, uniforms.uRippleCount!.value);
  return { water, active };
}

describe('水面の波紋', () => {
  it('発生直後に描き、4秒ちょうどの輪まで残す', () => {
    const { water, active } = setup();
    expect(active()).toHaveLength(0);
    water.ripple(1, 2, 0.4);
    expect(active()).toHaveLength(1);
    water.update(4);
    expect(active()).toHaveLength(1);
    water.update(0.001);
    expect(active()).toHaveLength(0);
  });

  it('上書きが一周しても、強さ0と期限切れを除いた元の加算順になる', () => {
    const { water, active } = setup();
    for (let i = 0; i < 24; i++) {
      water.ripple(i, 0, 1);
      water.update(0.125);
    }
    water.ripple(24, 0, 1);
    water.ripple(25, 0, 0);
    water.ripple(26, 0, 0.5);
    water.update(2);
    expect(active().map(r => r.x)).toEqual([24, 26, ...Array.from({ length: 16 }, (_, i) => i + 8)]);
  });

  it('長時間泳いでも時刻をシェーダーと同じ単精度で比較する', () => {
    const { water, active } = setup();
    water.update(8192);
    water.ripple(1, 2, 1);
    water.update(4.0001);
    expect(active()).toHaveLength(1);
    water.update(0.001);
    expect(active()).toHaveLength(0);
  });
});
