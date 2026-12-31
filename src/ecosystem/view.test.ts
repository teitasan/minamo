import { Euler, Group, Scene, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { spineOf } from '../creatures/arch';
import { BIWAKOONAMAZU } from '../creatures/biwakoonamazu/skin';
import { createBody, createFins } from '../creatures/fish/form';
import type { Look, Shoal, Stance } from '../creatures/shoal';
import { speciesOf } from '../creatures/species';
import { LAKE } from '../world/areas';
import { floorHeight } from '../world/terrain';
import { createCreature, footing } from './creature';
import { createEcosystemView } from './view';

const { shape, details } = BIWAKOONAMAZU;
const meshes = [createBody(shape, details.near), createFins(shape, details.near)];

test.each([-0.8, 0, 0.8])('湖底付近のビワコオオナマズの腹側が地面に入らない (pitch=%s)', (pitch) => {
  const at = new Vector3(...LAKE.start);
  const fish = createCreature(speciesOf('lakecatfish'), 95, -1, at, () => 0.3);
  fish.position.y = floorHeight(at.x, at.z) + footing(fish);
  fish.previousPosition.copy(fish.position);
  fish.pitch = fish.previousPitch = pitch;
  fish.yaw = fish.previousYaw = 0;
  const before = fish.position.clone();
  let gap = Infinity;
  // 泳ぎの波を止め、描画に渡す背骨に沿わせた胴体とひれの頂点を測る。
  const shoal = {
    group: new Group(), supple: BIWAKOONAMAZU.build.supple,
    begin() {}, end() {}, look: () => ({}),
    add(stance: Stance, { arch }: Look) {
      const turn = new Euler(-stance.pitch, stance.yaw, stance.roll, 'YXZ');
      const point = new Vector3();
      for (const mesh of meshes) {
        const vertices = mesh.getAttribute('position');
        for (let i = 0; i < vertices.count; i++) {
          spineOf(arch!, vertices.getZ(i), point);
          point.x += vertices.getX(i);
          point.y += vertices.getY(i);
          point.applyEuler(turn).multiplyScalar(stance.scale).add(stance.position);
          gap = Math.min(gap, point.y - floorHeight(point.x, point.z));
        }
      }
    },
  } as unknown as Shoal;
  const draw = createEcosystemView(new Scene(), new Map([['lakecatfish', shoal]]), {
    eye: new Vector3(), presence: () => 1, refresh() {},
  });
  draw([fish], [], 1, 1 / 60);
  expect(fish.position).toEqual(before);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(0.05 * fish.scale);
});
