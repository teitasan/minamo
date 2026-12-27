import * as THREE from 'three';
import { CONFIG } from './config';
import { skyAt } from './rules/day';
import { createWorldLayout } from './world/layout';
import { floorOf, levelAt, pointAt } from './world/river/course';
import { createScenery } from './world/scenery';

type Point = readonly [number, number, number];
/** 川の、道のり s、線からの隔たり n、水面から水底までのどのあたりか（0 が水面、1 が水底）の場所 */
const river = (s: number, n: number, deep: number): Point => {
  const [x, z] = pointAt(s, n);
  return [x, levelAt(s, n) + (floorOf(s, n) - levelAt(s, n)) * deep, z];
};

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
  注ぎ口: [[140, 22, 40], [140, 20, 10]],
  大滝: [river(110, 4, 0.3), river(86, 0, 0.1)],
  大滝の上: [river(118, 6, -0.3), river(78, 0, 0.6)],
  中ほどの滝: [river(356, 3, 0.35), river(334, 0, 0.1)],
  中ほどの滝の上: [river(358, -4, -0.25), river(331, 0, 0.5)],
  廊下: [river(302, 1, 0.35), river(262, 0, 0.35)],
  廊下の上: [river(312, 1, -0.3), river(262, 0, 0)],
  大岩の早瀬: [river(508, 2, 0.3), river(470, 0, 0.3)],
  大岩の早瀬の上: [river(530, 4, -0.8), river(470, 0, 0.3)],
  トロ場: [river(596, -8, 0.3), river(556, 4, 0.7)],
  瀬: [river(1395, -26, 0.4), river(1430, -24, 0.6)],
  中州: [river(1330, 8, 0.4), river(1375, 6, 0.6)],
  淵: [river(1215, 0, 0.3), river(1262, 14, 0.7)],
  大岩: [river(2118, 18, 0.35), river(2150, 33, 0.7)],
  内側の浅瀬: [river(1010, 2, 0.35), river(1050, 26, 0.7)],
  下流: [river(3400, 0, 0.35), river(3440, 14, 0.7)],
  下流の岸: [river(3080, 24, 0.4), river(3120, 40, 0.5)],
  湖の沖: [[98, 14, -716], [30, 18, -676]],
  沈んだ林: [[-22, 18, -716], [-76, 20, -706]],
  湧き水: [[86, 24, -818], [114, 20, -842]],
  湿地: [[10, 30, -582], [-12, 30, -540]],
  湖の流れ出し: [[136, 30, -620], [164, 30, -560]],
  流れ出しの川: [[146, 29, -468], [112, 28, -430]],
  流れ出しの川の上: [[112, 48, -400], [158, 32, -350]],
  合流: [[214, 27, -160], [184, 27, -205]],
  川の上: [river(1395, -20, -4), river(1470, -10, 0)],
  淵の上: [river(1560, 0, -0.35), river(1640, 8, 0)],
  下流の上: [river(3080, 0, -0.35), river(3160, 10, 0)],
  池の口: [river(1700, 10, 0.3), river(1690, -60, 0.2)],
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
