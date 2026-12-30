import { Color, MathUtils, Vector3 } from 'three';
import { curve } from '../fish/curve';
import { fan, type FinPlan } from '../fish/fins';
import type { Shape, Surface } from '../fish/form';
import { FIN } from '../fish/mold';

/** カマツカの形。写真から測った割合で、長い馬面の下に口が開き、平たい腹と水平に広げた胸びれで砂に伏せる */

const { lerp } = MathUtils;
const END = 0.872;

/** 鼻先は低く平たく伸び、鼻の穴の後ろで額が立ち上がる。背は低くなだらか */
const top = curve([
  [0, -0.0275], [0.003, -0.0175], [0.008, -0.0098], [0.018, -0.0025], [0.032, 0.0035], [0.046, 0.01], [0.06, 0.0205], [0.077, 0.0385], [0.098, 0.0515], [0.12, 0.0578],
  [0.153, 0.062], [0.193, 0.0675], [0.263, 0.0755], [0.334, 0.0792], [0.39, 0.0805], [0.44, 0.0755], [0.49, 0.0685], [0.574, 0.063], [0.663, 0.0545], [0.75, 0.0455], [0.822, 0.0398], [0.85, 0.0392], [END, 0.0405],
], true);
/** あごから腹までは水底に付けられるように平らで、尾へ向かって上がる */
const bottom = curve([
  [0, -0.0305], [0.003, -0.0372], [0.009, -0.0418], [0.022, -0.0446], [0.05, -0.0468], [0.086, -0.0512], [0.148, -0.0585], [0.219, -0.063], [0.308, -0.0657], [0.397, -0.0665],
  [0.485, -0.064], [0.574, -0.059], [0.663, -0.0515], [0.707, -0.0455], [0.769, -0.0352], [0.822, -0.0275], [0.85, -0.0232], [END, -0.0225],
], true);
/** 上から見ると、口先は丸いへらで、鼻の穴の所でくびれてから、ほおで一番太くなる */
const width = curve([
  [0, 0], [0.003, 0.0148], [0.01, 0.0258], [0.022, 0.0338], [0.038, 0.038], [0.055, 0.0402], [0.075, 0.0465], [0.1, 0.0565], [0.13, 0.0655], [0.18, 0.0715], [0.22, 0.069],
  [0.27, 0.0645], [0.38, 0.0625], [0.47, 0.0585], [0.56, 0.0495], [0.63, 0.0415], [0.71, 0.0305], [0.79, 0.0195], [0.835, 0.0115], [END, 0.002],
], true);
/** 腹側が張り、背側が細い */
const widest = curve([[0, -0.0295], [0.012, -0.028], [0.04, -0.0265], [0.08, -0.024], [0.14, -0.0225], [0.25, -0.0205], [0.4, -0.018], [0.56, -0.008], [0.7, 0], [END, 0.009]], true);
/** 側線は、えらの後ろからほぼまっすぐ、体の真ん中を尾まで通る */
const lateral = curve([[0, 0.012], [0.2, 0.012], [0.28, 0.0075], [0.4, 0.0035], [0.56, 0.003], [0.7, 0.0055], [0.82, 0.008], [END, 0.009]]);

/** 口は鼻先の裏に開き、目よりずっと手前で終わる。高さは start - fall・s + rise・exp(-s / near)。rise は、鼻先の丸みに沿って先が持ち上がる分 */
const LIP = { start: -0.0368, fall: 0.08, end: 0.056, rise: 0.0052, near: 0.005 } as const;
const cleft = (s: number) => LIP.start - LIP.fall * s + LIP.rise * Math.exp(-s / LIP.near);

/** 口角のひげ。kind は腹びれと同じ動きをさせ、色だけを分けるための値 */
export const BARBEL = { kind: FIN.pelvic + 0.3, length: 0.044 } as const;
/** 胸びれ。伏せている間は羽ばたかずに広げたままなので、腹びれの仲間として小さく動かす */
export const PECTORAL = FIN.pelvic - 0.4;
/** 伏せたときの、原点から水底まで */
export const STANCE = 0.067;

const CLEAR = new Color(0xb9a97c);
const AMBER = new Color(0xb98a4a);
const THREAD = new Color(0xe0c898);
/** 尾びれの付け根の色。体の端もこの色に溶け込ませる */
export const TAIL_ROOT = 0xa3946a;
const TAIL = new Color(TAIL_ROOT);

/** 背びれは腹びれより前から始まる */
export const DORSAL_BASE = [0.388, 0.492] as const;
export const PELVIC_START = 0.439;

const along = (s: number, y: number) => new Vector3(0, y, 0.5 - s);

function medianFins(): FinPlan[] {
  const dorsalAt = (u: number) => lerp(...DORSAL_BASE, u);
  /** 背びれは、前の角が高く尖り、縁が内へ反る帆 */
  const dorsalTip = curve([[0, 0.2], [0.1, 0.206], [0.22, 0.197], [0.45, 0.158], [0.72, 0.12], [1, 0.094]]);
  const dorsalLean = curve([[0, 0.446], [0.1, 0.46], [0.22, 0.474], [0.45, 0.502], [0.72, 0.53], [1, 0.55]]);
  const analAt = (u: number) => 0.692 + 0.046 * u;
  /** 尻びれは、水底に付かないように後ろへ寝かせる */
  const analTip = curve([[0, -0.063], [0.2, -0.0685], [0.45, -0.067], [0.75, -0.059], [1, -0.05]]);
  const analLean = curve([[0, 0.764], [0.2, 0.784], [0.45, 0.796], [0.75, 0.8], [1, 0.797]]);
  /** 尾びれの切れ込みは浅く、上下の葉は三角に尖る。下の葉は水底に合わせてわずかに短い */
  const tailReach = curve([[0, 0.948], [0.2, 0.954], [0.45, 0.968], [0.7, 0.985], [0.9, 1], [0.96, 0.997], [1, 0.982]]);
  const tailSpan = curve([[0, 0], [0.2, 0.017], [0.45, 0.042], [0.7, 0.066], [0.9, 0.084], [0.96, 0.088], [1, 0.088]]);
  return [
    {
      kind: FIN.soft, rays: 10, spines: 0, notch: 0, sweep: 0.006, thickness: 0.002, tint: CLEAR, side: 0,
      base: (u) => along(dorsalAt(u), top(dorsalAt(u)) - 0.004), tip: (u) => along(dorsalLean(u), dorsalTip(u)),
    },
    {
      kind: FIN.anal, rays: 9, spines: 0, notch: 0, sweep: 0.004, thickness: 0.002, tint: CLEAR, side: 0,
      base: (u) => along(analAt(u), bottom(analAt(u)) + 0.004), tip: (u) => along(analLean(u), analTip(u)),
    },
    {
      kind: FIN.tail, rays: 19, spines: 0, notch: 0, sweep: 0, thickness: 0.003, tint: TAIL, side: 0,
      base: (u) => along(0.844 + 0.012 * (1 - (2 * u - 1) ** 2), lerp(0.0385, -0.0205, u)),
      tip: (u) => {
        const p = 1 - 2 * u;
        return along(tailReach(Math.abs(p)), 0.009 + p / Math.max(1e-6, Math.abs(p)) * tailSpan(Math.abs(p)) * (p > 0 ? 1 : 0.88));
      },
    },
  ];
}

function pairedFins(surface: Surface, side: number): FinPlan[] {
  const onSkin = (s: number, y: number, sink: number) => {
    const at = surface.at(s, surface.angleAt(s, y));
    return at.setX((at.x - sink) * side);
  };
  /** 胸びれは大きな丸いうちわ。前の縁が真横近くまで出て、水底に沿って水平に開く */
  const pectoral = fan(new Vector3(0.72 * side, -0.13, -0.68), new Vector3(-side, 0, -1), [-0.5, 0.6],
    curve([[0, 0.128], [0.12, 0.15], [0.3, 0.157], [0.55, 0.144], [0.8, 0.114], [1, 0.08]]));
  const pelvic = fan(new Vector3(0.6 * side, -0.09, -0.8), new Vector3(-side, 0, -1), [-0.5, 0.42],
    curve([[0, 0.092], [0.15, 0.108], [0.4, 0.106], [0.75, 0.084], [1, 0.06]]));
  const shoulder = (u: number) => onSkin(0.226 + 0.022 * u, lerp(-0.0345, -0.0435, u), 0.003);
  const hip = (u: number) => onSkin(PELVIC_START + 0.026 * u, -0.0525, 0.003);
  // 口角の皮は口が開くと下がるので、あまり動かない少し上の後ろから生やす
  const corner = onSkin(LIP.end + 0.006, cleft(LIP.end) + 0.005, 0.0015);
  const hang = new Vector3(0.5 * side, -0.3, -0.82).normalize();
  const aside = new Vector3(0, 0, 1).cross(hang).normalize();
  const ahead = new Vector3().crossVectors(hang, aside);
  const around = (u: number, radius: number, reach: number) => {
    const turn = u * Math.PI * 2 * side;
    return corner.clone().addScaledVector(aside, Math.cos(turn) * radius).addScaledVector(ahead, Math.sin(turn) * radius).addScaledVector(hang, reach);
  };
  return [
    {
      kind: PECTORAL, rays: 14, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: AMBER, side,
      base: shoulder, tip: (u) => shoulder(u).add(pectoral(u)),
    },
    {
      kind: FIN.pelvic, rays: 8, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0015, tint: AMBER, side,
      base: hip, tip: (u) => hip(u).add(pelvic(u)),
    },
    {
      kind: BARBEL.kind, rays: 3, spines: 0, notch: 0, sweep: 0.003, thickness: 0.0002, tint: THREAD, side,
      base: (u) => around(u, 0.0024, 0), tip: (u) => around(u, 0.0006, BARBEL.length),
    },
  ];
}

export const SHAPE: Shape = {
  end: END,
  top, bottom, width, widest, lateral,
  // 腹は板のように平たい
  round: [0.94, 0.72],
  /** 目は長い鼻面の後ろの、頭の一番高い所にある */
  eye: { s: 0.12, y: 0.0375, radius: 0.0188 },
  gill: { s: 0.224, y: -0.006, above: 10, apex: 0.172, reach: 0.118, round: 0.01 },
  gillStep: 0.0026,
  lip: { start: LIP.start, fall: LIP.fall, end: LIP.end, line: cleft },
  // 砂ごと餌を吸う口。上あごが前へは出ず、下へ長く伸びる
  jaw: { open: 0.42, joint: [0.096, -0.043], reach: [0.002, 0.019], veil: 0.92, lift: 0.05, throat: 0.011, flare: 0.024, flesh: 0xd8b09c, rim: 0xcdb29c, deep: 0x1f100c },
  fins: (surface) => [...medianFins(), ...pairedFins(surface, 1), ...pairedFins(surface, -1)],
};
