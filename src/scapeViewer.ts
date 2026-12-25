import * as THREE from 'three';
import { CONFIG } from './config';
import { skyAt } from './rules/day';
import { createWorldLayout } from './world/layout';
import { createScenery } from './world/scenery';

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
  川: [[140, 22, 40], [140, 20, 10]],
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
const scenery = createScenery(renderer, scene, createWorldLayout());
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
