import * as THREE from 'three';
import { createAnglerView } from './angler/view';
import { FollowCamera } from './camera/followCamera';
import { CONFIG } from './config';
import { createInput } from './core/input';
import { createFixedLoop } from './core/loop';
import { load, save } from './core/storage';
import { createBody } from './creatures/bodies';
import { drawPortraits } from './creatures/portraits';
import { SPECIES } from './creatures/species';
import { Swarm } from './creatures/swarm';
import type { Creature } from './ecosystem/creature';
import { createEcosystemView } from './ecosystem/view';
import { Game, type GameEvents } from './game/game';
import type { Pose, SwimIntent } from './player/swimmer';
import { biteChance } from './rules/bite';
import { skyAt } from './rules/day';
import { addCatch, addLure, parseRecords, reach, type Records } from './rules/records';
import { createDex } from './ui/dex';
import { createHud, createScreens, type Frame } from './ui/hud';
import { createCover } from './world/cover';
import { createCrumbs } from './world/crumbs';
import { createLayout } from './world/layout';
import { createObstacles } from './world/obstacles';
import { createScenery } from './world/scenery';

const RECORDS_KEY = 'minamo.records';
/** 水面の波紋を出す範囲。遠くの波紋は見えないので、近くの分だけを使う */
const RIPPLE_RANGE = 32;
/** 力尽きてから結果を出すまでの秒数 */
const DEATH_PAUSE = 1.8;

const renderer = new THREE.WebGLRenderer({ antialias: true });
const portraits = drawPortraits(renderer);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const layout = createLayout(7);
const obstacles = createObstacles(layout);
const cover = createCover(layout);
const scenery = createScenery(scene, layout);
const fish = new Swarm(createBody('player'), 1, 1);
const crumbs = createCrumbs();
scene.add(fish.mesh, crumbs.points);
const drawEcosystem = createEcosystemView(scene);
const drawAngler = createAnglerView(scene);
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 0.1, 250);
const follow = new FollowCamera(camera, obstacles);
const hud = createHud();

let records: Records = parseRecords(load(RECORDS_KEY), SPECIES.map((s) => s.id));
function remember(next: Records) {
  if (next === records) return;
  records = next;
  save(RECORDS_KEY, JSON.stringify(records));
}

const events: GameEvents = {
  ate(prey) {
    const { id, name } = prey.species;
    const first = !records.eaten[id];
    remember(addCatch(records, id, prey.size));
    crumbs.burst(prey.position, 10 + Math.round(prey.size), prey.scale * 2);
    hud.say(first ? `図鑑に載った：${name}` : `${name}を食べた`, 'good');
  },
  escaped(prey) {
    crumbs.burst(prey.position, 5, prey.scale);
    hud.say('逃げられた');
  },
  bitten(by) {
    crumbs.burst(game.player.pose.position, 12, game.player.scale * 2);
    hud.hurt();
    hud.say(`${by.species.name}に噛まれた`, 'bad');
  },
  evaded: () => hud.say('振り切った', 'good'),
  hooked() {
    hud.hurt();
    hud.say('ルアーだ！　針に掛かった', 'bad');
  },
  freed({ id, name }) {
    remember(addLure(records, id));
    crumbs.burst(game.player.pose.position, 14, game.player.scale * 2);
    hud.say(`糸が切れた　${name}を奪った`, 'good');
  },
  crowned: () => hud.announce('この水場でいちばん大きな魚になった'),
  died({ by, landed }) {
    // 何も食べていなければ、始めたときの大きさのままなので記録にしない
    const best = game.catches > 0 && game.size > records.bestSize;
    if (best) remember(reach(records, game.size));
    if (by) crumbs.burst(game.player.pose.position, 40, game.player.scale * 3);
    const cause = landed ? '釣り上げられた' : by ? `${by.name}に捕食された` : '餓死した';
    screens.result(cause, game.size, game.catches, best, game.crowned);
  },
  eaten: (prey) => crumbs.burst(prey.position, 8 + Math.round(prey.size), prey.scale * 2),
  buried: (c) => crumbs.burst(c.position, 7, 0.7),
  ripple(x, z, strength) {
    const { position } = game.player.pose;
    if (Math.hypot(x - position.x, z - position.z) < RIPPLE_RANGE) scenery.ripple(x, z, strength);
  },
};

let game = new Game(obstacles, cover, Math.random, events);
const pose: Pose = { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0 };
let swimPhase = 0;
let swimEffort = 0;
let wakeTimer = 0;
let deadTime = 0;
let alpha = 1;
let playing = false;

const target = () => ({
  position: pose.position,
  scale: game.player.scale,
  airborne: game.player.airborne,
  dashing: game.dashing,
});

function restart() {
  if (game.death) game = new Game(obstacles, cover, Math.random, events);
  game.populate();
  deadTime = swimEffort = 0;
  hud.clear();
  game.player.interpolate(1, pose);
  follow.snap(target());
}

const input = createInput(renderer.domElement, {
  look: (dx, dy) => follow.rotate(dx, dy),
  bite: () => game.bite(),
  aim() {
    if (!game.toggleLock(follow.yaw, follow.pitch) && !game.death) hud.say('狙える相手がいない');
  },
  lockChange(locked) {
    playing = locked;
    if (locked && game.death) restart();
    screens.show(locked ? 'playing' : game.death ? 'over' : 'pause');
  },
});
const dex = createDex(portraits, () => records);
const screens = createScreens({ start: () => input.lock(), dex: () => dex.open() });

const readSteer = () => Number(input.held('KeyD')) - Number(input.held('KeyA'));

function readIntent(): SwimIntent {
  const dash = input.held('ShiftLeft', 'ShiftRight');
  return {
    lookYaw: follow.yaw,
    lookPitch: follow.pitch,
    thrust: input.held('KeyW') || dash,
    dash,
    brake: input.held('KeyS'),
    steer: readSteer(),
  };
}

const loop = createFixedLoop((dt) => {
  scenery.update(dt);
  const intent = readIntent();
  game.step(dt, intent);
  crumbs.update(dt);

  const { player } = game;
  const speed = player.velocity.length();
  wakeTimer -= dt;
  if (!player.airborne && player.depth < 0.9 * player.scale && speed > 3 && wakeTimer <= 0) {
    scenery.ripple(player.pose.position.x, player.pose.position.z, 0.12);
    wakeTimer = 0.3;
  }
  const effort = game.death ? 0 : game.dashing ? 1 : intent.thrust && !intent.brake ? 0.5 : 0;
  swimEffort = THREE.MathUtils.damp(swimEffort, player.airborne ? 0.8 : effort, 6, dt);
  swimPhase += dt * THREE.MathUtils.lerp(3, 22, swimEffort) * player.scale ** -0.4;
  if (game.death) {
    deadTime += dt;
    // 固定を外すと lockChange が呼ばれ、結果の画面へ移る
    if (deadTime > DEATH_PAUSE) document.exitPointerLock();
  }
});

function drawPlayer() {
  const { death, safeTime, player } = game;
  fish.begin();
  // 食べられたら姿を消し、餓死なら腹を上に向ける。釣り上げられたら岸へ飛んでいく
  if (!death?.by) {
    const roll = death?.landed ? pose.roll : pose.roll + Math.PI * THREE.MathUtils.smoothstep(deadTime, 0, 1.4);
    fish.add({ ...pose, roll, scale: player.scale, swimPhase, swimEffort });
  }
  fish.end();
  // 近すぎるときは透かして前を見えるようにし、噛まれた直後は点滅させる
  const blink = safeTime > 0 && game.bites > 0 && Math.sin(safeTime * 28) > 0 ? 0.4 : 1;
  fish.setVisibility((0.25 + 0.75 * follow.clearance) * blink, player.airborne);
}

const view = new THREE.Vector3();
const place = new THREE.Vector3();

/** 描画と同じ、補間した位置 */
const placeOf = (c: Creature) => place.lerpVectors(c.previousPosition, c.position, alpha);

/** 狙っている相手に重ねる枠。カメラの後ろにいれば null */
function frameFor(c: Creature): Frame | null {
  view.copy(placeOf(c)).project(camera);
  if (view.z > 1) return null;
  const chance = biteChance(game.size, c.size, c.woundTime > 0);
  return {
    x: ((view.x + 1) / 2) * innerWidth,
    y: ((1 - view.y) / 2) * innerHeight,
    prospect: chance === 0 ? 'deadly' : game.aimed !== c ? 'far' : chance === 1 ? 'sure' : 'risky',
  };
}

/** ある場所が画面のどちら側にあるか。上が 0、右回り */
function bearingTo(point: THREE.Vector3): number {
  camera.worldToLocal(view.copy(point));
  // 真後ろにあれば、画面の下側として示す
  const up = Math.abs(view.x) + Math.abs(view.y) < 0.5 * Math.abs(view.z) && view.z > 0 ? -1 : view.y;
  return Math.atan2(view.x, view.z > 0 ? Math.min(up, -Math.abs(view.z) * 0.5) : up);
}

function drawTug() {
  const { fight, tip, warning } = game.angler;
  if (!fight) return hud.tug(null);
  view.copy(pose.position).project(camera);
  const x = ((view.x + 1) / 2) * innerWidth;
  const y = ((1 - view.y) / 2) * innerHeight;
  // 魚のそばの糸を画面に写し、見えている糸と矢印の向きを必ず揃える
  view.subVectors(tip, pose.position).setLength(game.player.scale).add(pose.position).project(camera);
  const angle = Math.atan2(((view.x + 1) / 2) * innerWidth - x, y - ((1 - view.y) / 2) * innerHeight);
  hud.tug({
    x,
    y,
    angle,
    reeling: fight.reeling,
    warning,
    rubbing: fight.rubbing,
    exhausted: game.energy.exhausted,
    wear: fight.wear,
    left: Math.max(0, fight.distance - CONFIG.angling.landDistance) / 10,
  });
}

function drawSigns() {
  drawTug();
  const { locked, chaser, death } = game;
  hud.frame(locked ? frameFor(locked) : null);
  if (chaser && !death) {
    const d = chaser.position.distanceTo(game.player.pose.position);
    hud.warn(THREE.MathUtils.clamp(1.15 - d / 18, 0.25, 1), bearingTo(chaser.position));
  } else {
    hud.warn(0, 0);
  }
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);
resize();
restart();
screens.show('start');

renderer.setAnimationLoop((now) => {
  let drawn = 0;
  if (playing) {
    const frame = loop(now);
    alpha = frame.alpha;
    drawn = frame.dt;
    game.player.interpolate(alpha, pose);
    if (!game.death) follow.steer(readSteer() * game.player.steerRate, frame.dt);
    if (game.locked) follow.track(view.subVectors(placeOf(game.locked), pose.position), frame.dt);
    follow.update(frame.dt, target());
  } else {
    loop.skip(now);
  }
  drawPlayer();
  const { lure } = game.angler;
  const { creatures, carcasses } = game.ecosystem;
  drawEcosystem(lure ? [...creatures, lure] : creatures, carcasses, alpha, drawn);
  drawAngler(game.angler, pose, game.player.scale, camera, alpha, drawn);
  scenery.setSky(game.time, skyAt(game.time));
  scenery.setCamera(camera.position);
  hud.update(game.energy, game.size, game.hidden, drawn);
  renderer.render(scene, camera);
  if (playing) drawSigns();
});
