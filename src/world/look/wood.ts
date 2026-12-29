import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from '../../creatures/fish/light';
import type { Limb } from '../layout';
import { noise } from '../noise';
import { floorHeight, nearPond } from '../terrain';
import { LEVEL_HEAD, SCENE_LOOK, sceneUniforms, type Glow } from './ground';
import { LAYER, type Surfaces } from './surfaces';

/** 幹や枝の表面。節の間をなめらかにつなぎ、こぶとうねりを付ける。折れ口は、ささくれて終わる */
export function limbGeometry({ points, radii, kind }: Limb, salt: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const length = curve.getLength();
  const thick = Math.max(...radii);
  const around = kind === 'trunk' || kind === 'stump' ? 18 : thick > 0.35 ? 10 : 7;
  const steps = Math.max(4, Math.round(length / (thick > 0.6 ? 0.55 : 0.7)));
  const frames = curve.computeFrenetFrames(steps, false);
  const radiusAt = (t: number) => {
    const at = Math.min(radii.length - 1.001, t * (radii.length - 1));
    const i = Math.floor(at);
    return radii[i]! + (radii[i + 1]! - radii[i]!) * (at - i);
  };
  const position: number[] = [];
  const bark: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  // 樹皮の絵は、まわりに整数回だけ繰り返し、継ぎ目を合わせる
  const turns = Math.max(1, Math.round((thick * Math.PI * 2) / 5));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, p);
    const base = radiusAt(t);
    const [N, B] = [frames.normals[i]!, frames.binormals[i]!];
    const floor = floorHeight(p.x, p.z);
    for (let k = 0; k <= around; k++) {
      const a = ((k % around) / around) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      let r = base * (1 + 0.16 * noise(c * 1.4 + salt, t * length * 0.35 + s * 1.4, 90) + 0.09 * noise(c * 3 + salt, t * length * 0.9 + s * 3, 91));
      // 切り株の根元と、立ち木だった幹の根元は、板のように張り出す
      if (kind === 'stump') r *= 1 + 0.35 * (1 - t) ** 3 * (0.6 + 0.4 * Math.sin(a * 5 + salt));
      n.copy(N).multiplyScalar(c).addScaledVector(B, s);
      // 折れ口は、裂けて長さが揃わない
      const edge = i === steps && kind !== 'root' ? 1 : i === 0 && kind === 'trunk' ? -1 : 0;
      const torn = edge * base * (0.5 + 1.1 * noise(c * 4 + salt, s * 4, edge < 0 ? 93 : 92));
      position.push(p.x + n.x * r + frames.tangents[i]!.x * torn, p.y + n.y * r + frames.tangents[i]!.y * torn, p.z + n.z * r + frames.tangents[i]!.z * torn);
      bark.push((k / around) * turns + salt * 0.37, (t * length) / 5 + salt * 0.61, floor, kind === 'root' ? 1 : 0);
      if (i < steps && k < around) {
        const q = i * (around + 1) + k;
        index.push(q, q + 1, q + around + 1, q + 1, q + around + 2, q + around + 1);
      }
    }
  }
  // 両端をふさぐ。片方でも開いていると、面の裏は描かれないので、中から外が透けて見える。
  // 折れ口は樹皮と絵が違うので、縁の点を分ける。太い幹は、朽ちた芯が奥までくぼむ
  const rings = kind === 'trunk' || kind === 'stump' ? [[0.72, 0.25], [0.42, 0.9]] as const : [];
  for (const end of [0, 1]) {
    const inward = frames.tangents[end * steps]!.clone().multiplyScalar(1 - 2 * end);
    const wide = radiusAt(end);
    const middle = curve.getPointAt(end);
    const floor = floorHeight(middle.x, middle.z);
    const rim = end * steps * (around + 1);
    const face = position.length / 3;
    /** 折れ口の点。share は縁が 0、奥が 1 */
    const add = (at: THREE.Vector3, share: number) => {
      position.push(at.x, at.y, at.z);
      n.subVectors(at, middle);
      bark.push(n.dot(frames.normals[end * steps]!) / 5 + salt * 0.37, n.dot(frames.binormals[end * steps]!) / 5, floor, 2 + share);
    };
    const edge = (k: number) => p.fromArray(position, (rim + k) * 3);
    for (let k = 0; k <= around; k++) add(edge(k), 0);
    rings.forEach(([share, deep], j) => {
      for (let k = 0; k <= around; k++) {
        edge(k).sub(middle);
        // 縁のささくれは、奥へ行くほどならす
        const along = p.dot(inward);
        p.addScaledVector(inward, -along).multiplyScalar(share).addScaledVector(inward, along * share * 0.5 + deep * wide).add(middle);
        add(p, (j + 1) / (rings.length + 1));
      }
    });
    add(p.copy(middle).addScaledVector(inward, wide * (rings.length ? 1.3 : 0.7)), 1);
    const hollow = position.length / 3 - 1;
    for (let k = 0; k < around; k++) {
      const [left, right] = [k + 1 - end, k + end];
      for (let j = 0; j < rings.length; j++) {
        const [outer, inner] = [face + j * (around + 1), face + (j + 1) * (around + 1)];
        index.push(outer + left, outer + right, inner + right, outer + left, inner + right, inner + left);
      }
      const last = face + rings.length * (around + 1);
      index.push(last + left, last + right, hollow);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aBark', new THREE.Float32BufferAttribute(bark, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // まわりの継ぎ目で、面の向きを揃える
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i <= steps; i++) {
    const [a, b] = [i * (around + 1), i * (around + 1) + around];
    n.set(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
    normal.setXYZ(a, n.x, n.y, n.z);
    normal.setXYZ(b, n.x, n.y, n.z);
  }
  return geometry;
}

function createWoodMaterial(surfaces: Surfaces, light: Glow): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, sceneUniforms(surfaces, light));
    shader.vertexShader = `attribute vec4 aBark;\nvarying vec4 vBark;\nvarying vec3 vAt;\nvarying vec3 vUp;\n${LEVEL_HEAD}\n${patch(shader.vertexShader, [
      ['#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vUp = normal; vBark = aBark; vLevel = waterAt(vAt.xz);'],
    ])}`;
    shader.fragmentShader = patch(shader.fragmentShader, [
      ['#include <common>', `#include <common>\nvarying vec4 vBark;\n${SCENE_LOOK}`],
      ['#include <map_fragment>', /* glsl */ `
        vec3 up = normalize(vUp);
        vec2 dx = dFdx(vBark.xy), dy = dFdy(vBark.xy);
        Skin skin = skinAt(vBark.xy, dx, dy, ${LAYER.bark}.0);
        float patchy = cloud(vAt.xz * 0.7 + vAt.y * 0.5), tiny = noise(vAt.xz * 3.3 + vAt.y * 2.1);
        vec3 coat = skin.color * mix(0.72, 1.2, patchy) * mix(1.0, 0.72, min(vBark.w, 1.0));
        // 折れ口は、樹皮のない朽ちた木肌。奥ほど暗い
        float cut = step(1.5, vBark.w), inner = clamp(vBark.w - 2.0, 0.0, 1.0);
        vec3 rot = mix(vec3(0.1, 0.066, 0.036), vec3(0.27, 0.19, 0.11), 0.6 * skin.high + 0.4 * tiny) * mix(1.0, 0.14, smoothstep(0.1, 0.85, inner));
        coat = mix(coat, rot, cut);
        // 水に浸かって久しい木は、藻の毛と降り積もった泥に覆われる
        float wet = smoothstep(0.4, -0.6, vAt.y - vLevel);
        float top = smoothstep(0.25, 0.85, up.y + (patchy - 0.5) * 0.9 + (0.5 - skin.high) * 0.4) * wet * (1.0 - 0.7 * cut);
        float moss = smoothstep(0.38, 0.68, patchy * 0.9 + up.y * 0.28) * smoothstep(-0.5, 0.3, up.y) * wet * (1.0 - 0.75 * cut);
        coat = mix(coat, mix(vec3(0.14, 0.12, 0.075), vec3(0.21, 0.18, 0.115), tiny), top * 0.62);
        coat = mix(coat, mix(vec3(0.04, 0.065, 0.016), vec3(0.135, 0.175, 0.048), 0.55 * tiny + 0.45 * skin.high), moss * 0.8);
        coat = mix(coat * vec3(1.6, 1.55, 1.5), coat, wet);
        float foot = smoothstep(-0.2, 1.4, vAt.y - vBark.z);
        diffuseColor.rgb = coat * mix(0.45, 1.0, foot) * mix(0.58, 1.0, smoothstep(-0.9, 0.2, up.y)) * mix(skin.hollow, 1.0, 0.4);
        float soft = max(top, moss);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.86, 0.97, soft);'],
      ['#include <normal_fragment_maps>', /* glsl */ `
        {
          // 樹皮の凹凸を、絵の貼られた向きに合わせて足す
          vec3 q0 = dFdx(vAt), q1 = dFdy(vAt);
          vec3 q1perp = cross(q1, up), q0perp = cross(up, q0);
          vec3 T = q1perp * dx.x + q0perp * dy.x, B = q1perp * dx.y + q0perp * dy.y;
          float most = max(dot(T, T), dot(B, B));
          vec3 fuzz = (vec3(noise(vAt.zy * 8.0), noise(vAt.xz * 8.0), noise(vAt.xy * 8.0)) - 0.5) * moss * 1.2;
          vec3 raised = up + fuzz;
          if (most > 0.0) raised -= (T * skin.lean.x + B * skin.lean.y) * inversesqrt(most) * mix(1.25, 0.45, soft);
          normal = normalize((viewMatrix * vec4(normalize(raised), 0.0)).xyz);
        }`],
      ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= skin.hollow * mix(0.55, 1.0, foot);\nreflectedLight.directDiffuse *= sunWeb(vAt);'],
    ]);
  };
  material.customProgramCacheKey = () => 'wood';
  return material;
}

/** 遠くの木を描かずに済むよう、区画ごとにまとめる */
const PLOT = 60;

/** 倒木、枝、根 */
export function createWood(limbs: readonly Limb[], surfaces: Surfaces, light: Glow): THREE.Mesh[] {
  const material = createWoodMaterial(surfaces, light);
  const plots = new Map<string, Limb[]>();
  for (const limb of limbs) {
    const [x, , z] = limb.points[0]!;
    // 池の倒木は、ひとまとめにする
    const key = nearPond(x, z) ? 'pond' : `${Math.floor(x / PLOT)} ${Math.floor(z / PLOT)}`;
    plots.set(key, [...(plots.get(key) ?? []), limb]);
  }
  return [...plots.values()].map((plot) => {
    const parts = plot.map((l, i) => limbGeometry(l, i));
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    for (const part of parts) part.dispose();
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
}
