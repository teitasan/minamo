import * as THREE from 'three';
import { seeded } from '../layout';
import { WAVE_TILE } from '../caustics';

const WAVES = 256;
const WEB = 512;
/** 光を追う網目の細かさ */
const GRID = 220;
/** 光が折れて水底へ届くまでのずれの大きさ。浅い所と深い所 */
const FOCUS = [0.2, 0.36] as const;

/** 水面の波と、それが水底に結ぶ光の網目。継ぎ目なく繰り返せる */
export interface Waves {
  /** 面の傾き（rg）と高さ（b） */
  readonly slope: THREE.Texture;
  /** 光の集まり。浅い所（r）と深い所（g）。平らな水面なら 0.25 */
  readonly web: THREE.Texture;
  /** 波を進めて描き直す */
  render(time: number): void;
}

export function createWaves(renderer: THREE.WebGLRenderer): Waves {
  const random = seeded(17);
  // 繰り返せるよう、一枚の中に波の山が整数個入る向きだけを使う。
  // 向きを黄金角でばらけさせないと、網目が四角くそろってしまう
  const terms = Array.from({ length: 26 }, (_, i) => {
    const count = 2.2 + 11 * (i / 25) ** 1.3;
    const angle = i * 2.399963 + (random() - 0.5) * 0.7;
    const [kx, kz] = [Math.round(Math.cos(angle) * count) || 1, Math.round(Math.sin(angle) * count)];
    const k = (Math.hypot(kx, kz) * Math.PI * 2) / WAVE_TILE;
    // 細かい波ほど低い。速さは実物の水の波の比のまま、全体をゆったりさせる
    return `h += wave(p, vec2(${kx}.0, ${kz}.0), ${(0.045 / k ** 1.45).toFixed(5)}, ${(Math.sqrt(9.8 * k) * 0.33).toFixed(4)}, ${(random() * 6.28).toFixed(3)});`;
  });
  const surface = new THREE.WebGLRenderTarget(WAVES, WAVES, {
    type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
  });
  const web = new THREE.WebGLRenderTarget(WEB, WEB, {
    depthBuffer: false, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()),
  });
  const uTime = { value: 0 };
  const swell = new THREE.ShaderMaterial({
    uniforms: { uTime }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vAt;
      vec3 wave(vec2 p, vec2 n, float size, float pace, float shift) {
        float a = 6.2831853 * dot(p, n) - uTime * pace + shift;
        // 山は少し尖り、谷は広い
        return vec3(n * 6.2831853 / ${WAVE_TILE.toFixed(1)} * cos(a) * size, sin(a) * size);
      }
      void main() {
        vec2 p = vAt;
        vec3 h = vec3(0.0);
        ${terms.join('\n        ')}
        gl_FragColor = vec4(h, 1.0);
      }`,
  });
  const gather = (focus: number, channel: number) => new THREE.ShaderMaterial({
    uniforms: { uSlope: { value: surface.texture }, uFocus: { value: focus }, uPick: { value: new THREE.Vector3().setComponent(channel, 1) } },
    depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    vertexShader: /* glsl */ `
      uniform sampler2D uSlope;
      uniform float uFocus;
      varying vec2 vFrom;
      varying vec2 vTo;
      void main() {
        // 絵の外から入ってくる光も拾えるよう、一回り広く追う
        vec2 at = position.xy * 1.3 + 0.5;
        // 水面の傾きの分だけ光が折れ、水底では別の場所に届く
        vec2 to = at - textureLod(uSlope, at, 0.0).rg * uFocus;
        vFrom = at; vTo = to;
        gl_Position = vec4(to * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uPick;
      varying vec2 vFrom;
      varying vec2 vTo;
      float area(vec2 p) { vec2 a = dFdx(p), b = dFdy(p); return abs(a.x * b.y - a.y * b.x); }
      void main() {
        // 同じ量の光が狭い所へ集まるほど、明るい
        float bright = min(area(vFrom) / max(area(vTo), 1e-9), 14.0);
        gl_FragColor = vec4(uPick * bright * 0.25, 1.0);
      }`,
  });
  const camera = new THREE.Camera();
  const [plain, net] = [new THREE.Scene(), new THREE.Scene()];
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), swell);
  sheet.frustumCulled = false;
  plain.add(sheet);
  // 浅い所と深い所は別の色成分に足す。両方描き終えてから一度だけ MSAA を解決し、縮小画像を作る。
  const geometry = new THREE.PlaneGeometry(1, 1, GRID, GRID);
  FOCUS.forEach((focus, channel) => {
    const grid = new THREE.Mesh(geometry, gather(focus, channel));
    grid.frustumCulled = false;
    net.add(grid);
  });
  const before = new THREE.Color();
  return {
    slope: surface.texture,
    web: web.texture,
    render(time) {
      uTime.value = time;
      const target = renderer.getRenderTarget();
      const { autoClear } = renderer;
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.getClearColor(before);
      const alpha = renderer.getClearAlpha();
      renderer.autoClear = false;
      renderer.setRenderTarget(surface);
      renderer.render(plain, camera);
      renderer.setClearColor(0x000000, 1);
      renderer.setRenderTarget(web);
      renderer.clear();
      renderer.render(net, camera);
      renderer.setRenderTarget(target);
      renderer.setClearColor(before, alpha);
      renderer.autoClear = autoClear;
      renderer.shadowMap.autoUpdate = shadows;
    },
  };
}
