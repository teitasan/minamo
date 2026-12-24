export interface Input {
  readonly locked: boolean;
  held(...codes: string[]): boolean;
  /** マウスを固定する。ブラウザに断られたら false */
  lock(): Promise<boolean>;
}

export function createInput(
  element: HTMLElement,
  on: { look(dx: number, dy: number): void; bite(): void; aim(): void; lockChange(locked: boolean): void },
): Input {
  const keys = new Set<string>();
  const isLocked = () => document.pointerLockElement === element;
  const release = () => keys.clear();

  addEventListener('keydown', (e) => {
    if (!isLocked()) return;
    // ブラウザの操作（Ctrl+S など）は奪わない
    if (!e.ctrlKey && !e.metaKey && !e.altKey) e.preventDefault();
    keys.add(e.code);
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
  document.addEventListener('pointerlockchange', () => {
    release();
    on.lockChange(isLocked());
  });

  return {
    get locked() {
      return isLocked();
    },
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
