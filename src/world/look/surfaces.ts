import * as THREE from 'three';

/** 地面や岩に使う、継ぎ目なく繰り返せる質感の絵。始めに一度だけ GPU で描く */
export interface Surfaces {
  /** 色と、高さ（a） */
  readonly color: THREE.Texture;
  /** 面の傾き（rg）、粗さ（b）、くぼみの明るさ（a） */
  readonly relief: THREE.Texture;
  /** まだらな濃淡。雲のような濃淡（r）と、なめらかな乱れ（g） */
  readonly mottle: THREE.Texture;
}

/** まだらな濃淡の絵が、一枚で覆う広さ */
const MOTTLE_SPAN = 32;
/** 濃淡を絵から読む。同じ模様を画素ごとに計算し直すより、ずっと軽い */
export const MOTTLE = /* glsl */ `
uniform sampler2D uMottle;
float cloud(vec2 p) { return texture2D(uMottle, p / ${MOTTLE_SPAN}.0).r; }
float noise(vec2 p) { return texture2D(uMottle, p / ${MOTTLE_SPAN}.0).g; }
`;

export const LAYER = { sand: 0, gravel: 1, mud: 2, rock: 3, bark: 4, litter: 5 } as const;
const SIZE = 1024;

/** 繰り返せる乱れ。p は格子の番号、n は一周の格子の数 */
export const TILING = /* glsl */ `
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 dice(vec2 cell, float n, float salt) {
  return vec3(pcg(uvec3(ivec3(ivec2(mod(cell, n)), int(salt) + 17)))) / 4294967295.0;
}
float wave(vec2 p, float n, float salt) {
  vec2 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(dice(i, n, salt).x, dice(i + vec2(1, 0), n, salt).x, f.x),
             mix(dice(i + vec2(0, 1), n, salt).x, dice(i + vec2(1, 1), n, salt).x, f.x), f.y);
}
/** 縦と横で、格子の数が違う乱れ */
float wave2(vec2 p, vec2 n, float salt) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  #define AT(d) (vec3(pcg(uvec3(ivec3(ivec2(mod(i + d, n)), int(salt))))) / 4294967295.0).x
  return mix(mix(AT(vec2(0, 0)), AT(vec2(1, 0)), f.x), mix(AT(vec2(0, 1)), AT(vec2(1, 1)), f.x), f.y);
}
/** 0〜1。u は 0〜1 の絵の位置、n は一番粗い格子の数 */
float cloudy(vec2 u, float n, int octaves, float salt) {
  float sum = 0.0, size = 0.5, total = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += wave(u * n + float(i) * 0.37, n, salt + float(i)) * size;
    total += size; size *= 0.5; n *= 2.0;
  }
  return sum / total;
}
/** いちばん近い核までの距離と、その次との差、核ごとの乱数 */
vec3 cells(vec2 p, float n, float salt) {
  vec2 i = floor(p);
  float near = 9.0, next = 9.0, id = 0.0;
  for (float y = -1.0; y <= 1.0; y++) for (float x = -1.0; x <= 1.0; x++) {
    vec2 c = i + vec2(x, y);
    vec3 r = dice(c, n, salt);
    float d = length(c + 0.15 + r.xy * 0.7 - p);
    if (d < near) { next = near; near = d; id = r.z; }
    else next = min(next, d);
  }
  return vec3(near, next - near, id);
}
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`;

/** それぞれの質感。look は、u の位置の色と高さ（0〜1）を返す。rough は粗さ */
const PAINTERS: Readonly<Record<keyof typeof LAYER, { readonly look: string; readonly rough: number; readonly steep: number }>> = {
  sand: {
    rough: 0.92, steep: 0.05,
    look: /* glsl */ `
      vec2 bend = vec2(cloudy(u, 5.0, 3, 1.0), cloudy(u, 5.0, 3, 9.0)) - 0.5;
      // 流れのつけた、ゆるい砂紋
      float phase = (u.y * 13.0 + u.x * 2.0) * 6.28318 + bend.x * 13.0;
      float ripple = 0.5 + 0.5 * sin(phase + 0.5 * sin(phase));
      ripple *= smoothstep(0.35, 0.65, cloudy(u, 4.0, 2, 21.0)) * 0.7 + 0.3;
      float grain = wave(u * 512.0, 512.0, 3.0);
      float coarse = wave(u * 230.0, 230.0, 4.0);
      vec3 speck = dice(floor(u * 420.0), 420.0, 5.0);
      vec3 color = mix(vec3(0.33, 0.265, 0.17), vec3(0.50, 0.42, 0.29), 0.35 * ripple + 0.35 * grain + 0.3 * cloudy(u, 7.0, 4, 30.0));
      color = mix(color, vec3(0.72, 0.66, 0.55), step(0.965, speck.x) * 0.7);
      color = mix(color, vec3(0.10, 0.085, 0.07), step(0.955, speck.y) * 0.75);
      return vec4(color, 0.25 + 0.42 * ripple + 0.06 * grain + 0.035 * coarse);`,
  },
  gravel: {
    rough: 0.7, steep: 0.085,
    look: /* glsl */ `
      float grain = wave(u * 420.0, 420.0, 40.0);
      vec4 best = vec4(mix(vec3(0.20, 0.165, 0.11), vec3(0.36, 0.30, 0.20), grain), 0.10 + 0.06 * grain);
      // 大きい石ほど、小さい石の上に顔を出す
      for (int k = 0; k < 4; k++) {
        float n = k == 0 ? 44.0 : k == 1 ? 27.0 : k == 2 ? 17.0 : 9.0;
        float base = k == 0 ? 0.05 : k == 1 ? 0.12 : k == 2 ? 0.17 : 0.2;
        float share = k == 0 ? 0.95 : k == 1 ? 0.85 : k == 2 ? 0.62 : 0.4;
        vec2 p = u * n, i = floor(p);
        for (float y = -1.0; y <= 1.0; y++) for (float x = -1.0; x <= 1.0; x++) {
          vec2 c = i + vec2(x, y);
          vec3 r = dice(c, n, 50.0 + float(k)), q = dice(c, n, 60.0 + float(k)), s = dice(c, n, 70.0 + float(k));
          if (r.z > share) continue;
          vec2 d = spin(q.x * 6.28318) * (p - c - 0.2 - r.xy * 0.6);
          d *= vec2(1.0, mix(1.05, 1.65, q.y)) / mix(0.36, 0.6, q.z);
          // 角の取れた、少しいびつな石
          float a = atan(d.y, d.x);
          float round_ = length(d) * (1.0 + 0.09 * sin(a * 2.0 + s.x * 6.0) + 0.06 * sin(a * 3.0 + s.y * 6.0));
          if (round_ > 1.0) continue;
          float dome = pow(1.0 - round_ * round_ * round_, 0.55);
          float h = base + dome * (0.18 + 0.52 / n * 7.0) * mix(0.7, 1.0, s.z);
          if (h < best.a) continue;
          vec3 tone = s.x < 0.3 ? vec3(0.27, 0.27, 0.25) : s.x < 0.55 ? vec3(0.38, 0.33, 0.25) : s.x < 0.72 ? vec3(0.17, 0.175, 0.17) : s.x < 0.86 ? vec3(0.47, 0.44, 0.38) : s.x < 0.95 ? vec3(0.35, 0.22, 0.15) : vec3(0.60, 0.58, 0.53);
          float mottle = wave(u * 160.0 + s.y * 40.0, 160.0, 80.0), vein = smoothstep(0.06, 0.0, abs(d.y * 0.8 + 0.3 * sin(d.x * 2.0) - s.z + 0.5)) * step(0.7, s.y);
          tone *= mix(0.78, 1.2, mottle) * mix(0.82, 1.12, s.z);
          tone = mix(tone, vec3(0.58, 0.55, 0.5), vein * 0.5);
          best = vec4(tone * mix(0.5, 1.0, smoothstep(0.0, 0.5, dome)), h);
        }
      }
      return best;`,
  },
  mud: {
    rough: 0.97, steep: 0.05,
    look: /* glsl */ `
      float soft = cloudy(u, 6.0, 5, 90.0), fine = cloudy(u, 60.0, 3, 95.0);
      vec3 color = mix(vec3(0.115, 0.095, 0.058), vec3(0.235, 0.20, 0.125), 0.55 * soft + 0.45 * fine);
      float h = 0.32 + 0.3 * soft + 0.13 * fine;
      // 底の生き物が掘った穴と、まわりに吹き上げた土
      for (int k = 0; k < 2; k++) {
        float n = k == 0 ? 9.0 : 16.0;
        vec2 p = u * n, i = floor(p);
        for (float y = -1.0; y <= 1.0; y++) for (float x = -1.0; x <= 1.0; x++) {
          vec3 r = dice(i + vec2(x, y), n, 100.0 + float(k));
          if (r.z > 0.22) continue;
          float d = length(i + vec2(x, y) + 0.2 + r.xy * 0.6 - p) / (0.10 + 0.22 * r.z);
          float mound = exp(-d * d * 0.55) * 0.2, hole = smoothstep(0.42, 0.2, d);
          h += mound - hole * 0.35;
          color = mix(color * (1.0 + mound * 1.2), vec3(0.03, 0.026, 0.018), hole);
        }
      }
      // 朽ちた植物のかけら
      for (int k = 0; k < 3; k++) {
        float n = 26.0 + 15.0 * float(k);
        vec2 p = u * n, i = floor(p);
        for (float y = -1.0; y <= 1.0; y++) for (float x = -1.0; x <= 1.0; x++) {
          vec3 r = dice(i + vec2(x, y), n, 110.0 + float(k)), q = dice(i + vec2(x, y), n, 120.0 + float(k));
          if (r.z > 0.3) continue;
          vec2 d = spin(q.x * 6.283) * (p - i - vec2(x, y) - 0.2 - r.xy * 0.6);
          d.y += d.x * d.x * (q.z - 0.5) * 1.5;
          float bit = smoothstep(1.0, 0.75, max(abs(d.x) / mix(0.12, 0.6, q.y), abs(d.y) / mix(0.03, 0.075, q.z)));
          color = mix(color, mix(vec3(0.05, 0.035, 0.02), vec3(0.30, 0.22, 0.11), q.z), bit * 0.8);
          h += bit * 0.03;
        }
      }
      return vec4(color, h);`,
  },
  rock: {
    rough: 0.88, steep: 0.13,
    look: /* glsl */ `
      vec2 bend = vec2(cloudy(u, 4.0, 4, 130.0), cloudy(u, 4.0, 4, 137.0)) - 0.5;
      // 割れて欠けた面が重なり合う、ごつごつした岩肌
      float h = 0.0, size = 0.5, n = 4.0;
      for (int i = 0; i < 6; i++) {
        float w = wave((u + bend * 0.1) * n + 0.3 * float(i), n, 140.0 + float(i));
        h += (i < 3 ? 1.0 - abs(w * 2.0 - 1.0) : w) * size;
        size *= 0.52; n *= 2.0;
      }
      float big = cloudy(u + bend * 0.05, 4.0, 5, 145.0), fine = cloudy(u, 90.0, 3, 150.0);
      // 欠けた面の段差
      vec3 chip = cells((u + bend * 0.16) * 9.0, 9.0, 170.0);
      h = h * 0.62 + chip.z * 0.17 + fine * 0.12;
      // ひびは、ところどころにだけ走る
      vec3 a = cells((u + bend * 0.22) * 4.0, 4.0, 171.0);
      float crack = smoothstep(0.045, 0.0, a.y) * smoothstep(0.5, 0.64, cloudy(u, 5.0, 3, 175.0));
      h -= 0.3 * crack;
      vec3 color = mix(vec3(0.135, 0.135, 0.12), vec3(0.34, 0.325, 0.28), 0.5 * big + 0.35 * fine + 0.2 * chip.z);
      color = mix(color, color * vec3(1.2, 1.0, 0.76), smoothstep(0.42, 0.7, cloudy(u, 6.0, 3, 180.0)));
      color *= mix(1.0, 0.4, crack);
      float film = smoothstep(0.48, 0.72, cloudy(u + bend * 0.1, 8.0, 5, 190.0));
      color = mix(color, vec3(0.13, 0.145, 0.07), film * 0.6);
      return vec4(color, clamp(h, 0.0, 1.0));`,
  },
  bark: {
    rough: 0.9, steep: 0.1,
    look: /* glsl */ `
      // u.y が幹の伸びる向き。縦に長い裂け目が、枝分かれしてはつながる
      float sway = (cloudy(u, 5.0, 3, 210.0) - 0.5) * 0.09;
      float deep = 1.0 - abs(wave2(vec2(u.x + sway, u.y) * vec2(13.0, 4.0), vec2(13.0, 4.0), 211.0) * 2.0 - 1.0);
      float mid = 1.0 - abs(wave2(vec2(u.x + sway, u.y) * vec2(31.0, 9.0), vec2(31.0, 9.0), 212.0) * 2.0 - 1.0);
      float fibre = wave2(vec2(u.x + sway * 0.6, u.y) * vec2(190.0, 14.0), vec2(190.0, 14.0), 213.0);
      float grit = cloudy(u, 70.0, 3, 221.0);
      float fissure = smoothstep(0.62, 0.97, deep) * 0.85 + smoothstep(0.75, 1.0, mid) * 0.4;
      // 皮は横にも割れ、うろこ状に分かれる
      float across = smoothstep(0.8, 0.99, 1.0 - abs(wave2(vec2(u.x, u.y + sway) * vec2(15.0, 19.0), vec2(15.0, 19.0), 214.0) * 2.0 - 1.0));
      float h = 0.66 - 0.42 * min(1.0, fissure) - 0.13 * across + 0.12 * grit + 0.1 * fibre;
      vec3 color = mix(vec3(0.10, 0.072, 0.047), vec3(0.265, 0.205, 0.138), 0.4 * grit + 0.35 * fibre + 0.35 * cloudy(u, 6.0, 3, 222.0));
      color *= mix(1.0, 0.3, min(1.0, fissure));
      // 皮がはがれて見える、なめらかな木肌
      float bare = smoothstep(0.6, 0.66, cloudy(u, 4.0, 4, 230.0));
      color = mix(color, mix(vec3(0.225, 0.17, 0.112), vec3(0.37, 0.295, 0.2), 0.75 * fibre + 0.25 * grit), bare);
      h = mix(h, 0.4 + 0.07 * fibre, bare);
      return vec4(color, clamp(h, 0.0, 1.0));`,
  },
  litter: {
    rough: 0.88, steep: 0.07,
    look: /* glsl */ `
      vec4 best = vec4(mix(vec3(0.07, 0.055, 0.035), vec3(0.14, 0.11, 0.068), cloudy(u, 40.0, 3, 240.0)), 0.08 + 0.1 * cloudy(u, 9.0, 3, 241.0));
      // 沈んだ葉が、向きも大きさもまちまちに積み重なる
      for (int k = 0; k < 5; k++) {
        float n = k < 2 ? 13.0 : k < 4 ? 10.0 : 8.0;
        vec2 p = u * n, i = floor(p);
        for (float y = -1.0; y <= 1.0; y++) for (float x = -1.0; x <= 1.0; x++) {
          vec2 c = i + vec2(x, y);
          vec3 r = dice(c, n, 250.0 + float(k)), q = dice(c, n, 260.0 + float(k)), s = dice(c, n, 270.0 + float(k));
          if (r.z > 0.72) continue;
          vec2 d = spin(q.x * 6.28318) * (p - c - 0.15 - r.xy * 0.7) / mix(0.42, 0.72, q.y);
          d.y += d.x * d.x * (s.y - 0.5) * 0.5;
          float along = d.x * 0.5 + 0.5;
          if (along < 0.0 || along > 1.0) continue;
          // 丸い葉から細長い葉まで。縁は少しぎざつく
          float wide = mix(0.26, 0.62, q.z) * pow(sin(3.14159 * pow(along, mix(0.7, 1.0, s.z))), 0.75) * (1.0 + 0.05 * sin(along * 60.0));
          float side = abs(d.y) / max(wide, 0.001);
          if (side > 1.0) continue;
          float rib = smoothstep(0.09, 0.0, side * wide * 4.0), vein = smoothstep(0.25, 0.0, abs(fract(along * 7.0 - side * 1.1) - 0.5)) * 0.5;
          float curl = side * side * 0.13 * s.x;
          float h = 0.16 + 0.14 * float(k) + 0.1 * r.z + curl;
          if (h < best.a) continue;
          vec3 tone = s.x < 0.28 ? vec3(0.30, 0.185, 0.075) : s.x < 0.55 ? vec3(0.195, 0.125, 0.06) : s.x < 0.78 ? vec3(0.105, 0.075, 0.045) : s.x < 0.93 ? vec3(0.36, 0.26, 0.12) : vec3(0.33, 0.125, 0.06);
          tone *= mix(0.7, 1.2, wave(u * 90.0 + r.xy * 30.0, 90.0, 280.0)) * (1.0 - vein * 0.22);
          tone = mix(tone, tone * 1.5 + 0.015, rib);
          best = vec4(tone * mix(0.6, 1.0, smoothstep(1.0, 0.75, side)), h);
        }
      }
      return best;`,
  },
};

const VERTEX = /* glsl */ `varying vec2 vAt; void main() { vAt = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** 質感の絵を描く。どの絵も、上下左右がつながる */
export function paintSurfaces(renderer: THREE.WebGLRenderer): Surfaces {
  const names = Object.keys(LAYER) as (keyof typeof LAYER)[];
  const target = (colorSpace: THREE.ColorSpace) => {
    const t = new THREE.WebGLArrayRenderTarget(SIZE, SIZE, names.length, {
      depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()), wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, colorSpace,
    });
    return t;
  };
  const [color, relief] = [target(THREE.SRGBColorSpace), target(THREE.NoColorSpace)];
  const mottle = new THREE.WebGLRenderTarget(SIZE, SIZE, {
    depthBuffer: false, format: THREE.RGFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
  });
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const before = renderer.getRenderTarget();
  const paint = (t: THREE.WebGLRenderTarget, layer: number, body: string) => {
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: body, depthTest: false, blending: THREE.NoBlending });
    mesh.material = material;
    renderer.setRenderTarget(t, layer);
    renderer.render(scene, camera);
    material.dispose();
  };
  for (const name of names) {
    const { look, rough, steep } = PAINTERS[name];
    const common = `varying vec2 vAt;\n${TILING}\nvec4 look(vec2 u) {${look}}\n`;
    paint(color, LAYER[name], `${common}
      void main() { vec4 c = look(fract(vAt)); gl_FragColor = vec4(c.rgb, c.a);
      #include <colorspace_fragment>
      }`);
    paint(relief, LAYER[name], `${common}
      void main() {
        const float e = 1.0 / ${SIZE}.0;
        float h = look(fract(vAt)).a;
        vec2 slope = vec2(look(fract(vAt + vec2(e, 0))).a - look(fract(vAt - vec2(e, 0))).a, look(fract(vAt + vec2(0, e))).a - look(fract(vAt - vec2(0, e))).a) / (2.0 * e);
        // 広めに見た高さより低い所は、くぼみとして暗くする
        float wide = 0.0;
        for (int i = 0; i < 8; i++) { float a = float(i) * 0.785; wide += look(fract(vAt + vec2(cos(a), sin(a)) * e * 7.0)).a; }
        float hollow = clamp(1.0 - (wide / 8.0 - h) * 2.4, 0.25, 1.0);
        vec2 lean = clamp(slope * ${steep.toFixed(4)} * 0.5, -1.0, 1.0);
        gl_FragColor = vec4(lean * 0.5 + 0.5, ${rough.toFixed(3)} - 0.12 * h, hollow);
      }`);
  }
  const span = `${MOTTLE_SPAN}.0`;
  paint(mottle, 0, `varying vec2 vAt;\n${TILING}
    void main() {
      vec2 p = vAt * ${span};
      float own = wave(p, ${span}, 60.0);
      float cloud = own * 0.5 + wave(p * 2.0 + 0.4, ${span} * 2.0, 61.0) * 0.27 + wave(p * 4.0 + 0.7, ${span} * 4.0, 62.0) * 0.15 + wave(p * 8.0, ${span} * 8.0, 63.0) * 0.08;
      gl_FragColor = vec4(cloud, own, 0.0, 1.0);
    }`);
  renderer.setRenderTarget(before);
  mesh.geometry.dispose();
  return { color: color.texture, relief: relief.texture, mottle: mottle.texture };
}
