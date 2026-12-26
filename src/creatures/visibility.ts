import { Frustum, Matrix4, Sphere, type Camera, type InstancedMesh } from 'three';

/** 頭から尾、ひげや脚、泳ぎでしなる分も含める。 */
export const GIRTH = 1.5;

const ball = new Sphere();
const projection = new Matrix4();
const frustum = new Frustum();

/** 並びを変えず、視野にかかる最後の個体までを描く。 */
function visiblePrefix(mesh: InstancedMesh, view: Pick<Frustum, 'intersectsSphere'>): number {
  const matrix = mesh.instanceMatrix.array;
  for (let i = mesh.count - 1; i >= 0; i--) {
    const offset = i * 16;
    ball.center.fromArray(matrix, offset + 12);
    // 魚の拡大率は全軸共通。遠い水域での丸め誤差にも余裕を取る。
    ball.radius = GIRTH * Math.hypot(matrix[offset]!, matrix[offset + 1]!, matrix[offset + 2]!) + 0.02;
    ball.applyMatrix4(mesh.matrixWorld);
    if (view.intersectsSphere(ball)) return i + 1;
  }
  return 0;
}

/**
 * 群れは毎コマ組み直すため、初回の配置から作った境界球は使えない。
 * Three.js が本体にはカメラ、影には光源の視野を渡す。どちらも、
 * 補間や姿勢の補正を済ませた描画用の行列で調べる。
 */
export function cullSchool(mesh: InstancedMesh): void {
  mesh.intersectsFrustum = (view) => {
    // Three.js は初回の境界球の中心を描画順にも使う。初めて視野に入るまで
    // 計算を遅らせると、同じ群れでも並びが変わり、重なるひれの色が変わる。
    if (mesh.boundingSphere === null) mesh.computeBoundingSphere();
    return visiblePrefix(mesh, view) > 0;
  };
  // 本体のリスト作成と描画の間に影を描く。個体数は各描画の間だけ変える。
  let total = 0;
  const limit = (camera: Camera) => {
    total = mesh.count;
    if (total < 2) return;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
    mesh.count = visiblePrefix(mesh, frustum);
  };
  mesh.onBeforeRender = (_renderer, _scene, camera) => limit(camera);
  mesh.onBeforeShadow = (_renderer, _object, _camera, shadowCamera) => limit(shadowCamera);
  mesh.onAfterRender = mesh.onAfterShadow = () => { mesh.count = total; };
}
