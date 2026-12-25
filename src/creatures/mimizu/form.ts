import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import type { Mold } from '../fish/mold';
import { addTube } from '../shell/form';
import type { Level } from '../shoal';

/** ミミズの形。まっすぐ伸ばした長さが 1 の、1本の管。うねりは描くときに付ける */

const { clamp, lerp } = MathUtils;

/** 節の数と、環帯のある節。環帯は、14〜16番目の節がつながって1枚の帯になったもの */
const SEGMENTS = 88;
export const BAND = [13, 16] as const;
/** 何番目の節かで決まる、頭の先からの距離。後ろほど節が詰まる */
const placeOf = curve([[0, 0], [1.4, 0.02], [BAND[0], 0.165], [BAND[1], 0.222], [48, 0.6], [74.5, 0.88], [SEGMENTS, 1]]);

/** 胴の半径。頭は円すい形に尖り、環帯は少し細く、尾の先は丸く終わる */
const girth = curve([[0, 0.0014], [0.004, 0.0068], [0.0125, 0.0092], [0.018, 0.0136], [0.05, 0.0195], [0.1, 0.0245], [0.155, 0.0262], [0.168, 0.0245], [0.219, 0.0245], [0.232, 0.0262], [0.4, 0.0268], [0.7, 0.0258], [0.9, 0.0232], [0.965, 0.0195], [0.99, 0.0125], [1, 0.0012]]);
/** 節の真ん中（剛毛の並ぶ所）でふくらみ、境目でくびれる */
const swell = (node: number) => (node > BAND[0] && node < BAND[1] ? 0 : 0.03 * (0.5 - 0.5 * Math.cos(node * Math.PI * 2)) - 0.02);

const BLANK = new Color(1, 1, 1);
const ORIGIN = new Vector3();
/** 映り方ごとの、周りの角の数と、1節あたりの行の数。遠くでは、消えないように太らせる */
const DETAILS: Readonly<Record<Level, { readonly around: number; readonly rows: number; readonly thick: number }>> = {
  near: { around: 16, rows: SEGMENTS * 2, thick: 1 },
  mid: { around: 8, rows: 72, thick: 1.12 },
  far: { around: 6, rows: 36, thick: 1.3 },
};

export function buildWorm(mold: Mold, level: Level): void {
  const { around, rows, thick } = DETAILS[level];
  addTube(mold, {
    path: (v) => new Vector3(0, 0, 0.5 - placeOf(v * SEGMENTS)),
    radius: (v) => {
      const s = placeOf(v * SEGMENTS);
      // 節のくびれは、境目と真ん中に1行ずつ置く近くの細かさだけに付ける
      const r = girth(s) * (1 + (level === 'near' ? swell(v * SEGMENTS) : 0)) * lerp(1, thick, clamp(s * 20, 0, 1));
      return [r, r * 0.96];
    },
    around, steps: rows, rig: (_, v) => [0, v * SEGMENTS, placeOf(v * SEGMENTS), 0], base: ORIGIN, tint: () => BLANK,
  });
}
