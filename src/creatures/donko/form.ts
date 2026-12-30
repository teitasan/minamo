import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ドンコの形。写真から測った割合で、体長の3割を占める幅広い頭に、上を向いた大きな口が付く。腹びれは左右に離れていて、吸盤にならない */

const { lerp } = MathUtils;
const END = 0.826;

/** 下あごが上あごより前へ出るので、口先の上に段が付く。頭の上は平たく、背びれの前まで高くなる */
const top = curve([
  [0, -0.008], [0.003, -0.004], [0.007, -0.0015], [0.0095, 0], [0.0125, 0.0085], [0.0175, 0.0145], [0.03, 0.0225], [0.05, 0.032], [0.075, 0.041], [0.1, 0.047],
  [0.13, 0.055], [0.18, 0.069], [0.24, 0.084], [0.3, 0.0945], [0.36, 0.099], [0.42, 0.0975], [0.5, 0.0895], [0.58, 0.0765], [0.66, 0.061], [0.72, 0.0525], [0.77, 0.0495], [0.794, 0.049], [0.811, 0.0435], [END, 0.03],
], true);
const bottom = curve([
  [0, -0.0115], [0.003, -0.0195], [0.008, -0.027], [0.02, -0.0375], [0.045, -0.051], [0.08, -0.064], [0.12, -0.075], [0.17, -0.084], [0.23, -0.0895],
  [0.3, -0.093], [0.38, -0.094], [0.46, -0.0885], [0.54, -0.0775], [0.62, -0.0635], [0.7, -0.0525], [0.77, -0.049], [0.794, -0.0485], [0.811, -0.043], [END, -0.03],
], true);
/** 上から見ると、口先は丸く、ほおの張った頭が体で一番太い */
const width = curve([
  [0, 0], [0.003, 0.021], [0.008, 0.034], [0.015, 0.044], [0.028, 0.055], [0.05, 0.067], [0.08, 0.078], [0.12, 0.089], [0.17, 0.098], [0.22, 0.101],
  [0.28, 0.096], [0.34, 0.086], [0.4, 0.077], [0.48, 0.066], [0.56, 0.053], [0.64, 0.04], [0.72, 0.028], [0.78, 0.018], [0.81, 0.0095], [END, 0.0025],
], true);
const widest = curve([[0, -0.0095], [0.0125, -0.008], [0.04, -0.017], [0.1, -0.022], [0.2, -0.022], [0.35, -0.018], [0.5, -0.004], [END, 0]], true);
/** 側線はない。うろこの並びの基準にする線 */
const lateral = curve([[0, 0.004], [0.1, 0.012], [0.24, 0.012], [0.4, 0.006], [0.6, 0.002], [END, 0]]);

const DORSAL = new Color(0x5a4c33);
const PALE = new Color(0x8a7a56);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x7d6a42;
const TAIL = new Color(TAIL_ROOT);

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 第1背びれは低く丸い。第2背びれのほうが高い */
  const spinyAt = (u: number) => 0.347 + 0.122 * u;
  const spinyLean = curve([[0, 0.354], [0.2, 0.385], [0.45, 0.429], [0.7, 0.468], [0.88, 0.49], [1, 0.492]]);
  const spinyTip = curve([[0, 0.147], [0.2, 0.169], [0.45, 0.17], [0.7, 0.154], [0.88, 0.129], [1, 0.107]]);
  const softAt = (u: number) => 0.505 + 0.143 * u;
  const softLean = curve([[0, 0.515], [0.15, 0.552], [0.4, 0.62], [0.7, 0.69], [0.9, 0.722], [1, 0.722]]);
  const softTip = curve([[0, 0.147], [0.15, 0.176], [0.4, 0.182], [0.7, 0.156], [0.9, 0.118], [1, 0.09]]);
  const analAt = (u: number) => 0.553 + 0.103 * u;
  const analLean = curve([[0, 0.565], [0.2, 0.603], [0.45, 0.655], [0.75, 0.71], [0.92, 0.728], [1, 0.724]]);
  const analTip = curve([[0, -0.115], [0.2, -0.146], [0.45, -0.156], [0.75, -0.137], [0.92, -0.105], [1, -0.083]]);
  /** 尾びれは大きなうちわ形 */
  const tailReach = curve([[0, 1], [0.35, 0.995], [0.6, 0.979], [0.8, 0.951], [0.93, 0.918], [1, 0.886]]);
  const tailSpan = curve([[0, 0], [0.35, 0.036], [0.6, 0.062], [0.8, 0.08], [0.93, 0.086], [1, 0.0825]]);
  return [
    {
      kind: FIN.spiny, rays: 7, spines: 7, notch: 0.12, sweep: 0.006, thickness: 0.0032, tint: DORSAL, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.005), tip: (u) => along(spinyLean(u), spinyTip(u)),
    },
    {
      kind: FIN.soft, rays: 10, spines: 1, notch: 0.04, sweep: 0.008, thickness: 0.003, tint: DORSAL, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.005), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 8, spines: 1, notch: 0.03, sweep: 0.007, thickness: 0.003, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.005), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.004, tint: TAIL, side: 0,
      base: (u) => along(0.796 + 0.022 * (1 - (2 * u - 1) ** 2), lerp(0.047, -0.0465, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)));
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは、体を支える大きな扇。横へ張り出す */
  const pectoral = fan(new Vector3(0.74 * side, -0.14, -0.66), new Vector3(0, -1, -0.12), [-0.68, 0.66],
    curve([[0, 0.112], [0.15, 0.143], [0.4, 0.161], [0.65, 0.156], [0.85, 0.13], [1, 0.095]]));
  const shoulder = (u: number) => onSkin(0.312 + 0.006 * Math.sin(u * Math.PI), lerp(0.016, -0.057, u), 0.004);
  /** 腹びれは、のどの後ろから左右別々に出て、先が尖る */
  const pelvic = fan(new Vector3(0.36 * side, -0.4, -0.84), new Vector3(-0.75 * side, 0.1, -0.5), [-0.3, 0.42],
    curve([[0, 0.068], [0.3, 0.094], [0.62, 0.102], [0.85, 0.083], [1, 0.058]]));
  const hip = (u: number) => onSkin(0.3 + 0.01 * u, bottom(0.305) + lerp(0.0095, 0.0045, u), 0.004);
  return [
    {
      kind: FIN.pectoral, rays: 15, spines: 0, notch: 0.03, sweep: 0.004, thickness: 0.003, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 6, spines: 1, notch: 0.04, sweep: 0.003, thickness: 0.0025, tint: PALE, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
  ];
}

/** 口の線の高さ。先では、突き出た下あごの上へ下がる。肌の絵でも、同じ値から式を作る */
export const LIP = { start: 0.0115, fall: 0.54, dip: 0.0145, wide: 0.0105, end: 0.09 } as const;
const lineAt = (s: number) => LIP.start - LIP.fall * s - LIP.dip * Math.exp(-((s / LIP.wide) ** 2));

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  round: [0.86, 0.88],
  /** 目は小さく、頭の上寄りに離れて付く */
  eye: { s: 0.094, y: 0.03, radius: 0.0168 },
  gill: { s: 0.298, y: -0.02, above: 9, apex: 0.2, reach: 0.135, round: 0.022 },
  gillStep: 0.0036,
  lip: { start: LIP.start, fall: LIP.fall, end: LIP.end, line: lineAt },
  // 頭の幅いっぱいの口が、待ち伏せから一気に開いて、獲物を丸ごと吸い込む
  jaw: { open: 0.74, joint: [0.112, -0.052], reach: [0.02, 0.005], under: 0.0125, veil: 0.55, lift: 0.2, throat: 0.018, flare: 0.034, flesh: 0xd2a896, rim: 0xb9a888, deep: 0x2a1512 },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
