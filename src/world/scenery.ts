import * as THREE from 'three';
import { CONFIG } from '../config';
import { seeded, type Layout, type Log } from './layout';
import { createMotes } from './motes';
import { floorHeight } from './terrain';
import { createWater } from './water';

const { width, depth, waterLevel, fogColor, fogDensity } = CONFIG.world;
const SKY = 0xcfeef2;
const AIR_FOG_DENSITY = 0.006;

type Clock = { value: number };

/** 水底に、水面で集まった光の網目を描く */
function addCaustics(material: THREE.MeshStandardMaterial, time: Clock): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `varying vec3 vFloor;\nvarying float vFlat;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvFloor = position;\nvFlat = normal.y;',
    );
    shader.fragmentShader = `uniform float uTime;\nvarying vec3 vFloor;\nvarying float vFlat;
      float causticWeb(vec2 p, float t) {
        float a = sin(p.x + 1.7 * sin(p.y * 0.7 + t * 0.6)) + sin(p.y * 1.1 + 1.5 * sin(p.x * 0.8 - t * 0.5));
        return pow(1.0 - min(abs(a) * 0.5, 1.0), 7.0);
      }\n${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float web = causticWeb(vFloor.xz * 0.9, uTime) + causticWeb(vFloor.zx * 1.3 + 7.0, uTime * 1.2);
      float under = smoothstep(${waterLevel}.0, ${waterLevel}.0 - 2.0, vFloor.y) * mix(0.35, 1.0, vFloor.y / ${waterLevel}.0);
      totalEmissiveRadiance += vec3(0.75, 0.95, 0.8) * web * under * smoothstep(0.55, 0.95, vFlat) * 0.28;`,
    );
  };
}

function floor(time: Clock): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(width, depth, 110, 110).rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    position.setY(i, floorHeight(position.getX(i), position.getZ(i)));
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xb59f6b, roughness: 1 });
  addCaustics(material, time);
  return new THREE.Mesh(geometry, material);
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

/** 水草。揺れは頂点シェーダーで付け、本数が増えても負荷を抑える。 */
function weeds(layout: Layout, time: Clock): THREE.InstancedMesh {
  const perPatch = 55;
  const random = seeded(11);
  const geometry = new THREE.PlaneGeometry(0.35, 1, 1, 8).translate(0, 0.5, 0);
  const material = new THREE.MeshStandardMaterial({ color: 0x4f8f3e, side: THREE.DoubleSide, roughness: 0.9 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      transformed.x *= 1.0 - position.y * 0.7;
      transformed.x += sin(uTime * 1.3 + instanceMatrix[3].x + position.y * 2.5) * position.y * position.y * 0.9;`,
    );
  };
  const mesh = new THREE.InstancedMesh(geometry, material, layout.weeds.length * perPatch);
  const o = new THREE.Object3D();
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
    }
  });
  // 揺れた先が元の範囲からはみ出すため、画面端で消えないようにする
  mesh.frustumCulled = false;
  return mesh;
}

export interface Scenery {
  ripple(x: number, z: number, strength: number): void;
  update(dt: number): void;
  /** カメラが水面の上か下かで、霧と背景を切り替える */
  setCameraHeight(y: number): void;
}

export function createScenery(scene: THREE.Scene, layout: Layout): Scenery {
  const waterColor = new THREE.Color(fogColor);
  const skyColor = new THREE.Color(SKY);
  const fog = new THREE.FogExp2(fogColor, fogDensity);
  scene.fog = fog;
  scene.background = waterColor;
  scene.add(new THREE.HemisphereLight(0xd8fff6, 0x4a5a3c, 2.2));
  const sun = new THREE.DirectionalLight(0xfff4d0, 2.6);
  sun.position.set(30, 80, 20);
  scene.add(sun);

  const time: Clock = { value: 0 };
  const water = createWater(sun.position, skyColor);
  const motes = createMotes();
  const bark = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 1, flatShading: true });
  scene.add(floor(time), rocks(layout), weeds(layout, time), water.mesh, motes.points);
  scene.add(...layout.logs.map((l) => log(l, bark)));

  return {
    ripple: water.ripple,
    update(dt) {
      time.value += dt;
      water.update(dt);
      motes.update(dt);
    },
    setCameraHeight(y) {
      const above = y > waterLevel;
      scene.background = above ? skyColor : waterColor;
      fog.color.copy(above ? skyColor : waterColor);
      fog.density = above ? AIR_FOG_DENSITY : fogDensity;
    },
  };
}
