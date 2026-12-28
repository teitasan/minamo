import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Layout } from './layout';
import { createDebris } from './look/debris';
import { createPlunges } from './look/falls';
import { createPondFloor, createRiverFloor } from './look/floor';
import { createGroundMaterial } from './look/ground';
import { createLilies } from './look/lilies';
import { paintLevels } from './look/level';
import { waterFog } from './look/optics';
import { createMover } from './look/part';
import { createPlants } from './look/plants';
import { createPlumes } from './look/plumes';
import { lasting, type Bed } from './look/reach';
import { createRocks } from './look/rocks';
import { createShafts } from './look/shafts';
import { createDome } from './look/sky';
import { paintSurfaces } from './look/surfaces';
import { createWaves } from './look/waves';
import { createWood } from './look/wood';
import { createMotes } from './motes';
import type { Sky } from '../rules/day';
import { batches } from '../ui/loading/progress';
import { createObstacles } from './obstacles';
import { SEAWARD } from './estuary/sea';
import { farmShare } from './farm/shape';
import { marshShare } from './marsh/shape';
import { BROOK } from './river/branches';
import { shareAt, tideAt, upperAt } from './river/course';
import { branchSpotOf, riverTiles, spotOf } from './river/map';
import { lakeShare } from './lake/shape';
import { nearPond, waterAt } from './terrain';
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
/** 水の濁りと色合い。渓流は澄み、下流ほど濁って緑がかる。池と中流を 1 とする */
const CLEAR = { ravine: 0.86, low: 1.18, lake: 0.84, brook: 0.8, tide: 1.1, farm: 1.5, marsh: 1.75 } as const;
const HUE = { ravine: new THREE.Color(0.96, 1.04, 1.1), low: new THREE.Color(1.12, 1, 0.8), lake: new THREE.Color(0.9, 1.02, 1.1), brook: new THREE.Color(0.98, 1.04, 1.04), tide: new THREE.Color(1.02, 1.04, 0.98), farm: new THREE.Color(1.62, 1.08, 0.62), marsh: new THREE.Color(1.75, 1.04, 0.46) } as const;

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

const { smoothstep } = THREE.MathUtils;

/** part は、重い仕事を一つずつ進める。終わるたびに、画面を動かす間を置く */
export async function createScenery(renderer: THREE.WebGLRenderer, scene: THREE.Scene, layout: Layout, part: <T>(work: () => T) => Promise<T> = async (work) => work()): Promise<Scenery> {
  const waterColor = new THREE.Color(fogColor);
  const skyColor = new THREE.Color(TONES.sky[0]);
  const deepColor = new THREE.Color(TONES.deep[0]);
  /** 場所の色を付ける前の、深い水の色 */
  const baseDeep = deepColor.clone();
  const sea = { value: new THREE.Vector3(...SEAWARD, 0) };
  const direction = new THREE.Vector3(0, 1, 0);
  const beam = SUN_HIGH.clone();
  const glow: Clock = { value: 1 };
  const fog = waterFog(fogColor, fogDensity);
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
  const tiles = await part(() => {
    const found = riverTiles();
    paintLevels(found);
    return found;
  });
  const waves = createWaves(renderer);
  const outside = { value: 0 };
  const water = createWater({ direction, color: beam, sky: skyColor, deep: deepColor, glow, sea, above: outside }, waves);
  const surfaces = paintSurfaces(renderer);
  const light = { time, glow, web: { value: waves.web }, mottle: { value: surfaces.mottle } };
  const eye = { value: new THREE.Vector3() };
  const motes = createMotes(light);
  const obstacles = createObstacles(layout);
  const mover = createMover();
  const lilies = createLilies({ ...light, mover, eye }, CONFIG.world.width);
  const ground = createGroundMaterial(surfaces, light);
  const beds: Bed[] = [lilies, createPlumes(time, glow), createPlunges(time, glow), lasting([water.pond, water.offshore, ...water.falls, ...createPondFloor(ground, obstacles)])];
  for (const share of batches(tiles, Math.ceil(tiles.length / CONFIG.loading.river))) {
    beds.push(await part(() => lasting(share.flatMap((tile) => [createRiverFloor(tile, ground, obstacles), water.river(tile)]).filter((mesh) => mesh !== null))));
  }
  beds.push(await part(() => lasting([...createRocks(layout.rocks, surfaces, light), ...createWood(layout.limbs, surfaces, light)])));
  beds.push(...(await part(() => createPlants(layout, { ...light, mover, eye }, sun.shadow.getFrustum()))));
  beds.push(...(await part(() => createDebris({ ...light, eye }, obstacles))));
  for (const { meshes, group } of beds) {
    // 配置は頂点とインスタンスに焼き込んである。遠い区画を含む全メッシュの行列は固定。
    for (const mesh of meshes) mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
    if (group) scene.add(group);
    else scene.add(...meshes);
  }
  const dome = createDome({ uTime: time, uSky: { value: skyColor }, uSunDirection: { value: direction }, uSunColor: { value: beam }, uGlow: glow, uSea: sea });
  const inWater = new THREE.Vector3(0, 1, 0);
  const shafts = createShafts({
    toward: { value: inWater }, color: { value: beam }, time, web: light.web, canopy: { value: lilies.canopy }, span: CONFIG.world.width,
  });
  scene.add(dome, shafts, motes.points);

  const mixed = new THREE.Color();
  /** 昼・朝夕・夜の3色を、明るさに合わせて混ぜる */
  const tint = (out: THREE.Color, [day, dusk, night]: readonly [number, number, number], { light, twilight }: Sky) =>
    out.set(night).lerp(mixed.set(day), light).lerp(mixed.set(dusk), twilight * 0.85);

  /** 影の絵の横と縦の向き */
  const hue = new THREE.Color();
  const [across, along, middle] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** 太陽の光は、水面で折れて、真上に近い向きから差す。影の絵の升目に合わせて動かし、影の縁がちらつかないようにする */
  const shine = (at: THREE.Vector3, surface: number) => {
    inWater.set(direction.x / 1.33, 0, direction.z / 1.33);
    inWater.y = Math.sqrt(Math.max(0.05, 1 - inWater.lengthSq()));
    const grid = (SHADE_REACH * 2) / SHADE_SIZE * 8;
    across.crossVectors(THREE.Object3D.DEFAULT_UP, inWater).normalize();
    along.crossVectors(inWater, across);
    const { position } = sun.target;
    middle.set(at.x, surface - waterLevel / 2, at.z);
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
      tint(baseDeep, TONES.deep, sky);
      tint(skyColor, TONES.sky, sky);
      tint(ambient.color, TONES.ambient, sky);
      const { lerp } = THREE.MathUtils;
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
      const { x, z } = position;
      const surface = waterAt(x, z);
      const above = position.y > surface;
      shine(position, surface);
      eye.value.copy(position);
      for (const bed of beds) bed.hide(position, above);
      (dome.material as THREE.ShaderMaterial).uniforms.uAbove!.value = outside.value = above ? 1 : 0;
      fog.color.copy(above ? skyColor : waterColor);
      fog.near = above ? AIR_FOG_DENSITY : fogDensity;
      fog.far = surface;
      deepColor.copy(baseDeep);
      const spot = nearPond(x, z) ? null : spotOf(x, z);
      sea.value.z = spot ? smoothstep(spot[0], 5750, 6420) : 0;
      if (!spot) return;
      // 湖では、そばの川の性格に代えて、湧き水の澄んだ色にする
      const lake = lakeShare(x, z);
      const [marsh, farm] = [marshShare(x, z), farmShare(x, z)];
      // 濁った水は、水の上から見た色も、見上げた水面に映る色も変わる
      deepColor.multiply(hue.setScalar(1).lerp(HUE.farm, farm * 0.7).lerp(HUE.marsh, marsh * 0.8));
      if (above) return;
      const tide = tideAt(spot[0]);
      const at = branchSpotOf(BROOK, x, z);
      const brook = at ? smoothstep(at[0], 326, 296) * smoothstep(Math.abs(at[1]), BROOK.halfAt(at[0]) + 12, BROOK.halfAt(at[0]) + 4) : 0;
      const own = (1 - lake) * (1 - marsh) * (1 - farm) * (1 - tide) * (1 - brook);
      const [steep, , low] = shareAt(spot[0]).map((share) => share * own) as [number, number, number];
      // 上流も、渓流に近い澄んだ水
      const ravine = steep + 0.6 * upperAt(spot[0]) * own;
      fog.near *= 1 + (CLEAR.ravine - 1) * ravine + (CLEAR.low - 1) * low + (CLEAR.lake - 1) * lake
        + (CLEAR.marsh - 1) * marsh + (CLEAR.farm - 1) * farm + (CLEAR.tide - 1) * tide + (CLEAR.brook - 1) * brook;
      fog.color.multiply(hue.setScalar(1).lerp(HUE.ravine, ravine).lerp(HUE.low, low).lerp(HUE.lake, lake).lerp(HUE.brook, brook).lerp(HUE.tide, tide).lerp(HUE.farm, farm).lerp(HUE.marsh, marsh));
    },
  };
}
