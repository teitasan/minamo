import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG } from './config';
import { biteAt, biteEnds, CALM, habitOf, leadOf, nibbleAt, scrapeAt, shutAt, type BitePose } from './creatures/bite';
import { Gulp } from './creatures/blackbass/gulp';
import { BlackBass, createBassParts } from './creatures/blackbass/model';
import { BassMotion } from './creatures/blackbass/motion';
import { gaitOf, limbsFrom, limbsOf, stepLimbs } from './creatures/limbs';
import { PLANS } from './creatures/plans';
import { LEVELS, Shoal } from './creatures/shoal';
import { SPECIES, type Species } from './creatures/species';
import { swing, swingFrom } from './creatures/swing';
import { skyAt } from './rules/day';
import { createWorldLayout } from './world/layout';
import { createScenery } from './world/scenery';

/** 魚を近くで見るための画面。開発サーバーの /fish.html だけで使い、公開版には入れない */

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const scenery = await createScenery(renderer, scene, createWorldLayout());
const parts = createBassParts(renderer);
const fish = new BlackBass(parts, scenery.light, 1);
const CROWD = 24;
/** ほかの生き物 */
const others = SPECIES.map((species) => ({ ...species, limbs: limbsOf(species.id) && limbsFrom(limbsOf(species.id)!, 0), shoal: new Shoal(renderer, PLANS[species.id], parts.surroundings, scenery.light, CROWD) }));
const gulp = new Gulp(scenery.light.glow);
scene.add(fish.group, gulp.points, ...others.map(({ shoal }) => shoal.group));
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
function choice(label: string, names: readonly string[]) {
  const select = document.createElement('select');
  select.append(...names.map((name) => new Option(name)));
  const row = document.createElement('label');
  row.textContent = label;
  row.append(select);
  row.style.display = 'contents';
  form.append(row, document.createElement('span'));
  return select;
}
const kind = choice('生き物', ['ブラックバス', ...others.map(({ name }) => name)]);
// /fish.html?model=crayfish のように、種の id で選んで開ける
const wanted = others.find(({ id }) => id === new URLSearchParams(location.search).get('model'));
if (wanted) kind.value = wanted.name;
const isCrayfish = () => others[kind.selectedIndex - 1]?.id === 'crayfish';
const size = slider('体長', 1, 70, 30, (n) => `${n.toFixed(0)} cm`);
const effort = slider('泳ぎの強さ', 0, 1, 0.3, (n) => `${(n * 100).toFixed(0)}%`);
const turning = slider('曲がり', -3, 3, 0, (n) => (Math.abs(n) < 0.05 ? 'まっすぐ' : n < 0 ? '右' : '左'));
const hour = slider('時刻', 0, 24, 12, (n) => `${Math.floor(n)}時`);
const pace = slider('再生の速さ', 0, 1, 1, (n) => `${(n * 100).toFixed(0)}%`);
/** 0 が体の真ん中、1 が鼻先 */
const aim = slider('見る所', -1, 1, 0, (n) => (Math.abs(n) < 0.05 ? '真ん中' : n < 0 ? '尾' : '頭'));
const dress = slider('装い', 0, 1, 0, (n) => `${(n * 100).toFixed(0)}%`);
const crowd = slider('数', 1, CROWD, 1, (n) => `${Math.round(n)}匹`);
const detail = choice('細かさ', ['距離しだい', '近く', '中ほど', '遠く']);
/** 手順書で必ず見ることにしている向き。体長 10cm あたりの、魚の真ん中からカメラまで */
const SIDES = { '斜め前': [1.55, 0.25, 0.75], '横': [1.75, 0, 0], '正面': [0.12, 0.05, 1.6], '上': [0.1, 1.75, 0], '下': [0.25, -1.7, 0.1], '後ろ': [0.35, 0.3, -1.6], '遠く': [7, 1.5, -5] } as const;
const side = choice('向き', Object.keys(SIDES));
const bite = Object.assign(document.createElement('button'), { type: 'button', textContent: '食べる' });
form.append(bite);
/** 獲物に届くまでの残り時間と、噛みついた回数、食べ始めてからの秒数 */
let biteTime = 0;
let strikes = 0;
let since = Infinity;
bite.addEventListener('click', () => {
  if (kind.selectedIndex === 0) {
    biteTime = 0.1;
    strikes++;
  }
  since = 0;
});
/** 主人公のほかの生き物の、食べる動き */
function feedingOf({ id, motion, scrapes }: Species): BitePose {
  const habit = habitOf(id);
  const { strokeTime, strokes } = CONFIG.feeding.scrape;
  if (motion === 'bottom') return since < 8 ? { ...CALM, ...nibbleAt(since, 0.3, since < 4 ? 1 : 0) } : CALM;
  if (scrapes) return since < strokeTime * strokes ? scrapeAt((since / strokeTime) % 1, 1) : CALM;
  const shut = shutAt(habit, leadOf(habit));
  return motion === 'swim' && since < biteEnds(habit, shut) ? biteAt(habit, since, shut, 1) : CALM;
}

const motion = new BassMotion();
const centre = new THREE.Vector3(0, CONFIG.world.waterLevel * 0.55, 0);
let yaw = 0;
const stroke = swingFrom(0);

/** 体長に合わせた距離で、選んだ向きから見る */
function frame() {
  const scale = size.valueAsNumber / 10;
  controls.target.copy(centre);
  if (isCrayfish()) {
    // はさみが前へ長く出るので、少し前を引いて見る
    controls.target.z += 0.22 * scale;
    camera.position.copy(controls.target).add(new THREE.Vector3(...SIDES[side.value as keyof typeof SIDES]).multiplyScalar(scale * 1.7));
    if (side.selectedIndex === 0) camera.position.y += 0.87 * scale;
    return;
  }
  camera.position.copy(centre).add(new THREE.Vector3(...SIDES[side.value as keyof typeof SIDES]).multiplyScalar(scale));
}
size.addEventListener('input', frame);
side.addEventListener('change', frame);
/** 選んだ魚で使わないつまみは隠す */
function choose() {
  const picked = kind.selectedIndex - 1;
  size.valueAsNumber = others[picked] ? others[picked].size[1] * 0.9 : 30;
  size.dispatchEvent(new Event('input'));
  const chosen = others[picked];
  // 装いは、その大きさの個体がふつうに見せる姿から始める
  dress.valueAsNumber = chosen ? chosen.shoal.look(size.valueAsNumber, 0.5).dress : 0;
  dress.dispatchEvent(new Event('input'));
  bite.hidden = chosen !== undefined && chosen.motion !== 'bottom' && !chosen.hunt && !chosen.scrapes;
  since = Infinity;
  for (const input of [dress, crowd, detail]) {
    const row = input.parentElement!;
    const show = picked >= 0;
    row.style.display = show ? 'contents' : 'none';
    (row.nextElementSibling as HTMLElement).hidden = !show;
  }
}
kind.addEventListener('change', choose);
choose();

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
aim.addEventListener('input', () => {
  const shift = aim.valueAsNumber * size.valueAsNumber * 0.05 - controls.target.z;
  controls.target.z += shift;
  camera.position.z += shift;
});
addEventListener('resize', resize);
resize();

const still = new THREE.Vector3();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = THREE.MathUtils.clamp((now - last) / 1000, 0, 0.05) * pace.valueAsNumber;
  last = now;
  const scale = size.valueAsNumber / 10;
  const power = effort.valueAsNumber;
  yaw += turning.valueAsNumber * dt;
  // 強さ25%までが巡航。それより強いと、力を込めて振り続ける
  swing(stroke, dt, { scale, effort: power, knee: 0.25, haste: (power - 0.25) / 0.75, kick: kind.selectedIndex > 0 && since === 0 });
  const striking = biteTime > 0;
  biteTime -= dt;
  since += dt;
  // 向きは変えずに、曲がっているつもりの体の形だけを見せる
  motion.update(dt, { yaw, pitch: 0, roll: 0, speed: THREE.MathUtils.lerp(0.2, 4, power) * scale, effort: power, scale, strikes, striking, lunging: striking, braking: false, dead: false });
  gulp.update(dt, { position: centre, yaw: 0, pitch: 0, scale }, still, motion, true);
  const picked = kind.selectedIndex - 1;
  fish.begin();
  if (picked < 0) fish.add({ position: centre, yaw: 0, pitch: 0, roll: 0, scale, swimPhase: stroke.phase, swimEffort: power, swimDepth: stroke.depth }, motion);
  others.forEach(({ shoal, ...species }, i) => {
    shoal.only = detail.selectedIndex > 0 ? LEVELS[detail.selectedIndex - 1]! : null;
    shoal.begin(camera.position);
    // カメやイモリは、強さ50%までが歩き、それより上が泳ぎ
    const gait = species.limbs && gaitOf(species.limbs);
    if (species.limbs && i === picked) {
      const speed = species.cruise * (power < 0.5 ? species.limbs.habit.walk * power * 2 : power * 2 - 1);
      stepLimbs(species.limbs, dt, { scale, cruise: species.cruise, speed, above: power < 0.5 ? 0 : scale, forward: speed * dt, turn: 0 });
    }
    for (let n = 0; i === picked && n < Math.round(crowd.valueAsNumber); n++) {
      // 1匹目は真ん中に置き、残りは群れらしくばらつかせる。装いは雄だけ
      const [a, b, c] = [Math.sin(n * 12.9) * 43758.5, Math.sin(n * 78.2) * 43758.5, Math.sin(n * 37.7) * 43758.5].map((x) => x - Math.floor(x)) as [number, number, number];
      const position = centre.clone().add(n === 0 ? still : new THREE.Vector3((a - 0.5) * 5, (b - 0.5) * 3, (c - 0.5) * 6).multiplyScalar(scale));
      const { dress: worn, tone } = shoal.look(size.valueAsNumber, n === 0 ? 0 : c);
      const { yaw: aside, pitch, roll, bend, kick, ...gape } = feedingOf(species);
      shoal.add(
        { position, yaw: aside + (n === 0 ? 0 : (a - 0.5) * 0.5), pitch, roll, scale, swimPhase: stroke.phase + n * 1.7, swimEffort: power, swimDepth: kick === 0 ? stroke.depth : Math.max(stroke.depth, kick), finPhase: stroke.fin + n * 1.7, ...gait?.stance },
        { dress: n === 0 ? dress.valueAsNumber : worn, tone: n === 0 ? 1 : tone, bend: species.sideways ? 1 : motion.bend + bend },
        gait ? { ...gape, brake: gait.brake } : gape,
      );
    }
    shoal.end();
  });
  scenery.update(dt, still);
  scenery.setSky(hour.valueAsNumber / 24, skyAt(hour.valueAsNumber / 24));
  fish.end();
  controls.update();
  scenery.setCamera(camera.position);
  renderer.render(scene, camera);
});
