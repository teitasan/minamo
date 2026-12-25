import * as THREE from 'three';
import { CONFIG } from '../config';
import { CAUSTIC_WEB } from './caustics';
import { seeded, type Layout, type Log } from './layout';
import { createMotes } from './motes';
import type { Sky } from '../rules/day';
import { surfaceFlow } from './current';
import { BOUNDS, floorHeight, riffle } from './terrain';
import { createWater } from './water';

const { width, depth, waterLevel, fogColor, fogDensity } = CONFIG.world;
/** 池と川の水底を分けて作る境目の x と、網目の細かさ。両側の網目が揃わないと、境目に隙間が見える */
const SEAM = 80;
const CELL = 1.25;
const SAND = new THREE.Color(0xb59f6b);
const GRAVEL = new THREE.Color(0x9c9a82);
const GRASS = new THREE.Color(0x5f7d3a);
/** 昼・朝夕・夜の色 */
const TONES = {
  water: [fogColor, 0x3b5a55, 0x0b2a3d],
  deep: [0x1c6468, 0x33504f, 0x082333],
  sky: [0xcfeef2, 0xf0a56c, 0x14284a],
  ambient: [0xd8fff6, 0xffd2a6, 0x6f98dc],
} as const;
/** 太陽の色（高いとき、低いとき）と、月の色 */
const SUN_HIGH = new THREE.Color(1.4, 1.25, 0.9);
const SUN_LOW = new THREE.Color(1.7, 0.75, 0.28);
const MOON = new THREE.Color(0.42, 0.55, 0.85);
const AIR_FOG_DENSITY = 0.006;

type Clock = { value: number };

/** 水底に、水面で集まった光の網目を描く */
function addCaustics(material: THREE.MeshStandardMaterial, time: Clock, glow: Clock): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.uniforms.uGlow = glow;
    shader.vertexShader = `varying vec3 vFloor;\nvarying float vFlat;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvFloor = position;\nvFlat = normal.y;',
    );
    shader.fragmentShader = `uniform float uTime;\nuniform float uGlow;\nvarying vec3 vFloor;\nvarying float vFlat;
      ${CAUSTIC_WEB}\n${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float web = causticsAt(vFloor.xz, uTime);
      float under = smoothstep(${waterLevel}.0, ${waterLevel}.0 - 2.0, vFloor.y) * mix(0.35, 1.0, vFloor.y / ${waterLevel}.0);
      totalEmissiveRadiance += vec3(0.75, 0.95, 0.8) * web * under * smoothstep(0.55, 0.95, vFlat) * 0.28 * uGlow;`,
    );
  };
}

/** 水底の一区画 */
function floorTile(minX: number, maxX: number, minZ: number, maxZ: number, material: THREE.Material): THREE.Mesh {
  const [w, d] = [maxX - minX, maxZ - minZ];
  const geometry = new THREE.PlaneGeometry(w, d, Math.round(w / CELL), Math.round(d / CELL))
    .rotateX(-Math.PI / 2)
    .translate(minX + w / 2, 0, minZ + d / 2);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  const up = new THREE.Vector3();
  const color = new THREE.Color();
  const e = 0.4;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const y = floorHeight(x, z);
    position.setY(i, y);
    // 隣の区画と陰影が途切れないよう、面の向きは地形から直接求める
    up.set(floorHeight(x - e, z) - floorHeight(x + e, z), 2 * e, floorHeight(x, z - e) - floorHeight(x, z + e)).normalize();
    normal.setXYZ(i, up.x, up.y, up.z);
    color.copy(SAND);
    if (x > SEAM) color.lerp(GRAVEL, riffle(z));
    color.lerp(GRASS, THREE.MathUtils.smoothstep(y, waterLevel + 0.5, waterLevel + 4)).toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, material);
}

function floor(time: Clock, glow: Clock): THREE.Mesh[] {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  addCaustics(material, time, glow);
  const tiles = [floorTile(-width / 2, SEAM, -depth / 2, depth / 2, material)];
  // 川は長いので、見えない区画を描かずに済むよう分けておく
  const { minZ, maxZ, maxX } = BOUNDS;
  for (let z = minZ; z < maxZ; z += 80) tiles.push(floorTile(SEAM, maxX, z, z + 80, material));
  return tiles;
}

function rocks(layout: Layout): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 2),
    new THREE.MeshStandardMaterial({ color: 0x6d7468, roughness: 0.95, flatShading: true }),
    layout.rocks.length,
  );
  const o = new THREE.Object3D();
  layout.rocks.forEach((rock, i) => {
    o.position.set(...rock.center);
    o.scale.set(...rock.radii);
    o.rotation.set(0, rock.yaw, 0);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  return mesh;
}

function log({ from, to, radius }: Log, material: THREE.Material): THREE.Mesh {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const axis = b.clone().sub(a);
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, axis.length(), 4, 9), material);
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, axis.normalize());
  return mesh;
}

/** 水草。揺れは頂点シェーダーで付け、本数が増えても負荷を抑える。流れのある所では、下流へなびく */
function weeds(layout: Layout, time: Clock): THREE.InstancedMesh {
  const perPatch = 55;
  const random = seeded(11);
  const geometry = new THREE.PlaneGeometry(0.35, 1, 1, 8).translate(0, 0.5, 0);
  const material = new THREE.MeshStandardMaterial({ color: 0x4f8f3e, side: THREE.DoubleSide, roughness: 0.9 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `uniform float uTime;\nattribute vec2 aLean;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      transformed.x *= 1.0 - position.y * 0.7;
      transformed.x += sin(uTime * 1.3 + instanceMatrix[3].x + position.y * 2.5) * position.y * position.y * 0.9;
      transformed.xz += aLean * position.y * position.y;`,
    );
  };
  const mesh = new THREE.InstancedMesh(geometry, material, layout.weeds.length * perPatch);
  const o = new THREE.Object3D();
  const leans = new Float32Array(mesh.count * 2);
  const flow = new THREE.Vector3();
  layout.weeds.forEach((patch, p) => {
    for (let i = 0; i < perPatch; i++) {
      const angle = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * patch.radius;
      const x = patch.x + Math.cos(angle) * r;
      const z = patch.z + Math.sin(angle) * r;
      o.position.set(x, floorHeight(x, z) - 0.2, z);
      o.scale.set(1, 5 + random() * 7, 1);
      o.rotation.set(0, random() * Math.PI, 0);
      o.updateMatrix();
      mesh.setMatrixAt(p * perPatch + i, o.matrix);
      surfaceFlow(x, z, flow).multiplyScalar(1.6).clampLength(0, 4).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -o.rotation.y);
      leans.set([flow.x, flow.z], (p * perPatch + i) * 2);
    }
  });
  geometry.setAttribute('aLean', new THREE.InstancedBufferAttribute(leans, 2));
  // 揺れた先が元の範囲からはみ出すため、画面端で消えないようにする
  mesh.frustumCulled = false;
  return mesh;
}

/** 水面の上から見える太陽と月。まわりに淡い光をまとう */
function createDisc(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.2, 'rgba(255,255,255,1)');
  fade.addColorStop(0.26, 'rgba(255,255,255,0.35)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
  const disc = new THREE.Sprite(material);
  disc.renderOrder = -1;
  return disc;
}

export interface Scenery {
  /** 水底の光の網目の、時計と明るさ */
  readonly light: { readonly time: Clock; readonly glow: Clock };
  ripple(x: number, z: number, strength: number): void;
  /** flow は、見ているあたりの水の流れ */
  update(dt: number, flow: THREE.Vector3): void;
  /** 時刻に合わせて、太陽と月、空と水の色を変える */
  setSky(time: number, sky: Sky): void;
  /** カメラが水面の上か下かで、霧と背景を切り替える */
  setCamera(position: THREE.Vector3): void;
}

export function createScenery(scene: THREE.Scene, layout: Layout): Scenery {
  const waterColor = new THREE.Color(fogColor);
  const skyColor = new THREE.Color(TONES.sky[0]);
  const deepColor = new THREE.Color(TONES.deep[0]);
  const direction = new THREE.Vector3(0, 1, 0);
  const beam = SUN_HIGH.clone();
  const glow: Clock = { value: 1 };
  const fog = new THREE.FogExp2(fogColor, fogDensity);
  scene.fog = fog;
  scene.background = waterColor;
  const ambient = new THREE.HemisphereLight(0xd8fff6, 0x4a5a3c, 2.2);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff4d0, 2.6);
  scene.add(sun);

  const time: Clock = { value: 0 };
  const water = createWater({ direction, color: beam, sky: skyColor, deep: deepColor, glow });
  const motes = createMotes(glow);
  const bark = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 1, flatShading: true });
  scene.add(...floor(time, glow), rocks(layout), weeds(layout, time), water.mesh, motes.points);
  scene.add(...layout.logs.map((l) => log(l, bark)));

  const disc = createDisc();
  scene.add(disc);
  const mixed = new THREE.Color();
  /** 昼・朝夕・夜の3色を、明るさに合わせて混ぜる */
  const tint = (out: THREE.Color, [day, dusk, night]: readonly [number, number, number], { light, twilight }: Sky) =>
    out.set(night).lerp(mixed.set(day), light).lerp(mixed.set(dusk), twilight * 0.85);

  return {
    light: { time, glow },
    setSky(now, sky) {
      const { altitude, light, twilight } = sky;
      tint(waterColor, TONES.water, sky);
      tint(deepColor, TONES.deep, sky);
      tint(skyColor, TONES.sky, sky);
      tint(ambient.color, TONES.ambient, sky);
      const { smoothstep, lerp } = THREE.MathUtils;
      ambient.intensity = lerp(0.9, 2.2, light);
      // 太陽が沈みきって暗くなってから、反対側の月に入れ替える
      const day = smoothstep(altitude, -0.02, 0.25);
      const moon = smoothstep(-altitude, 0.06, 0.3);
      const angle = (now - 0.25) * Math.PI * 2;
      const up = altitude > -0.04 ? 1 : -1;
      direction.set(Math.cos(angle) * up, Math.max(0.06, Math.abs(altitude)), 0.25).normalize();
      if (up > 0) beam.copy(SUN_LOW).lerp(SUN_HIGH, smoothstep(altitude, 0.05, 0.6)).multiplyScalar(day);
      else beam.copy(MOON).multiplyScalar(moon);
      sun.position.copy(direction).multiplyScalar(80);
      const peak = Math.max(beam.r, beam.g, beam.b, 1e-4);
      sun.color.copy(beam).multiplyScalar(1 / peak);
      sun.intensity = up > 0 ? 2.6 * day : 0.9 * moon;
      glow.value = Math.max(0.12, light * (1 - twilight * 0.35)) + 0.12 * moon;
    },
    ripple: water.ripple,
    update(dt, flow) {
      time.value += dt;
      water.update(dt);
      motes.update(dt, flow);
    },
    setCamera(position) {
      const above = position.y > waterLevel;
      disc.visible = above;
      disc.position.copy(direction).multiplyScalar(200).add(position);
      // 低いほど大きく見せる
      disc.scale.setScalar(55 - 15 * THREE.MathUtils.smoothstep(direction.y, 0.1, 0.5));
      disc.material.color.copy(beam).multiplyScalar(0.8);
      scene.background = above ? skyColor : waterColor;
      fog.color.copy(above ? skyColor : waterColor);
      fog.density = above ? AIR_FOG_DENSITY : fogDensity;
    },
  };
}
