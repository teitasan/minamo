import { CONFIG } from '../config';
import type { Layout, WeedKind, WeedPatch } from './layout';
import { floorHeight } from './terrain';

/** 水草の、隠れられる高さ。見た目の高さに近づけ、隠れたつもりで見えていることを減らす */
const WEED_COVER: Readonly<Record<WeedKind, number>> = {
  ribbon: 9.5, pondweed: 13, hornwort: 8, reed: CONFIG.world.waterLevel, rice: 6,
};
/** 草むらを振り分けておく区画の大きさ */
const PLOT = 16;
const keyOf = (px: number, pz: number) => px * 4096 + pz;

/** その場所が水草の中か。中にいるものは見つかりにくい */
export function createCover(layout: Layout): (x: number, y: number, z: number) => boolean {
  const plots = new Map<number, WeedPatch[]>();
  for (const w of layout.weeds) {
    for (let px = Math.floor((w.x - w.radius) / PLOT); px <= Math.floor((w.x + w.radius) / PLOT); px++) {
      for (let pz = Math.floor((w.z - w.radius) / PLOT); pz <= Math.floor((w.z + w.radius) / PLOT); pz++) {
        const key = keyOf(px, pz);
        plots.set(key, [...(plots.get(key) ?? []), w]);
      }
    }
  }
  return (x, y, z) =>
    plots.get(keyOf(Math.floor(x / PLOT), Math.floor(z / PLOT)))?.some((w) => (x - w.x) ** 2 + (z - w.z) ** 2 < w.radius ** 2 && y < floorHeight(x, z) + WEED_COVER[w.kind]) ?? false;
}
