import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG } from './config';
import { BlackBass, createBassParts } from './creatures/blackbass/model';
import { BassMotion } from './creatures/blackbass/motion';
import { skyAt } from './rules/day';
import { createWorldLayout } from './world/layout';
import { createScenery } from './world/scenery';

/** 魚を近くで見るための画面。開発サーバーの /fish.html だけで使い、公開版には入れない */

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const scenery = createScenery(scene, createWorldLayout());
const fish = new BlackBass(createBassParts(renderer), scenery.light, 1);
scene.add(fish.group);
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 250);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const form = document.querySelector('form')!;
function slider(label: string, min: number, max: number, value: number, show: (n: number) => string) {
  const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step: (max - min) / 200, value });
  const output = document.createElement('output');
  const row = document.createElement('label');
  row.textContent = label;
  row.append(input);
  row.style.display = 'contents';
  const refresh = () => void (output.textContent = show(input.valueAsNumber));
  input.addEventListener('input', refresh);
  refresh();
  form.append(row, output);
  return input;
}
const size = slider('体長', 5, 60, 30, (n) => `${n.toFixed(0)} cm`);
const effort = slider('泳ぎの強さ', 0, 1, 0.3, (n) => `${(n * 100).toFixed(0)}%`);
const turning = slider('曲がり', -3, 3, 0, (n) => (Math.abs(n) < 0.05 ? 'まっすぐ' : n < 0 ? '右' : '左'));
const hour = slider('時刻', 0, 24, 12, (n) => `${Math.floor(n)}時`);
const bite = Object.assign(document.createElement('button'), { type: 'button', textContent: '噛みつく' });
form.append(bite);
let biteTime = 0;
bite.addEventListener('click', () => (biteTime = 0.35));

const motion = new BassMotion();
const centre = new THREE.Vector3(0, CONFIG.world.waterLevel * 0.55, 0);
let yaw = 0;
let phase = 0;

/** 体長に合わせた距離で、斜め前から見る */
function frame() {
  const scale = size.valueAsNumber / 10;
  controls.target.copy(centre);
  camera.position.copy(centre).add(new THREE.Vector3(1.55, 0.25, 0.75).multiplyScalar(scale));
}
size.addEventListener('input', frame);
frame();

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();

const still = new THREE.Vector3();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const scale = size.valueAsNumber / 10;
  const power = effort.valueAsNumber;
  yaw += turning.valueAsNumber * dt;
  phase += dt * THREE.MathUtils.lerp(3, 22, power) * scale ** -0.4;
  biteTime -= dt;
  // 向きは変えずに、曲がっているつもりの体の形だけを見せる
  motion.update(dt, { yaw, effort: power, striking: biteTime > 0, braking: false, dead: false });
  fish.begin();
  fish.add({ position: centre, yaw: 0, pitch: 0, roll: 0, scale, swimPhase: phase, swimEffort: power }, motion);
  scenery.update(dt, still);
  scenery.setSky(hour.valueAsNumber / 24, skyAt(hour.valueAsNumber / 24));
  fish.end();
  controls.update();
  scenery.setCamera(camera.position);
  renderer.render(scene, camera);
});
