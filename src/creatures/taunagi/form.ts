import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import type { FinPlan } from '../fish/fins';
import type { Shape } from '../fish/form';

/** タウナギの形。ひれは皮のひだだけで、胸びれも腹びれもない。頭だけがふくらみ、体は丸い筒のまま、尾がむちのようにとがる */

const { lerp, smoothstep } = MathUtils;
const END = 0.985;

/** 上あごの先は丸く、すぐ後ろから額が上がって、えらの上でこぶのようにふくらむ。肛門（0.7）より後ろは、まっすぐ細る */
const top = curve([
  [0, -0.0042], [0.002, 0.0014], [0.0073, 0.0056], [0.0147, 0.0086], [0.022, 0.0112], [0.029, 0.0138], [0.037, 0.0176], [0.048, 0.0217],
  [0.06, 0.0242], [0.074, 0.0246], [0.092, 0.0233], [0.12, 0.0226], [0.2, 0.0232], [0.35, 0.0236], [0.5, 0.0228], [0.62, 0.021], [0.7, 0.0188],
  [0.78, 0.0146], [0.86, 0.0099], [0.93, 0.0056], [0.97, 0.0026], [END, 0.001],
], true);
/** 下あごは上あごより短い。のどは、えら穴のすぐ前で袋のようにふくらむ */
const bottom = curve([
  [0, -0.0053], [0.002, -0.0118], [0.0073, -0.0172], [0.0147, -0.02], [0.022, -0.0218], [0.029, -0.0246], [0.037, -0.0269], [0.048, -0.0288],
  [0.06, -0.0291], [0.071, -0.0277], [0.084, -0.0249], [0.1, -0.0236], [0.14, -0.0236], [0.25, -0.0246], [0.42, -0.0249], [0.55, -0.0236],
  [0.65, -0.0209], [0.7, -0.0182], [0.78, -0.0136], [0.86, -0.0091], [0.93, -0.0051], [0.97, -0.0023], [END, -0.0008],
], true);
/** 上から見ると、頬が一番太く、えらの後ろでくびれる */
const width = curve([
  [0, 0], [0.002, 0.0078], [0.006, 0.0115], [0.012, 0.0138], [0.022, 0.0168], [0.034, 0.0203], [0.048, 0.0236], [0.062, 0.0247], [0.078, 0.0232], [0.098, 0.0208],
  [0.14, 0.0205], [0.25, 0.0218], [0.4, 0.0222], [0.52, 0.0208], [0.62, 0.0182], [0.7, 0.0148], [0.78, 0.0106], [0.86, 0.0068], [0.93, 0.0036], [END, 0.0006],
], true);

const LIP = { start: -0.0092, fall: 0.08, end: 0.035 } as const;
const straight = (s: number) => LIP.start - LIP.fall * s;
const widest = curve([
  [0, -0.0049], [0.004, -0.0062], [0.012, -0.0082], [0.024, -0.0094], [LIP.end, -0.01], [0.055, -0.0068], [0.085, -0.002], [0.12, -0.0008], [0.4, -0.0008], [0.7, 0.0002], [END, 0.0001],
], true);
/** 口の線の前の端は、丸い口先の面に沿わせる */
const FRONT = 0.0035;
const share = (widest(FRONT) - straight(FRONT)) / (widest(FRONT) - bottom(FRONT));
const cleft = (s: number) => (s < FRONT ? lerp(lerp(widest(0), bottom(0), share), straight(FRONT), s / FRONT) : straight(s));

/** 側線は、頭の後ろから尾の先まで、体の真ん中のわずかに上を通る */
const lateral = curve([[0, 0.002], [0.07, 0.005], [0.14, 0.0045], [0.4, 0.0025], [0.7, 0.001], [END, 0.0002]]);

/**
 * 尾を縁取る皮のひだと、のどの奥の栓。
 * 尾びれや背びれの種類は先が遅れて付いてくるので、体長の0.3%しかないひだは横倒しになる。
 * 対のひれの種類（FIN.pelvic の仲間）を左右 0 で使い、付け根の胴と一緒に曲げる
 */
export const UPPER = 4.1;
export const PLUG = 4.2;
export const UNDER = 4.3;
/** ひだの始まり。背は肛門の少し前、尻は肛門のすぐ後ろ */
export const FOLD_START = [0.64, 0.712] as const;

const FOLD = new Color(0xa8642a);
const GULLET = new Color(0x2a0f0d);
const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

/** 背と尻のひだは、とがった尾の先で合わさる */
function fold(kind: number, from: number, side: 1 | -1): FinPlan {
  const edge = side > 0 ? top : bottom;
  const rootAt = (u: number) => lerp(from, END - 0.004, u ** 0.85);
  const tall = curve([[0, 0.0002], [0.12, 0.0016], [0.45, 0.0029], [0.75, 0.003], [0.92, 0.0017], [1, 0]]);
  const middle = 0.0001;
  return {
    kind, rays: 36, spines: 0, notch: 0, sweep: 0, thickness: 0.0008, tint: FOLD, side: 0,
    base: (u) => along(rootAt(u), lerp(edge(rootAt(u)) - side * 0.0014, middle, smoothstep(u, 0.86, 1))),
    tip: (u) => {
      const s = lerp(rootAt(u) + 0.004, 1, smoothstep(u, 0.8, 1));
      return along(s, lerp(edge(rootAt(u)), middle, smoothstep(u, 0.86, 1)) + side * tall(u));
    },
  };
}

/** 口の部品は、奥の端に細いすき間が残る。頭の小さな魚では向こうの水が透けるので、体の中に暗い板を1枚立ててふさぐ */
function plug(): FinPlan {
  const across = (y: number, half: number) => (u: number) => along(0.067, y).setX(lerp(-half, half, u));
  return { kind: PLUG, rays: 3, spines: 0, notch: 0, sweep: 0, thickness: 0, tint: GULLET, side: 0, base: across(-0.0205, 0.0125), tip: across(0.004, 0.019) };
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.96, 0.96],
  /** 目はごく小さく、頭の高い所の、前から4分の1にある */
  eye: { s: 0.0225, y: 0.0034, radius: 0.0043 },
  /**
   * えら穴は、のどの下で左右がつながった1本の切れ込み。
   * 部品の V 字の切れ込みをほぼまっすぐにして（apex を s に寄せる）腹の真ん中を横切らせ、above を大きくして横では消す
   */
  gill: { s: 0.081, y: -0.0185, above: 70, apex: 0.0775, reach: 0.017, round: 0.004 },
  gillStep: 0.0006,
  lip: { ...LIP, line: cleft },
  // 横に広い口を一気に開き、獲物を水ごと吸い込む。のどの袋が大きく下がる
  jaw: { open: 0.66, joint: [0.052, -0.0175], reach: [0.0008, 0.001], veil: 0.78, lift: 0.18, throat: 0.0075, flare: 0.0025, flesh: 0xcf9184, rim: 0xc79a68, deep: 0x6e2c26 },
  fins: () => [fold(UPPER, FOLD_START[0], 1), fold(UNDER, FOLD_START[1], -1), plug()],
};
