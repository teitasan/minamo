import * as THREE from 'three';
import { waterFog } from '../world/look/optics';

export interface Portrait {
  readonly color: string;
  /** まだ食べていない種に使う影絵 */
  readonly shadow: string;
}

/** 真横から見ると形が分かりにくい種の、見せる向き。こちらへ振り向かせる角度、手前へ傾ける角度、大きさ、枠の中で前後にずらす分（体長に対する割合。正が頭の側） */
export type View = readonly [turn: number, tilt: number, size: number, shift?: number];
const SIDE: View = [0, 0, 1];

const WIDTH = 320;
const HEIGHT = 160;
/** 細かい画面でも、ひれの条やうろこが潰れないようにする倍率 */
const SHARPNESS = 2;
/** 枠に収まる、形の高さ（体長に対する割合） */
const TALLEST = 0.54;

/** 図鑑に使う絵を撮る場所。ゲームと同じ形から、開始時に一度だけ撮る */
export interface Studio {
  /** シェーダーを用意する。待つ間も、画面は動かせる */
  warm(shape: THREE.Object3D): Promise<unknown>;
  shoot(shape: THREE.BufferGeometry | THREE.Object3D, view?: View): Portrait;
  close(): void;
}

export function createStudio(renderer: THREE.WebGLRenderer): Studio {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14494d);
  // 濃さ 0 の霧は見た目を変えない。光の数と霧の種類をゲームの景色と揃え、同じシェーダーを使い回すために置く。違うと、全種を2度作ることになる
  scene.fog = waterFog(0x14494d, 0);
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(2, 4, 1);
  // 影を落とす光の数も揃える。撮る形は影を受けないので、絵は変わらない
  sun.castShadow = true;
  sun.shadow.mapSize.set(16, 16);
  sun.shadow.autoUpdate = false;
  scene.add(sun, new THREE.HemisphereLight(0xdff7f2, 0x5c7a68, 1.8));
  const camera = new THREE.OrthographicCamera(-0.68, 0.68, 0.34, -0.34, 0.1, 10);
  camera.position.set(3, 0.7, 0.5);
  camera.lookAt(0, 0.02, 0);

  const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide });
  const dark = new THREE.MeshBasicMaterial({ color: 0x0b2f32, side: THREE.DoubleSide });
  renderer.setPixelRatio(SHARPNESS);
  renderer.setSize(WIDTH, HEIGHT, false);
  const draw = (material: THREE.Material | null) => {
    scene.overrideMaterial = material;
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL();
  };
  const frame = new THREE.Group();
  scene.add(frame);

  return {
    warm: (shape) => renderer.compileAsync(shape, camera, scene),
    shoot(shape, [turn, tilt, size, shift = 0] = SIDE) {
      const model = shape instanceof THREE.BufferGeometry ? new THREE.Mesh(shape, lit) : shape;
      // 針の付いたルアーなど、縦に長い形も枠に収める
      const { min, max } = new THREE.Box3().setFromObject(model);
      frame.scale.setScalar(size * Math.min(1, TALLEST / (max.y - min.y)));
      frame.position.set(0, (-(max.y + min.y) / 2) * frame.scale.y, shift);
      frame.rotation.set(0, turn, -tilt, 'ZYX');
      frame.add(model);
      const portrait = { color: draw(null), shadow: draw(dark) };
      frame.remove(model);
      if (shape instanceof THREE.BufferGeometry) shape.dispose();
      return portrait;
    },
    close() {
      lit.dispose();
      dark.dispose();
    },
  };
}
