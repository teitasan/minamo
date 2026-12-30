import { MathUtils, Vector3 } from 'three';
import { fishStage } from '../rules/fishStages';
import { speciesOf, type SpeciesId } from '../creatures/species';
import type { Area } from '../world/areas';
import { surfaceFlow } from '../world/current';
import { groundAt } from '../world/look/floor';
import type { Obstacles } from '../world/obstacles';
import { LAKE_SPRINGS } from '../world/lake/shape';
import { floorHeight, waterAt } from '../world/terrain';

const flow = new Vector3();
const { smoothstep } = MathUtils;

/** 広い湖で沿岸の候補が沖に埋もれないよう、先に探す棚の深さ。見つからなければ範囲を広げる。 */
export function lakeShelf(id: SpeciesId): number {
  switch (id) {
    case 'ricefish': case 'apex': case 'hunter': return 16;
    case 'minnow': case 'moroko': case 'catfish': case 'stickleback': case 'pikegudgeon': return 22;
    case 'bitterling': case 'higai': case 'gigi': case 'wataka': return 30;
    default: return Infinity;
  }
}

/** 地形と同じ単位（10cm）。しきい値は分布の限界ではなく、候補地を比べるための目安。 */
export function affinity(id: SpeciesId, area: Area, at: Vector3, scale: number, obstacles: Obstacles,
  hidden: (x: number, y: number, z: number) => boolean): number {
  const { x, y, z } = at;
  const floor = floorHeight(x, z);
  const top = waterAt(x, z);
  const depth = top - floor;
  const shallow = 1 - smoothstep(depth, 9, 26);
  const deep = smoothstep(depth, 7, 23);
  const surface = 1 - smoothstep(top - y, 2, 9);
  const bed = 1 - smoothstep(y - floor, 2, 9);
  const weed = Number(hidden(x, floor + 1, z));
  const shelter = 1 - smoothstep(obstacles.solidDistance(x, y, z), 1, 7);
  const cover = Math.max(shelter, weed);
  const speed = surfaceFlow(x, z, flow).length();
  const calm = 1 - smoothstep(speed, 0.5, 4);
  const swift = smoothstep(speed, 1, 5);
  const lake = area.id === 'lake';
  const species = speciesOf(id);
  const stage = fishStage(species, scale * 10);
  const adult = adultScore();
  if (stage === 'adult') return adult;
  // 成長に伴い、流れの弱い岸や遮蔽物から種ごとの餌場へ広がる。
  const nursery = species.hugs
    ? 0.4 * bed + 0.35 * cover + 0.25 * calm
    : id === 'smelt' || id === 'gizzardshad' || id === 'halfbeak' || id === 'willowgudgeon' || id === 'kokanee' ? 0.55 * calm + 0.45 * surface
    : 0.4 * shallow + 0.35 * calm + 0.25 * cover;
  return MathUtils.lerp(adult, nursery, stage === 'fry' ? 0.85 : 0.5);

  function adultScore(): number {
    switch (id) {
      case 'char': return 0.55 * shelter + 0.3 * calm + 0.15 * bed;
      case 'cherrysalmon': {
        // 速い筋と緩い淵の境。足元と少し離れた場所での流速差を見る。
        const edge = Math.max(Math.abs(speed - surfaceFlow(x + 5, z, flow).length()),
          Math.abs(speed - surfaceFlow(x, z + 5, flow).length()));
        return 0.45 * smoothstep(edge, 0, 3) + 0.35 * bed + 0.2 * deep;
      }
      case 'amago': {
        if (scale < 1) return 0.5 * shallow + 0.5 * calm;
        const rise = Math.max(floorHeight(x + 4, z), floorHeight(x - 4, z), floorHeight(x, z + 4), floorHeight(x, z - 4)) - floor;
        return 0.45 * deep + 0.3 * smoothstep(rise, 0, 3) + 0.25 * calm;
      }
      case 'rainbowtrout': return lake ? 0.5 : swift;
      case 'fatminnow': return 0.7 * bed + 0.3 * calm;
      case 'sweetfish': {
        const g = groundAt(x, z, floor);
        return 0.4 * swift + 0.35 * Math.max(g.rock + g.gravel, shelter) + 0.25 * g.algae;
      }
      case 'minnow': return 0.55 * shallow + 0.25 * (1 - cover) + 0.2 * swift;
      case 'dace': return 0.4 * surface + 0.25 * calm + 0.2 * cover + 0.15 * deep;
      case 'redfin': return 0.6 * deep + 0.4 * calm;
      case 'bass': return 0.6 * calm + 0.4 * (1 - cover);
      case 'ricefish': return 0.4 * shallow + 0.3 * surface + 0.3 * calm;
      // 岸から離れた、開けた水の中ほど
      case 'smelt': return 0.5 * smoothstep(depth, 14, 38) + 0.3 * (1 - bed) + 0.2 * (1 - cover);
      // 流れの当たる石の上と、その陰
      case 'mayflynymph':
      case 'stoneflynymph': {
        const { rock, gravel } = groundAt(x, z, floor);
        return 0.7 * Math.max(rock + gravel, shelter) + 0.3 * swift;
      }
      case 'moroko': return 0.5 * calm + 0.5 * groundAt(x, z, floor).mud;
      case 'bitterling': return calm;
      case 'loach':
      case 'crucian':
      case 'carp':
      case 'catfish': {
        const { mud, sand } = groundAt(x, z, floor);
        if (id === 'catfish') return 0.35 * cover + 0.3 * mud + 0.2 * shallow + 0.15 * calm;
        if (id === 'loach') return 0.4 * calm + 0.6 * mud + 0.3 * sand;
        return 0.35 * bed + 0.25 * calm + 0.4 * (mud + (id === 'carp' ? sand : 0));
      }
      case 'whitecrucian': return 0.6 * (1 - bed) + 0.4 * calm;
      case 'hunter': return 0.65 * weed + 0.35 * calm;
      case 'goby': return groundAt(x, z, floor).gravel;
      case 'barbel': return 0.5 * groundAt(x, z, floor).sand + 0.3 * bed + 0.2 * calm;
      case 'eel': return 0.7 * cover + 0.3 * (scale < 2 ? shallow : deep);
      case 'apex': return 0.38 * weed + 0.35 * shallow + 0.15 * calm + 0.12 * groundAt(x, z, floor).mud;
      case 'taimen': return lake ? 0.5 : 0.5 * deep + 0.3 * calm + 0.2 * shelter;
      // 開けた深い筋を巡り、流れの当たる所で小魚を待ち受ける
      case 'seabass': return 0.4 * deep + 0.35 * (1 - cover) + 0.25 * swift;
      case 'akame': return 0.55 * cover + 0.45 * deep;
      case 'mullet': return 0.4 * groundAt(x, z, floor).mud + 0.3 * calm + 0.3 * shallow;
      case 'blackbream': return 0.65 * shelter + 0.35 * bed;
      case 'maruta': return 0.45 * swift + 0.3 * groundAt(x, z, floor).gravel + 0.25 * bed;
      case 'gizzardshad': return 0.4 * (1 - bed) + 0.35 * (1 - cover) + 0.25 * calm;
      case 'halfbeak': return 0.6 * surface + 0.25 * calm + 0.15 * (1 - cover);
      case 'mahaze':
      case 'puffer': {
        const { mud, sand } = groundAt(x, z, floor);
        return id === 'mahaze' ? 0.7 * (mud + sand) + 0.3 * calm : 0.5 * sand + 0.25 * shallow + 0.25 * calm;
      }
      case 'mosquitofish': return 0.35 * shallow + 0.35 * calm + 0.3 * surface;
      case 'goldenmoroko': return 0.4 * calm + 0.35 * weed + 0.25 * shallow;
      case 'fieldgudgeon': return 0.4 * calm + 0.35 * bed + 0.25 * groundAt(x, z, floor).mud;
      case 'rosybitterling': return 0.6 * calm + 0.4 * weed;
      case 'oilybitterling': return 0.4 * cover + 0.35 * calm + 0.25 * bed;
      // 湖では、湧き水のそばに集まる。流れでは、草のある緩い所
      case 'stickleback': return lake ? 1 - smoothstep(Math.min(...LAKE_SPRINGS.map(([sx, sz]) => Math.hypot(x - sx, z - sz))), 12, 60) : 0.5 * weed + 0.5 * calm;
      case 'hotokeloach': return 0.55 * weed + 0.45 * calm;
      case 'willowgudgeon': return 0.4 * (1 - bed) + 0.35 * calm + 0.25 * smoothstep(depth, 8, 26);
      case 'kokanee': return 0.65 * smoothstep(depth, 18, 42) + 0.35 * (1 - cover);
      case 'lakecatfish': return 0.6 * smoothstep(depth, 18, 45) + 0.4 * (lake ? 1 : calm);
      case 'wataka': return 0.45 * surface + 0.3 * weed + 0.25 * calm;
      case 'ponyfish': return 0.4 * groundAt(x, z, floor).sand + 0.3 * calm + 0.3 * (1 - cover);
      case 'biringo': return 0.4 * shallow + 0.35 * calm + 0.25 * groundAt(x, z, floor).mud;
      case 'mudgudgeon': return 0.7 * groundAt(x, z, floor).mud + 0.3 * calm;
      case 'pikegudgeon': return 0.75 * groundAt(x, z, floor).sand + 0.25 * (1 - cover);
      case 'higai': return 0.45 * groundAt(x, z, floor).gravel + 0.3 * bed + 0.25 * cover;
      // 早瀬の石の上と、その下
      case 'cobaltgoby':
      case 'sculpin':
      case 'torrentcatfish': {
        const { rock, gravel } = groundAt(x, z, floor);
        return 0.5 * (rock + gravel) + (id === 'torrentcatfish' ? 0.4 * shelter + 0.1 * swift : 0.2 * shelter + 0.3 * swift);
      }
      case 'eyespotperch': return 0.6 * cover + 0.4 * calm;
      case 'sleeper':
      case 'gigi': return 0.75 * cover + (id === 'sleeper' ? 0.25 * calm : 0.25 * deep);
      case 'swampeel': return 0.5 * groundAt(x, z, floor).mud + 0.3 * shallow + 0.2 * cover;
      case 'dollyvarden': return 0.4 * shelter + 0.35 * calm + 0.25 * deep;
      default: return 0;
    }
  }
}

/** 草際から沖に出るほど追いにくい。深い水域の表層と、実際に深く潜った場合を分ける。 */
export function offshore({ x, y, z }: Vector3, hidden: (x: number, y: number, z: number) => boolean, inlet = false): number {
  const floor = floorHeight(x, z);
  const top = waterAt(x, z);
  // 入り江は岸に囲まれており、水面近くの獲物まで沖扱いしない
  const dive = smoothstep(top - y, 10, 23);
  return inlet || hidden(x, floor + 1, z) ? dive : Math.max(dive, smoothstep(top - floor, 13, 32));
}
