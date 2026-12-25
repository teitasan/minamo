import * as THREE from 'three';

/**
 * 体のぬめりに映り込む、水中の景色。
 * 真上には水面の明るい窓があり、その外は水の色、下は暗い水底になる。
 */
export function createSurroundings(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      varying vec3 vWay;
      void main() {
        vec3 way = normalize(vWay);
        float wave = sin(way.x * 17.0 + sin(way.z * 11.0) * 1.6) * sin(way.z * 15.0 + 1.0);
        vec3 water = mix(vec3(0.012, 0.03, 0.022), vec3(0.03, 0.13, 0.14), smoothstep(-0.7, 0.25, way.y));
        // 水面より上は、真上の円い窓からだけ見える
        float window = smoothstep(0.6, 0.76, way.y + wave * 0.035);
        vec3 light = mix(water, vec3(1.5, 1.9, 1.8), window);
        light += vec3(4.0, 3.6, 2.6) * smoothstep(0.965, 0.99, dot(way, normalize(vec3(0.3, 0.9, 0.25))) + wave * 0.006);
        gl_FragColor = vec4(light, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 24), material);
  scene.add(dome);
  const generator = new THREE.PMREMGenerator(renderer);
  const { texture } = generator.fromScene(scene, 0.02);
  generator.dispose();
  dome.geometry.dispose();
  material.dispose();
  return texture;
}
