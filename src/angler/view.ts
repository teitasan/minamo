import * as THREE from 'three';
import { CONFIG } from '../config';
import { directionOf } from '../core/angles';
import type { Pose } from '../player/swimmer';
import { floorHeight } from '../world/terrain';
import type { Angler } from './angler';

const { waterLevel, width } = CONFIG.world;
const SEGMENTS = 18;
/** 針が光る間隔と長さ（秒） */
const GLINT_EVERY = 2.4;
const GLINT_TIME = 0.35;
const UP = new THREE.Vector3(0, 1, 0);

/** 岸に立つ釣り人。1 = 10cm なので、背丈は17ほど */
function figure(): THREE.Group {
  const group = new THREE.Group();
  const part = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  for (const side of [-1, 1]) {
    part(new THREE.CapsuleGeometry(0.75, 6.5, 3, 7), 0x3d4a5c, side * 1, 4, 0);
    // 両腕を前へ出し、竿を握る
    part(new THREE.CapsuleGeometry(0.5, 4.2, 3, 7), 0xb4653f, side * 1.3, 11.4, 1.9).rotation.set(1.25, 0, side * -0.35);
  }
  part(new THREE.CapsuleGeometry(1.8, 3.6, 3, 8), 0xb4653f, 0, 10.6, 0);
  part(new THREE.SphereGeometry(1.25, 10, 8), 0xd9a784, 0, 15.2, 0);
  part(new THREE.ConeGeometry(2.6, 1.4, 12), 0xd8c07a, 0, 16.6, 0);
  return group;
}

/** 釣り人、竿、糸、針を描く。mouth は針の掛かった口の位置 */
export function createAnglerView(scene: THREE.Scene) {
  const person = figure();
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.22, 1, 7),
    new THREE.MeshStandardMaterial({ color: 0x4a3423, roughness: 0.8 }),
  );
  const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
  const line = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), lineMaterial, SEGMENTS);
  line.frustumCulled = false;
  const hook = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.022, 6, 12, Math.PI * 1.3).rotateY(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xdfe6ea, metalness: 0.6, roughness: 0.25, emissive: 0x8a979c }),
  );
  const glint = new THREE.Mesh(
    new THREE.OctahedronGeometry(1).scale(0.12, 1, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  const glintCross = new THREE.Mesh(glint.geometry, glint.material);
  glintCross.rotation.z = Math.PI / 2;
  glint.add(glintCross);
  const all = [person, rod, line, hook, glint];
  scene.add(...all);

  const slack = new THREE.Color(0xe6f4f0);
  const taut = new THREE.Color(0xffc46b);
  const worn = new THREE.Color(0xff6a4d);
  const end = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  let time = 0;

  const stretch = (o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, thickness: number) => {
    axis.subVectors(b, a);
    const length = axis.length();
    o.position.addVectors(a, b).multiplyScalar(0.5);
    o.scale.set(thickness, length, thickness);
    if (length > 1e-6) o.quaternion.setFromUnitVectors(UP, axis.divideScalar(length));
  };

  return (angler: Angler, player: Pose, playerScale: number, camera: THREE.Camera, alpha: number, dt: number) => {
    time += dt;
    const { lure, fight, landed, tip } = angler;
    for (const o of all) o.visible = angler.present;
    if (!angler.present) return;

    // 竿先の外側の岸に立ち、水の方を向く
    const alongX = Math.abs(tip.x) > Math.abs(tip.z);
    const shore = width / 2 - 1;
    const x = alongX ? Math.sign(tip.x) * shore : tip.x;
    const z = alongX ? tip.z : Math.sign(tip.z) * shore;
    person.position.set(x, floorHeight(x, z), z);
    person.rotation.y = Math.atan2(tip.x - x, tip.z - z);
    // 引いている間は、竿先を震わせる
    const pulling = landed || fight?.reeling;
    const bend = pulling ? Math.sin(time * 31) * 0.12 : 0;
    from.copy(tip).setY(tip.y + bend);
    axis.set(tip.x - x, 0, tip.z - z).normalize();
    to.copy(person.position).addScaledVector(axis, 3.6).setY(person.position.y + 11);
    stretch(rod, to, from, 1);

    if (lure) {
      end.lerpVectors(lure.previousPosition, lure.position, alpha);
      directionOf(lure.yaw, lure.pitch, axis);
      hook.position.copy(end).addScaledVector(axis, lure.scale * 0.05);
      hook.position.y -= lure.scale * (lure.species.id === 'insect' ? 0.12 : 0.2);
      hook.rotation.set(0, lure.yaw, 0);
      hook.scale.setScalar(Math.max(0.7, lure.scale));
      end.addScaledVector(axis, lure.scale * 0.48);
    } else {
      directionOf(player.yaw, player.pitch, axis);
      end.copy(player.position).addScaledVector(axis, playerScale * 0.48);
    }
    hook.visible = lure !== null;
    const shine = (time % GLINT_EVERY) / GLINT_TIME;
    glint.visible = lure !== null && shine < 1;
    if (glint.visible) {
      glint.position.copy(hook.position);
      glint.quaternion.copy(camera.quaternion);
      glint.scale.setScalar(Math.sin(shine * Math.PI) * 0.34 * Math.max(0.8, hook.scale.x));
    }

    // 緩んでいれば垂れ、張っていればまっすぐ
    const sag = pulling ? 0 : fight ? (angler.warning ? 0.6 : 3) : 0.8;
    const at = (t: number, out: THREE.Vector3) => {
      out.lerpVectors(end, from, t);
      out.y -= Math.sin(t * Math.PI) * sag;
      return out;
    };
    // 口元に近いほど区切りを細かくする
    const a = new THREE.Vector3();
    const b = at(0, new THREE.Vector3());
    for (let i = 0; i < SEGMENTS; i++) {
      a.copy(b);
      at(((i + 1) / SEGMENTS) ** 1.5, b);
      const d = Math.min(a.distanceTo(camera.position), b.distanceTo(camera.position));
      // 遠くでも消えないよう、画面での太さを保つ
      stretch(dummy, a, b, Math.max(0.008, d * (fight || landed ? 0.0016 : 0.0008)));
      dummy.updateMatrix();
      line.setMatrixAt(i, dummy.matrix);
    }
    line.instanceMatrix.needsUpdate = true;
    lineMaterial.color.copy(pulling ? taut : slack).lerp(worn, fight?.reeling ? fight.wear : 0);
    lineMaterial.opacity = fight || landed ? 1 : 0.55;
    // 空中では霧が薄いので、水面の手前にも描かれるようにする
    line.renderOrder = camera.position.y > waterLevel ? 1 : 0;
  };
}
