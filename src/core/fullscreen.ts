/** Esc を、ブラウザに取られずゲームで受け取る仕組み。Chrome と Edge にだけある */
interface KeyboardLock {
  lock(codes: readonly string[]): Promise<void>;
  unlock(): void;
}
const keyboard = (navigator as Navigator & { readonly keyboard?: Partial<KeyboardLock> }).keyboard;

export interface Fullscreen {
  /** この環境で画面いっぱいに広げられるか */
  readonly possible: boolean;
  toggle(): Promise<void>;
}

/**
 * 画面いっぱいに広げる。F キーでも切り替わる。
 * Esc を受け取れるブラウザでは、泳いでいる間の Esc は一時停止だけにし、もう一度押すと元の大きさに戻す。
 * 受け取れないブラウザでは、Esc で一時停止と同時に元へ戻る。
 */
export function createFullscreen(changed: (full: boolean) => void): Fullscreen {
  const possible = document.fullscreenEnabled === true;
  const isFull = () => document.fullscreenElement !== null;

  const toggle = async () => {
    if (!possible) return;
    try {
      if (isFull()) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      // ブラウザに断られたら、いまの大きさのまま続ける
    }
  };

  document.addEventListener('fullscreenchange', () => {
    if (isFull()) keyboard?.lock?.(['Escape']).catch(() => {});
    else keyboard?.unlock?.();
    changed(isFull());
  });
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyF') void toggle();
    if (e.code !== 'Escape' || !isFull()) return;
    if (document.pointerLockElement) document.exitPointerLock();
    // 図鑑を開いているときの Esc は、図鑑を閉じるだけにする
    else if (!document.querySelector('dialog[open]')) void toggle();
  });
  return { possible, toggle };
}
