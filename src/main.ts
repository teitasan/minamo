import { createSound } from './sound';
import { placeAt } from './sound/place';
import { createStirs } from './sound/stir';
import * as THREE from 'three';
import { createLureBody } from './angler/bodies';
import { LURES } from './angler/lures';
import { createAnglerView } from './angler/view';
import { voyage } from './boot';
import { FollowCamera } from './camera/followCamera';
import { CONFIG } from './config';
import { createFullscreen } from './core/fullscreen';
import { createInput } from './core/input';
import { createFixedLoop } from './core/loop';
import { createSharpness } from './core/sharpness';
import { load, save } from './core/storage';
import { Gulp } from './creatures/blackbass/gulp';
import { BlackBass, createBassParts } from './creatures/blackbass/model';
import { BassMotion } from './creatures/blackbass/motion';
import { VIEWS } from './creatures/plans';
import { createStudio, type Portrait } from './creatures/portraits';
import type { Shoal } from './creatures/shoal';
import { SPECIES, speciesOf, type SpeciesId } from './creatures/species';
import { swing, swingFrom } from './creatures/swing';
import type { Creature } from './ecosystem/creature';
import type { Carcass } from './ecosystem/food';
import { createSight } from './ecosystem/sight';
import { createEcosystemView, createShoal } from './ecosystem/view';
import type { Kin } from './family/kin';
import { describe, featOf, TRAIT_WORDS } from './family/words';
import { Game, type GameEvents } from './game/game';
import type { Pose, SwimIntent } from './player/swimmer';
import { skyAt } from './rules/day';
import { canCourt, FIRST, forteOf, stapleOf } from './rules/lineage';
import { fullVitals } from './rules/vitals';
import { addCatch, addLure, parseRecords, reach, reachGeneration, RECORDS_KEY, type Records } from './rules/records';
import { createAtlas } from './ui/atlas';
import { createDebug } from './ui/debug';
import { createDex } from './ui/dex';
import { createHud, createScreens, type Frame, type KinLabel, type NameTag, type Breath } from './ui/hud';
import { batches } from './ui/loading/progress';
import { byDepth } from './ui/loading/screen';
import { createMinimap } from './ui/minimap';
import { createCover } from './world/cover';
import { createCrumbs } from './world/crumbs';
import { landingNear } from './world/landing';
import { createWorldLayout } from './world/layout';
import { createObstacles } from './world/obstacles';
import { createScenery } from './world/scenery';

/** 水面の波紋を出す範囲。遠くの波紋は見えないので、近くの分だけを使う */
const RIPPLE_RANGE = 32;
/** 食べかすや砂煙を出す範囲。よその水域のものは見えない */
const CRUMB_RANGE = 70;
/** 力尽きてから結果を出すまでの秒数 */
const DEATH_PAUSE = 1.8;
/** 子を残してから、次の世代が始まるまでの秒数 */
const DAWN_PAUSE = 3.2;

await voyage.step('code', () => undefined);
const renderer = new THREE.WebGLRenderer({ antialias: true });
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const layout = createWorldLayout();
const obstacles = createObstacles(layout);
const cover = createCover(layout);
const scenery = await createScenery(renderer, scene, layout, (work) => voyage.step('river', work));
const bass = await voyage.step('body', () => createBassParts(renderer));
/** 水底の種から順に用意する。ローディング画面が浮かび上がるのに合わせるため */
const cast = byDepth(SPECIES);
const shoals = new Map<SpeciesId, Shoal>();
for (const species of cast) shoals.set(species.id, await voyage.step('shapes', () => createShoal(renderer, species, bass.surroundings, scenery.light)));
const studio = createStudio(renderer);
const portraits = new Map<SpeciesId, Portrait>();
for (const crowd of batches(cast, CONFIG.loading.crowd)) {
  // シェーダーを作る間は画面が動く。止まるのは初めて描く瞬間だけなので、生き物が現れるのに重ねて目立たなくする
  await Promise.all(crowd.map(({ id }) => studio.warm(shoals.get(id)!.portrait())));
  for (const species of crowd) {
    const { id } = species;
    portraits.set(id, await voyage.step('creatures', () => studio.shoot(shoals.get(id)!.portrait(), VIEWS[id])));
    voyage.wake(species);
  }
}
const lurePortraits = await voyage.step('scenery', () => new Map(LURES.map(({ id }) => [id, studio.shoot(createLureBody(id))])));
studio.close();
const fish = new BlackBass(bass, scenery.light, 1);
/** 同じ種の相手と、稚魚を守る親 */
const kinfolk = new BlackBass(bass, scenery.light, CONFIG.family.mates + 1);
const crumbs = createCrumbs();
const gulp = new Gulp(scenery.light.glow);
scene.add(fish.group, kinfolk.group, crumbs.points, gulp.points);
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 0.1, 250);
const sight = createSight(camera, scenery.sunward);
const drawEcosystem = createEcosystemView(scene, shoals, sight);
const drawAnglers = Array.from({ length: CONFIG.angling.anglers }, () => createAnglerView(scene));
const follow = new FollowCamera(camera, obstacles);
const hud = createHud();
const sound = createSound(() => ready && listen(0));
const minimap = createMinimap();

const readRecords = (): Records => parseRecords(load(RECORDS_KEY), SPECIES.map((s) => s.id));
let records = readRecords();
/** デバッグ表示を使った血筋か。腹が減らずに育った分は、記録に残さない */
let testing = false;
function remember(next: Records) {
  if (next === records) return;
  records = next;
  if (!testing) save(RECORDS_KEY, JSON.stringify(records));
}

/** 大きい体ほど、低い音で鳴る */
const heft = (size: number) => THREE.MathUtils.clamp((20 / size) ** 0.2, 0.75, 1.3);
/** 画面のどちら側から聞こえるか */
const sideOf = (at: THREE.Vector3) => Math.sin(bearingTo(at)) * 0.8;

const nearby = (at: THREE.Vector3) => at.distanceTo(game.player.pose.position) < CRUMB_RANGE;

const events: GameEvents = {
  ate(prey) {
    const { id, name } = prey.species;
    const first = !records.eaten[id];
    remember(addCatch(records, id, prey.size));
    meal = { prey, from: prey.position.clone().sub(game.player.pose.position), time: 0 };
    // うろこは、吸い込んだ水と一緒にえらから出る。空中では水がないので、その場に散らす
    const scales = 10 + Math.round(prey.size);
    if (game.player.airborne) crumbs.burst(prey.position, scales, prey.scale * 2);
    else gulp.feed(scales);
    hud.say(first ? `図鑑に載った：${name}` : `${name}を食べた`, 'good');
  },
  escaped(prey) {
    crumbs.burst(prey.position, 5, prey.scale);
    if (prey.angry) hud.say(`${prey.species.name}を怒らせた`, 'bad');
    else hud.say(game.chanceOf(prey) > 0 ? '逃げられた' : `${prey.species.name}に傷を負わせた`);
  },
  bitten(by) {
    crumbs.burst(game.player.pose.position, 12, game.player.scale * 2);
    hud.hurt();
    hud.say(`${by.species.name}に噛まれた`, 'bad');
  },
  evaded: () => hud.say('振り切った', 'good'),
  hooked({ name }) {
    hud.hurt();
    hud.say(`${name}だ！　針に掛かった`, 'bad');
  },
  freed({ id, name }) {
    remember(addLure(records, id));
    crumbs.burst(game.player.pose.position, 14, game.player.scale * 2);
    hud.say(`糸が切れた　${name}を奪った`, 'good');
  },
  crossed: (generation) => hud.announce(`${generation}代目　ついに大滝を越えた`),
  grown: ({ name }) => hud.announce(`大人になった　${name}で、同じ種の相手を探そう`),
  leapt(kin) {
    hud.say('どこかで仲間が跳ねた');
    hud.sense(bearingTo(kin.position));
    minimap.ping(kin.position.x, kin.position.z);
  },
  refused: (hungry) => hud.say(hungry ? '腹が減っていて、寄り添えない' : 'まだ体が小さい'),
  numbed: () => hud.say('毒だ　体が痺れる', 'bad'),
  bred(next) {
    remember(reachGeneration(records, next.generation));
    if (game.catches > 0) remember(reach(records, game.size));
    const forte = forteOf(next);
    const staple = stapleOf(next);
    hud.announce(forte ? `子を残した　${TRAIT_WORDS[forte].name}が伝わる` : '子を残した');
    if (staple) hud.say(`いちばん食べてきたのは　${speciesOf(staple).name}`, 'good');
  },
  parted: () => hud.say('親が離れていった'),
  died({ by, landed }) {
    if (landed) sound.play('landed');
    // 何も食べていなければ、始めたときの大きさのままなので記録にしない
    const best = !testing && game.catches > 0 && game.size > records.bestSize;
    if (best) remember(reach(records, game.size));
    if (by) crumbs.burst(game.player.pose.position, 40, game.player.scale * 3);
    const cause = landed ? '釣り上げられた' : by ? `${by.name}に捕食された` : '餓死した';
    const { generation } = game.lineage;
    remember(reachGeneration(records, generation));
    screens.result(cause, game.size, game.catches, best, [`${generation}代目で血筋が途絶えた`, featOf(game.crossed)].filter(Boolean).join('　'));
  },
  eaten(prey) {
    if (nearby(prey.position)) crumbs.burst(prey.position, 8 + Math.round(prey.size), prey.scale * 2);
  },
  buried(c) {
    if (nearby(c.position)) crumbs.burst(c.position, 7, 0.7);
  },
  scraped(at) {
    if (nearby(at)) crumbs.burst(at, 3, 0.4);
  },
  ripple(x, z, strength) {
    const { position } = game.player.pose;
    if (Math.hypot(x - position.x, z - position.z) < RIPPLE_RANGE) scenery.ripple(x, z, strength);
  },
};

let game = new Game(obstacles, cover, Math.random, events);
const pose: Pose = { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0 };
const stroke = swingFrom(0);
let swimEffort = 0;
let motion = new BassMotion();
/** 口へ吸い込まれていく獲物と、食べたときの魚から見た位置 */
let meal: { prey: Creature; from: THREE.Vector3; time: number } | null = null;
let wakeTimer = 0;
let deadTime = 0;
let dawnTime = 0;
let alpha = 1;
let playing = false;
/** 川全体の地図を、泳いでいる途中で開いているか。閉じたら、そのまま続きを泳ぐ */
let charting = false;
/** ローディング画面が消えて、遊べるようになったか */
let ready = false;
let redraw = true;
function invalidate() {
  redraw = true;
}
/** 最後に名前を知らせた水域 */
let area = game.area;

const target = () => ({
  position: pose.position,
  scale: game.player.scale,
  airborne: game.player.airborne,
  dashing: game.dashing,
  outside: !!game.death || !!game.next,
});

/** 新しい体で泳ぎ始める */
function begin(lineage = FIRST, observing = false) {
  if (lineage === FIRST && testing && !debug.on) {
    testing = false;
    records = readRecords();
  }
  game = new Game(obstacles, cover, Math.random, events, lineage, observing, lineage === game.next ? game.passPopulation() : undefined);
  document.body.classList.toggle('observing', observing);
  game.sated = debug.on;
  game.populate();
  deadTime = dawnTime = swimEffort = 0;
  motion = new BassMotion();
  meal = null;
  hud.clear();
  minimap.clear();
  hud.dawn(0);
  area = game.area;
  game.player.interpolate(1, pose);
  follow.snap(target());
}

const input = createInput(renderer.domElement, {
  look: (dx, dy) => follow.rotate(dx, dy),
  zoom: (pixels) => follow.zoomBy(pixels),
  bite: () => game.bite(),
  aim() {
    if (!game.toggleLock(follow.yaw, follow.pitch) && !game.death) hud.say('狙える相手がいない');
  },
  cruise: () => hud.say('自動で前進（W か S で止まる）'),
  lockChange(locked) {
    playing = locked;
    if (!locked) screens.physique(game.physique, game.lineage, `${describe(game.lineage)}　${game.size.toFixed(1)} cm`, featOf(game.crossed));
    invalidate();
    sound.setPlaying(locked);
    if (locked && game.death) begin();
    screens.show(locked ? 'playing' : game.death ? 'over' : charting ? 'map' : 'pause');
  },
});
const dex = createDex(portraits, lurePortraits, () => records);
const screens = createScreens({
  start(switchMode) {
    sound.unlock();
    if (switchMode) {
      begin(FIRST, !game.observing);
      screens.show(game.observing ? 'pause' : 'start');
      invalidate();
    }
    return input.lock();
  },
  dex: () => dex.open(),
  fullscreen: () => void fullscreen.toggle(),
});
const fullscreen = createFullscreen((full) => screens.fullscreen(full));
if (fullscreen.possible) screens.offerFullscreen();

const debug = createDebug(renderer, (on) => {
  game.sated = on;
  if (on && !game.death) game.vitals = fullVitals();
});

createAtlas({
  here: () => ({ x: pose.position.x, z: pose.position.z, heading: pose.yaw }),
  ready: () => ready && !game.death,
  opened() {
    charting = input.locked;
    if (charting) document.exitPointerLock();
  },
  async closed(moved) {
    const resume = charting || moved;
    charting = false;
    if (!resume) return;
    sound.unlock();
    // マウスを固定できなければ、一時停止の画面から続ける
    if (!(await input.lock())) screens.show('pause');
  },
  // 地図からの移動は、F3 の表示を出している間だけ
  landing: (x, z) => (debug.on && !game.death && !game.next ? landingNear(x, z, 0.4 * game.player.scale, obstacles) : undefined),
  travel(at) {
    testing = true;
    game.travel(at, follow.yaw);
    meal = null;
    game.player.interpolate(1, pose);
    follow.snap(target());
    invalidate();
  },
});

const readSteer = () => Number(input.held('KeyD')) - Number(input.held('KeyA'));

function readIntent(): SwimIntent {
  const dash = input.held('ShiftLeft', 'ShiftRight');
  return {
    lookYaw: follow.yaw,
    lookPitch: follow.pitch,
    thrust: input.held('KeyW') || input.cruising || dash,
    dash,
    brake: input.held('KeyS'),
    steer: readSteer(),
  };
}

const loop = createFixedLoop((dt) => {
  testing ||= debug.on;
  scenery.update(dt, game.player.carried);
  // 岸では、前進し続けると水から遠ざかる
  if (game.player.ashore) input.stopCruise();
  const intent = readIntent();
  const { strikes } = game;
  const airborne = game.player.airborne;
  // 水に入ると勢いが落ちるので、その前の速さで測る
  const falling = Math.abs(game.player.velocity.y);
  game.step(dt, intent);
  if (airborne !== game.player.airborne) {
    // 勢いよく出入りするほど大きなしぶきが上がる
    const force = THREE.MathUtils.clamp(Math.max(falling, Math.abs(game.player.velocity.y)) / 9, 0.35, 1);
    sound.play(airborne ? 'plunge' : 'leap', { volume: force });
  }
  if (game.strikes !== strikes) sound.play('strike');
  const { x, z } = game.player.pose.position;
  if (game.area !== area && game.area.holds(x, z)) {
    if (game.area.name !== area.name) hud.announce(game.area.name);
    area = game.area;
  }
  crumbs.update(dt);

  const { player } = game;
  const speed = player.velocity.length();
  wakeTimer -= dt;
  if (!player.airborne && player.depth < 0.9 * player.scale && speed > 3 && wakeTimer <= 0) {
    scenery.ripple(player.pose.position.x, player.pose.position.z, 0.12);
    wakeTimer = 0.3;
  }
  let effort = game.death ? 0 : game.dashing ? 1 : intent.thrust && !intent.brake ? 0.5 : 0;
  // 空中で尾を速く振ると、跳んでいる間だけ早回しに見える。ふだんの拍子のままにする
  if (player.airborne) effort = 0.5;
  // 岸では地面を蹴った瞬間に強く尾を振り、着地で休む
  if (player.ashore) effort = 0.55 * THREE.MathUtils.smoothstep(player.velocity.y / Math.sqrt(player.scale), 0, 2);
  swimEffort = THREE.MathUtils.damp(swimEffort, effort, player.ashore ? 18 : 6, dt);
  swing(stroke, dt, { scale: player.scale, effort: swimEffort, knee: 0.4, haste: (swimEffort - 0.5) * 2 });
  if (game.death) {
    deadTime += dt;
    // 固定を外すと lockChange が呼ばれ、結果の画面へ移る
    if (deadTime > DEATH_PAUSE) document.exitPointerLock();
  }
  if (game.next) {
    dawnTime += dt;
    hud.dawn(THREE.MathUtils.smoothstep(dawnTime, DAWN_PAUSE - 1.4, DAWN_PAUSE - 0.2));
    if (dawnTime > DAWN_PAUSE) {
      begin(game.next);
      hud.announce(describe(game.lineage));
      hud.say('しばらくは親のそばが安全だ');
    }
  }
});

function drawPlayer(dt: number) {
  const { death, safeTime, player } = game;
  const braking = playing && input.held('KeyS');
  const { strikes, striking } = game;
  motion.update(dt, {
    yaw: pose.yaw, pitch: pose.pitch, roll: pose.roll, speed: player.velocity.length(), effort: swimEffort, scale: player.scale, strikes, striking, lunging: player.lunging, braking, dead: death !== null,
    shore: player.ashore ? { groundedTime: player.groundedTime, vertical: player.velocity.y } : undefined,
  });
  gulp.update(dt, { ...pose, scale: player.scale }, player.velocity, motion, !player.airborne && !death);
  fish.begin();
  // 食べられたら姿を消し、餓死なら腹を上に向ける。釣り上げられたら岸へ飛んでいく
  if (!death?.by) {
    const roll = death?.landed ? pose.roll : pose.roll + Math.PI * THREE.MathUtils.smoothstep(deadTime, 0, 1.4);
    fish.add({ ...pose, roll, scale: player.scale, swimPhase: stroke.phase, swimEffort, swimDepth: stroke.depth }, motion);
  }
  fish.end();
  // 近すぎるときは透かして前を見えるようにし、噛まれた直後は点滅させる
  const blink = safeTime > 0 && game.bites > 0 && Math.sin(safeTime * 28) > 0 ? 0.4 : 1;
  fish.setVisibility((0.25 + 0.75 * follow.clearance) * blink * (1 - follow.inside), player.airborne);
  fish.group.visible = follow.inside < 1;
}

/** 食べた獲物を、口の奥へ引き込みながら小さくする */
function swallow(dt: number): Creature | null {
  if (!meal) return null;
  meal.time += dt;
  const t = meal.time / CONFIG.strike.swallowTime;
  if (t >= 1) return (meal = null);
  const { prey, from } = meal;
  const at = from.clone().add(pose.position).lerp(gulp.throatOf({ ...pose, scale: game.player.scale }, place), t * t);
  return { ...prey, alive: true, buryTime: 0, position: at, previousPosition: at, scale: prey.scale * (1 - 0.7 * t) };
}

const kinPose: Pose = { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0 };
const kinMotions = new WeakMap<Kin, BassMotion>();

function drawKin(dt: number) {
  kinfolk.begin();
  for (const kin of game.parent ? [...game.mates, game.parent] : game.mates) {
    kin.body.interpolate(alpha, kinPose);
    const { swing: { phase, depth }, swimEffort } = kin;
    const its = kinMotions.get(kin) ?? new BassMotion();
    kinMotions.set(kin, its);
    its.update(dt, {
      yaw: kinPose.yaw, pitch: kinPose.pitch, roll: kinPose.roll, speed: kin.body.velocity.length(), effort: swimEffort, scale: kin.body.scale, strikes: 0, striking: false, lunging: false, braking: false, dead: false,
    });
    const share = sight.presence(kinPose.position, kin.body.scale);
    if (share > 0) kinfolk.add({ ...kinPose, scale: kin.body.scale * share, swimPhase: phase, swimEffort, swimDepth: depth }, its);
  }
  kinfolk.end();
}

const view = new THREE.Vector3();
const place = new THREE.Vector3();

/** 描画と同じ、補間した位置 */
const placeOf = (c: Creature) => place.lerpVectors(c.previousPosition, c.position, alpha);

/** 狙っている相手に重ねる枠。カメラの後ろにいれば null */
function frameFor(c: Creature): Frame | null {
  view.copy(placeOf(c)).project(camera);
  if (view.z > 1) return null;
  return {
    x: ((view.x + 1) / 2) * innerWidth,
    y: ((1 - view.y) / 2) * innerHeight,
    chance: game.observing ? null : game.chanceOf(c),
    reachable: game.aimed === c,
    gauge: !game.observing && c.bitten ? c.energy.health / CONFIG.energy.cap : null,
  };
}

/** 見ている方の生き物に添える名前。ルアーは、化けている生き物の名前になる */
function nameFor(c: Creature): NameTag | null {
  const middle = view.copy(placeOf(c)).project(camera).y;
  if (view.z > 1) return null;
  view.copy(place).setY(place.y + c.scale * 0.25).project(camera);
  // 小さな生き物や、狙っている枠に、文字を重ねない
  const lift = Math.max(((view.y - middle) / 2) * innerHeight, c === game.locked ? 24 : 6) + 8;
  return {
    x: ((view.x + 1) / 2) * innerWidth,
    y: Math.max(((1 - middle) / 2) * innerHeight - lift, 28),
    text: c.species.name,
  };
}

/** ある場所が画面のどちら側にあるか。上が 0、右回り */
function bearingTo(point: THREE.Vector3): number {
  camera.worldToLocal(view.copy(point));
  // 真後ろにあれば、画面の下側として示す
  const up = Math.abs(view.x) + Math.abs(view.y) < 0.5 * Math.abs(view.z) && view.z > 0 ? -1 : view.y;
  return Math.atan2(view.x, view.z > 0 ? Math.min(up, -Math.abs(view.z) * 0.5) : up);
}

/** 自分の体が画面に映る所。魚の目から見ている間は、画面の真ん中とする */
function bodyInView(out: THREE.Vector3): THREE.Vector3 {
  return follow.inside > 0.5 ? camera.getWorldDirection(out).multiplyScalar(3 * game.player.scale).add(camera.position) : out.copy(pose.position);
}

/** スタミナを出す所。弧は、後ろから見た体にかからない大きさにする */
function breathOf(): Breath | null {
  if (game.death || game.next) return null;
  const { scale } = game.player;
  const away = camera.position.distanceTo(bodyInView(view));
  view.project(camera);
  if (view.z > 1) return null;
  const pixels = innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / away;
  return {
    x: ((view.x + 1) / 2) * innerWidth,
    y: ((1 - view.y) / 2) * innerHeight,
    radius: THREE.MathUtils.clamp(scale * 0.36 * pixels, 48, 96),
    stamina: game.vitals.stamina,
    exhausted: game.vitals.exhausted,
  };
}

function drawTug() {
  const { fight, tip, warning } = game.angler;
  if (!fight) return hud.tug(null);
  const body = bodyInView(place).clone();
  view.copy(body).project(camera);
  const x = ((view.x + 1) / 2) * innerWidth;
  const y = ((1 - view.y) / 2) * innerHeight;
  // 魚のそばの糸を画面に写し、見えている糸と矢印の向きを必ず揃える
  view.subVectors(tip, pose.position).setLength(game.player.scale).add(body).project(camera);
  const angle = Math.atan2(((view.x + 1) / 2) * innerWidth - x, y - ((1 - view.y) / 2) * innerHeight);
  hud.tug({
    x,
    y,
    angle,
    reeling: fight.reeling,
    warning,
    rubbing: fight.rubbing,
    exhausted: game.vitals.exhausted,
    wear: fight.wear,
    left: Math.max(0, fight.distance - CONFIG.angling.landDistance) / 10,
  });
}

/** 一番近い相手に、どんな相手かを添える */
function labelKin(): KinLabel | null {
  if (game.death || game.next || game.angler.fight) return null;
  const { position } = game.player.pose;
  let near: Kin | null = null;
  let best: number = CONFIG.family.noticeRange;
  for (const mate of game.mates) {
    const d = mate.position.distanceTo(position);
    if (d < best) [near, best] = [mate, d];
  }
  if (!near) return null;
  near.body.interpolate(alpha, kinPose);
  view.copy(kinPose.position);
  view.y += near.body.scale * 0.35;
  view.project(camera);
  if (view.z > 1) return null;
  return {
    x: ((view.x + 1) / 2) * innerWidth,
    y: ((1 - view.y) / 2) * innerHeight,
    text: near === game.partner ? '寄り添っている' : '仲間',
    progress: near === game.partner ? game.courtship : 0,
  };
}

function drawSigns() {
  drawTug();
  hud.breath(breathOf());
  hud.kin(labelKin());
  const { locked, pointed, chaser, death } = game;
  hud.name(pointed && !death && !game.next ? nameFor(pointed) : null);
  hud.frame(locked ? frameFor(locked) : null);
  if (chaser && !death) {
    const d = chaser.position.distanceTo(game.player.pose.position);
    hud.warn(THREE.MathUtils.clamp(1.15 - d / 18, 0.25, 1), bearingTo(chaser.position));
  } else {
    hud.warn(0, 0);
  }
}

const sharpness = createSharpness(CONFIG.view.sharpness);
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(sharpness.fit(innerWidth * innerHeight, Math.min(devicePixelRatio, 2)));
  renderer.setSize(innerWidth, innerHeight);
  invalidate();
}
addEventListener('resize', resize);
addEventListener('pageshow', invalidate);
document.addEventListener('visibilitychange', invalidate);
renderer.domElement.addEventListener('webglcontextrestored', invalidate);
resize();
begin();
screens.show('start');
// 透かすときの描き方も先に用意し、初めて噛まれた瞬間に画面が止まらないようにする
for (const opacity of [0.5, 1]) {
  fish.setVisibility(opacity, false);
  await voyage.step('scenery', () => renderer.compileAsync(scene, camera));
}

const stirs = createStirs<Creature>(Math.random, (from, strength) => sound.play('stir', { volume: strength, rate: heft(from.size), pan: sideOf(from.position) }));
const heard = new THREE.Vector3();
/** いまの様子を音へ渡す */
function listen(dt: number) {
  const { player, angler, death, ecosystems } = game;
  const { position } = player.pose;
  // 空中と岸の上では、水の外の聞こえ方にする
  const depth = player.airborne || player.ashore ? -1 : Math.max(0, player.depth);
  const { riffle, fall, source } = placeAt(position.x, position.z);
  const reeling = !death && angler.fight?.reeling === true;
  const { light } = skyAt(game.time);
  const { zone } = game.area;
  sound.update({ zone, depth, light, dashing: game.dashing && !death, reeling, riffle, fall }, {
    waterfall_1: sideOf(heard.set(source[0], position.y, source[1])),
    ...(reeling && { fishing_reel: sideOf(angler.tip) }),
  });
  if (depth >= 0) stirs(dt, position, () => ecosystems.flatMap((e) => e.creatures));
}

const creatures: Creature[] = [];
const carcasses: Carcass[] = [];
function draw(now: number) {
  let drawn = 0;
  if (playing) {
    const frame = debug.timed(() => loop(now));
    alpha = frame.alpha;
    drawn = frame.dt;
    game.player.interpolate(alpha, pose);
    listen(frame.dt);
    if (!game.death) follow.steer(readSteer() * game.player.steerRate, frame.dt);
    if (game.locked) follow.track(view.subVectors(placeOf(game.locked), pose.position), frame.dt);
    follow.update(frame.dt, target());
  } else {
    loop.skip(now);
  }
  sight.refresh();
  drawPlayer(drawn);
  drawKin(drawn);
  const eaten = swallow(drawn);
  creatures.length = carcasses.length = 0;
  for (const region of game.ecosystems) {
    for (const c of region.creatures) creatures.push(c);
    for (const c of region.carcasses) carcasses.push(c);
  }
  for (const { lure } of game.anglers) if (lure) creatures.push(lure);
  if (eaten) creatures.push(eaten);
  drawEcosystem(creatures, carcasses, alpha, drawn);
  for (const [i, draw] of drawAnglers.entries()) draw(game.anglers[i]!, pose, game.player.scale, camera, alpha, drawn);
  scenery.setSky(game.time, skyAt(game.time));
  scenery.brush(pose.position, 0.9 + 1.1 * game.player.scale, game.player.velocity);
  scenery.setCamera(camera.position);
  hud.update(game.vitals, game.size, canCourt(game.size, game.vitals.belly), game.hidden, drawn);
  renderer.render(scene, camera);
  if (!playing) return;
  drawSigns();
  const { x, z } = pose.position;
  minimap.update({ x, z, look: follow.yaw, heading: pose.yaw, scale: game.player.scale, time: game.time }, drawn);
}

// 影の描き方は、初めて影が映るときに組み立てられる。泳いでいる途中で止まらないよう、全種を少しずつ映しておく
for (const crowd of batches(cast, CONFIG.loading.crowd)) {
  await voyage.step('scenery', () => {
    for (const { id } of crowd) shoals.get(id)!.rehearse(game.player.pose.position);
    scenery.setCamera(game.player.pose.position);
    renderer.render(scene, camera);
  });
}

// 初めの1コマは描き終わるまで時間がかかるので、ローディング画面の後ろで済ませておく
await voyage.step('scenery', () => {
  draw(performance.now());
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
});
let shown = performance.now();
renderer.setAnimationLoop((now: number) => {
  // 開始画面・一時停止中は最後の絵を保つ。復帰時の時計だけは毎回合わせる。
  if (!playing && !debug.on && !redraw) {
    loop.skip(now);
    shown = now;
    return;
  }
  redraw = false;
  const ratio = playing ? sharpness.frame(now - shown) : null;
  shown = now;
  if (ratio !== null) renderer.setPixelRatio(ratio);
  debug.start(now);
  draw(now);
  debug.end(game.ecosystems.reduce((n, e) => n + e.creatures.length, 0));
});
await voyage.finish();
ready = true;
