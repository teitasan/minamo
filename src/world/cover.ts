import { CONFIG } from '../config';
import type { Layout, WeedKind } from './layout';
import { floorHeight } from './terrain';

/** 水草の、隠れられる高さ。見た目の高さに近づけ、隠れたつもりで見えていることを減らす */
const WEED_COVER: Readonly<Record<WeedKind, number>> = {
  ribbon: 9.5, pondweed: 13, hornwort: 8, reed: CONFIG.world.waterLevel,
};

/** その場所が水草の中か。中にいるものは見つかりにくい */
export function createCover(layout: Layout): (x: number, y: number, z: number) => boolean {
  return (x, y, z) =>
    layout.weeds.some((w) => (x - w.x) ** 2 + (z - w.z) ** 2 < w.radius ** 2 && y < floorHeight(x, z) + WEED_COVER[w.kind]);
}
