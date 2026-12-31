import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CONFIG } from './config';
import { createFixedLoop, STEP } from './core/loop';
import { BlackBass, createBassParts } from './creatures/blackbass/model';
import { BassMotion } from './creatures/blackbass/motion';
import type { Shoal } from './creatures/shoal';
import { SPECIES, speciesOf, type Species, type SpeciesId } from './creatures/species';
import { swing, swingFrom } from './creatures/swing';
import { createCreature, type Creature } from './ecosystem/creature';
import { Ecosystem, type Visitor } from './ecosystem/ecosystem';
import { createSight } from './ecosystem/sight';
import { createEcosystemView, createShoal } from './ecosystem/view';
import { biteChance } from './rules/bite';
import { skyAt } from './rules/day';
import { fitsMouth } from './rules/fishStages';
import { fullVitals } from './rules/vitals';
import { POND, type Area } from './world/areas';
import { createObstacles, type Obstacles } from './world/obstacles';
import { createScenery } from './world/scenery';
import { floorHeight, waterAt } from './world/terrain';

/**
 * 捕食者と餌だけを閉じ込めて、狩りの動きを見るための水槽。開発サーバーの /tank.html だけで使い、公開版には入れない。
 * 動きと描き方はゲームと同じものを使い、腹の減り方と餌の数だけをこちらで決める。
 */

const { clamp } = THREE.MathUtils;
/** 下流の、底が平らな所に置く。もっと深いと、浅い所で狩る魚が、底の餌を深すぎるとみて追わない */
const [MIDDLE_X, MIDDLE_Z] = [912, 1453];
/** 種の暮らす深さの目盛りを、水槽の深さに縮める倍率 */
const SHOALING = 0.5;
/** 狩りが終わってから、また腹を空かせるまでの秒数 */
const REST = 2.5;
/** 底から持ち上げてから、狩りを控える秒数 */
const LANDING = 15;
/** 餌の代わりに置く主人公。泳ぐものは、輪を描いて回る */
const BASS = { 'player-still': '主人公（止まっている）', 'player-swim': '主人公（泳ぐ）' } as const;
const isBass = (id: string): id is keyof typeof BASS => id in BASS;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
// 岩や水草は、狩りの邪魔になり、見る妨げにもなるので置かない
const empty = { rocks: [], logs: [], limbs: [], weeds: [] };
const water = createObstacles(empty);
const scenery = await createScenery(renderer, scene, empty);
const parts = createBassParts(renderer);
const bass = new BlackBass(parts, scenery.light, 1);
scene.add(bass.group);
const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 250);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
const sight = createSight(camera, scenery.sunward);
const note = document.querySelector('pre')!;

// ---- つまみ ----

const form = document.querySelector('form')!;
form.addEventListener('submit', (e) => e.preventDefault());
function row(label: string, input: HTMLElement, output: HTMLElement) {
  const name = Object.assign(document.createElement('label'), { textContent: label });
  name.style.display = 'contents';
  name.append(input);
  form.append(name, output);
}
function slider(label: string, value: number, show: (n: number) => string) {
  const input = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 100, step: 'any', value });
  const output = document.createElement('output');
  const refresh = () => void (output.textContent = show(input.valueAsNumber));
  input.addEventListener('input', refresh);
  refresh();
  row(label, input, output);
  return {
    input,
    set(least: number, most: number, now: number, step: number | 'any' = 'any') {
      Object.assign(input, { min: least, max: most, step, value: now });
      refresh();
    },
  };
}
function choice(label: string) {
  const select = document.createElement('select');
  row(label, select, document.createElement('span'));
  return select;
}
function check(label: string, on: boolean) {
  const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: on });
  const name = document.createElement('label');
  name.className = 'check';
  name.append(input, ` ${label}`);
  form.append(name);
  return input;
}
const cm = (n: number) => `${n.toFixed(0)} cm`;
const hunterKind = choice('捕食者');
const hunterSize = slider('捕食者の体長', 50, cm);
const preyKind = choice('餌');
const preySize = slider('餌の体長', 10, cm);
const preyCount = slider('餌の数', 3, (n) => `${n.toFixed(0)}匹`);
preyCount.set(1, 8, 3, 1);
const pace = slider('再生の速さ', 100, (n) => `${n.toFixed(0)}%`);
pace.set(5, 100, 100, 5);
const hour = slider('時刻', 12, (n) => `${Math.floor(n)}時`);
hour.set(0, 24, 12);
const slowHunt = check('狩りの間だけ、4分の1の速さにする', false);
const again = check('終わったら、また腹を空かせて繰り返す', true);
const buttons = document.createElement('div');
const views = document.createElement('div');
form.append(buttons, views);
function button(parent: HTMLElement, label: string, press: () => void) {
  const made = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  made.addEventListener('click', () => {
    press();
    // 次のスペースキーで、同じボタンがもう一度押されないようにする
    made.blur();
  });
  parent.append(made);
  return made;
}

// ---- 水槽 ----

let half = 15;
const glass = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xf2fbf8, transparent: true, opacity: 0.35 }));
scene.add(glass);
/** ガラスまでの隔たり。中では正 */
const toGlass = (x: number, z: number) => half - Math.max(Math.abs(x - MIDDLE_X), Math.abs(z - MIDDLE_Z));
/** ガラスも、岩と同じように避けさせる */
const walls: Obstacles = {
  ...water,
  distance: (x, y, z) => Math.min(water.distance(x, y, z), toGlass(x, z)),
  solidDistance: (x, y, z) => Math.min(water.solidDistance(x, y, z), toGlass(x, z)),
  normal(p, out) {
    if (water.distance(p.x, p.y, p.z) < toGlass(p.x, p.z)) return water.normal(p, out);
    const [dx, dz] = [MIDDLE_X - p.x, MIDDLE_Z - p.z];
    return Math.abs(dx) > Math.abs(dz) ? out.set(Math.sign(dx), 0, 0) : out.set(0, 0, Math.sign(dz));
  },
};
const tankOf = (prey: Species | null): Area => ({
  ...POND,
  width: half * 2, depth: half * 2, shoaling: SHOALING,
  start: [MIDDLE_X, waterAt(MIDDLE_X, MIDDLE_Z) - 10, MIDDLE_Z],
  // 餌の群れの行き先だけを用意させる。生き物は、こちらで置く
  stock: prey ? { [prey.id]: { population: 0, crowd: 0, schools: Math.min(1, prey.schools) } } : {},
  place: (u, v) => [MIDDLE_X + u * half * 2, MIDDLE_Z + v * half * 2],
  share: (x, z) => [(x - MIDDLE_X) / (half * 2), (z - MIDDLE_Z) / (half * 2)],
  fence(p) {
    p.x = clamp(p.x, MIDDLE_X - half, MIDDLE_X + half);
    p.z = clamp(p.z, MIDDLE_Z - half, MIDDLE_Z + half);
  },
  washed: () => false,
  middle: () => [MIDDLE_X, MIDDLE_Z],
  holds: () => true,
  gap: () => 0,
});

const hunters = SPECIES.filter((s) => s.hunt && s.diet.length > 0);
hunterKind.append(...hunters.map((s) => new Option(s.name, s.id)));
const shoals = new Map<SpeciesId, Shoal>();
const shoalOf = (species: Species): Shoal => {
  let shoal = shoals.get(species.id);
  if (!shoal) shoals.set(species.id, (shoal = createShoal(renderer, species, parts.surroundings, scenery.light)));
  return shoal;
};

let eco: Ecosystem;
let draw: ReturnType<typeof createEcosystemView>;
let hunter: Creature;
/** 餌の種。主人公を置いているときは null */
let prey: Species | null = null;
const visitor = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), size: 20, alive: false, observing: true } satisfies { -readonly [K in keyof Visitor]: Visitor[K] };
/** 主人公の、一つ前の場所と、体の動き */
const before = new THREE.Vector3();
const shown = new THREE.Vector3();
let bassYaw = 0;
const stroke = swingFrom(0);
let motion = new BassMotion();
let seed = 1;
let random = Math.random;
let calm = 0;
let [tries, bites] = [0, 0];
let hunting = false;

/** 種の暮らす深さで、水槽の中の場所。ahead は捕食者の前の長さ、aside は横 */
function spot(species: Species, scale: number, ahead: number, aside: number): THREE.Vector3 {
  const [x, z] = [MIDDLE_X + aside, MIDDLE_Z - half * 0.6 + ahead];
  const [floor, surface] = [floorHeight(x, z), waterAt(x, z)];
  if (species.motion === 'bottom' || species.hugs) return new THREE.Vector3(x, floor + 0.15 * scale, z);
  if (species.motion === 'surface') return new THREE.Vector3(x, surface, z);
  return new THREE.Vector3(x, clamp(surface - (CONFIG.world.waterLevel - (species.height[0] + species.height[1]) / 2) * SHOALING, floor + 2 + scale, surface - 1 - scale), z);
}

/** 狩りをせずにはいられない腹具合にする */
function starve(c: Creature): void {
  c.energy = { ...fullVitals(), belly: c.species.hunt!.full * 0.5 };
  c.hungerTime = 0;
}

/** 止まって待つ魚も、いちばん近い餌の方へ泳ぎ出させる。見つけてからは、ゲームと同じに任せる */
function lead(c: Creature): void {
  const near = eco.creatures.filter((o) => o.alive && o.species === prey).map((o) => o.position);
  if (!prey) near.push(visitor.position);
  near.sort((a, b) => a.distanceToSquared(c.position) - b.distanceToSquared(c.position));
  if (!near[0] || c.species.motion !== 'swim') return;
  c.goal.copy(near[0]);
  c.goalTime = 6;
}

/** 水底で暮らす魚が、底へ下りて着くところを見る。その間は、腹を満たして狩りをさせない */
function raise(): void {
  hunter.energy = fullVitals();
  hunter.hungerTime = LANDING;
  hunter.mode = 'wander';
  hunter.target = hunter.scrape = hunter.lunge = null;
  hunter.restTime = 0;
  hunter.breathTime = Infinity;
  const { position, scale } = hunter;
  position.y = Math.min(waterAt(position.x, position.z) - scale, floorHeight(position.x, position.z) + 1.6 * scale);
  hunter.previousPosition.copy(position);
  calm = -LANDING;
}

function addPrey(): void {
  if (!prey) return;
  const size = preySize.input.valueAsNumber;
  const at = spot(prey, size / 10, half * (0.9 + 0.4 * random()), (random() - 0.5) * half);
  // 捕食者と同じ高さから始め、すぐに見つかるようにする
  if (prey.motion === 'swim' && !prey.hugs && hunter.species.motion === 'swim' && !hunter.species.hugs) at.y = hunter.position.y + (random() - 0.5) * 2;
  // 足すときに、捕食者の目の前へは出さない
  if (at.distanceTo(hunter.position) < half * 0.5) at.z += at.z < hunter.position.z ? -half * 0.5 : half * 0.5;
  const c = createCreature(prey, size, prey.schools > 0 ? 0 : -1, at, random);
  c.breedTime = Infinity;
  eco.creatures.push(c);
}

function restart(): void {
  const species = speciesOf(hunterKind.value as SpeciesId);
  prey = isBass(preyKind.value) ? null : speciesOf(preyKind.value as SpeciesId);
  const scale = hunterSize.input.valueAsNumber / 10;
  half = clamp(9 + scale * 1.6, 12, 22);
  const [floor, surface] = [floorHeight(MIDDLE_X, MIDDLE_Z), waterAt(MIDDLE_X, MIDDLE_Z)];
  glass.scale.set(half * 2, surface - floor, half * 2);
  glass.position.set(MIDDLE_X, (surface + floor) / 2, MIDDLE_Z);
  let s = seed++ * 7919;
  random = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  eco = new Ecosystem(walls, (x, _y, z) => toGlass(x, z) < 0, () => random(), {
    eaten: (_, by) => void (by === hunter && bites++),
    attacked: () => void bites++,
  }, tankOf(prey));
  eco.sky = skyAt(hour.input.valueAsNumber / 24);
  Object.assign(visitor, { size: preySize.input.valueAsNumber, alive: false });
  eco.populate(visitor);
  hunter = createCreature(species, hunterSize.input.valueAsNumber, -1, spot(species, scale, 0, 0), random);
  hunter.yaw = hunter.previousYaw = 0;
  hunter.breedTime = Infinity;
  starve(hunter);
  eco.creatures.push(hunter);
  for (let i = 0; i < preyCount.input.valueAsNumber; i++) addPrey();
  Object.assign(visitor, { alive: !prey, observing: !!prey });
  visitor.velocity.set(0, 0, 0);
  visitor.position.set(MIDDLE_X, hunter.position.y, MIDDLE_Z + half * 0.45);
  before.copy(visitor.position);
  motion = new BassMotion();
  bassYaw = 0;
  calm = tries = bites = 0;
  hunting = false;
  for (const shoal of shoals.values()) shoal.group.removeFromParent();
  const cast = new Map([species, ...(prey ? [prey] : [])].map((one) => [one.id, shoalOf(one)]));
  draw = createEcosystemView(scene, cast, sight);
  lift.disabled = !species.hugs && species.rests?.at !== 'bed';
  const query = new URLSearchParams({ hunter: species.id, prey: preyKind.value });
  history.replaceState(null, '', `?${query}`);
}

/** 捕食者が確実に飲み込める、一番大きな体長 */
function mouthful(species: Species, size: number, food: Species): number | null {
  for (let length = Math.floor(food.size[1]); length >= Math.min(food.size[0], food.life?.birth ?? Infinity); length -= 0.5) {
    if (biteChance(size, length) === 1 && fitsMouth(species, size, food, length)) return length;
  }
  return null;
}
/** 選んだ捕食者が食べる餌だけを並べる。狩りらしい動きになる、魚を先にする */
function menu(wanted = preyKind.value): void {
  const species = speciesOf(hunterKind.value as SpeciesId);
  const size = hunterSize.input.valueAsNumber;
  const foods = species.diet.map(speciesOf).filter((food) => mouthful(species, size, food) !== null).sort((a, b) => Number(b.kind === 'fish') - Number(a.kind === 'fish'));
  const people = species.damage > 0 && species.diet.includes('minnow') ? Object.entries(BASS) : [];
  preyKind.replaceChildren(...foods.map((food) => new Option(food.name, food.id)), ...people.map(([id, name]) => new Option(name, id)));
  if ([...preyKind.options].some(({ value }) => value === wanted)) preyKind.value = wanted;
  portion();
}
function portion(): void {
  const size = hunterSize.input.valueAsNumber;
  if (isBass(preyKind.value)) return preySize.set(10, 50, Math.min(20, size / 1.6));
  const food = speciesOf(preyKind.value as SpeciesId);
  // 飲み込めない大きさを選ぶと、狩りが起きない
  const most = mouthful(speciesOf(hunterKind.value as SpeciesId), size, food)!;
  preySize.set(Math.min(food.size[0], food.life?.birth ?? Infinity), most, most);
}
function choose(wanted?: string): void {
  const { size, giant } = speciesOf(hunterKind.value as SpeciesId);
  hunterSize.set(size[0], giant ?? size[1], size[1] * 0.95);
  menu(wanted);
}
hunterKind.addEventListener('change', () => (choose(), begin()));
hunterSize.input.addEventListener('change', () => (menu(), restart()));
preyKind.addEventListener('change', () => (portion(), begin()));
for (const { input } of [preySize, preyCount]) input.addEventListener('change', restart);

// ---- 見る ----

const target = new THREE.Vector3();
let whole = false;
/** 体長に対する、捕食者からカメラまで。左右、上下、前後は、押したときの捕食者の向きに合わせる */
const SIDES = { 横: [2.6, 0.3, 0.2], 真上: [0, 3.2, -0.01], 斜め前: [1.6, 0.6, 2], 後ろ: [0.3, 0.7, -2.8] } as const;
function look(from: readonly [number, number, number]): void {
  whole = false;
  target.copy(hunter.position);
  controls.target.copy(target);
  camera.position.set(...from).multiplyScalar(hunter.scale).applyAxisAngle(THREE.Object3D.DEFAULT_UP, hunter.yaw).add(target);
}
for (const [name, from] of Object.entries(SIDES)) button(views, name, () => look(from));
button(views, '水槽全体', () => {
  whole = true;
  controls.target.set(MIDDLE_X, hunter.position.y, MIDDLE_Z);
  camera.position.copy(controls.target).add(target.set(half * 2.1, half * 0.7, 0));
});

let paused = false;
let owed = 0;
const hold = button(buttons, '止める', () => pause(!paused));
function pause(on: boolean): void {
  paused = on;
  hold.textContent = on ? '再生' : '止める';
}
const nudge = () => {
  pause(true);
  owed++;
};
button(buttons, 'コマ送り', nudge);
button(buttons, '腹を空かせる', () => (starve(hunter), lead(hunter)));
const lift = button(buttons, '底から持ち上げる', raise);
button(buttons, '最初から', () => restart());
addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLSelectElement) return;
  if (e.code === 'Space') pause(!paused);
  else if (e.code === 'ArrowRight' && !(e.target instanceof HTMLInputElement)) nudge();
  else if (e.code === 'KeyH' && !e.metaKey && !e.ctrlKey) {
    form.hidden = !form.hidden;
    resize();
  } else if (e.code === 'KeyR' && !e.metaKey && !e.ctrlKey) restart();
  else return;
  e.preventDefault();
});

/** シェーダーができてから見せる */
async function begin(): Promise<void> {
  restart();
  await renderer.compileAsync(scene, camera);
  look(SIDES.横);
}

function resize(): void {
  camera.aspect = innerWidth / innerHeight;
  // 操作欄が魚に重ならないよう、出している間は、真ん中を上へずらす
  if (form.hidden) camera.clearViewOffset();
  else camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.17, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();

// ---- 進める ----

function step(dt: number): void {
  before.copy(visitor.position);
  if (preyKind.value === 'player-swim') {
    const speed = CONFIG.swim.speed * 0.5;
    bassYaw += (dt * speed) / (half * 0.55);
    visitor.velocity.set(Math.sin(bassYaw), 0, Math.cos(bassYaw)).multiplyScalar(speed);
    visitor.position.addScaledVector(visitor.velocity, dt);
  }
  eco.step(dt, visitor);
  const now = hunter.mode === 'chase';
  if (now && !hunting) tries++;
  hunting = now;
  calm = now || hunter.bite ? 0 : calm + dt;
  if (again.checked && calm > REST) {
    starve(hunter);
    lead(hunter);
    if (prey && eco.count(prey.id) < preyCount.input.valueAsNumber) addPrey();
    calm = 0;
  }
}

/** 捕食者が今していること */
function doing(c: Creature): string {
  if (c.lunge && c.lunge.wait <= 0) return '飛びかかる';
  if (c.mode === 'chase' && c.windTime > 0) return '溜める';
  if (c.bite) return c.bite.met < Infinity ? '噛む' : '口を開く';
  if (c.mode === 'chase') return '狙って近づく';
  if (c.mode === 'flee') return '逃げる';
  return c.restTime > 0 ? '休む' : 'うろつく';
}

const { hunter: first = 'apex', prey: food = 'crucian' } = Object.fromEntries(new URLSearchParams(location.search));
hunterKind.value = hunters.some(({ id }) => id === first) ? first : 'apex';
choose(food);
await begin();

const still = new THREE.Vector3();
const at = new THREE.Vector3();
const loop = createFixedLoop(step);
let clock = 0;
let last = performance.now();
loop(clock);
renderer.setAnimationLoop((now) => {
  const passed = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const busy = hunter.mode === 'chase' || hunter.bite;
  const rate = (pace.input.valueAsNumber / 100) * (slowHunt.checked && busy ? 0.25 : 1);
  clock += (paused ? Math.min(owed, 1) * STEP : passed * rate) * 1000;
  owed = Math.max(0, owed - 1);
  const { dt, alpha } = loop(clock);

  // 捕食者を追う。回したり寄ったりした分は、そのまま保つ
  at.lerpVectors(hunter.previousPosition, hunter.position, alpha);
  if (!whole) {
    camera.position.add(at).sub(target);
    controls.target.copy(target.copy(at));
  }
  controls.update();
  sight.refresh();
  draw(eco.creatures, eco.carcasses, alpha, dt);
  bass.begin();
  if (!prey) {
    const scale = visitor.size / 10;
    const speed = visitor.velocity.length();
    const effort = speed / CONFIG.swim.speed * 0.5;
    swing(stroke, dt, { scale, effort, knee: 0.4, haste: 0 });
    if (dt > 0) motion.update(dt, { yaw: bassYaw, pitch: 0, roll: 0, speed, effort, scale, strikes: 0, striking: false, lunging: false, braking: false, dead: false });
    bass.add({ position: shown.lerpVectors(before, visitor.position, alpha), yaw: bassYaw, pitch: 0, roll: 0, scale, swimPhase: stroke.phase, swimEffort: effort }, motion);
  }
  bass.end();
  const time = hour.input.valueAsNumber / 24;
  eco.sky = skyAt(time);
  scenery.update(dt, still);
  scenery.setSky(time, eco.sky);
  scenery.setCamera(camera.position);
  note.textContent = [
    `${hunter.species.name}：${doing(hunter)}　秒速 ${(hunter.velocity.length() / 10).toFixed(1)} m`,
    `狙った ${tries}回、噛みついた ${bites}回`,
    'スペース：止める　→：コマ送り　R：最初から　H：操作欄を隠す　ドラッグ：回す　ホイール：寄る',
  ].join('\n');
  renderer.render(scene, camera);
});
