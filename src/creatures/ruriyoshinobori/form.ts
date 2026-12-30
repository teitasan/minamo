import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** ルリヨシノボリの形。記載論文の計測値を体長の割合に直した。トウヨシノボリより口先が長く、胴は尾の付け根まで太いままで、雄の第1背びれは鎌の形に伸びる */

const { lerp } = MathUtils;
const END = 0.827;

/** 口先は長くなだらかに下がり、目の球だけが頭の上へ出る。背はほぼまっすぐ。体の終わりは丸く閉じて、尾びれとの境目を縦の線に見せない */
const top = curve([
  [0, -0.008], [0.004, 0.0035], [0.01, 0.0115], [0.02, 0.0185], [0.04, 0.0275], [0.065, 0.0355], [0.09, 0.0415], [0.115, 0.0445], [0.14, 0.0475], [0.17, 0.0525],
  [0.21, 0.0585], [0.26, 0.0625], [0.32, 0.0645], [0.42, 0.063], [0.5, 0.06], [0.58, 0.0555], [0.65, 0.052], [0.72, 0.05], [0.78, 0.0515], [0.804, 0.0515], [0.82, 0.0455], [END, 0.032],
], true);
/** あごから腹までは、石に付けられるように平ら */
const bottom = curve([
  [0, -0.0165], [0.004, -0.028], [0.012, -0.0375], [0.025, -0.046], [0.045, -0.0545], [0.07, -0.061], [0.1, -0.0665], [0.15, -0.0735], [0.2, -0.0785],
  [0.26, -0.081], [0.38, -0.081], [0.46, -0.0785], [0.52, -0.0735], [0.58, -0.067], [0.65, -0.061], [0.72, -0.0575], [0.78, -0.0565], [0.804, -0.0555], [0.82, -0.05], [END, -0.036],
], true);
/** ほおがふくらんで、頭は胴よりずっと幅が広い */
const width = curve([
  [0, 0], [0.004, 0.023], [0.012, 0.0385], [0.03, 0.053], [0.06, 0.0615], [0.1, 0.068], [0.15, 0.0785], [0.19, 0.0825], [0.24, 0.0785], [0.3, 0.069],
  [0.4, 0.0605], [0.5, 0.0535], [0.6, 0.0445], [0.7, 0.0335], [0.76, 0.025], [0.795, 0.0165], [0.818, 0.0085], [END, 0.002],
], true);
const widest = curve([[0, -0.011], [0.03, -0.017], [0.1, -0.016], [0.19, -0.022], [0.35, -0.012], [0.55, -0.005], [END, -0.002]], true);
/** ヨシノボリの仲間に側線はない。うろこの並びと斑の基準にする線で、頭では目の中心を通す */
const lateral = curve([[0, 0.002], [0.05, 0.0175], [0.112, 0.0325], [0.17, 0.026], [0.27, 0.006], [0.4, -0.003], [0.6, -0.004], [END, -0.002]]);

const DORSAL = new Color(0x7d6248);
const PALE = new Color(0xb39a7c);
const DISC = new Color(0xb4babd);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0x9a7a58;
const TAIL = new Color(TAIL_ROOT);
/** 腹びれが左右でつながった吸盤。s は縁の中心、long と wide は前後と左右の半径、drop は縁の高さ（前, 後ろ） */
export const SUCKER = { s: 0.304, long: 0.061, wide: 0.053, drop: [-0.102, -0.116] } as const;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const spinyAt = (u: number) => 0.315 + 0.137 * u;
  /** 雄の第1背びれは、2番目の棘が長く伸びて後ろへ反る。雌や若い魚では、描くときに先を消して丸く低くする */
  const spinyLean = curve([[0, 0.366], [0.1, 0.424], [0.2, 0.49], [0.3, 0.486], [0.4, 0.474], [0.6, 0.462], [0.8, 0.463], [1, 0.472]]);
  const spinyTip = curve([[0, 0.166], [0.1, 0.212], [0.2, 0.246], [0.3, 0.219], [0.4, 0.193], [0.6, 0.157], [0.8, 0.127], [1, 0.094]]);
  const softAt = (u: number) => 0.487 + 0.137 * u;
  /** 第2背びれは、後ろの条ほど長く、尾びれの近くまで届く */
  const softLean = curve([[0, 0.505], [0.15, 0.54], [0.4, 0.61], [0.7, 0.696], [0.88, 0.742], [1, 0.756]]);
  const softTip = curve([[0, 0.139], [0.15, 0.154], [0.4, 0.158], [0.7, 0.149], [0.88, 0.134], [1, 0.113]]);
  const analAt = (u: number) => 0.503 + 0.112 * u;
  const analLean = curve([[0, 0.513], [0.2, 0.549], [0.5, 0.617], [0.8, 0.688], [1, 0.722]]);
  const analTip = curve([[0, -0.103], [0.2, -0.123], [0.5, -0.127], [0.8, -0.117], [1, -0.093]]);
  /** 尾びれは、体より丈の高い、大きな丸いうちわ */
  const tailReach = curve([[0, 1], [0.3, 0.995], [0.55, 0.975], [0.8, 0.931], [0.92, 0.895], [1, 0.858]]);
  const tailSpan = curve([[0, 0], [0.3, 0.035], [0.55, 0.068], [0.8, 0.098], [0.92, 0.1075], [1, 0.106]]);
  return [
    {
      // 膜の切れ込みは小さく。伸びた先が細いので、深く切ると棘ごとに裂けて見える
      kind: FIN.spiny, rays: 6, spines: 6, notch: 0.04, sweep: 0.012, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(spinyAt(u), top(spinyAt(u)) - 0.004), tip: (u) => along(spinyLean(u), spinyTip(u)),
    },
    {
      kind: FIN.soft, rays: 9, spines: 0, notch: 0, sweep: 0.01, thickness: 0.002, tint: DORSAL, side: 0,
      base: (u) => along(softAt(u), top(softAt(u)) - 0.004), tip: (u) => along(softLean(u), softTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: PALE, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 17, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.797 + 0.022 * (1 - (2 * u - 1) ** 2), lerp(0.0508, -0.0548, u)),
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
  /** 胸びれは大きな丸いうちわ。横へ張り出して、流れの中で体の前を支える */
  const pectoral = fan(new Vector3(0.62 * side, -0.14, -0.8), new Vector3(0, -1, 0.05), [-0.62, 0.66],
    curve([[0, 0.12], [0.15, 0.156], [0.35, 0.182], [0.55, 0.184], [0.8, 0.15], [1, 0.102]]));
  const shoulder = (u: number) => onSkin(0.273 + 0.004 * Math.sin(u * Math.PI), lerp(0.012, -0.056, u), 0.003);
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
      base: (u) => ring(u, 0.291, 0.0012, 0.001, bottom(0.291) - 0.0015, bottom(0.291) - 0.0015),
      tip: (u) => ring(u, SUCKER.s, SUCKER.long, SUCKER.wide, ...SUCKER.drop),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 頭の上も腹も平たい
  round: [0.88, 0.88],
  eye: { s: 0.112, y: 0.0325, radius: 0.0198 },
  gill: { s: 0.262, y: -0.017, above: 9, apex: 0.2, reach: 0.118, round: 0.02 },
  gillStep: 0.003,
  // 厚い唇の口が、約20度下がりながら裂けて、目の前の縁の下で終わる
  lip: { start: -0.0125, fall: 0.38, end: 0.086 },
  jaw: { open: 0.58, joint: [0.12, -0.049], reach: [0.01, 0.004], veil: 0.42, lift: 0.15, throat: 0.012, flare: 0.022, flesh: 0xc79a86, rim: 0xcfc3b4, deep: 0x22110d },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
