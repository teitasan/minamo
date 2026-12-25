import { skyAt, type Sky } from '../rules/day';

type Color = readonly [r: number, g: number, b: number];
const NIGHT: Color = [38, 48, 96];
const TWILIGHT: Color = [255, 138, 70];
const DAY: Color = [255, 232, 158];
const [EDGE, SUN, MOON] = ['#08282b', '#ffd84a', '#eef3ff'];
/** 輪の色を決める刻みの数 */
const STEPS = 72;

const mix = (a: Color, b: Color, t: number): Color => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** 一日を一周とする輪の上での、時刻の角度。画面の右が 0 で、時計回りに増える。正午が上、真夜中が下、朝が左、夕が右になる */
export const ringAngle = (time: number): number => Math.PI * (0.5 + 2 * time);

export const ringColor = ({ light, twilight }: Sky): Color => mix(mix(NIGHT, DAY, light), TWILIGHT, twilight ** 0.7);

/** 地図を囲む、一日の輪を描く関数を作る。原点は輪の中心で、radius は輪の幅の真ん中まで */
export function createDayRing(c: CanvasRenderingContext2D): (time: number, radius: number, width: number) => void {
  const colors = c.createConicGradient(ringAngle(0), 0, 0);
  for (let i = 0; i <= STEPS; i++) colors.addColorStop(i / STEPS, `rgb(${ringColor(skyAt((i / STEPS) % 1)).map(Math.round).join()})`);

  function disc(x: number, y: number, radius: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI * 2);
    c.fill();
  }

  /** 太陽。まわりに短い光の線を付ける */
  function sun(size: number) {
    disc(0, 0, size * 0.46, SUN);
    c.strokeStyle = SUN;
    c.lineWidth = size * 0.15;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      c.moveTo(x * size * 0.64, y * size * 0.64);
      c.lineTo(x * size * 0.76, y * size * 0.76);
    }
    c.stroke();
  }

  /** 三日月。明るい円を、地の色の円で欠く */
  function moon(size: number) {
    disc(-size * 0.06, 0, size * 0.68, MOON);
    disc(size * 0.26, -size * 0.14, size * 0.58, EDGE);
  }

  return (time, radius, width) => {
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.strokeStyle = EDGE;
    c.lineWidth = width * 1.45;
    c.stroke();
    c.strokeStyle = colors;
    c.lineWidth = width;
    c.stroke();

    const angle = ringAngle(time);
    const size = width * 1.5;
    c.save();
    c.translate(Math.cos(angle) * radius, Math.sin(angle) * radius);
    disc(0, 0, size, EDGE);
    if (skyAt(time).altitude > 0) sun(size);
    else moon(size);
    c.restore();
  };
}
