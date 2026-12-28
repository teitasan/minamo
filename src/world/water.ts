import * as THREE from 'three';
import { CONFIG } from '../config';
import { WAVE_TILE } from './caustics';
import { surfaceFlow } from './current';
import { bySea, HORIZON, SEA_BOX, SEA_LEVEL, seaInshore, surfAt } from './estuary/sea';
import { FALL_LOOK, fallSheets, fallZone } from './look/falls';
import { SKY_LOOK } from './look/sky';
import type { Waves } from './look/waves';
import { foamAt } from './river/course';
import { CELL as GRID, shown, SIDE, TILE, tileAt, type Tile } from './river/map';
import { floorHeight, nearPond, waterAt } from './terrain';

const { waterLevel } = CONFIG.world;
const MAX_RIPPLES = 24;
/** 池の水面の網目の細かさと、池の側が終わる所 */
const CELL = 5;
const [POND_EDGE, SEAM] = [62.5, 80];

const vertexShader = /* glsl */ `
  attribute vec4 aFlow; // 流れの速さ（x, z）と、水面の傾き（x, z）
  attribute vec4 aLine; // 流れを横切る向きと、沿う向きの位置、白さ、滝の範囲の中か
  attribute vec3 aFall; // 滝らしさ、縁を越えてからの秒数、水の厚み
  varying vec3 vWorld;
  varying vec4 vFlow;
  varying vec4 vLine;
  varying vec3 vFall;
  #include <fog_pars_vertex>
  void main() {
    vFlow = aFlow;
    vLine = aLine;
    vFall = aFall;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform int uRippleCount;
  uniform vec4 uRipples[${MAX_RIPPLES}]; // x, z, 始まった時刻, 強さ
  uniform vec3 uDeep;
  uniform float uAbove; // カメラが水の上にあるか
  uniform sampler2D uSlope;
  uniform sampler2D uWeb;
  varying vec3 vWorld;
  varying vec4 vFlow;
  varying vec4 vLine;
  varying vec3 vFall;
  #include <common>
  #include <fog_pars_fragment>
  ${SKY_LOOK}

  /** 波の傾き。大きさと向きの違う二枚を重ね、繰り返しを目立たなくする */
  vec2 waves(vec2 p) {
    vec2 a = texture2D(uSlope, p / ${WAVE_TILE.toFixed(1)}).rg;
    vec2 b = texture2D(uSlope, mat2(0.29, 0.21, -0.21, 0.29) * p / ${WAVE_TILE.toFixed(1)} + 0.3).rg;
    return a * 0.8 + mat2(0.81, -0.59, 0.59, 0.81) * b * 0.9;
  }

  float hashAt(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(hashAt(i), hashAt(i + vec2(1, 0)), f.x), mix(hashAt(i + vec2(0, 1)), hashAt(i + 1.0), f.x), f.y);
  }

  /** 瀬の白い泡。流れの向き（y）に長く伸びる。white が大きいほど、すき間なく白い */
  float foam(vec2 p, float white) {
    return smoothstep(0.6 - white * 0.42, 0.85 - white * 0.3, noise(p * vec2(1.3, 0.3)) * 0.6 + noise(p * vec2(3.1, 0.8) + 9.0) * 0.4);
  }

  ${FALL_LOOK}

  void main() {
    // 滝は、縁に沿った別の形（look/falls.ts）で描く
    if (vLine.w > 0.12) discard;
    // 模様を流れに乗せて動かす。伸びきる前に、半周期ずらしたもう一枚へ移り替わる
    float phase = fract(uTime * 0.7);
    float speed = length(vFlow.xy), before = phase / 0.7, after = fract(phase + 0.5) / 0.7;
    vec2 early = vWorld.xz - vFlow.xy * before;
    vec2 late = vWorld.xz - vFlow.xy * after;
    float swap = abs(phase * 2.0 - 1.0);
    float rapid = max(smoothstep(3.0, 8.0, speed), min(1.0, vLine.z * 1.6));
    vec2 slope = mix(waves(early), waves(late), swap) * (0.9 + rapid * 2.4);
    float froth = rapid > 0.0 ? mix(foam(vLine.xy - vec2(0.0, speed * before), vLine.z), foam(vLine.xy - vec2(0.0, speed * after), vLine.z), swap) * rapid : 0.0;
    // 泡の白さの濃淡。かたまりの表と陰
    float puff = 0.75;
    if (vFall.x > 0.0) {
      float moment = vFall.y - uTime;
      float fallen = smoothstep(0.0, 0.75, vFall.y);
      float strand = strands(vLine.x, moment);
      float lean = strand - strands(vLine.x + 0.16, moment + 0.02);
      // 縁ではガラスのように澄み、落ちるほど空気を巻き込んで白く砕ける。薄い所は早く砕ける
      float broken = smoothstep(0.62 - fallen * (0.3 + 0.16 * vFall.z), 0.82 - fallen * 0.28, strand);
      float landed = smoothstep(0.55, 1.0, vLine.z) * smoothstep(1.4, 0.3, length(vFlow.zw));
      float boil = churn(vWorld.xz * 0.8, uTime);
      float white = mix(broken * smoothstep(-0.25, 0.12, vFall.y), smoothstep(0.62 - vLine.z * 0.5, 0.8 - vLine.z * 0.32, boil), landed);
      froth = mix(froth, white, vFall.x);
      puff = mix(puff, mix(clamp(0.45 + strand * 0.6 + lean * 2.4, 0.0, 1.0), clamp(boil * 1.5 - 0.1, 0.0, 1.0), landed), vFall.x);
      slope = mix(slope, slope * 0.35 + vec2(lean) * 1.6, vFall.x * (1.0 - landed));
    }
    vec3 spume = mix(vec3(0.44, 0.60, 0.65), vec3(0.95, 0.99, 1.0), puff) * uGlow + uSunColor * 0.05 * puff;
    float crest = 0.0;
    for (int i = 0; i < uRippleCount; i++) {
      vec4 r = uRipples[i];
      float age = uTime - r.z;
      vec2 away = vWorld.xz - r.xy;
      float d = length(away);
      float front = d - age * (2.2 + r.w * 2.0);
      float ring = exp(-front * front * 1.1) * exp(-age * 1.1) * r.w;
      slope += (away / max(d, 0.01)) * sin(front * 4.0) * ring * 0.9;
      crest += cos(front * 4.0) * ring;
    }

    vec3 toFragment = normalize(vWorld - cameraPosition);
    slope += vFlow.zw;
    vec3 up = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 color;
    float alpha;
    // 滝の面は立っているので、面の向きに沿って裏表を見分ける
    bool under = dot(cameraPosition - vWorld, vec3(-vFlow.z, 1.0, -vFlow.w)) < 0.0;
    if (under) {
      // 水中から見上げると、真上の円い範囲だけ外が透け、その外側は水の中を鏡のように映す
      float cosine = dot(toFragment, up);
      vec3 refracted = refract(toFragment, -up, 1.33);
      float window = dot(refracted, refracted) > 0.0 ? 1.0 - (0.02 + 0.98 * pow(1.0 - clamp(refracted.y, 0.0, 1.0), 5.0)) : 0.0;
      vec3 outside = window > 0.0 ? skyAt(normalize(refracted), uTime) : vec3(0.0);
      vec3 mirror = reflect(toFragment, -up);
      // 映るのは、下の方の暗い水と、日の当たった底の照り返し
      vec3 mirrored = uDeep * mix(0.75, 2.3, smoothstep(-0.9, -0.05, mirror.y));
      // 間近では、絵の粗さが見えないようぼかして読む
      vec2 lit = vWorld.xz / 23.0 + mirror.xz * 0.35;
      float shine = mix(textureLod(uWeb, lit, 2.6).g, texture2D(uWeb, lit, 2.5).g, smoothstep(4.0, 14.0, distance(vWorld, cameraPosition)));
      mirrored += uDeep * shine * 1.6 * uGlow;
      color = mix(mirrored, outside, window);
      color += max(crest, 0.0) * 0.35 * uGlow;
      // 下から見た泡は、日に透けて白く光る
      color = mix(color, spume * vec3(0.86, 0.97, 0.96), froth * 0.8);
      alpha = max(mix(0.97, 0.8, window), froth * 0.95);
      if (uAbove > 0.5) {
        // 滝の下の水の外から、縁の水を透かして見た、上の淵の水
        color = mix(uDeep * vec3(1.25, 1.5, 1.35), spume, froth * 0.8);
        alpha = max(0.42, froth * 0.9);
      }
    } else {
      float facing = max(dot(-toFragment, up), 0.0);
      float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
      vec3 bounced = reflect(toFragment, up);
      bounced.y = abs(bounced.y);
      color = mix(uDeep * 0.9, skyAt(bounced, uTime), fresnel) + max(crest, 0.0) * 0.3 * uGlow;
      color = mix(color, spume, froth * 0.92);
      alpha = max(mix(0.62, 0.98, fresnel), froth);
    }
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export interface Water {
  /** 池と、その口の水面 */
  readonly pond: THREE.Mesh;
  /** 川の1区画の水面。水がなければ null */
  river(tile: Tile): THREE.Mesh | null;
  /** 区画の先の、沖の海 */
  readonly offshore: THREE.Mesh;
  /** 滝の水面 */
  readonly falls: readonly THREE.Mesh[];
  /** 水面に輪を広げる。虫の落下、ジャンプ、フェーズ2のルアーの着水で共通に使う。strength は 0〜1 */
  ripple(x: number, z: number, strength: number): void;
  update(dt: number): void;
}

/** 時刻で変わる光。中身を書き換えると、水面にも映る */
export interface WaterLight {
  readonly direction: THREE.Vector3;
  readonly color: THREE.Color;
  readonly sky: THREE.Color;
  readonly deep: THREE.Color;
  readonly glow: { value: number };
  /** 海の開ける向きと、そばに来た度合い */
  readonly sea: { value: THREE.Vector3 };
  /** カメラが水の上なら 1 */
  readonly above: { value: number };
}

export function createWater(light: WaterLight, waves: Waves): Water {
  const ripples = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0));
  // 発生順に詰め直すと、上書きが一周したときに加算順が変わる。元のスロット順で渡す。
  const active = ripples.slice();
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uTime: { value: 0 },
    uRipples: { value: active },
    uRippleCount: { value: 0 },
    uSunDirection: { value: light.direction },
    uSunColor: { value: light.color },
    uSky: { value: light.sky },
    uDeep: { value: light.deep },
    uGlow: light.glow,
    uSea: light.sea,
    uAbove: light.above,
    uSlope: { value: waves.slope },
    uWeb: { value: waves.web },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  // 滝でない水面には aFall を持たせず、0 とみなす
  Object.assign(material.defaultAttributeValues, { aFall: [0, 0, 0] });
  const flow = new THREE.Vector3();
  /** 升目を並べた水面。heightAt は、升目の角の水面の高さ。wet は、水のある升目か */
  const sheet = (minX: number, minZ: number, nx: number, nz: number, cell: number, heightAt: (i: number, j: number) => number, lineAt: (i: number, j: number) => readonly [number, number, number, number], wet: (i: number, j: number) => boolean) => {
    const count = (nx + 1) * (nz + 1);
    const [position, flows, line] = [new Float32Array(count * 3), new Float32Array(count * 4), new Float32Array(count * 4)];
    const cells: number[] = [];
    for (let j = 0, at = 0; j <= nz; j++) {
      for (let i = 0; i <= nx; i++, at++) {
        const [x, z, y] = [minX + i * cell, minZ + j * cell, heightAt(i, j)];
        position.set([x, y, z], at * 3);
        surfaceFlow(x, z, flow);
        const e = 0.6;
        flows.set([flow.x, flow.z, (waterAt(x + e, z) - waterAt(x - e, z)) / (2 * e), (waterAt(x, z + e) - waterAt(x, z - e)) / (2 * e)], at * 4);
        line.set(lineAt(i, j), at * 4);
        if (i < nx && j < nz && wet(i, j)) cells.push(at, at + nx + 1, at + 1, at + nx + 1, at + nx + 2, at + 1);
      }
    }
    if (cells.length === 0) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('aFlow', new THREE.BufferAttribute(flows, 4));
    geometry.setAttribute('aLine', new THREE.BufferAttribute(line, 4));
    geometry.setIndex(cells);
    return new THREE.Mesh(geometry, material);
  };

  let next = 0;
  function collectRipples() {
    // GLSL の highp と同じ単精度で、発生からちょうど4秒の輪も残す。
    const now = Math.fround(uniforms.uTime.value);
    let count = 0;
    for (const r of ripples) {
      if (Math.fround(r.w) > 0 && Math.fround(now - Math.fround(r.z)) <= 4) active[count++] = r;
    }
    uniforms.uRippleCount.value = count;
  }
  return {
    pond: sheet(-POND_EDGE, -POND_EDGE, Math.round((SEAM + POND_EDGE) / CELL * 2), Math.round((POND_EDGE * 4) / CELL), CELL / 2, () => waterLevel,
      (i, j) => [-POND_EDGE + (j * CELL) / 2, -POND_EDGE + (i * CELL) / 2, 0, -1], () => true)!,
    falls: fallSheets().map((geometry) => new THREE.Mesh(geometry, material)),
    offshore: (() => {
      const [x, z] = [SEA_BOX.minX, SEA_BOX.minZ].map((v) => (Math.floor(v / TILE) - 2) * TILE) as [number, number];
      const [nx, nz] = [Math.ceil((SEA_BOX.maxX - x) / TILE) + 2, Math.ceil((SEA_BOX.maxZ + HORIZON - z) / TILE)];
      const mesh = sheet(x, z, nx, nz, TILE, () => SEA_LEVEL, (i, j) => [x + i * TILE, z + j * TILE, 0, 0], (i, j) => {
        const [cx, cz] = [x + (i + 0.5) * TILE, z + (j + 0.5) * TILE];
        return !tileAt(cx, cz) && seaInshore(cx, cz) > 0;
      })!;
      // 区画の外では、水面の高さを測れない。平らな海とする
      (mesh.geometry.getAttribute('aFlow').array as Float32Array).fill(0);
      return mesh;
    })(),
    river(tile) {
      const { level, floor } = tile;
      // 段のある区画だけ、網目を細かくする
      const [low, high] = level.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)] as [number, number], [Infinity, -Infinity] as [number, number]);
      const skip = high - low > 1.2 ? 1 : 2;
      const count = (SIDE - 1) / skip;
      const index = (i: number, j: number) => (j * SIDE + i) * skip;
      const near = nearPond(tile.x + 1, tile.z + 1) || nearPond(tile.x + 1, tile.z + TILE - 1);
      const heightAt = (i: number, j: number) => {
        if (near) return waterAt(tile.x + i * skip * GRID, tile.z + j * skip * GRID);
        // 網目の粗い隣の区画と、縁の高さを揃える
        if (skip === 1 && (i === 0 || i === count) && j % 2 === 1) return (level[index(i, j - 1)]! + level[index(i, j + 1)]!) / 2;
        if (skip === 1 && (j === 0 || j === count) && i % 2 === 1) return (level[index(i - 1, j)]! + level[index(i + 1, j)]!) / 2;
        return level[index(i, j)]!;
      };
      return sheet(tile.x, tile.z, count, count, GRID * skip, heightAt, (i, j) => {
        const k = index(i, j);
        const [s, n] = [tile.s[k]!, tile.n[k]!];
        // 本流のほかの流れの水面は、その線に沿って筋が流れる
        for (const branch of tile.branches) if (branch.speed[k]! > 0) return [branch.n[k]!, branch.s[k]!, 0, 0];
        const [x, z] = [tile.x + i * skip * GRID, tile.z + j * skip * GRID];
        // 波打ち際は、白く砕ける
        if (bySea(x, z) && level[k] === Math.fround(SEA_LEVEL)) return [n, s, surfAt(x, z), 0];
        return [n, s, foamAt(s, n), fallZone(s, n)];
      }, (i, j) => {
        const [x, z] = [tile.x + i * skip * GRID, tile.z + j * skip * GRID];
        if (x < SEAM && z >= -POND_EDGE && z < POND_EDGE) return false;
        // 角のどれかで、底が水面より低い
        for (let v = 0; v <= skip; v++) {
          for (let u = 0; u <= skip; u++) {
            const at = (j * skip + v) * SIDE + i * skip + u;
            if ((near ? floorHeight(x + u * GRID, z + v * GRID) : floor[at]!) < level[at]! + 0.05 && shown(tile, at)) return true;
          }
        }
        return false;
      });
    },
    ripple(x, z, strength) {
      ripples[next]!.set(x, z, uniforms.uTime.value, strength);
      next = (next + 1) % MAX_RIPPLES;
      collectRipples();
    },
    update(dt) {
      uniforms.uTime.value += dt;
      if (uniforms.uRippleCount.value) collectRipples();
    },
  };
}
