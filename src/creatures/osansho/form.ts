import { MathUtils } from 'three';
import { curve } from '../fish/curve';
import { bell, DEG, type Shape, spot } from '../imori/form';

/**
 * オオサンショウウオの形。作りはイモリと同じで、寸法だけが違う。
 * 写真から測った割合で、頭はいちばん広い所が体長の約0.16、前脚は 0.245、後ろ脚は 0.6
 */

const { lerp, smoothstep } = MathUtils;
const CORNER = 0.128;
/** 脇腹のひだの角度 */
const FLANK = 84 * DEG;

/** 決まった順に並ぶ、0〜1 の数 */
const scatter = (n: number, salt: number) => { const x = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

/** 頭のいぼ。目の周りから後ろと、あごの縁に多い。大小2つが組になって並ぶことが多い */
function wartsAt(): NonNullable<Shape['warts']> {
  const warts: [number, number, number][] = [];
  for (let n = 0; n < 400 && warts.length < 84; n++) {
    const [s, turn] = [lerp(0.02, 0.21, scatter(n, 1)), lerp(6 * DEG, 150 * DEG, scatter(n, 2))];
    const size = lerp(0.0019, 0.0036, scatter(n, 3) ** 1.5) * (turn > 100 * DEG ? 0.8 : 1);
    const crowd = turn > 104 * DEG ? 0.45 * bell(turn - 118 * DEG, 0.3) + 0.1 : 0.35 + 0.65 * bell(s - 0.1, 0.05);
    const clear = Math.abs(turn - 98 * DEG) > 0.12 && Math.hypot((s - 0.07) / 0.012, (turn - 41 * DEG) / 0.2) > 1;
    const apart = warts.every(([t, a]) => Math.hypot(s - t, (turn - a) * 0.06) > 0.0072);
    if (!clear || !apart || scatter(n, 4) > crowd) continue;
    warts.push([s, turn, size]);
    if (scatter(n, 5) < 0.4) warts.push([s + size * 2.1, turn + 0.012, size * 0.72]);
  }
  return warts;
}

export const OSANSHO_SHAPE: Shape = {
  wide: curve([[0, 0], [0.003, 0.0165], [0.01, 0.029], [0.025, 0.0445], [0.05, 0.0595], [0.09, 0.0735], [0.13, 0.0815], [0.16, 0.08], [0.195, 0.069], [0.23, 0.061], [0.3, 0.068], [0.4, 0.074], [0.5, 0.069], [0.57, 0.056], [0.63, 0.041], [0.7, 0.029], [0.8, 0.02], [0.9, 0.0135], [0.965, 0.0085], [0.99, 0.0045], [1, 0]], true),
  core: curve([[0, -0.017], [0.05, -0.014], [0.12, -0.009], [0.2, -0.004], [0.3, 0], [0.6, 0], [0.8, -0.002], [1, -0.006]]),
  back: curve([[0, 0], [0.003, 0.0105], [0.01, 0.018], [0.025, 0.0255], [0.06, 0.036], [0.1, 0.0435], [0.145, 0.0475], [0.205, 0.0405], [0.28, 0.0445], [0.4, 0.0505], [0.52, 0.046], [0.615, 0.0365], [0.68, 0.041], [0.77, 0.053], [0.86, 0.054], [0.94, 0.041], [0.982, 0.022], [1, 0]], true),
  belly: curve([[0, 0], [0.003, 0.0085], [0.01, 0.015], [0.025, 0.0215], [0.06, 0.031], [0.1, 0.038], [0.145, 0.0445], [0.205, 0.0425], [0.28, 0.054], [0.4, 0.061], [0.52, 0.056], [0.61, 0.0425], [0.68, 0.039], [0.77, 0.044], [0.86, 0.042], [0.94, 0.031], [0.982, 0.017], [1, 0]], true),
  bulge: [
    curve([[0, 0.78], [0.1, 0.68], [0.2, 0.74], [0.35, 0.78], [0.56, 0.84], [0.66, 1.1], [0.78, 1.3], [1, 1.35]]),
    curve([[0, 0.95], [0.1, 0.92], [0.2, 0.9], [0.4, 0.86], [0.6, 0.95], [1, 1]]),
  ],
  swell(s, turn) {
    const trunk = smoothstep(s, 0.2, 0.25) * (1 - smoothstep(s, 0.55, 0.62));
    const frill = 1 + 0.26 * Math.sin(s * 86 + 0.8) + 0.18 * Math.sin(s * 131);
    return 0.0011 * Math.sin(s * 112 + turn * 5) * Math.sin(turn * 7 - s * 46) * trunk // 背の、ゆるいでこぼこ
      + 0.0062 * bell(turn - 34 * DEG, 0.34) * bell(s - 0.158, 0.036) // 後頭部の左右の盛り上がり
      - 0.003 * bell(turn, 0.16) * smoothstep(s, 0.09, 0.14) * (1 - smoothstep(s, 0.5, 0.6)) // 背の中央の浅い溝
      + 0.003 * bell(turn - 41 * DEG, 0.2) * bell(s - 0.07, 0.013) // 目の周り
      + 0.0115 * frill * bell(turn - FLANK, 0.115) * trunk // 脇腹のひだ
      - 0.0045 * bell(turn - FLANK - 0.24, 0.13) * trunk // ひだの下の溝
      + 0.0032 * (bell(turn - 90 * DEG, 0.085) + bell(turn - 108 * DEG, 0.1)) * smoothstep(s, 0.004, 0.02) * (1 - smoothstep(s, CORNER * 0.9, CORNER * 1.12)) // 厚い唇
      - 0.0048 * bell(s - 0.197, 0.0085) * smoothstep(turn, 1.0, 1.7) // のどの後ろの深いしわ
      - 0.0036 * bell(s - 0.222, 0.007) * smoothstep(turn, 1.35, 2);
  },
  crowd: curve([[0, 11], [0.012, 4.2], [0.05, 2], [0.13, 1.7], [0.2, 1.9], [0.245, 2.1], [0.3, 1.25], [0.5, 1.25], [0.6, 1.9], [0.66, 1], [0.9, 0.7], [0.97, 1.3], [1, 2.6]]),
  mouth: { corner: CORNER, turn: curve([[0, 95 * DEG], [0.05, 99 * DEG], [CORNER, 101 * DEG]]), joint: [0.152, -0.014], roof: 0.02, floor: 0.021, teeth: 34, tooth: 0.0031, inner: true },
  flank: FLANK,
  eye: { s: 0.07, turn: 41 * DEG, radius: 0.0052, sink: 0.5, lid: 0 },
  nostril: { s: 0.0075, turn: 66 * DEG },
  warts: wartsAt(),
  limbs: [
    {
      path: [spot(0.245, -0.024, 0.034), spot(0.266, -0.02, 0.106), spot(0.232, -0.053, 0.128), spot(0.203, -0.062, 0.138)],
      wide: curve([[0, 0.032], [0.6, 0.0265], [1.2, 0.0225], [1.6, 0.0215], [2, 0.0145], [2.55, 0.0215], [3, 0.0225]]),
      thick: curve([[0, 0.028], [0.6, 0.0225], [1.2, 0.0195], [1.6, 0.0175], [2, 0.0115], [2.6, 0.0078], [3, 0.0062]]),
      root: { half: 0.03, turns: [97 * DEG, 138 * DEG] },
      digits: [[-0.72, 0.025], [-0.2, 0.034], [0.24, 0.035], [0.76, 0.025]], digit: 0.0068,
    },
    {
      path: [spot(0.6, -0.022, 0.026), spot(0.577, -0.018, 0.092), spot(0.612, -0.052, 0.114), spot(0.586, -0.062, 0.127)],
      wide: curve([[0, 0.034], [0.6, 0.0275], [1.2, 0.023], [1.6, 0.0215], [2, 0.015], [2.55, 0.0235], [3, 0.0255]]),
      thick: curve([[0, 0.028], [0.6, 0.0225], [1.2, 0.019], [1.6, 0.017], [2, 0.0115], [2.6, 0.0078], [3, 0.0062]]),
      root: { half: 0.031, turns: [97 * DEG, 138 * DEG] },
      digits: [[-0.95, 0.021], [-0.42, 0.031], [0, 0.036], [0.42, 0.033], [0.95, 0.022]], digit: 0.0064,
    },
  ],
  detail: {
    near: { rows: 84, columns: 21, lip: 12, root: [4, 4], limb: 15, digit: [8, 6], eye: [12, 8], mouth: 9, thick: 1 },
    mid: { rows: 34, columns: 10, lip: 5, root: [2, 2], limb: 7, digit: [4, 2], eye: [6, 4], mouth: 3, thick: 1.05 },
    far: { rows: 20, columns: 5, lip: 3, root: [1, 1], limb: 5, digit: null, eye: [4, 3], mouth: 0, thick: 1.35 },
  },
};
