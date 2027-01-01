import { Vector3 } from 'three';

/** 2本の骨でできた脚を、足の置き場所へ届かせる GLSL。水底に着いた足は、体が進んでもその場に残る */

/** 足が着いている間の、前の端から後ろの端までの長さの半分。ひと歩きで進む長さのうち、着いている間の分だけ後ろへ送る */
export const sweepOf = (stride: number, duty: number): number => (stride * duty) / 2;

/**
 * 歩く間の、手首の置き場所。前の端と後ろの端の両方へ脚が届くように、体の真下へ寄せる。
 * points は付け根、ひじ、手首。sweep は sweepOf、rise は胴を持ち上げる高さ
 */
export function homeOf([hip, elbow, wrist]: readonly Vector3[], sweep: number, rise: number): Vector3 {
  const most = (elbow!.distanceTo(hip!) + wrist!.distanceTo(elbow!)) * 0.97;
  const [x, y, z] = wrist!.clone().sub(hip!).toArray();
  for (let k = 1; k > 0.4; k -= 0.02) {
    const spare = Math.sqrt(Math.max(0, most ** 2 - (x * k) ** 2 - (y - rise) ** 2)) - sweep;
    if (spare >= Math.min(Math.abs(z), 0.1 * most)) return new Vector3(hip!.x + x * k, wrist!.y, hip!.z + Math.sign(z) * Math.min(Math.abs(z), spare));
  }
  throw new Error('脚が短く、この歩幅では足が水底に届かない');
}

export const LIMBS = /* glsl */ `
uniform float uTime;
/** じっとしていても続く、首やのどの動きの時計。個体ごとにずらす。死骸では止まる */
float idleClock() { return aLook.z > 0.0 ? uTime * 3.0 + aLook.y * 300.0 : 0.0; }
/** 足の前後の位置（前の端が 1、後ろの端が -1）と、持ち上げる割合。cycle は 1 でひと歩き、duty は足の着いている割合 */
vec2 stepAt(float cycle, float duty) {
  float part = fract(cycle), up = max(0.0, part - duty) / (1.0 - duty);
  return part < duty ? vec2(1.0 - 2.0 * part / duty, 0.0) : vec2(-1.0 + 2.0 * smoothstep(0.0, 1.0, up), sin(up * 3.1416));
}
/** from の向きを to へ重ねる回転を v に掛ける。from と to は長さ 1 */
vec3 swung(vec3 v, vec3 from, vec3 to) {
  vec3 k = cross(from, to);
  float c = dot(from, to);
  return v * c + cross(k, v) + k * dot(k, v) / max(0.05, 1.0 + c);
}
/** 手首が to へ来るように、付け根とひじを曲げる。足は向きを変えずに運ぶ。share は、付け根、ひじ、手首から先の割合。droop は足先を垂らす角度 */
void reachFor(inout vec3 p, inout vec3 n, vec3 hip, vec3 elbow, vec3 wrist, vec3 to, vec3 share, float droop) {
  vec3 upper = elbow - hip, lower = wrist - elbow, line = to - hip;
  float a = length(upper), b = length(lower), c = clamp(length(line), abs(a - b) + 0.002, (a + b) * 0.998);
  line = normalize(line);
  vec3 tip = hip + line * c, out_ = normalize(upper - line * dot(upper, line));
  float near_ = (a * a - b * b + c * c) / (2.0 * c);
  vec3 bent = hip + line * near_ + out_ * sqrt(max(0.0, a * a - near_ * near_));
  vec3 u0 = upper / a, u1 = normalize(bent - hip), l0 = lower / b, l1 = normalize(tip - bent);
  vec3 hand = p, flat_ = n;
  hinge(hand, flat_, wrist, vec3(1.0, 0.0, 0.0), droop);
  hand += tip - wrist;
  vec3 first = hip + swung(p - hip, u0, u1), second = bent + swung(p - elbow, l0, l1);
  vec3 m1 = swung(n, u0, u1), m2 = swung(n, l0, l1);
  p = mix(p, mix(mix(first, second, share.y), hand, share.z), share.x);
  n = normalize(mix(n, mix(mix(m1, m2, share.y), flat_, share.z), share.x));
}
`;
