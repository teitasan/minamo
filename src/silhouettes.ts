import * as THREE from 'three';
import { BlackBass, createBassParts } from './creatures/blackbass/model';
import { BassMotion } from './creatures/blackbass/motion';
import { VIEWS } from './creatures/plans';
import { createStudio, type Portrait } from './creatures/portraits';
import { SPECIES } from './creatures/species';
import { createShoal } from './ecosystem/view';
import { FRAME, pack, pathOf, type Line } from './ui/loading/outline';

/**
 * ローディング画面の影絵を、ゲームの形から写し取る画面。開発サーバーの /silhouettes.html だけで使い、公開版には入れない。
 * 種を足したり形を変えたりしたら、ここに出る文のうち、その種の1行を src/ui/loading/silhouettes.ts へ写す。やり方は docs/fish-modeling.md の手順 9 にある。
 */

const { width, height } = FRAME;
/** 明るい所と、いちばん明るい所にする割合（体の面積に対する、暗い側からの割合） */
const TONES = [0.5, 0.84];

const renderer = new THREE.WebGLRenderer({ antialias: true });
const light = { time: { value: 0 }, web: { value: new THREE.Texture() }, glow: { value: 1 } };
const parts = createBassParts(renderer);
const bass = new BlackBass(parts, light, 1);
bass.begin();
bass.add({ position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, scale: 1, swimPhase: 0, swimEffort: 0 }, new BassMotion());
bass.end();
const studio = createStudio(renderer);
const portraits = new Map<string, Portrait>([['player', studio.shoot(bass.group)]]);
for (const species of SPECIES) portraits.set(species.id, studio.shoot(createShoal(renderer, species, parts.surroundings, light).portrait(), VIEWS[species.id]));

async function pixels(url: string): Promise<Uint8ClampedArray> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const pen = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!;
  pen.drawImage(image, 0, 0);
  return pen.getImageData(0, 0, width, height).data;
}

/** 縦横に平らにならす */
function blur(from: Float32Array, radius: number): Float32Array {
  let now = from;
  for (const step of [1, width]) {
    const next = new Float32Array(now.length);
    for (let i = 0; i < now.length; i++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += now[Math.min(now.length - 1, Math.max(0, i + k * step))]!;
      next[i] = sum / (radius * 2 + 1);
    }
    now = next;
  }
  return now;
}

/** level の高さで、値の高い側を囲む線 */
function trace(field: Float32Array, level: number, slack: number, least: number): Line[] {
  const value = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : field[y * width + x]!);
  /** 升目の辺を渡る線を、入る辺から出る辺へつなぐ。辺は、右向きか下向きの始まりの点で表す */
  const next = new Map<string, readonly [string, number, number]>();
  const cross = (x: number, y: number, down: boolean): readonly [string, number, number] => {
    const [a, b] = [value(x, y), down ? value(x, y + 1) : value(x + 1, y)];
    const t = (level - a) / (b - a);
    return [`${x},${y},${down}`, x + (down ? 0 : t), y + (down ? t : 0)];
  };
  for (let y = -1; y < height; y++) {
    for (let x = -1; x < width; x++) {
      const corners = [value(x, y), value(x + 1, y), value(x + 1, y + 1), value(x, y + 1)].map((v) => v >= level);
      const edges = [cross(x, y, false), cross(x + 1, y, true), cross(x, y + 1, false), cross(x, y, true)];
      // 内側を右に見て進む。入る辺は外から内へ、出る辺は内から外へ変わる
      const [enter, leave] = [[] as number[], [] as number[]];
      for (let i = 0; i < 4; i++) {
        const [here, there] = [corners[i]!, corners[(i + 1) % 4]!];
        if (!here && there) enter.push(i);
        if (here && !there) leave.push(i);
      }
      for (const e of enter) {
        const out = leave.length > 1 ? leave.find((l) => l === (e + 1) % 4)! : leave[0]!;
        next.set(edges[out]![0], edges[e]!);
      }
    }
  }
  const lines: Line[] = [];
  while (next.size) {
    const first = next.keys().next().value!;
    const points: [number, number][] = [];
    for (let key = first; next.has(key); ) {
      const [to, x, y] = next.get(key)!;
      next.delete(key);
      points.push([x, y]);
      key = to;
    }
    let area = 0;
    points.forEach(([x, y], i) => {
      const [u, v] = points[(i + 1) % points.length]!;
      area += (x * v - u * y) / 2;
    });
    if (Math.abs(area) < least) continue;
    // 閉じた線は、いちばん離れた2点で割ってから間引く
    const far = points.reduce((best, [x, y], i) => (Math.hypot(x - points[0]![0], y - points[0]![1]) > Math.hypot(points[best]![0] - points[0]![0], points[best]![1] - points[0]![1]) ? i : best), 0);
    lines.push([...thin(points.slice(0, far + 1), slack), ...thin([...points.slice(far), points[0]!], slack)].flat());
  }
  return lines;
}

/** 形がほとんど変わらない点を省く。終わりの点は返さない */
function thin(points: readonly [number, number][], slack: number): [number, number][] {
  const [a, b] = [points[0]!, points[points.length - 1]!];
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let [worst, at] = [0, 0];
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i]!;
    const off = Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / length;
    if (off > worst) [worst, at] = [off, i];
  }
  return worst > slack ? [...thin(points.slice(0, at + 1), slack), ...thin(points.slice(at), slack)] : [a];
}

const entries: string[] = [];
const main = document.querySelector('main')!;
for (const [id, { color, shadow }] of portraits) {
  const [lit, dark] = [await pixels(color), await pixels(shadow)];
  // 影絵の色（緑 47）と、背景（緑 73）の間で分ける
  const body = Float32Array.from({ length: width * height }, (_, i) => Math.min(1, Math.max(0, (73 - dark[i * 4 + 1]!) / 26)));
  const bright = Float32Array.from(body, (inside, i) => inside * (0.3 * lit[i * 4]! + 0.6 * lit[i * 4 + 1]! + 0.1 * lit[i * 4 + 2]!));
  const [spread, cover] = [blur(bright, 2), blur(body, 2)];
  const tone = spread.map((v, i) => (body[i]! > 0.5 ? v / Math.max(0.2, cover[i]!) : 0));
  const sorted = tone.filter((_, i) => body[i]! > 0.5).sort();
  const outline = [trace(body, 0.5, 0.55, 12), ...TONES.map((share) => trace(tone, sorted[Math.floor(sorted.length * share)]!, 0.9, 45))];
  const text = pack(outline);
  entries.push(`  ${id}: '${text}',`);

  const canvas = Object.assign(document.createElement('canvas'), { width, height, title: `${id} ${text.length}` });
  const pen = canvas.getContext('2d')!;
  outline.forEach((lines, i) => {
    pen.fillStyle = ['#0b3a3f', '#2c7c7a', '#a9e2d2'][i]!;
    pen.fill(pathOf(lines), 'evenodd');
  });
  main.append(canvas);
}
const source = `import type { SpeciesId } from '../../creatures/species';

/** ゲームの形から写し取った影絵。手で描き直さず、開発サーバーの /silhouettes.html に出る文から、その種の1行を写す。読み方は outline.ts */
export const SILHOUETTES: Readonly<Record<SpeciesId | 'player', string>> = {
${entries.join('\n')}
};
`;
document.querySelector('textarea')!.value = source;
document.title = `影絵 ${source.length}文字`;
