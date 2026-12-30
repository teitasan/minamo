import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** マハゼの形。写真から測った割合で、ヨシノボリより胴が長く低く、鼻先が長い。腹の吸盤は小さい */

const { lerp } = MathUtils;
const END = 0.822;

/** 鼻先は長くなだらかで、目の球が頭の上へ出る。うなじから先は、背びれの前でわずかに高いだけの低い背 */
const top = curve([
  [0, -0.0135], [0.004, 0], [0.01, 0.009], [0.02, 0.0175], [0.04, 0.028], [0.06, 0.0345], [0.08, 0.0385], [0.1, 0.04], [0.125, 0.0415], [0.16, 0.0455],
  [0.2, 0.05], [0.25, 0.0535], [0.31, 0.054], [0.4, 0.051], [0.5, 0.0465], [0.6, 0.0395], [0.68, 0.034], [0.74, 0.0315], [0.79, 0.0325], [END, 0.0335],
], true);
/** あごから腹までは、水底に付けられるように平ら */
const bottom = curve([
  [0, -0.021], [0.004, -0.0295], [0.012, -0.0365], [0.025, -0.0425], [0.045, -0.0485], [0.07, -0.0535], [0.1, -0.0575], [0.15, -0.063], [0.2, -0.0675],
  [0.26, -0.07], [0.38, -0.07], [0.46, -0.066], [0.54, -0.058], [0.62, -0.0495], [0.7, -0.042], [0.76, -0.0385], [END, -0.038],
], true);
/** 上から見ると、口先は丸く広く、ほおで一番太い。そこから尾まで、長く細くなる */
const width = curve([
  [0, 0], [0.004, 0.0195], [0.012, 0.0325], [0.03, 0.045], [0.06, 0.053], [0.1, 0.0575], [0.15, 0.0635], [0.2, 0.066], [0.25, 0.0625], [0.3, 0.0575],
  [0.4, 0.052], [0.5, 0.0435], [0.6, 0.033], [0.7, 0.0225], [0.75, 0.0172], [0.785, 0.0115], [0.806, 0.0065], [END, 0.002],
], true);
const widest = curve([[0, -0.018], [0.03, -0.019], [0.1, -0.015], [0.2, -0.018], [0.35, -0.012], [0.55, -0.006], [END, -0.002]], true);
/** マハゼに側線はない。うろこの並びと斑の基準にする線で、頭では目の中心を通す */
const lateral = curve([[0, -0.002], [0.05, 0.014], [0.105, 0.0285], [0.16, 0.022], [0.26, 0.002], [0.4, -0.006], [0.6, -0.005], [END, -0.002]]);

const DORSAL = new Color(0x958566);
const PALE = new Color(0xd0c39e);
const DISC = new Color(0xc9cabd);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xa0906c;
const TAIL = new Color(TAIL_ROOT);
/** 腹びれが左右でつながった小さな吸盤。s は縁の中心、long と wide は前後と左右の半径、drop は縁の高さ（前, 後ろ） */
export const SUCKER = { s: 0.3, long: 0.047, wide: 0.035, drop: [-0.084, -0.093] } as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  /** 第1背びれは低い三角。前の2、3本が高く、後ろへ下がる */
  const spinyAt = (u: number) => 0.298 + 0.122 * u;
  const spinyLean = curve([[0, 0.325], [0.2, 0.362], [0.4, 0.396], [0.7, 0.432], [1, 0.45]]);
  const spinyTip = curve([[0, 0.116], [0.15, 0.131], [0.35, 0.13], [0.7, 0.103], [1, 0.07]]);
  /** 第2背びれは長く、後ろへ低くなる */
  const softAt = (u: number) => 0.452 + 0.253 * u;
  const softLean = curve([[0, 0.47], [0.12, 0.507], [0.35, 0.582], [0.65, 0.677], [1, 0.765]]);
  const softTip = curve([[0, 0.112], [0.12, 0.123], [0.35, 0.116], [0.65, 0.096], [1, 0.062]]);
  const analAt = (u: number) => 0.486 + 0.184 * u;
  const analLean = curve([[0, 0.5], [0.15, 0.535], [0.5, 0.614], [0.8, 0.685], [1, 0.722]]);
  const analTip = curve([[0, -0.086], [0.15, -0.099], [0.5, -0.096], [0.8, -0.084], [1, -0.067]]);
  /** 尾びれは、真ん中が後ろへ長く出る、丸いうちわ */
  const tailReach = curve([[0, 1], [0.3, 0.992], [0.55, 0.968], [0.8, 0.924], [0.92, 0.892], [1, 0.862]]);
  const tailSpan = curve([[0, 0], [0.3, 0.026], [0.55, 0.05], [0.8, 0.0705], [0.92, 0.0765], [1, 0.0745]]);
  return [
    {
      kind: FIN.spiny, rays: 8, spines: 8, notch: 0.07, sweep: 0.007, thickness: 0.0018, tint: DORSAL, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.004), tip: (u) => along(spinyLean(u), spinyTip(u)),
    },
    {
      kind: FIN.soft, rays: 14, spines: 0, notch: 0, sweep: 0.007, thickness: 0.0018, tint: DORSAL, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.004), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 12, spines: 0, notch: 0, sweep: 0.005, thickness: 0.0018, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.0026, tint: TAIL, side: 0,
      base: (u) => along(0.795 + 0.013 * (1 - (2 * u - 1) ** 2), lerp(0.0325, -0.037, u)),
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
  const pectoral = fan(new Vector3(0.7 * side, -0.06, -0.74), new Vector3(0, -1, 0.05), [-0.56, 0.56],
    curve([[0, 0.1], [0.15, 0.13], [0.35, 0.15], [0.55, 0.15], [0.8, 0.122], [1, 0.084]]));
  const shoulder = (u: number) => onSkin(0.262 + 0.004 * Math.sin(u * Math.PI), lerp(0.006, -0.047, u), 0.003);
  /** 吸盤の片側。前の真ん中（u = 0）から外を回り、後ろの真ん中（u = 1）でもう片側とつながる */
  const ring = (u: number, s: number, long: number, wide: number, front: number, rear: number) => {
    const turn = Math.PI * u;
    return new Vector3(Math.sin(turn) * wide * side, lerp(front, rear, (1 - Math.cos(turn)) / 2), 0.5 - s + Math.cos(turn) * long);
  };
  return [
    {
      kind: FIN.pectoral, rays: 20, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0014, tint: PALE, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      // 左右の縁が離れないよう、side をごく小さくして、ふつうの腹びれのような羽ばたきを止める
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0, thickness: 0.0014, tint: DISC, side: side * 0.001,
      base: (u) => ring(u, 0.284, 0.0012, 0.001, bottom(0.284) - 0.0012, bottom(0.284) - 0.0012),
      tip: (u) => ring(u, SUCKER.s, SUCKER.long, SUCKER.wide, ...SUCKER.drop),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 頭の上も腹も平たい
  round: [0.88, 0.86],
  eye: { s: 0.105, y: 0.0285, radius: 0.0185 },
  gill: { s: 0.25, y: -0.016, above: 9, apex: 0.19, reach: 0.104, round: 0.02 },
  gillStep: 0.0028,
  // 上唇が下唇にかぶさる低い口が、わずかに下がりながら、目の前の縁の下で終わる
  lip: { start: -0.0185, fall: 0.24, end: 0.076 },
  jaw: { open: 0.52, joint: [0.108, -0.04], reach: [0.012, 0.007], veil: 0.46, lift: 0.12, throat: 0.012, flare: 0.02, flesh: 0xcaa192, rim: 0xd8ccb0, deep: 0x23130f },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
