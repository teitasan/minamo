import { LoadingScene, type Order, type Setting } from './scene';

/** 画面を別のスレッドで描く。本体が固まっている間も止まらない */
let scene: LoadingScene | null = null;

self.addEventListener('message', ({ data }: MessageEvent<Order | { readonly canvas: OffscreenCanvas; readonly setting: Setting }>) => {
  if (!('canvas' in data)) return scene?.obey(data);
  try {
    const made = new LoadingScene(data.canvas, data.setting, (signal) => self.postMessage(signal));
    scene = made;
    const tick = (now: number) => {
      made.frame(now);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } catch {
    self.postMessage('failed');
  }
});
