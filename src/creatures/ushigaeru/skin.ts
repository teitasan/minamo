import { rgb } from '../fish/glsl';
import { frogMotion, frogSurface } from '../amagaeru/skin';
import { buildFrog } from '../amagaeru/form';
import type { ShellPlan } from '../shell/plan';
import { BULLFROG } from './form';

/** ウシガエルの色。装いは、のどが黄色く、鼓膜が目の倍近い雄 */

const HIDE = /* glsl */ `
const vec2 DRUM = vec2(0.292, 0.02);
/** 目の後ろから鼓膜の上を回り、腕の付け根へ下る皮のひだからの隔たり。正が背の側 */
float foldGap(vec3 q) { return length((q.xy - DRUM + vec2(0.012, 0.004)) * vec2(0.92, 1.0)) - 0.062; }
float foldAt(vec3 q) { return smoothstep(0.235, 0.265, q.x) * smoothstep(-0.055, -0.02, q.y) * past(0.09, 0.02, q.z); }
float drumSize(float dress) { return mix(0.032, 0.052, dress); }
vec3 hide(vec3 at, vec3 q, vec3 tint, vec2 limb, float dress) {
  float broad = mist(at * 8.0), fine = mist(at * 70.0), speck = noise3(at * 190.0);
  float ragged = (mist(at * 30.0) - 0.5), body = 1.0 - limb.y;
  // 頭は緑で、背の後ろへ向かって褐色になる
  vec3 olive = mix(${rgb(0x47501f)}, ${rgb(0x77743a)}, 0.6 * broad + 0.4 * fine);
  vec3 brown = mix(${rgb(0x4c4020)}, ${rgb(0x7b683a)}, 0.6 * broad + 0.4 * fine);
  vec3 back = mix(olive, brown, smoothstep(0.35, 0.75, q.x + 0.5 * ragged) * body + 0.8 * limb.y);
  back = mix(back, mix(${rgb(0x4f6b25)}, ${rgb(0x7f9440)}, broad), (1.0 - smoothstep(0.24, 0.42, q.x + 0.3 * ragged)) * body * 0.85);
  // 背の、輪郭のにじんだ暗い斑
  float cells = mist(at * vec3(21.0, 15.0, 19.0) + 1.7) + 0.14 * (fine - 0.5);
  float spots = smoothstep(0.53, 0.62, cells) * smoothstep(0.24, 0.42, q.x) * body;
  // 後ろ脚の、幅の広い暗い横縞
  float band = sin(tint.g * mix(50.0, 34.0, step(1.5, limb.x)) + 0.6 + 2.2 * ragged) + 0.9 * (cells - 0.5);
  float bars = smoothstep(0.05, 0.4, band) * smoothstep(0.03, 0.08, tint.g);
  vec3 dark = mix(${rgb(0x1f1a0e)}, ${rgb(0x362c17)}, fine);
  back = mix(back, dark, max(spots * 0.72, bars * smoothstep(0.35, 0.75, limb.y) * 0.8));
  float edge = dividing(q, -0.045) + ragged * 0.05 * smoothstep(0.2, 0.4, q.x);
  float upper = mix(smoothstep(-0.026, 0.02, edge), smoothstep(0.3, 0.56, tint.r + ragged * 0.3), byFacing(q, limb));
  // 腹は淡く、灰色の模様が虫食いのようにうねる。のどと脇ほど濃い
  vec3 belly = mix(${rgb(0xddd8c0)}, ${rgb(0xf6f1df)}, 0.5 * fine + 0.5 * speck);
  float worm = abs(mist(at * vec3(23.0, 23.0, 23.0) + 8.0) - 0.5) + 0.35 * abs(mist(at * 41.0) - 0.5);
  float marks = 1.0 - smoothstep(0.05, 0.12, worm);
  float where = max(max(1.0 - smoothstep(0.28, 0.46, q.x), smoothstep(-0.13, -0.05, q.y)), max(smoothstep(0.6, 0.85, q.x), limb.y));
  belly = mix(belly, ${rgb(0x7c7a66)}, marks * mix(0.22, 0.78, where));
  belly = mix(belly, ${rgb(0xd6b26a)}, limb.y * 0.4 * smoothstep(0.3, 0.8, tint.g));
  // 雄ののどは黄色い。水の青を受けて濁るので、明るめにする
  float throat = (1.0 - smoothstep(0.3, 0.46, q.x + 0.4 * ragged)) * body * dress;
  belly = mix(belly, mix(${rgb(0xe9c02c)}, ${rgb(0xffe55e)}, fine), throat * 0.92) * underside(at, q, tint, limb) * (1.0 + 0.35 * throat);
  vec3 color = mix(belly, back, upper);
  if (body > 0.02) {
    float lipward = q.y - lipAt(q.x);
    color = mix(color, mix(${rgb(0x8fa24a)}, ${rgb(0xb0b45c)}, fine), past(0.0, 0.002, lipward) * (1.0 - past(0.02, 0.012, lipward)) * (1.0 - smoothstep(0.3, 0.38, q.x)) * 0.55);
    // ひだの上は明るく、下に陰が落ちる
    float gap = foldGap(q), fold = foldAt(q) * body;
    color = mix(color, mix(${rgb(0x8d8f45)}, ${rgb(0xa9a656)}, fine), ridge(gap - 0.004, 0.0075) * fold * 0.7);
    color *= 1.0 - 0.5 * ridge(gap + 0.009, 0.007) * fold;
    float drum = drumAt(q, DRUM, drumSize(dress)) + 10.0 * (1.0 - past(0.11, 0.02, q.z));
    vec3 skin_ = mix(${rgb(0x5d4d24)}, ${rgb(0x8a7a3e)}, 0.5 * fine + 0.5 * broad);
    skin_ = mix(skin_, ${rgb(0x9b9a4c)}, 1.0 - smoothstep(0.2, 0.42, drum));
    color = mix(color, skin_, 1.0 - smoothstep(0.9, 1.0, drum));
    color = mix(color, ${rgb(0x2b2411)}, ridge(drum - 1.0, 0.075) * 0.75);
    color *= mix(0.08, 1.0, smoothstep(0.7, 1.25, nostril(q, vec3(0.062, 0.05, 0.05), 0.0075)));
  }
  return color;
}
float grain(vec3 at, vec3 q, vec2 limb) {
  float body = 1.0 - limb.y, gap = foldGap(q), fold = foldAt(q) * body;
  float drum = drumAt(q, DRUM, 0.052) + 10.0 * (1.0 - past(0.11, 0.02, q.z)) + 10.0 * limb.y;
  float warts = smoothstep(0.6, 0.85, noise3(at * 62.0)) * smoothstep(-0.02, 0.03, q.y) * smoothstep(0.3, 0.5, q.x);
  return mist(at * 120.0) * 0.001 * calm(at, 0.01) + 0.0014 * warts * calm(at, 0.02) + 0.0055 * ridge(gap - 0.003, 0.01) * fold
    + 0.0022 * ridge(drum - 1.03, 0.09) + 0.002 * (1.0 - smoothstep(0.1, 0.5, drum)) - 0.003 * (1.0 - smoothstep(0.5, 1.3, nostril(q, vec3(0.062, 0.05, 0.05), 0.0075)));
}`;

export const USHIGAERU: ShellPlan = {
  key: 'ushigaeru',
  build: (mold, level) => buildFrog(mold, level, BULLFROG),
  motion: frogMotion(BULLFROG),
  surface: frogSurface(BULLFROG, { hide: HIDE, iris: [0xc9a243, 0x2c200f], webbing: [0x7d7049, 0x3a321c] }),
  // 雌雄は半々。雄の印は、育ってから出る
  look: (size, quirk) => ({ dress: quirk < 0.5 ? Math.min(1, Math.max(0, (size - 8) / 3)) : 0, tone: 0.92 + 0.16 * ((quirk * 7.31) % 1) }),
};
