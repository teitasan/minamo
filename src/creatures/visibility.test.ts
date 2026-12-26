import { BoxGeometry, Frustum, Group, InstancedMesh, Matrix4, MeshBasicMaterial, OrthographicCamera, Scene, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { cullSchool } from './visibility';

function look(x: number) {
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  camera.position.set(x, 0, 10);
  camera.updateMatrixWorld();
  const view = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  return { camera, view };
}

function school() {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2);
  mesh.setMatrixAt(0, new Matrix4().makeTranslation(-10, 0, 0));
  mesh.setMatrixAt(1, new Matrix4().makeTranslation(10, 0, 0));
  cullSchool(mesh);
  return mesh;
}

describe('群れの本体と影', () => {
  it('初回に画面外にいても、並べ替え用の中心は初回の配置から決める', () => {
    const mesh = school();
    mesh.count = 1;
    expect(mesh.intersectsFrustum(look(0).view)).toBe(false);
    expect(mesh.boundingSphere?.center.x).toBe(-10);
    mesh.setMatrixAt(0, new Matrix4().identity());
    expect(mesh.intersectsFrustum(look(0).view)).toBe(true);
    expect(mesh.boundingSphere?.center.x).toBe(-10);
  });

  it('カメラに映らず水底に影を落とすときも、逆のときも別々に判定する', () => {
    const mesh = school();
    const eye = look(0), light = look(10);
    expect(mesh.intersectsFrustum(eye.view)).toBe(false);
    expect(mesh.intersectsFrustum(light.view)).toBe(true);
    mesh.setMatrixAt(1, new Matrix4().identity());
    expect(mesh.intersectsFrustum(eye.view)).toBe(true);
    expect(mesh.intersectsFrustum(light.view)).toBe(false);
  });

  it('ひれが視野の端に届く大きさと親の移動を反映し、使い終えた個体は無視する', () => {
    const mesh = school();
    mesh.count = 1;
    expect(mesh.intersectsFrustum(look(10).view)).toBe(false);
    mesh.setMatrixAt(0, new Matrix4().makeScale(2, 2, 2).setPosition(3.9, 0, 0));
    expect(mesh.intersectsFrustum(look(0).view)).toBe(true);
    mesh.position.x = 1;
    mesh.updateMatrixWorld();
    expect(mesh.intersectsFrustum(look(0).view)).toBe(false);
  });

  it('影を先に描いても、次の本体と影に必要な個体数と並びを保つ', () => {
    const mesh = school();
    const before = mesh.instanceMatrix.array.slice();
    const scene = new Scene(), group = new Group();
    const renderer = {} as WebGLRenderer;
    const eye = look(10).camera, sun = look(-10).camera;
    const part = [mesh.geometry, mesh.material, group] as const;
    mesh.onBeforeShadow(renderer, scene, eye, sun, ...part);
    expect(mesh.count).toBe(1);
    mesh.onAfterShadow(renderer, scene, eye, sun, ...part);
    expect(mesh.count).toBe(2);
    mesh.onBeforeRender(renderer, scene, eye, ...part);
    expect(mesh.count).toBe(2);
    mesh.onAfterRender(renderer, scene, eye, ...part);
    mesh.onBeforeRender(renderer, scene, sun, ...part);
    expect(mesh.count).toBe(1);
    mesh.onAfterRender(renderer, scene, sun, ...part);
    expect(mesh.count).toBe(2);
    expect(mesh.instanceMatrix.array).toEqual(before);
  });
});
