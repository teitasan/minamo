import type { Vector3 } from 'three';
import { CONFIG } from '../config';
import { areaAt } from '../world/areas';
import { LAKE_SHORE } from '../world/lake/shape';
import { FALLS, halfAt, LINE, MAIN, pointAt, straight } from '../world/river/course';
import { EXTENT } from '../world/river/map';
import { FIELDS } from '../world/farm/shape';
import { MARSH_SHORE } from '../world/marsh/shape';
import { OFFING_AT, seaInshore } from '../world/estuary/sea';
import { BROOK, CANAL, DRAIN } from '../world/river/branches';
import { OUTLET } from '../world/river/outlet';
import { floorHeight, waterAt } from '../world/terrain';
import { DEPTH_SCALE, LAND, paint } from './chart';

const A = CONFIG.atlas;

/** 地図の上の位置。右が下流（+Z）、上が +X。世界の長さのまま表す */
type Spot = readonly [right: number, down: number];
const toChart = (x: number, z: number): Spot => [z, -x];

export interface AtlasHooks {
  /** 自分の位置と、魚の向き */
  here(): { readonly x: number; readonly z: number; readonly heading: number };
  /** いま地図を開いてよいか */
  ready(): boolean;
  opened(): void;
  /** 閉じた。moved は、地図から移動したか */
  closed(moved: boolean): void;
  /** 指した所のそばの、移動できる場所。移動できないときは undefined、そばに水がなければ null */
  landing(x: number, z: number): Vector3 | null | undefined;
  travel(at: Vector3): void;
}

/** 川の線を囲む範囲。池と湖と、まわりの陸も入れる */
const bounds = (() => {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  const add = ([r, d]: Spot) => {
    [left, top, right, bottom] = [Math.min(left, r), Math.min(top, d), Math.max(right, r), Math.max(bottom, d)];
  };
  for (let i = 0; i < LINE.count; i += 8) add(toChart(LINE.x[i]!, LINE.z[i]!));
  add(toChart(-CONFIG.world.width / 2, 0));
  add(toChart(...OFFING_AT));
  for (const p of [...LAKE_SHORE, ...MARSH_SHORE, ...FIELDS.flat()]) add(toChart(...p));
  return { left: left - A.margin, top: top - A.margin, right: right + A.margin, bottom: bottom + A.margin };
})();

/** 地名。水に重ねず、岸の外側に添える。side は流れの左が 1、右が -1 */
interface Label {
  readonly text: string;
  readonly at: Spot;
  /** 岸から離す向き */
  readonly away: Spot;
  readonly minor: boolean;
}
const beside = (text: string, s: number, side: 1 | -1, minor = false, course = MAIN): Label => {
  const [bank, out] = [0, 1].map((n) => toChart(...course.pointAt(s, side * (course.halfAt(s) + n)))) as [Spot, Spot];
  return { text, at: bank, away: [out[0] - bank[0], out[1] - bank[1]], minor };
};
/** 囲まれた水には、一番下の岸に添える */
const under = (text: string, shore: readonly (readonly [x: number, z: number])[], minor = false): Label =>
  ({ text, at: shore.map((p) => toChart(...p)).reduce((a, b) => (b[1] > a[1] ? b : a)), away: [0, 1], minor });
/** 下に別の地名があるときは、右の岸に添える */
const rightOf = (text: string, shore: readonly (readonly [x: number, z: number])[]): Label =>
  ({ text, at: shore.map((p) => toChart(...p)).reduce((a, b) => (b[0] > a[0] ? b : a)), away: [1, 0], minor: false });
const greatest = Math.max(...FALLS.map((f) => f.drop));
const LABELS: readonly Label[] = [
  beside('渓流', 470, 1), beside('上流', 1130, -1), beside('中流', 2160, 1), beside('池', 3400, 1), beside('下流', 4560, -1), under('入り江', [[-CONFIG.world.width / 2, 0]], true),
  under('湖', LAKE_SHORE), beside('湖から出る川', 330, 1, true, OUTLET), beside('河口', 6330, -1), beside('小川', 90, 1, true, BROOK), beside('用水路', 34, 1, true, CANAL),
  under('田んぼ', FIELDS[2]!, true), beside('排水路', 96, -1, true, DRAIN), rightOf('沼', MARSH_SHORE), { text: '海', at: toChart(...OFFING_AT), away: [0, 0], minor: false },
  ...FALLS.map(({ from, drop }) => beside(drop === greatest ? '大滝' : '滝', from, -1, true)),
];
/** 滝の縁の線 */
const LIPS = FALLS.map(({ from }) => [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((k) => {
  const n = k * halfAt(from);
  return toChart(...pointAt(straight(from, n), n));
}));

/** 全体を写した、粗い絵。開いた瞬間から、隙間なく見せるため */
function drawWhole(): HTMLCanvasElement {
  const picture = document.createElement('canvas');
  picture.width = Math.ceil((bounds.right - bounds.left) * A.rough);
  picture.height = Math.ceil((bounds.bottom - bounds.top) * A.rough);
  const c = picture.getContext('2d')!;
  const image = c.createImageData(picture.width, picture.height);
  for (let j = 0, i = 0; j < picture.height; j++) {
    const x = -(bounds.top + (j + 0.5) / A.rough);
    for (let k = 0; k < picture.width; k++, i += 4) paint(image.data, i, x, bounds.left + (k + 0.5) / A.rough, 3.5);
  }
  c.putImageData(image, 0, 0);
  return picture;
}

/** 寄ったときに重ねる、細かい絵の一辺。縁には、つなぎ目が見えないよう1画素の重なりを付ける。陸だけなら null */
const PLOT = 64;
const SIDE = PLOT * A.fine + 2;
function drawPlot(pr: number, pd: number): HTMLCanvasElement | null {
  const picture = document.createElement('canvas');
  picture.width = picture.height = SIDE;
  const c = picture.getContext('2d')!;
  const image = c.createImageData(SIDE, SIDE);
  let wet = false;
  for (let j = 0, i = 0; j < SIDE; j++) {
    const x = -(pd * PLOT + (j - 0.5) / A.fine);
    for (let k = 0; k < SIDE; k++, i += 4) wet = paint(image.data, i, x, pr * PLOT + (k - 0.5) / A.fine, 1.6) || wet;
  }
  if (!wet) return null;
  c.putImageData(image, 0, 0);
  return picture;
}

const inExtent = (x: number, z: number) => x > EXTENT.minX && x < EXTENT.maxX && z > EXTENT.minZ && z < EXTENT.maxZ;

/** M キーで開く、川全体の地図。開いている間、ゲームは止まる */
export function createAtlas(on: AtlasHooks) {
  const dialog = document.querySelector<HTMLDialogElement>('#atlas')!;
  const canvas = dialog.querySelector('canvas')!;
  const c = canvas.getContext('2d')!;
  const place = dialog.querySelector<HTMLElement>('#atlas-place')!;
  const hint = dialog.querySelector<HTMLElement>('#atlas-hint')!;
  dialog.querySelector<HTMLElement>('#atlas-scale')!.style.background = DEPTH_SCALE;
  let whole: HTMLCanvasElement | null = null;
  const plots = new Map<string, HTMLCanvasElement | null>();
  /** 画面の真ん中に映す所と、長さ1あたりの画素 */
  let center: Spot = [0, 0];
  let unit = 1;
  let moved = false;
  let pointer: Spot | null = null;
  let grip: { readonly at: Spot; readonly center: Spot; dragged: boolean } | null = null;
  /** 地図から移動できるか */
  let travels = false;
  /** 指している所と、そこへ移動したときの場所 */
  let aim: { readonly right: number; readonly down: number; readonly landing: Vector3 | null | undefined } | null = null;

  const size = () => [canvas.clientWidth, canvas.clientHeight] as const;
  /** 全体が収まる倍率 */
  const fit = () => Math.min(size()[0] / (bounds.right - bounds.left), size()[1] / (bounds.bottom - bounds.top));
  const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  const settle = () => {
    unit = clamp(unit, fit(), Math.max(A.closest, fit()));
    const hold = (v: number, min: number, max: number, view: number) => (max - min <= view ? (min + max) / 2 : clamp(v, min + view / 2, max - view / 2));
    center = [hold(center[0], bounds.left, bounds.right, size()[0] / unit), hold(center[1], bounds.top, bounds.bottom, size()[1] / unit)];
  };
  const toScreen = ([right, down]: Spot): Spot => [(right - center[0]) * unit + size()[0] / 2, (down - center[1]) * unit + size()[1] / 2];
  const fromScreen = ([x, y]: Spot): Spot => [(x - size()[0] / 2) / unit + center[0], (y - size()[1] / 2) / unit + center[1]];

  function look() {
    if (!pointer) return void (aim = null);
    const [right, down] = fromScreen(pointer);
    if (aim?.right !== right || aim.down !== down) aim = { right, down, landing: on.landing(-down, right) };
  }

  function describe(): string {
    if (!aim) return '';
    // 移動できるときは、着く所の様子を伝える
    const { x, z } = aim.landing ?? { x: -aim.down, z: aim.right };
    if (seaInshore(x, z) > 0) return '海';
    const deep = inExtent(x, z) ? waterAt(x, z) - floorHeight(x, z) : -1;
    if (deep <= 0) return '陸';
    return `${areaAt(x, z).name}　深さ ${(deep / 10).toFixed(1)} m`;
  }

  /** 見えている範囲の細かい絵を、画面が止まらないよう少しずつ用意する */
  function drawFine() {
    const deadline = performance.now() + 8;
    const [[left, top], [right, bottom]] = [fromScreen([0, 0]), fromScreen(size())];
    for (let pr = Math.floor(left / PLOT); pr * PLOT < right; pr++) {
      for (let pd = Math.floor(top / PLOT); pd * PLOT < bottom; pd++) {
        const key = `${pr} ${pd}`;
        let picture = plots.get(key);
        if (picture === undefined && performance.now() < deadline) plots.set(key, (picture = drawPlot(pr, pd)));
        if (picture) c.drawImage(picture, pr * PLOT - 1 / A.fine, pd * PLOT - 1 / A.fine, SIDE / A.fine, SIDE / A.fine);
      }
    }
  }

  const text = (words: string, [x, y]: Spot, px: number) => {
    c.font = `${px}px "Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", sans-serif`;
    c.lineWidth = 4;
    c.strokeStyle = '#0a2023cc';
    c.strokeText(words, x, y);
    c.fillStyle = '#f2fbf8';
    c.fillText(words, x, y);
  };

  /** 絵の縁を陸の色へ溶かす。海は縁まで続くので、四角く切れて見えるのを防ぐ */
  function fadeEdges() {
    const { left, top, right, bottom } = bounds;
    const deep = A.margin * 0.8;
    const land = LAND.join();
    for (const [x0, y0, x1, y1] of [[left, top, left, top + deep], [left, bottom, left, bottom - deep], [right, top, right - deep, top]] as const) {
      const shade = c.createLinearGradient(x0, y0, x1, y1);
      shade.addColorStop(0, `rgb(${land})`);
      shade.addColorStop(1, `rgba(${land}, 0)`);
      c.fillStyle = shade;
      c.fillRect(left, top, right - left, bottom - top);
    }
  }

  function drawLabels() {
    c.lineCap = c.lineJoin = 'round';
    for (const lip of LIPS) {
      c.beginPath();
      for (const spot of lip) c.lineTo(...toScreen(spot));
      c.lineWidth = Math.max(2.5, 2 * unit);
      c.strokeStyle = '#ffffff';
      c.stroke();
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const { text: words, at, away, minor } of LABELS) {
      const [x, y] = toScreen(at);
      const px = minor ? 13 : 18;
      // 文字は横に長いので、横へ離すときほど遠ざける
      const gap = 12 + px * 0.5 + Math.abs(away[0]) * px * words.length * 0.5;
      text(words, [x + away[0] * gap, y + away[1] * gap], px);
    }
  }

  function drawScale() {
    // 画面で 80〜200 画素になる、きりのよい長さ（m）
    const meters = [1, 2, 5, 10, 20, 50, 100, 200].find((m) => m * 10 * unit >= 80) ?? 200;
    const [x, y, long] = [28, size()[1] - 24, meters * 10 * unit];
    c.lineWidth = 2;
    c.strokeStyle = '#f2fbf8';
    c.beginPath();
    c.moveTo(x, y - 6);
    c.lineTo(x, y);
    c.lineTo(x + long, y);
    c.lineTo(x + long, y - 6);
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    text(`${meters} m`, [x + long / 2, y - 8], 13);
  }

  function drawSelf(now: number) {
    const { x, z, heading } = on.here();
    const [sx, sy] = toScreen(toChart(x, z));
    // 広い地図の中で見つけやすいよう、輪を広げ続ける
    const wave = (now / 1600) % 1;
    c.lineWidth = 2;
    c.strokeStyle = '#d6ff8a';
    c.globalAlpha = 1 - wave;
    c.beginPath();
    c.arc(sx, sy, 10 + wave * 26, 0, Math.PI * 2);
    c.stroke();
    c.globalAlpha = 1;
    c.save();
    c.translate(sx, sy);
    c.rotate(Math.PI / 2 - heading);
    c.scale(11, 11);
    c.beginPath();
    for (const [px, py] of [[0, -1], [0.72, 0.85], [0, 0.45], [-0.72, 0.85]] as const) c.lineTo(px, py);
    c.closePath();
    c.lineWidth = 0.36;
    c.strokeStyle = '#08282b';
    c.stroke();
    c.fillStyle = '#d6ff8a';
    c.fill();
    c.restore();
  }

  function drawAim() {
    if (!aim?.landing || grip?.dragged) return;
    const [x, y] = toScreen(toChart(aim.landing.x, aim.landing.z));
    c.lineWidth = 2.5;
    c.strokeStyle = '#ffe9a8';
    c.beginPath();
    c.arc(x, y, 9, 0, Math.PI * 2);
    c.moveTo(x + 2, y);
    c.arc(x, y, 2, 0, Math.PI * 2);
    c.stroke();
  }

  function draw(now: number) {
    if (!dialog.open) return;
    requestAnimationFrame(draw);
    const ratio = Math.min(devicePixelRatio, 2);
    const [w, h] = size().map((v) => Math.round(v * ratio)) as [number, number];
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    settle();
    const { x, z } = on.here();
    const able = on.landing(x, z) !== undefined;
    if (able !== travels) [travels, aim] = [able, null];
    look();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = `rgb(${LAND.join()})`;
    c.fillRect(0, 0, w, h);
    c.setTransform(unit * ratio, 0, 0, unit * ratio, w / 2 - center[0] * unit * ratio, h / 2 - center[1] * unit * ratio);
    whole ??= drawWhole();
    c.imageSmoothingQuality = 'high';
    c.drawImage(whole, bounds.left, bounds.top, whole.width / A.rough, whole.height / A.rough);
    if (unit * ratio > A.rough * 2.2) drawFine();
    fadeEdges();
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawLabels();
    drawScale();
    drawAim();
    drawSelf(now);
    const words = `${travels ? 'クリックした所へ移動　' : ''}ホイールで拡大　ドラッグで動かす　M で閉じる`;
    if (hint.textContent !== words) hint.textContent = words;
    const where = describe();
    if (place.textContent !== where) place.textContent = where;
    canvas.style.cursor = grip?.dragged ? 'grabbing' : travels ? 'crosshair' : 'grab';
  }

  const at = (e: MouseEvent): Spot => [e.offsetX, e.offsetY];
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointer = at(e);
    grip = { at: pointer, center, dragged: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    pointer = at(e);
    if (!grip) return;
    const [dx, dy] = [pointer[0] - grip.at[0], pointer[1] - grip.at[1]];
    grip.dragged ||= Math.hypot(dx, dy) > 5;
    if (grip.dragged) center = [grip.center[0] - dx / unit, grip.center[1] - dy / unit];
  });
  canvas.addEventListener('pointerup', (e) => {
    const clicked = grip && !grip.dragged;
    grip = null;
    if (!clicked) return;
    pointer = at(e);
    look();
    if (!aim?.landing) return;
    on.travel(aim.landing);
    moved = true;
    dialog.close();
  });
  canvas.addEventListener('pointercancel', () => (grip = null));
  canvas.addEventListener('pointerleave', () => (pointer = null));
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    // 指している所を動かさずに拡大する
    const [right, down] = fromScreen(at(e));
    const before = unit;
    unit = clamp(unit * Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * A.wheel), fit(), Math.max(A.closest, fit()));
    const keep = before / unit;
    center = [right + (center[0] - right) * keep, down + (center[1] - down) * keep];
  }, { passive: false });
  dialog.querySelector('button')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    grip = pointer = null;
    on.closed(moved);
  });
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (dialog.open) return dialog.close();
    if (document.querySelector('dialog[open]') || !on.ready()) return;
    moved = false;
    unit = 0;
    dialog.showModal();
    // 閉じるボタンに枠が付かないよう、地図そのものを選んでおく
    dialog.focus();
    on.opened();
    requestAnimationFrame(draw);
  });
}
