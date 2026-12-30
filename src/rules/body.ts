/** 泳ぐ体を、向きに沿った芯と、縦長の楕円の輪切りで表したもの */
export interface Body {
  readonly at: readonly [x: number, y: number, z: number];
  /** 頭の向き。長さ1 */
  readonly facing: readonly [x: number, y: number, z: number];
  /** 芯の長さの半分。両端には、太さの分の丸みが付く */
  readonly reach: number;
  /** 一番太い所の、幅の半分と高さの半分 */
  readonly wide: number;
  readonly tall: number;
}

const unit = (v: number) => Math.min(1, Math.max(-1, v));

/** 芯は、尾びれを除いた胴の長さにする。scale は体長 / 10cm、girth は体長に対する幅と高さの半分 */
export const bodyOf = (
  at: Body['at'], yaw: number, pitch: number, scale: number, [wide, tall]: readonly [number, number],
): Body => ({
  at, facing: [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)],
  reach: (0.45 - wide) * scale, wide: wide * scale, tall: tall * scale,
});

/** a が b にめり込んでいれば、a を押し出す向き（長さ1）と深さ。触れていなければ null */
export function overlap(a: Body, b: Body): { readonly push: Body['at']; readonly depth: number } | null {
  const wide = a.wide + b.wide;
  // 縦を縮めて、輪切りを円とみなす
  const squash = wide / (a.tall + b.tall);
  const [ux, uy, uz] = [a.facing[0] * a.reach, a.facing[1] * a.reach * squash, a.facing[2] * a.reach];
  const [vx, vy, vz] = [b.facing[0] * b.reach, b.facing[1] * b.reach * squash, b.facing[2] * b.reach];
  const [wx, wy, wz] = [a.at[0] - b.at[0], (a.at[1] - b.at[1]) * squash, a.at[2] - b.at[2]];
  // 二本の芯の、一番近い所を探す。s と t は、真ん中が 0、両端が ±1
  const uu = ux * ux + uy * uy + uz * uz;
  const vv = vx * vx + vy * vy + vz * vz;
  const uv = ux * vx + uy * vy + uz * vz;
  const uw = ux * wx + uy * wy + uz * wz;
  const vw = vx * wx + vy * wy + vz * wz;
  const cross = uu * vv - uv * uv;
  let s = cross > 1e-6 * uu * vv ? unit((uv * vw - vv * uw) / cross) : 0;
  const t = unit((uv * s + vw) / vv);
  s = unit((uv * t - uw) / uu);
  let [x, y, z] = [wx + ux * s - vx * t, wy + uy * s - vy * t, wz + uz * s - vz * t];
  let d = Math.hypot(x, y, z);
  if (d >= wide) return null;
  // 芯が交わっていたら、a の右へ押し出す
  if (d < 1e-6) [x, y, z, d] = [a.facing[2] || 1, 0, -a.facing[0], 0];
  const length = Math.hypot(x, y * squash, z);
  return { push: [x / length, (y * squash) / length, z / length], depth: ((wide - d) * (d || 1)) / length };
}
