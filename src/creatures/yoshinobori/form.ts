import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ヨシノボリ（トウヨシノボリの仲間）の形。写真から測った割合で、頭は幅が広く、目は頭の上に飛び出し、腹びれは丸い吸盤になる */

const { lerp } = MathUtils;
const END = 0.83;

/** 口先は丸く低く、目の間は平らで、目の球だけが頭の上へ飛び出す。うなじから背へ、もう一度盛り上がる */
const top = curve([
  [0, -0.005], [0.004, 0.0075], [0.01, 0.0155], [0.02, 0.0225], [0.04, 0.0315], [0.06, 0.0385], [0.08, 0.0425], [0.1, 0.044], [0.125, 0.0465], [0.15, 0.052],
  [0.18, 0.06], [0.21, 0.064], [0.3, 0.068], [0.36, 0.0655], [0.46, 0.0615], [0.52, 0.0555], [0.6, 0.0475], [0.66, 0.0425], [0.72, 0.04], [0.78, 0.042], [END, 0.0435],
], true);
/** あごから腹までは、水底に付けられるように平ら */
const bottom = curve([
  [0, -0.013], [0.004, -0.026], [0.012, -0.0365], [0.025, -0.0465], [0.045, -0.0565], [0.07, -0.0635], [0.1, -0.069], [0.15, -0.077], [0.2, -0.0845],
  [0.26, -0.0875], [0.38, -0.0885], [0.44, -0.0855], [0.5, -0.0785], [0.56, -0.0705], [0.62, -0.0635], [0.68, -0.058], [0.74, -0.053], [0.78, -0.05], [END, -0.05],
], true);
/** 上から見ると、口先は丸く広く、ほおで一番太い。胴は頭より細い */
const width = curve([
  [0, 0], [0.004, 0.022], [0.012, 0.037], [0.03, 0.0515], [0.06, 0.059], [0.1, 0.0635], [0.15, 0.0725], [0.2, 0.0745], [0.25, 0.069], [0.3, 0.0625],
  [0.4, 0.057], [0.5, 0.049], [0.6, 0.0385], [0.7, 0.028], [0.76, 0.0215], [0.795, 0.014], [0.815, 0.0075], [END, 0.002],
], true);
/** ほおがふくらむので、頭では一番太い所が低い */
const widest = curve([[0, -0.0085], [0.03, -0.016], [0.1, -0.014], [0.2, -0.021], [0.35, -0.013], [0.55, -0.005], [END, -0.003]], true);
/** ヨシノボリに側線はない。うろこの並びと斑の基準にする線で、頭では目の中心を通す */
const lateral = curve([[0, 0.006], [0.05, 0.02], [0.1, 0.032], [0.16, 0.026], [0.26, 0.006], [0.4, -0.004], [0.6, -0.005], [END, -0.003]]);

const DORSAL = new Color(0x8b7658);
const PALE = new Color(0xc9b994);
const DISC = new Color(0xb9bfbf);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x9c8a68;
const TAIL = new Color(TAIL_ROOT);
/** 腹びれが左右でつながった吸盤。s は縁の中心、long と wide は前後と左右の半径、drop は縁の高さ（前, 後ろ） */
export const SUCKER = { s: 0.299, long: 0.057, wide: 0.05, drop: [-0.108, -0.122] } as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const spinyAt = (u: number) => 0.307 + 0.121 * u;
  /** 雄の第1背びれは、2〜4番目の棘が伸びた烏帽子の形。雌や若い魚では、描くときに先を消して低くする */
  const spinyLean = curve([[0, 0.333], [0.2, 0.366], [0.4, 0.413], [0.6, 0.448], [0.8, 0.456], [1, 0.45]]);
  const spinyTip = curve([[0, 0.137], [0.2, 0.183], [0.4, 0.208], [0.6, 0.184], [0.8, 0.142], [1, 0.1]]);
  const softAt = (u: number) => 0.463 + 0.152 * u;
  const softLean = curve([[0, 0.473], [0.15, 0.504], [0.35, 0.562], [0.6, 0.632], [0.8, 0.678], [1, 0.704]]);
  const softTip = curve([[0, 0.145], [0.15, 0.158], [0.35, 0.161], [0.6, 0.15], [0.8, 0.134], [1, 0.108]]);
  const analAt = (u: number) => 0.503 + 0.122 * u;
  const analLean = curve([[0, 0.511], [0.2, 0.546], [0.5, 0.61], [0.8, 0.668], [1, 0.698]]);
  const analTip = curve([[0, -0.112], [0.2, -0.131], [0.5, -0.13], [0.8, -0.115], [1, -0.09]]);
  /** 尾びれは、切れ込みのない丸いうちわ */
  const tailReach = curve([[0, 1], [0.3, 0.996], [0.55, 0.978], [0.8, 0.936], [0.92, 0.902], [1, 0.868]]);
  const tailSpan = curve([[0, 0], [0.3, 0.031], [0.55, 0.06], [0.8, 0.087], [0.92, 0.0955], [1, 0.0935]]);
  return [
    {
      kind: FIN.spiny, rays: 6, spines: 6, notch: 0.07, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.004), tip: (u) => along(spinyLean(u), spinyTip(u)),
    },
    {
      kind: FIN.soft, rays: 9, spines: 0, notch: 0, sweep: 0.008, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.004), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.802 + 0.013 * (1 - (2 * u - 1) ** 2), lerp(0.0425, -0.049, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), Math.sign(p) * tailSpan(Math.abs(p)) - 0.001);
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは大きな丸いうちわ。横へ張り出して、体の前を支える */
  const pectoral = fan(new Vector3(0.66 * side, -0.16, -0.76), new Vector3(0, -1, 0.05), [-0.62, 0.66],
    curve([[0, 0.112], [0.15, 0.144], [0.35, 0.166], [0.55, 0.168], [0.8, 0.138], [1, 0.096]]));
  const shoulder = (u: number) => onSkin(0.268 + 0.004 * Math.sin(u * Math.PI), lerp(0.008, -0.058, u), 0.003);
  /** 吸盤の片側。前の真ん中（u = 0）から外を回り、後ろの真ん中（u = 1）でもう片側とつながる */
  const ring = (u: number, s: number, long: number, wide: number, front: number, rear: number) => {
    const turn = Math.PI * u;
    return new Vector3(Math.sin(turn) * wide * side, lerp(front, rear, (1 - Math.cos(turn)) / 2), 0.5 - s + Math.cos(turn) * long);
  };
  return [
    {
      kind: FIN.pectoral, rays: 20, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      // 左右の縁が離れないよう、side をごく小さくして、ふつうの腹びれのような羽ばたきを止める
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0, thickness: 0.0015, tint: DISC, side: side * 0.001,
      base: (u) => ring(u, 0.288, 0.0012, 0.001, bottom(0.288) - 0.0015, bottom(0.288) - 0.0015),
      tip: (u) => ring(u, SUCKER.s, SUCKER.long, SUCKER.wide, ...SUCKER.drop),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 頭の上も腹も平たい
  round: [0.88, 0.88],
  eye: { s: 0.1, y: 0.032, radius: 0.0215 },
  gill: { s: 0.258, y: -0.018, above: 9, apex: 0.196, reach: 0.118, round: 0.02 },
  gillStep: 0.003,
  // 厚い唇の口が、斜め下へ裂けて、目の前の縁の手前で終わる
  lip: { start: -0.008, fall: 0.56, end: 0.066 },
  jaw: { open: 0.58, joint: [0.1, -0.045], reach: [0.009, 0.003], veil: 0.42, lift: 0.16, throat: 0.012, flare: 0.022, flesh: 0xc79a86, rim: 0xd2c0a4, deep: 0x22110d },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
