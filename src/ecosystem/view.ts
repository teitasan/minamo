import { MathUtils, Vector3, type Scene } from 'three';
import { createBody } from '../creatures/bodies';
import { SPECIES, type SpeciesId } from '../creatures/species';
import { Swarm } from '../creatures/swarm';
import { AREAS, stockOf } from '../world/areas';
import type { Creature } from './creature';
import type { Carcass } from './food';

/** 生まれた子が、元の大きさで見えるようになるまでの秒数 */
const HATCH_TIME = 0.8;
/** これより遠いものは、水に霞んで見えないので描かない */
const DRAW_RANGE = 90;
/** 死骸が、消える前に砂へ沈みきるまでの秒数 */
const FADE_TIME = 3;

/** 生き物と死骸を、種ごとにまとめて描く */
export function createEcosystemView(
  scene: Scene,
): (creatures: Iterable<Creature>, carcasses: Iterable<Carcass>, eye: Vector3, alpha: number, dt: number) => void {
  const swarms = new Map<SpeciesId, Swarm>();
  for (const species of SPECIES) {
    // 産んで増える分と、死骸、ルアーの分を見込む
    const most = AREAS.map((area) => stockOf(area, species)).reduce((n, s) => n + Math.max(s.population, s.crowd), 0);
    const capacity = Math.ceil(most * 1.5) + 8;
    const swarm = new Swarm(createBody(species.id), capacity, species.motion === 'swim' ? 1 : 0);
    swarms.set(species.id, swarm);
    scene.add(swarm.mesh);
  }
  const position = new Vector3();
  /** 砂に沈んでいる割合。見た目だけを滑らかにする */
  const buried = new WeakMap<Creature, number>();
  const seen = (at: Vector3, eye: Vector3) => at.distanceToSquared(eye) < DRAW_RANGE ** 2;
  return (creatures, carcasses, eye, alpha, dt) => {
    for (const swarm of swarms.values()) swarm.begin();
    for (const c of creatures) {
      if (!c.alive || !seen(c.position, eye)) continue;
      const goal = c.buryTime > 0 ? 1 : 0;
      // 初めて描くときに潜っていれば、砂の中から始める
      const depth = buried.get(c) ?? goal;
      const sink = MathUtils.damp(depth, goal, 7, dt);
      if (c.species.motion === 'bottom') buried.set(c, sink);
      if (sink > 0.97) continue;
      swarms.get(c.species.id)!.add({
        position: position.lerpVectors(c.previousPosition, c.position, alpha).setY(position.y - sink * c.scale * 0.35),
        yaw: MathUtils.lerp(c.previousYaw, c.yaw, alpha),
        pitch: MathUtils.lerp(c.previousPitch, c.pitch, alpha),
        roll: 0,
        scale: c.scale * MathUtils.smoothstep(c.age, -0.2, HATCH_TIME),
        swimPhase: c.swimPhase,
        swimEffort: c.swimEffort,
      });
    }
    for (const { species, position: at, yaw, scale, time } of carcasses) {
      if (!seen(at, eye)) continue;
      const depth = 1 - MathUtils.clamp(time / FADE_TIME, 0, 1);
      // 腹を上に向けて沈む
      swarms.get(species.id)!.add({
        position: position.copy(at).setY(at.y - depth * scale * 0.4),
        yaw, pitch: 0, roll: Math.PI, scale, swimPhase: 0, swimEffort: 0,
      });
    }
    for (const swarm of swarms.values()) swarm.end();
  };
}
