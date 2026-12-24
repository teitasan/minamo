/** ブラウザに保存する。使えない環境では、保存しないまま遊べるようにする */
export function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 容量不足やプライベートブラウズ。記録が残らないだけで、遊びには影響しない
  }
}
