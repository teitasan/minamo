import * as THREE from 'three';
import { CONFIG } from './config';
import { skyAt } from './rules/day';
import { createWorldLayout } from './world/layout';
import { SEA_LEVEL, SEAWARD } from './world/estuary/sea';
import { fromLake, LAKE_LEVEL } from './world/lake/shape';
import { floorOf, levelAt, pointAt } from './world/river/course';
import { BROOK, CANAL, DRAIN } from './world/river/branches';
import { OUTLET } from './world/river/outlet';
import { floorHeight, waterAt } from './world/terrain';
import { createScenery } from './world/scenery';

type Point = readonly [number, number, number];
/** 川の、道のり s、線からの隔たり n、水面から水底までのどのあたりか（0 が水面、1 が水底）の場所 */
const river = (s: number, n: number, deep: number): Point => {
  const [x, z] = pointAt(s, n);
  return [x, levelAt(s, n) + (floorOf(s, n) - levelAt(s, n)) * deep, z];
};
/** 水面からの高さ（水の中では負）で書いた視点 */
const eye = ([x, z]: readonly [number, number], up: number): Point => [x, waterAt(x, z) + up, z];
/** 底からの高さで書いた視点 */
const low = ([x, z]: readonly [number, number], up: number): Point => [x, floorHeight(x, z) + up, z];
/** 湖だけの座標（world/lake/form.ts）で書いた視点。高さは、水面を 34 とする */
const lake = (...points: readonly [Point, Point]) => points.map(([x, y, z]) => {
  const [wx, wz] = fromLake(x, z);
  return [wx, y + LAKE_LEVEL - 34, wz];
}) as unknown as readonly [Point, Point];

/** 景色を決まった視点から見る、開発用のページ。位置、見る先、時刻 */
const VIEWS: Readonly<Record<string, readonly [from: readonly [number, number, number], to: readonly [number, number, number], hour?: number]>> = {
  全景: [[-4, 27, 34], [2, 10, -10]],
  三角州: [[-24, 21, -2], [-46, 24, -24]],
  倒木: [[-14, 14, 36], [-36, 18, 26]],
  岩壁: [[4, 12, -12], [4, 10, -40]],
  門: [[6, 7, -22], [6, 7, -36]],
  入り江: [[20, 22, -20], [38, 24, -40]],
  ヨシ: [[-8, 24, 34], [-10, 24, 52]],
  沈み島: [[6, 17, 8], [20, 19, 20]],
  湧水: [[-20, 9, 8], [-33, 4, 16]],
  出口: [[24, 20, 4], [44, 22, 0]],
  深み: [[-6, 6, 16], [10, 3, 0]],
  切り株: [[18, 8, -10], [27, 5, -18]],
  見上げる: [[4, 8, 4], [10, 30, 0]],
  水の上: [[0, 36, 20], [-30, 32, -30]],
  大滝: [river(110, 4, 0.3), river(86, 0, 0.1)],
  大滝の上: [river(118, 6, -0.3), river(78, 0, 0.6)],
  中ほどの滝: [river(356, 3, 0.35), river(334, 0, 0.1)],
  中ほどの滝の上: [river(358, -4, -0.25), river(331, 0, 0.5)],
  廊下: [river(302, 1, 0.35), river(262, 0, 0.35)],
  廊下の上: [river(312, 1, -0.3), river(262, 0, 0)],
  大岩の早瀬: [river(508, 2, 0.3), river(470, 0, 0.3)],
  大岩の早瀬の上: [river(530, 4, -0.8), river(470, 0, 0.3)],
  トロ場: [river(596, -8, 0.3), river(556, 4, 0.7)],
  上流: [river(1090, -6, 0.35), river(1135, 20, 0.6)],
  上流の早瀬: [river(1310, 4, 0.35), river(1275, 0, 0.4)],
  上流の折れ: [river(1440, 6, 0.35), river(1480, -26, 0.6)],
  上流の上: [river(1200, 0, -2), river(1120, 6, 0)],
  合流: [river(1810, -10, 0.35), river(1730, 30, 0.4)],
  合流の上: [river(1840, -10, -1.2), river(1720, 20, 0)],
  瀬: [river(1950, -26, 0.4), river(1985, -24, 0.6)],
  中州: [river(2193, 8, 0.4), river(2238, 6, 0.6)],
  淵: [river(2700, 0, 0.3), river(2760, -26, 0.7)],
  大岩: [river(2395, 18, 0.35), river(2430, 33, 0.7)],
  中流の上: [river(2110, -20, -4), river(2185, -10, 0)],
  池の入口: [river(3190, 0, 0.3), river(3300, -30, 0.5)],
  池の扇の先: [river(3310, 10, 0.4), river(3400, 20, 0.8)],
  池の真ん中: [river(3440, 10, 0.3), river(3510, 10, 0.7)],
  池の岸: [river(3420, 40, 0.3), river(3400, 78, 0.4)],
  池の静かな側: [river(3560, -60, 0.3), river(3600, -92, 0.4)],
  池の上: [river(3240, -10, -3), river(3420, 0, 0)],
  池の上から出口: [river(3600, 0, -1), river(3770, 0, 0)],
  池の出口: [river(3700, 4, 0.35), river(3765, 0, 0.5)],
  入り江の口: [river(3440, -60, 0.3), river(3455, -110, 0.4)],
  下流: [river(4400, 0, 0.35), river(4440, 14, 0.7)],
  下流の岸: [river(4960, 24, 0.4), river(5000, 40, 0.5)],
  下流の上: [river(4850, 0, -0.35), river(4940, 10, 0)],
  河口: [river(6150, 30, 0.35), river(6210, 40, 0.6)],
  干潟: [eye(pointAt(6270, -20), -1.2), eye(pointAt(6300, -52), -2)],
  河口の上: [eye(pointAt(6180, 30), 9), eye(pointAt(6420, -20), 0)],
  砂州: [eye(pointAt(6560, 20), 5), eye(pointAt(6640, 0), 1)],
  海: [eye(pointAt(6590, 0), 4.5), [pointAt(6590, 0)[0] + SEAWARD[0] * 100, SEA_LEVEL, pointAt(6590, 0)[1] + SEAWARD[1] * 100]],
  小川の口: [eye(BROOK.pointAt(322), -1), eye(BROOK.pointAt(295), -0.9)],
  小川の石の並び: [eye(BROOK.pointAt(287), -0.6), eye(BROOK.pointAt(262), -1.3)],
  小川の曲がり: [eye(BROOK.pointAt(212), -1.3), eye(BROOK.pointAt(192), -1.8)],
  小川の瀬: [eye(BROOK.pointAt(112), -0.7), eye(BROOK.pointAt(88), -0.8)],
  小川の湧き水: [eye(BROOK.pointAt(27, 2), -1.3), eye(BROOK.pointAt(8), -2.4)],
  小川の上: [eye(BROOK.pointAt(190), 7), eye(BROOK.pointAt(120), 0)],
  水門: [eye(CANAL.pointAt(-2 + 4), -4.6), eye(CANAL.pointAt(40), -4)],
  用水路: [eye(CANAL.pointAt(64), -3), eye(CANAL.pointAt(100), -4)],
  用水路の上: [eye(CANAL.pointAt(70), 9), eye(CANAL.pointAt(170), 0)],
  田んぼの溝: [low([8, 200], 2.2), low([8, 232], 2)],
  稲の中: [low([-12, 200], 1.2), low([-14, 180], 1.4)],
  田んぼの上: [eye([20, 180], 13), eye([-60, 250], 0)],
  水口: [low([-9, 224], 2), low([-8, 252], 2.4)],
  排水路: [eye(DRAIN.pointAt(60), -2), eye(DRAIN.pointAt(90), -3)],
  沼の口: [eye(pointAt(4030, -30), -4), eye(pointAt(4040, -80), -3)],
  沼の筋: [low([108, 616], 4), low([80, 638], 4)],
  沼の深み: [low([58, 640], 6), low([34, 626], 4)],
  沼の上: [eye(pointAt(4000, 0), 14), eye([40, 630], 0)],
  沼のヨシ: [low([10, 600], 4), low([-12, 630], 3)],
  湖の沖: lake([98, 14, -716], [30, 18, -676]),
  沈んだ林: lake([-22, 18, -716], [-76, 20, -706]),
  湧き水: lake([86, 24, -818], [114, 20, -842]),
  湿地: lake([10, 30, -582], [-12, 30, -540]),
  湖の流れ出し: lake([110, 32, -640], [148, 32, -593]),
  流れ出しの川: [OUTLET.pointAt(250), OUTLET.pointAt(300)].map(([x, z], i) => [x, OUTLET.levelAt(250) - 3 - i, z]) as unknown as readonly [Point, Point],
  流れ出しの川の上: [OUTLET.pointAt(340), OUTLET.pointAt(420)].map(([x, z], i) => [x, OUTLET.levelAt(340) + 12 - i * 12, z]) as unknown as readonly [Point, Point],
};

const note = document.querySelector('pre')!;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.debug.onShaderError = (gl, _program, vertex, fragment) => {
  const log = (gl.getShaderInfoLog(vertex) ?? '') + (gl.getShaderInfoLog(fragment) ?? '');
  const line = Number(/ERROR: \d+:(\d+)/.exec(log)?.[1] ?? 0);
  const source = (gl.getShaderInfoLog(vertex) ? gl.getShaderSource(vertex) : gl.getShaderSource(fragment))!.split('\n');
  note.textContent += `${log.slice(0, 600)}\n${source.slice(line - 2, line + 1).join('\n')}\n`;
};
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const start = performance.now();
const scenery = await createScenery(renderer, scene, createWorldLayout());
const built = performance.now() - start;
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 0.1, 250);
const still = new THREE.Vector3();

function look(name: string, hour?: number) {
  const [from, to, at] = VIEWS[name]!;
  shoot(from, to, hour ?? at ?? 11);
}
function shoot(from: readonly number[], to: readonly number[], hour = 11) {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  camera.position.set(from[0]!, from[1]!, from[2]!);
  camera.lookAt(to[0]!, to[1]!, to[2]!);
  scenery.setSky(hour / 24, skyAt(hour / 24));
  for (let i = 0; i < 40; i++) scenery.update(1 / 20, still);
  scenery.setCamera(camera.position);
  renderer.render(scene, camera);
  const { triangles, calls } = renderer.info.render;
  note.textContent = `${note.textContent!.includes('ERROR') ? note.textContent : ''}組み立て ${built.toFixed(0)}ms　三角形 ${(triangles / 1000).toFixed(0)}k　描画 ${calls}`;
}
/** 水面が結ぶ光の網目の絵を、そのまま見る */
function web() {
  const flat = new THREE.Scene();
  const map = scenery.light.web.value;
  map.repeat.set(2, 2 * (innerHeight / innerWidth));
  flat.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, depthTest: false })));
  document.querySelector('#board')?.remove();
  look('全景');
  renderer.render(flat, new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1));
}
/** 一つの視点を、時刻を変えて並べる */
function hours(name: string, list: number[], columns = 2) {
  board(list.map((h) => `${name}@${h}`), undefined, columns);
}
/** いくつかの視点を、一枚に並べて見る */
function board(names: string[], hour?: number, columns = 2) {
  const sheet = document.createElement('canvas');
  sheet.width = 1440;
  const [w, h] = [1440 / columns, (1440 / columns) * (innerHeight / innerWidth)];
  sheet.height = h * Math.ceil(names.length / columns);
  const c = sheet.getContext('2d')!;
  names.forEach((name, i) => {
    const [view, at] = name.split('@');
    look(view!, at ? Number(at) : hour);
    c.drawImage(renderer.domElement, (i % columns) * w, Math.floor(i / columns) * h, w, h);
    c.fillStyle = '#fff';
    c.fillText(name, (i % columns) * w + 8, Math.floor(i / columns) * h + 16);
  });
  document.querySelector('#board')?.remove();
  sheet.id = 'board';
  sheet.style.cssText = 'position:fixed;inset:0;width:100vw';
  document.body.append(sheet);
}
document.querySelector('nav')!.append(...Object.keys(VIEWS).map((name) => Object.assign(document.createElement('a'), {
  href: '#', textContent: name, onclick: () => { document.querySelector('#board')?.remove(); look(name); return false; },
})));
Object.assign(window, { hours, web, look, shoot, board, views: Object.keys(VIEWS) });
look('全景');
