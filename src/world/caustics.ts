/** 波の絵と、網目の光の絵が、一枚で覆う広さ */
export const WAVE_TILE = 18;

/**
 * 水面で集まった光の網目。水底と、その下を泳ぐ体の両方に描く。
 * 絵は look/waves.ts が毎回描き直し、uWeb に入れて渡す
 */
export const CAUSTIC_WEB = /* glsl */ `
uniform sampler2D uWeb;
float causticsAt(vec2 at, float t) {
  vec2 u = at / ${WAVE_TILE.toFixed(1)};
  // 向きと大きさの違うもう一枚を重ね、繰り返しを目立たなくする
  float a = texture2D(uWeb, u).r, b = texture2D(uWeb, mat2(0.52, 0.41, -0.41, 0.52) * u + 0.37).g;
  float web = a * 4.0 * mix(0.55, 1.0, b * 4.0);
  return max(0.0, web - 0.42) * 0.95;
}`;
