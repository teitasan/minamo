// 自動操作は遊泳入力と噛みつきだけ。餌・相手・地形の座標はシミュレーションから読む。
import { Vector3 } from 'three';
import { Game } from '../src/game/game';
import { isExposed, type Creature } from '../src/ecosystem/creature';
import { createWorldLayout, seeded } from '../src/world/layout';
import { createObstacles } from '../src/world/obstacles';
import { createCover } from '../src/world/cover';
import { floorHeight, waterAt } from '../src/world/terrain';
import { FIRST, type Lineage } from '../src/rules/lineage';
import { fillOf } from '../src/rules/vitals';

declare const process: { argv: string[] };
const [, , seed = '1', minutes = '22', home] = process.argv;
if (!Number.isInteger(+minutes) || +minutes < 1 || !Number.isInteger(+seed)) {
  throw new Error('乱数の種と分数を確認してください');
}
const random = seeded(+seed);
const layout = createWorldLayout();
const obstacles = createObstacles(layout);
const cover = createCover(layout);
const print = (v: object) => console.log(JSON.stringify(v));
const round = (n: number) => +n.toFixed(2);

// 相手まで直進できない場合に、水平格子の上で泳げる経路をたどる。
function route(start: Vector3, end: Vector3, radius: number): Vector3[] {
  const step = 4;
  const open = [start],
    prev = [-1],
    seen = new Set<number>();
  let best = 0,
    distance = Infinity;
  for (let i = 0; i < open.length && i < 30000; i++) {
    const p = open[i],
      gap = Math.hypot(p.x - end.x, p.z - end.z);
    if (gap < distance) {
      best = i;
      distance = gap;
    }
    if (gap < 6) break;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      const x = p.x + dx * step,
        z = p.z + dz * step;
      const k = Math.round(x / step) * 100000 + Math.round(z / step);
      if (seen.has(k)) continue;
      const y = waterAt(x, z) - radius - 1.2;
      if (y - floorHeight(x, z) < radius + 1 || obstacles.solidDistance(x, y, z) < radius) continue;
      if (obstacles.sweep(p, new Vector3(x, y, z), radius * 0.65) < 0.95 && i > 0) continue;
      seen.add(k);
      open.push(new Vector3(x, y, z));
      prev.push(i);
    }
  }
  const path: Vector3[] = [];
  for (let i = best; i > 0; i = prev[i]) path.push(open[i]);
  return path.reverse();
}

let lineage: Lineage = home ? { ...FIRST, home: home as Lineage['home'] } : FIRST;
let previousGame: Game | undefined;
let frame = 0;
while (frame < +minutes * 3600) {
  const began = frame;
  let grown = 0,
    hooks = 0,
    freed = 0,
    casts = 0;
  const meals: Record<string, number> = {};
  const game = new Game(
    obstacles,
    cover,
    random,
    {
      grown() {
        grown = (frame + 1 - began) / 60;
      },
      ate(c) {
        meals[c.species.id] = (meals[c.species.id] ?? 0) + 1;
      },
      hooked() {
        hooks++;
      },
      freed() {
        freed++;
      },
    },
    lineage, false, previousGame?.passPopulation(),
  );
  game.populate();
  let target: Creature | null = null,
    path: Vector3[] = [],
    previous = new Vector3(),
    detour = 0;
  let cruising = false,
    casting = false;
  const p = game.player.pose.position,
    goal = new Vector3(),
    delta = new Vector3();
  const intent = { lookYaw: 0, lookPitch: 0, thrust: true, brake: false, steer: 0, dash: false };
  const status = () => ({
    t: round(frame / 60),
    gen: lineage.generation,
    home: lineage.home,
    at: game.area.id,
    age: round((frame - began) / 60),
    size: round(game.size),
    belly: round(game.vitals.belly),
    health: round(game.vitals.health),
    bites: game.bites,
    catches: game.catches,
    casts,
    hooks,
    freed,
    grown: round(grown),
    destination: game.courtArea?.id,
    pos: p.toArray().map(Math.round),
    distance: game.mates.length ? round(Math.min(...game.mates.map((m) => p.distanceTo(m.position)))) : null,
  });
  while (frame < +minutes * 3600 && !game.next && !game.death) {
    const local = frame - began;
    if (local % 1800 === 0) print(status());
    const present = game.anglers.some((a) => a.present);
    if (present && !casting) casts++;
    casting = present;
    if (local % 6 === 0) {
      const { belly, stamina } = game.vitals;
      const partner = game.partner;
      const chasing = game.chaser;
      const fight = game.angler.fight;
      const mate = game.mates
        .slice()
        .sort((a, b) => a.position.distanceToSquared(p) - b.position.distanceToSquared(p))[0];
      const travel = mate && (partner || belly >= (cruising ? 70 : 91));
      intent.thrust = true;
      intent.brake = false;
      intent.dash = false;
      if (fight) {
        goal.copy(p).sub(game.angler.tip);
        goal.y = 0;
        goal.normalize().multiplyScalar(30).add(p);
        intent.dash = fight.reeling && stamina > 30;
        if (local % 24 === 0) game.bite();
      } else if (partner) {
        intent.thrust = false;
        intent.brake = game.player.velocity.length() > 2;
      } else if (travel) {
        if (!cruising || local % 180 === 0) path = route(p, mate.position, game.player.scale * 0.2);
        cruising = true;
        while (path.length && Math.hypot(path[0].x - p.x, path[0].z - p.z) < 5) path.shift();
        goal.copy(path.length && p.distanceTo(mate.position) > 12 ? path[0] : mate.position);
        intent.dash = stamina > 74 && p.distanceTo(mate.position) > 18;
      } else if (chasing && p.distanceTo(chasing.position) < 16 && stamina > 24 && !game.hidden) {
        goal.copy(p).sub(chasing.position).normalize().multiplyScalar(15).add(p);
        goal.y = waterAt(p.x, p.z) - 2;
        intent.dash = true;
      } else if (belly > 94 && !mate) {
        intent.thrust = false;
        intent.brake = game.player.velocity.length() > 2;
      } else {
        cruising = false;
        if (local % 180 === 0) {
          if (p.distanceTo(previous) < 2) detour = local + 75;
          previous.copy(p);
        }
        let best = Infinity;
        let prey: Creature | null = null;
        for (const eco of game.ecosystems)
          for (const c of eco.creatures) {
            if (!isExposed(c) || c.species.gives === 'poison') continue;
            const d = p.distanceTo(c.position);
            if (d > 75) continue;
            const prob = game.chanceOf(c);
            if (prob < 0.65) continue;
            const value = Math.min(fillOf(game.size, c.size), Math.max(12, 100 - belly));
            const score = ((d + 4) * (c === target ? 0.65 : 1)) / (prob * Math.sqrt(value));
            if (score >= best || obstacles.sweep(p, c.position, 0.2) < 0.9) continue;
            best = score;
            prey = c;
          }
        target = prey;
        if (!prey || detour > local) {
          goal.set(p.x + 12 * Math.sin(local / 180), waterAt(p.x, p.z) - 3, p.z + 12 * Math.cos(local / 180));
        } else {
          goal.copy(prey.position).addScaledVector(prey.velocity, Math.min(0.45, p.distanceTo(prey.position) / 15));
          intent.dash = stamina > 65 && p.distanceTo(prey.position) > 4;
        }
        if (game.aimed && game.chanceOf(game.aimed) > 0.5 && game.aimed.species.gives !== 'poison' && stamina > 12)
          game.bite();
      }
      if (intent.thrust) {
        delta.subVectors(goal, p);
        intent.lookYaw = Math.atan2(delta.x, delta.z);
        intent.lookPitch = Math.atan2(delta.y, Math.hypot(delta.x, delta.z));
      }
    }
    game.step(1 / 60, intent);
    frame++;
  }
  print({
    ...status(),
    meals,
    child: game.next?.generation,
    death: game.death?.by?.name ?? (game.death?.landed ? '釣り上げ' : game.death ? '飢餓' : null),
    end: true,
  });
  if (!game.next) break;
  if (home) {
    const child = new Game(obstacles, cover, random, {}, game.next, false, game.passPopulation());
    child.populate();
    child.step(1/60, intent);
    if (child.death || !child.parent || child.lineage.generation !== 2) throw Error('世代交代失敗');
    print({childStarted:child.lineage.generation,home:child.lineage.home,size:child.size});
    break;
  }
  previousGame = game;
  lineage = game.next;
}
