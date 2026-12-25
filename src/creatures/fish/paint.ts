import * as THREE from 'three';

const VERTEX = /* glsl */ `
attribute vec4 aAt;
attribute float aLevel;
varying vec4 vAt;
varying float vLevel;
void main() {
  vAt = aAt;
  vLevel = aLevel;
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * 肌の絵を GPU で描く。始めに一度だけ呼ぶ。
 * pattern は体の片側を平らに開いた型紙で、絵の各点が体のどこにあたるかを aAt と aLevel に持つ。左右で使い回す
 */
export function paintLayers<K extends string>(
  renderer: THREE.WebGLRenderer,
  pattern: THREE.BufferGeometry,
  size: readonly [width: number, height: number],
  layers: Readonly<Record<K, { readonly shader: string; readonly colorSpace: THREE.ColorSpace }>>,
): Record<K, THREE.Texture> {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const mesh = new THREE.Mesh(pattern);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const before = renderer.getRenderTarget();
  const painted = {} as Record<K, THREE.Texture>;
  for (const name of Object.keys(layers) as K[]) {
    const { shader, colorSpace } = layers[name];
    const target = new THREE.WebGLRenderTarget(...size, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()),
      colorSpace,
    });
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: shader, side: THREE.DoubleSide, depthTest: false });
    mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    material.dispose();
    painted[name] = target.texture;
  }
  renderer.setRenderTarget(before);
  pattern.dispose();
  return painted;
}
