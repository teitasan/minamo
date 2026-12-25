import { rgb } from '../fish/glsl';
import { frogMotion, frogSurface } from '../amagaeru/skin';
import { buildFrog } from '../amagaeru/form';
import type { ShellPlan } from '../shell/plan';
import { PONDFROG } from './form';

/** トノサマガエルの色。装いは雄の緑〜黄褐色で、装わなければ、黒い斑のつながる白っぽい雌 */

const HIDE = /* glsl */ `
const vec2 DRUM = vec2(0.262, 0.02);
/** 背の両側の、隆起した線。目の後ろから腿の付け根まで。正が外側 */
float ridgeGap(vec3 q) { return q.z - mix(mix(0.098, 0.142, smoothstep(0.24, 0.5, q.x)), 0.062, smoothstep(0.52, 0.92, q.x)); }
/** 前後に長い、不ぞろいな丸い斑。join が大きいほど太り、隣とつながる */
float blots(vec2 p, float join) {
  vec2 cell = floor(p);
  float found = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    vec2 c = cell + vec2(i, j);
    float seed = hash(c + 2.7);
    vec2 d = p - c - 0.5 - (vec2(hash(c), hash(c + 7.7)) - 0.5) * 0.8;
    float lean = (hash(c + 4.1) - 0.5) * 0.9;
    d = vec2(d.x + d.y * lean, d.y - d.x * lean) * vec2(mix(0.62, 1.0, seed), 1.0);
    found = max(found, 1.0 - smoothstep(-0.07, 0.07, length(d) - (0.24 + 0.16 * seed + join) * step(0.12, seed)));
  }
  return found;
}
vec3 hide(vec3 at, vec3 q, vec3 tint, vec2 limb, float dress) {
  float broad = mist(at * 10.0), fine = mist(at * 80.0), speck = noise3(at * 210.0);
  float ragged = (mist(at * 34.0) - 0.5);
  float male = dress, gap = ridgeGap(q), body = 1.0 - limb.y;
  vec3 green = mix(${rgb(0x4f6d1c)}, ${rgb(0x88993a)}, 0.6 * broad + 0.4 * fine);
  green = mix(green, ${rgb(0x8a7434)}, 0.7 * smoothstep(0.52, 0.72, mist(at * 6.0 + 2.0)));
  vec3 pale = mix(${rgb(0x716a56)}, ${rgb(0x9b9480)}, 0.55 * broad + 0.45 * fine);
  vec3 back = mix(pale, green, male);
  back = mix(back, mix(${rgb(0x928b78)}, ${rgb(0x8c8a45)}, male), smoothstep(0.02, 0.1, gap) * body * 0.7);
  vec3 black = mix(${rgb(0x14120d)}, ${rgb(0x2e281a)}, fine);
  // 斑は背の幅いっぱいに散る。脇腹へは、張り出しの高さから下へ測って続ける
  vec2 spread = vec2(q.x * 15.0, (at.x + sign(at.x) * max(0.0, 0.06 - at.y) * 0.9) * 19.0 + 0.5) + ragged * 0.35;
  float spots = blots(spread, mix(0.17, 0.0, male));
  spots *= mix(1.0, 0.0, ridge(q.z, mix(0.018, 0.03, male))) * smoothstep(0.17, 0.25, q.x);
  // 脚の、途切れがちな黒い横縞
  float band = sin(tint.g * mix(58.0, 40.0, step(1.5, limb.x)) + 0.9 + 2.4 * ragged) + 0.5 * (broad - 0.5);
  float bars = smoothstep(mix(0.05, 0.35, male), mix(0.2, 0.55, male), band) * smoothstep(0.02, 0.07, tint.g);
  float dark = mix(spots, bars, smoothstep(0.35, 0.75, limb.y));
  float edge = dividing(q, -0.034) + ragged * 0.02;
  float upper = mix(smoothstep(-0.012, 0.014, edge), smoothstep(0.32, 0.52, tint.r + ragged * 0.12), byFacing(q, limb));
  vec3 belly = mix(${rgb(0xe6e2d0)}, ${rgb(0xfbf8ec)}, 0.5 * fine + 0.5 * speck) * underside(at, q, tint, limb);
  belly = mix(belly, ${rgb(0xd8d291)}, male * 0.4 * smoothstep(-0.1, -0.03, q.y) * body);
  // 腿の裏の、大理石に似た黒い模様
  float marble = smoothstep(0.5, 0.58, mist(at * vec3(40.0, 40.0, 26.0))) * limb.y * step(limb.x, 1.5) * smoothstep(0.1, 0.3, tint.r) * (1.0 - smoothstep(0.42, 0.55, tint.r)) * (1.0 - smoothstep(0.3, 0.45, tint.g));
  belly = mix(belly, black, marble * 0.7);
  vec3 color = mix(belly, mix(back, black, dark * 0.93), upper);
  if (body > 0.02) {
    // 背の両側の隆起は、淡い金色の線になる。後ろの方で途切れがちになる
    float bright = ridge(gap, 0.0085) * smoothstep(0.23, 0.27, q.x) * (1.0 - smoothstep(0.88, 0.95, q.x)) * smoothstep(0.02, 0.05, q.y);
    color = mix(color, mix(${rgb(0xc9b490)}, ${rgb(0xcfb457)}, male) * (0.85 + 0.3 * fine), bright * body * 0.9);
    // 背のまん中の、明るい線。鼻先から尻まで続く
    float wave = (mist(vec3(q.x * 26.0, 1.0, 2.0)) - 0.5) * 0.006;
    float line = 1.0 - smoothstep(0.0055, 0.0085, abs(at.x + wave) - 0.002 * broad);
    color = mix(color, mix(${rgb(0xd8d49a)}, ${rgb(0xc3dc4f)}, male), line * smoothstep(0.0, 0.03, q.y) * smoothstep(0.012, 0.03, q.x) * body * 0.95);
    // 鼻先から目を通り、鼓膜の後ろへ回る黒い筋と、上唇の淡い帯
    float eyeLine = mix(0.026, 0.044, smoothstep(0.04, 0.16, q.x));
    float snout = ridge(q.y - eyeLine - ragged * 0.01, 0.0095) * smoothstep(0.03, 0.05, q.x) * (1.0 - smoothstep(0.15, 0.19, q.x)) * past(0.03, 0.01, q.z);
    float temple = ridge(length((q.xy - DRUM) * vec2(1.0, 0.9)) - 0.047, 0.0095) * smoothstep(-0.02, 0.03, q.x - 0.25 + (q.y - 0.02) * 0.4) * past(0.08, 0.02, q.z) * smoothstep(-0.05, -0.02, q.y);
    color = mix(color, black, max(snout * mix(0.95, 0.6, male), temple * mix(0.95, 0.7, male)) * body);
    float lipward = q.y - lipAt(q.x);
    float lipBand = past(0.0, 0.002, lipward) * (1.0 - past(0.014, 0.004, lipward)) * (1.0 - smoothstep(0.36, 0.44, q.x)) * past(0.02, 0.01, q.z);
    color = mix(color, mix(${rgb(0xe6dfc6)}, ${rgb(0xdad79a)}, male), lipBand * 0.85);
    color = mix(color, black, (1.0 - male) * lipBand * smoothstep(0.62, 0.7, noise(vec2(q.x * 60.0, 3.0 + sign(at.x)))) * 0.7);
    float drum = drumAt(q, DRUM, 0.031) + 10.0 * (1.0 - past(0.09, 0.02, q.z));
    color = mix(color, mix(${rgb(0x6f5431)}, ${rgb(0x9c7c4c)}, fine), 1.0 - smoothstep(0.88, 1.0, drum));
    color = mix(color, ${rgb(0xb39a68)}, ridge(drum - 1.03, 0.09) * 0.75);
    color *= mix(0.08, 1.0, smoothstep(0.7, 1.25, nostril(q, vec3(0.055, 0.041, 0.042), 0.0068)));
  }
  return color;
}
float grain(vec3 at, vec3 q, vec2 limb) {
  float gap = ridgeGap(q), body = 1.0 - limb.y;
  float drum = drumAt(q, DRUM, 0.031) + 10.0 * (1.0 - past(0.09, 0.02, q.z)) + 10.0 * limb.y;
  // 背の隆起の間には、短い縦の高まりが並ぶ
  float keels = smoothstep(0.55, 0.75, noise3(at * vec3(75.0, 40.0, 17.0))) * smoothstep(0.02, -0.02, gap) * smoothstep(0.3, 0.45, q.x) * smoothstep(0.02, 0.05, q.y) * body;
  float raised = ridge(gap, 0.0095) * smoothstep(0.23, 0.29, q.x) * (1.0 - smoothstep(0.86, 0.95, q.x)) * smoothstep(0.02, 0.05, q.y) * body;
  return mist(at * 150.0) * 0.0008 * calm(at, 0.008) + 0.0036 * raised + 0.0022 * keels + 0.0024 * ridge(drum - 1.05, 0.14) - 0.003 * (1.0 - smoothstep(0.5, 1.3, nostril(q, vec3(0.055, 0.041, 0.042), 0.0068)));
}`;

export const TONOSAMAGAERU: ShellPlan = {
  key: 'tonosamagaeru',
  build: (mold, level) => buildFrog(mold, level, PONDFROG),
  motion: frogMotion(PONDFROG),
  surface: frogSurface(PONDFROG, { hide: HIDE, iris: [0xd2a94e, 0x33220f], webbing: [0xb9b089, 0x6d6544] }),
  // 雌雄は半々
  look: (_, quirk) => ({ dress: quirk < 0.5 ? 1 : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
