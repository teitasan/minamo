import { CONFIG } from '../config';
import { BOUNDS, floorHeight } from '../world/terrain';
import { createDayRing } from './dayRing';
import { onMap } from './mapView';

const M = CONFIG.minimap;
const { waterLevel } = CONFIG.world;

type Color = readonly [r: number, g: number, b: number];
/** 水ぎわから一番深い所までの色。等しい深さの間隔で並べ、間はなめらかにつなぐ */
const DEPTHS: readonly Color[] = [[196, 236, 205], [118, 205, 190], [54, 150, 168], [28, 92, 134], [14, 44, 88]];
const LAND: Color = [38, 52, 44];

export interface MapView {
  readonly x: number;
  readonly z: number;
  /** 見ている向き。地図の上になる */
  readonly look: number;
  /** 魚の向き */
  readonly heading: number;
  readonly scale: number;
  /** 時刻（0〜1。0 が真夜中） */
  readonly time: number;
}

/** 深さ（0〜1）の色を out に入れる */
function colorAt(depth: number, out: number[]): void {
  const at = Math.min(0.9999, Math.max(0, depth)) * (DEPTHS.length - 1);
  const i = Math.floor(at);
  for (let k = 0; k < 3; k++) out[k] = DEPTHS[i]![k]! + (DEPTHS[i + 1]![k]! - DEPTHS[i]![k]!) * (at - i);
}

/** 地図の絵の上での位置。上から見て +Z が上、右が −X になる */
const pictureX = (x: number) => (BOUNDS.maxX - x) * M.detail;
const pictureY = (z: number) => (BOUNDS.maxZ - z) * M.detail;

/** 水深で塗り分けた、すべての水域の絵。動かないので一度だけ描く */
function drawPicture(): HTMLCanvasElement {
  const picture = document.createElement('canvas');
  picture.width = Math.ceil((BOUNDS.maxX - BOUNDS.minX) * M.detail);
  picture.height = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) * M.detail);
  const c = picture.getContext('2d')!;
  const image = c.createImageData(picture.width, picture.height);
  const water = [0, 0, 0];
  for (let py = 0, i = 0; py < picture.height; py++) {
    const z = BOUNDS.maxZ - (py + 0.5) / M.detail;
    for (let px = 0; px < picture.width; px++, i += 4) {
      const floor = floorHeight(BOUNDS.maxX - (px + 0.5) / M.detail, z);
      colorAt((waterLevel - floor) / waterLevel, water);
      // 岸の線がぎざぎざしないよう、水ぎわでなめらかに混ぜる
      const dry = Math.min(1, Math.max(0, (floor - waterLevel) / 1.6 + 0.5));
      for (let k = 0; k < 3; k++) image.data[i + k] = water[k]! + (LAND[k]! - water[k]!) * dry;
      image.data[i + 3] = 255;
    }
  }
  c.putImageData(image, 0, 0);
  return picture;
}

/** 右下の円い地図。見ている向きが上になるように回す。まわりの輪は一日の時刻で、回さない */
export function createMinimap() {
  const canvas = document.querySelector<HTMLCanvasElement>('#map')!;
  const c = canvas.getContext('2d')!;
  const picture = drawPicture();
  const drawRing = createDayRing(c);
  /** 仲間が跳ねた場所と、消えるまでの秒数 */
  let pings: { x: number; z: number; left: number }[] = [];

  return {
    ping(x: number, z: number) {
      pings.push({ x, z, left: M.pingTime });
    },
    clear() {
      pings = [];
    },
    update({ x, z, look, heading, scale, time }: MapView, dt: number) {
      const pixels = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2));
      if (pixels === 0) return;
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
      const middle = pixels / 2;
      /** 地図の半径。外側に輪が付く */
      const half = middle * M.inside;
      const range = M.range * scale ** M.rangeGrowth;
      const unit = half / range;

      c.setTransform(1, 0, 0, 1, middle, middle);
      c.clearRect(-middle, -middle, pixels, pixels);
      c.save();
      c.beginPath();
      c.arc(0, 0, half, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = `rgb(${LAND.join()})`;
      c.fillRect(-half, -half, half * 2, half * 2);
      c.rotate(look);
      c.scale(unit / M.detail, unit / M.detail);
      c.drawImage(picture, -pictureX(x), -pictureY(z));
      c.restore();

      for (const p of pings) {
        p.left -= dt;
        const at = onMap(p.x - x, p.z - z, look, range * 0.9);
        const age = (M.pingTime - p.left) % 1;
        c.globalAlpha = Math.max(0, Math.min(1, p.left / 1.5));
        c.fillStyle = c.strokeStyle = '#ffe9a8';
        c.beginPath();
        c.arc(at.right * half * 0.9, -at.up * half * 0.9, half * 0.055, 0, Math.PI * 2);
        c.fill();
        c.globalAlpha *= 1 - age;
        c.lineWidth = half * 0.025;
        c.beginPath();
        c.arc(at.right * half * 0.9, -at.up * half * 0.9, half * (0.055 + age * 0.12), 0, Math.PI * 2);
        c.stroke();
      }
      pings = pings.filter((p) => p.left > 0);
      c.globalAlpha = 1;
      drawRing(time, middle * M.ring.radius, middle * M.ring.width);

      // 自分。魚の向いている方へ尖らせる
      c.rotate(look - heading);
      c.scale(half * 0.12, half * 0.12);
      c.beginPath();
      c.moveTo(0, -1);
      c.lineTo(0.72, 0.85);
      c.lineTo(0, 0.45);
      c.lineTo(-0.72, 0.85);
      c.closePath();
      c.lineWidth = 0.36;
      c.lineJoin = 'round';
      c.strokeStyle = '#08282b';
      c.stroke();
      c.fillStyle = '#d6ff8a';
      c.fill();
    },
  };
}
