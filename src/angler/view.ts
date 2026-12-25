import * as THREE from 'three';
import { CONFIG } from '../config';
import { waterAt } from '../world/terrain';
import { directionOf } from '../core/angles';
import type { Pose } from '../player/swimmer';
import type { Angler } from './angler';
import { createLureBody } from './bodies';
import { LURES } from './lures';

const GLINT_TIME = CONFIG.angling.glintTime;
const SEGMENTS = 18;
/** 糸のきらめきが、口元から走る距離と、光の筋の長さ */
const GLINT_RUN = 8;
const GLINT_LENGTH = 3;
/** 食いついた瞬間に、ルアーが正体を現す演出の秒数 */
const REVEAL_TIME = 0.35;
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

/** 釣り人、竿、糸、正体を現したルアーを描く。食いつくまで、糸はきらめく一瞬しか見せない */
export function createAnglerView(scene: THREE.Scene) {
  const person = figure();
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.22, 1, 7),
    new THREE.MeshStandardMaterial({ color: 0x4a3423, roughness: 0.8 }),
  );
  const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
  const line = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), lineMaterial, SEGMENTS);
  line.frustumCulled = false;
  const bodies = new Map(LURES.map(({ id }) => [id, createLureBody(id)]));
  // 塗装した硬い物らしく、つやを強くして、暗い水中でも色を沈ませない
  const bait = new THREE.Mesh(
    bodies.get('minnow'),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.05, side: THREE.DoubleSide, emissive: 0x2a2a2a }),
  );
  const glint = new THREE.Mesh(
    new THREE.OctahedronGeometry(1).scale(0.12, 1, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  const glintCross = new THREE.Mesh(glint.geometry, glint.material);
  glintCross.rotation.z = Math.PI / 2;
  glint.add(glintCross);
  const all = [person, rod, line, bait, glint];
  scene.add(...all);

  const white = new THREE.Color(0xffffff);
  const slack = new THREE.Color(0xe6f4f0);
  const taut = new THREE.Color(0xffc46b);
  const worn = new THREE.Color(0xff6a4d);
  const end = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  let time = 0;
  /** 正体を現してからの秒数 */
  let shown = 0;

  const stretch = (o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, thickness: number) => {
    axis.subVectors(b, a);
    const length = axis.length();
    o.position.addVectors(a, b).multiplyScalar(0.5);
    o.scale.set(thickness, length, thickness);
    if (length > 1e-6) o.quaternion.setFromUnitVectors(UP, axis.divideScalar(length));
  };

  return (angler: Angler, player: Pose, playerScale: number, camera: THREE.Camera, alpha: number, dt: number) => {
    time += dt;
    const { lure, fight, landed, tip, snagged } = angler;
    shown = snagged ? shown + dt : 0;
    for (const o of all) o.visible = angler.present;
    if (!angler.present) return;

    // 竿先の外側の岸に立ち、水の方を向く
    const { x, z } = angler.foot;
    person.position.copy(angler.foot);
    person.rotation.y = Math.atan2(tip.x - x, tip.z - z);
    // 引いている間は、竿先を震わせる
    const pulling = landed || fight?.reeling;
    const bend = pulling ? Math.sin(time * 31) * 0.12 : 0;
    from.copy(tip).setY(tip.y + bend);
    axis.set(tip.x - x, 0, tip.z - z).normalize();
    to.copy(person.position).addScaledVector(axis, 3.6).setY(person.position.y + 11);
    stretch(rod, to, from, 1);

    // 糸の付け根。食いつく前は獲物の口元、掛かった後はルアーの先
    bait.visible = snagged !== null;
    const reveal = Math.min(1, shown / REVEAL_TIME);
    if (snagged) {
      directionOf(player.yaw, player.pitch, axis);
      end.copy(player.position).addScaledVector(axis, playerScale * 0.46);
      bait.geometry = bodies.get(snagged.lure.id)!;
      // 糸に引かれて、口の横から竿の方へ突き出る
      axis.subVectors(from, end).normalize();
      const size = snagged.scale * (1 + Math.sin(reveal * Math.PI) * 0.6);
      bait.position.copy(end).addScaledVector(axis, size * 0.38);
      bait.lookAt(from);
      bait.scale.setScalar(size);
      end.addScaledVector(axis, size * 0.84);
    } else if (lure) {
      end.lerpVectors(lure.previousPosition, lure.position, alpha);
      end.addScaledVector(directionOf(lure.yaw, lure.pitch, axis), lure.scale * 0.48);
    }
    /** 糸を走る光の、先頭までの距離。光っていなければ負 */
    const gleam = lure && angler.glint > 0 ? (1 - angler.glint / GLINT_TIME) * GLINT_RUN : -1;
    line.visible = snagged !== null || gleam >= 0;
    glint.visible = gleam >= 0 || (snagged !== null && reveal < 1);

    // 緩んでいれば垂れ、張っていればまっすぐ
    // 食いついた直後は、緩んだ糸が跳ね上がって震えながら張る
    const snap = snagged ? Math.exp(-shown * 9) * Math.cos(shown * 45) * 3 : 0;
    const sag = (pulling ? 0 : fight ? (angler.warning ? 0.6 : 3) : 0.8) + snap;
    const at = (t: number, out: THREE.Vector3) => {
      out.lerpVectors(end, from, t);
      out.y -= Math.sin(t * Math.PI) * sag;
      return out;
    };
    if (glint.visible) {
      if (gleam >= 0) at(Math.min(1, gleam / end.distanceTo(from)), glint.position);
      else glint.position.copy(bait.position);
      glint.quaternion.copy(camera.quaternion);
      const far = glint.position.distanceTo(camera.position);
      glint.scale.setScalar(gleam >= 0 ? far * 0.035 * Math.sin((0.25 + (gleam / GLINT_RUN) * 0.75) * Math.PI) : bait.scale.x * 0.6 * (1 - reveal));
    }
    const total = end.distanceTo(from);
    // 口元に近いほど区切りを細かくする
    const a = new THREE.Vector3();
    const b = at(0, new THREE.Vector3());
    for (let i = 0; i < SEGMENTS; i++) {
      a.copy(b);
      at(((i + 1) / SEGMENTS) ** 1.5, b);
      const d = Math.min(a.distanceTo(camera.position), b.distanceTo(camera.position));
      // 遠くでも消えないよう、画面での太さを保つ
      // きらめく間は、どの魚の糸か分かるよう、口元から光の先頭までを細くつなぐ
      const ahead = (((i + 0.5) / SEGMENTS) ** 1.5) * total - gleam;
      const lit = snagged ? 1 : Math.max(ahead < 0 ? 0.55 : 0, 1 - Math.abs(ahead) / GLINT_LENGTH);
      stretch(dummy, a, b, Math.max(0.008, d * 0.0016) * lit);
      dummy.updateMatrix();
      line.setMatrixAt(i, dummy.matrix);
    }
    line.instanceMatrix.needsUpdate = true;
    lineMaterial.color.copy(!snagged ? white : pulling ? taut : slack).lerp(worn, fight?.reeling ? fight.wear : 0);
    // 空中では霧が薄いので、水面の手前にも描かれるようにする
    line.renderOrder = camera.position.y > waterAt(camera.position.x, camera.position.z) ? 1 : 0;
  };
}
