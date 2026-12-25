import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Layout } from './layout';
import { createDebris } from './look/debris';
import { createFloor } from './look/floor';
import { createGroundMaterial } from './look/ground';
import { createLilies } from './look/lilies';
import './look/optics';
import { createMover } from './look/part';
import { createPlants } from './look/plants';
import { createPlumes } from './look/plumes';
import { createRocks } from './look/rocks';
import { createShafts } from './look/shafts';
import { createDome } from './look/sky';
import { paintSurfaces } from './look/surfaces';
import { createWaves } from './look/waves';
import { createWood } from './look/wood';
import { createMotes } from './motes';
import type { Sky } from '../rules/day';
import { createObstacles } from './obstacles';
import { createWater } from './water';

const { waterLevel, fogColor, fogDensity } = CONFIG.world;
/** 影を落とす範囲の半分と、影の絵の細かさ */
const SHADE_REACH = 34;
const SHADE_SIZE = 2048;
/** 昼・朝夕・夜の色 */
const TONES = {
  water: [fogColor, 0x4a7470, 0x0c3048],
  deep: [0x125460, 0x2c5054, 0x082436],
  sky: [0xcfeef2, 0xf0a56c, 0x14284a],
  ambient: [0xd8fff6, 0xffd2a6, 0x6f98dc],
} as const;
/** 太陽の色（高いとき、低いとき）と、月の色 */
const SUN_HIGH = new THREE.Color(1.4, 1.25, 0.9);
const SUN_LOW = new THREE.Color(1.7, 0.75, 0.28);
const MOON = new THREE.Color(0.42, 0.55, 0.85);
const AIR_FOG_DENSITY = 0.006;

type Clock = { value: number };

export interface Scenery {
  /** 水底の光の網目の、時計と明るさ */
  readonly light: { readonly time: Clock; readonly glow: Clock; readonly web: { value: THREE.Texture } };
  ripple(x: number, z: number, strength: number): void;
  /** 主人公が水草を押し分ける。reach は届く半径 */
  brush(at: THREE.Vector3, reach: number, velocity: THREE.Vector3): void;
  /** flow は、見ているあたりの水の流れ */
  update(dt: number, flow: THREE.Vector3): void;
  /** 時刻に合わせて、太陽と月、空と水の色を変える */
  setSky(time: number, sky: Sky): void;
  /** 水の中での、日の差す向き。光の来る側を指す */
  readonly sunward: THREE.Vector3;
  /** カメラが水面の上か下かで、霧と背景を切り替える */
  setCamera(position: THREE.Vector3): void;
}

export function createScenery(renderer: THREE.WebGLRenderer, scene: THREE.Scene, layout: Layout): Scenery {
  const waterColor = new THREE.Color(fogColor);
  const skyColor = new THREE.Color(TONES.sky[0]);
  const deepColor = new THREE.Color(TONES.deep[0]);
  const direction = new THREE.Vector3(0, 1, 0);
  const beam = SUN_HIGH.clone();
  const glow: Clock = { value: 1 };
  const fog = new THREE.FogExp2(fogColor, fogDensity);
  scene.fog = fog;
  const ambient = new THREE.HemisphereLight(0xd8fff6, 0x4a5a3c, 2.2);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff4d0, 2.6);
  renderer.shadowMap.enabled = true;
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADE_SIZE, SHADE_SIZE);
  sun.shadow.normalBias = 0.07;
  sun.shadow.bias = -0.0008;
  sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -SHADE_REACH, right: SHADE_REACH, top: SHADE_REACH, bottom: -SHADE_REACH, near: 1, far: 130 });
  scene.add(sun, sun.target);

  const time: Clock = { value: 0 };
  let stale = true;
  const waves = createWaves(renderer);
  const water = createWater({ direction, color: beam, sky: skyColor, deep: deepColor, glow }, waves);
  const surfaces = paintSurfaces(renderer);
  const light = { time, glow, web: { value: waves.web }, mottle: { value: surfaces.mottle } };
  const eye = { value: new THREE.Vector3() };
  const motes = createMotes(light);
  const obstacles = createObstacles(layout);
  const mover = createMover();
  const lilies = createLilies({ ...light, mover, eye }, CONFIG.world.width);
  const beds = [...createPlants(layout, { ...light, mover, eye }), lilies, ...createDebris({ ...light, eye }, obstacles)];
  for (const { meshes } of beds) scene.add(...meshes);
  scene.add(...createFloor(createGroundMaterial(surfaces, light), obstacles));
  scene.add(...createRocks(layout.rocks, surfaces, light), ...createWood(layout.limbs, surfaces, light));
  const dome = createDome({ uTime: time, uSky: { value: skyColor }, uSunDirection: { value: direction }, uSunColor: { value: beam }, uGlow: glow });
  const inWater = new THREE.Vector3(0, 1, 0);
  const shafts = createShafts({
    toward: { value: inWater }, color: { value: beam }, time, web: light.web, canopy: { value: lilies.canopy }, span: CONFIG.world.width,
  });
  scene.add(dome, water.mesh, shafts, motes.points, createPlumes(time, glow));

  const mixed = new THREE.Color();
  /** 昼・朝夕・夜の3色を、明るさに合わせて混ぜる */
  const tint = (out: THREE.Color, [day, dusk, night]: readonly [number, number, number], { light, twilight }: Sky) =>
    out.set(night).lerp(mixed.set(day), light).lerp(mixed.set(dusk), twilight * 0.85);

  /** 影の絵の横と縦の向き */
  const [across, along, middle] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** 太陽の光は、水面で折れて、真上に近い向きから差す。影の絵の升目に合わせて動かし、影の縁がちらつかないようにする */
  const shine = (at: THREE.Vector3) => {
    inWater.set(direction.x / 1.33, 0, direction.z / 1.33);
    inWater.y = Math.sqrt(Math.max(0.05, 1 - inWater.lengthSq()));
    const grid = (SHADE_REACH * 2) / SHADE_SIZE * 8;
    across.crossVectors(THREE.Object3D.DEFAULT_UP, inWater).normalize();
    along.crossVectors(inWater, across);
    const { position } = sun.target;
    middle.set(at.x, waterLevel / 2, at.z);
    position.set(0, 0, 0);
    for (const axis of [across, along, inWater]) position.addScaledVector(axis, Math.round(middle.dot(axis) / grid) * grid);
    sun.position.copy(inWater).multiplyScalar(65).add(sun.target.position);
  };

  return {
    light,
    sunward: inWater,
    setSky(now, sky) {
      const { altitude, light, twilight } = sky;
      tint(waterColor, TONES.water, sky);
      tint(deepColor, TONES.deep, sky);
      tint(skyColor, TONES.sky, sky);
      tint(ambient.color, TONES.ambient, sky);
      const { smoothstep, lerp } = THREE.MathUtils;
      ambient.intensity = lerp(0.85, 1.75, light);
      // 太陽が沈みきって暗くなってから、反対側の月に入れ替える
      const day = smoothstep(altitude, -0.02, 0.25);
      const moon = smoothstep(-altitude, 0.06, 0.3);
      const angle = (now - 0.25) * Math.PI * 2;
      const up = altitude > -0.04 ? 1 : -1;
      direction.set(Math.cos(angle) * up, Math.max(0.06, Math.abs(altitude)), 0.25).normalize();
      if (up > 0) beam.copy(SUN_LOW).lerp(SUN_HIGH, smoothstep(altitude, 0.05, 0.6)).multiplyScalar(day);
      else beam.copy(MOON).multiplyScalar(moon);
      const peak = Math.max(beam.r, beam.g, beam.b, 1e-4);
      sun.color.copy(beam).multiplyScalar(1 / peak);
      sun.intensity = up > 0 ? 3.7 * day : 1.1 * moon;
      glow.value = Math.max(0.12, light * (1 - twilight * 0.35)) + 0.12 * moon;
    },
    ripple: water.ripple,
    brush: mover.brush,
    update(dt, flow) {
      time.value += dt;
      stale = true;
      water.update(dt);
      motes.update(dt, flow);
    },
    setCamera(position) {
      // 描く直前に一度だけ、波を進めて描き直す
      if (stale) waves.render(time.value);
      stale = false;
      shine(position);
      eye.value.copy(position);
      for (const bed of beds) bed.hide(position);
      const above = position.y > waterLevel;
      (dome.material as THREE.ShaderMaterial).uniforms.uAbove!.value = above ? 1 : 0;
      fog.color.copy(above ? skyColor : waterColor);
      fog.density = above ? AIR_FOG_DENSITY : fogDensity;
    },
  };
}
