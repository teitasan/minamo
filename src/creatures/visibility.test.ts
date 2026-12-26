import { BoxGeometry, Frustum, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, OrthographicCamera, Scene, type WebGLRenderer } from 'three';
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
  mesh.castShadow = true;
  cullSchool([mesh]);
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
    const depth = mesh.children[0] as InstancedMesh;
    expect(depth.intersectsFrustum(light.view)).toBe(true);
    mesh.setMatrixAt(1, new Matrix4().identity());
    expect(mesh.intersectsFrustum(eye.view)).toBe(true);
    expect(depth.intersectsFrustum(light.view)).toBe(false);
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

  it('影を先に描いても本体の行列と全パーツの動きを混ぜず、残った個体の順を保つ', () => {
    const input = new InstancedBufferAttribute(new Float32Array(4 * 16), 16);
    const move = new InstancedBufferAttribute(new Float32Array([10, 20, 30, 40]), 1);
    const arch = new InstancedBufferAttribute(Float32Array.from({ length: 16 }, (_, i) => i), 4);
    const part = () => {
      const mesh = new InstancedMesh(new BoxGeometry().setAttribute('aMove', move), new MeshBasicMaterial(), 4);
      mesh.instanceMatrix = input;
      mesh.geometry.setAttribute('aArch', arch);
      mesh.castShadow = true;
      return mesh;
    };
    const body = part(), fin = part();
    [10, -10, 10, -10].forEach((x, i) => body.setMatrixAt(i, new Matrix4().makeTranslation(x, i / 10, 0)));
    const before = input.array.slice();
    cullSchool([body, fin]);
    const scene = new Scene(), group = new Group(), renderer = {} as WebGLRenderer;
    const eye = look(10), sun = look(-10);
    for (const mesh of [body, fin]) {
      expect(mesh.intersectsFrustum(eye.view)).toBe(true);
      const depth = mesh.children[0] as InstancedMesh;
      expect(depth.intersectsFrustum(eye.view)).toBe(false);
    }
    for (const mesh of [body, fin]) {
      const depth = mesh.children[0] as InstancedMesh;
      expect(depth.intersectsFrustum(sun.view)).toBe(true);
      expect(depth.count).toBe(2);
      expect(depth.geometry.getAttribute('aArch').getW(1)).toBe(15);
      expect(depth.geometry.getAttribute('instanceMatrix').getComponent(0, 12)).toBe(-10);
      expect([0, 1].map(i => depth.geometry.getAttribute('aMove').getX(i))).toEqual([20, 40]);
    }
    for (const mesh of [body, fin]) {
      const args = [renderer, scene, eye.camera, mesh.geometry, mesh.material, group] as const;
      mesh.onBeforeRender(...args);
      expect(mesh.count).toBe(2);
      expect(mesh.geometry.getAttribute('aArch').getW(1)).toBe(11);
      expect(mesh.geometry.getAttribute('instanceMatrix').getComponent(0, 12)).toBe(10);
      expect([0, 1].map(i => mesh.geometry.getAttribute('aMove').getX(i))).toEqual([10, 30]);
      mesh.onAfterRender(...args);
      expect(mesh.count).toBe(4);
    }
    expect(input.array).toEqual(before);
    // 次のフレームで途中の個体が視野に入ったら、その個体の姿勢を戻す。
    input.array[16 + 12] = 10;
    for (const mesh of [body, fin]) {
      expect(mesh.intersectsFrustum(eye.view)).toBe(true);
      expect(mesh.instanceMatrix).toBe(input);
      expect([0, 1, 2].map(i => mesh.geometry.getAttribute('aMove').getX(i))).toEqual([10, 20, 30]);
    }
  });
});
