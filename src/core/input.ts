import { CONFIG } from '../config';

export interface Input {
  readonly locked: boolean;
  /** W を2回押して、離しても前進し続けている */
  readonly cruising: boolean;
  stopCruise(): void;
  held(...codes: string[]): boolean;
  /** マウスを固定する。ブラウザに断られたら false */
  lock(): Promise<boolean>;
}

/** ホイールの量を行で知らせるブラウザでの、1行の高さ（px） */
const LINE = 33;

export function createInput(
  element: HTMLElement,
  on: { look(dx: number, dy: number): void; zoom(pixels: number): void; bite(): void; aim(): void; cruise(): void; lockChange(locked: boolean): void },
): Input {
  const keys = new Set<string>();
  const isLocked = () => document.pointerLockElement === element;
  let cruising = false;
  /** 最後に W を押した時刻（ミリ秒） */
  let tapped = -Infinity;
  const stopCruise = () => {
    cruising = false;
    tapped = -Infinity;
  };
  const release = () => {
    keys.clear();
    stopCruise();
  };
  /** W の2回押しで前進し続け、もう一度 W か、S で止める */
  const cruise = ({ code, repeat, timeStamp }: KeyboardEvent) => {
    if (repeat) return;
    if (code === 'KeyS' || (code === 'KeyW' && cruising)) {
      stopCruise();
    } else if (code === 'KeyW') {
      cruising = timeStamp - tapped < CONFIG.swim.doubleTap * 1000;
      tapped = timeStamp;
      if (cruising) on.cruise();
    }
  };

  addEventListener('keydown', (e) => {
    if (!isLocked()) return;
    // ブラウザの操作（Ctrl+S など）は奪わない
    if (!e.ctrlKey && !e.metaKey && !e.altKey) e.preventDefault();
    keys.add(e.code);
    cruise(e);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', release);
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousedown', (e) => {
    // 開始のクリックは固定される前に届くので、噛みつきにはならない
    if (!isLocked()) return;
    if (e.button === 0) on.bite();
    if (e.button === 2) on.aim();
  });
  addEventListener('mousemove', (e) => {
    if (isLocked()) on.look(e.movementX, e.movementY);
  });
  addEventListener(
    'wheel',
    (e) => {
      if (!isLocked()) return;
      // トラックパッドのつまむ操作で、ページごと拡大されないようにする
      e.preventDefault();
      on.zoom(e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE : 1));
    },
    { passive: false },
  );
  document.addEventListener('pointerlockchange', () => {
    release();
    on.lockChange(isLocked());
  });

  return {
    get locked() {
      return isLocked();
    },
    get cruising() {
      return cruising;
    },
    stopCruise,
    held: (...codes) => codes.some((c) => keys.has(c)),
    async lock() {
      try {
        await element.requestPointerLock();
        return true;
      } catch {
        // Esc の直後は、ブラウザがしばらく固定を断る
        return false;
      }
    },
  };
}
