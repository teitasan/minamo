import * as THREE from 'three';
import { createBody } from './bodies';
import { SPECIES, type SpeciesId } from './species';

export interface Portrait {
  readonly color: string;
  /** まだ食べていない種に使う影絵 */
  readonly shadow: string;
}

const WIDTH = 320;
const HEIGHT = 160;

/** 図鑑に使う横向きの絵。ゲームと同じ形から、開始時に一度だけ描く */
export function drawPortraits(renderer: THREE.WebGLRenderer): Map<SpeciesId, Portrait> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14494d);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(2, 4, 1);
  scene.add(sun, new THREE.HemisphereLight(0xdff7f2, 0x5c7a68, 1.8));
  const camera = new THREE.OrthographicCamera(-0.68, 0.68, 0.34, -0.34, 0.1, 10);
  camera.position.set(3, 0.7, 0.5);
  camera.lookAt(0, 0.02, 0);

  const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide });
  const dark = new THREE.MeshBasicMaterial({ color: 0x0b2f32, side: THREE.DoubleSide });
  renderer.setPixelRatio(1);
  renderer.setSize(WIDTH, HEIGHT, false);
  const draw = (mesh: THREE.Mesh, material: THREE.Material) => {
    mesh.material = material;
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL();
  };

  const portraits = new Map<SpeciesId, Portrait>();
  for (const { id } of SPECIES) {
    const mesh = new THREE.Mesh(createBody(id), lit);
    scene.add(mesh);
    portraits.set(id, { color: draw(mesh, lit), shadow: draw(mesh, dark) });
    scene.remove(mesh);
    mesh.geometry.dispose();
  }
  lit.dispose();
  dark.dispose();
  return portraits;
}
