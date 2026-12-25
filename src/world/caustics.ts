/** 水面で集まった光の網目。水底と、その下を泳ぐ体の両方に描く */
export const CAUSTIC_WEB = /* glsl */ `
float causticWeb(vec2 p, float t) {
  float a = sin(p.x + 1.7 * sin(p.y * 0.7 + t * 0.6)) + sin(p.y * 1.1 + 1.5 * sin(p.x * 0.8 - t * 0.5));
  return pow(1.0 - min(abs(a) * 0.5, 1.0), 7.0);
}
float causticsAt(vec2 at, float t) {
  return causticWeb(at * 0.9, t) + causticWeb(at.yx * 1.3 + 7.0, t * 1.2);
}`;
