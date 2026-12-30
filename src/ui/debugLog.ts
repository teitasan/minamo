/** F3 の表示と同じ区間の値。描画回数、三角形、資源数は区間末の値。 */
export interface DebugSample {
  session: number;
  elapsed_s: number;
  fps: number;
  mean_ms: number;
  worst_ms: number;
  update_ms: number;
  draw_ms: number;
  gpu_ms: number | null;
  js_heap_MiB: number | null;
  creatures: number;
  geometries: number;
  textures: number;
  calls: number;
  triangles: number;
  width: number;
  height: number;
}

/** 記録自体が際限なくメモリを使わないように、古い順に置き換える。 */
export function createDebugLog(capacity: number) {
  const rows: DebugSample[] = [];
  let cursor = 0;
  let keys: (keyof DebugSample)[] = [];
  return {
    add(row: DebugSample) {
      if (!rows.length) keys = Object.keys(row) as (keyof DebugSample)[];
      rows[cursor] = row;
      cursor = (cursor + 1) % capacity;
    },
    get size() {
      return rows.length;
    },
    csv() {
      if (!rows.length) return '';
      const lines = [keys.join(',')];
      const start = rows.length === capacity ? cursor : 0;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[(start + i) % rows.length]!;
        lines.push(keys.map(key => {
          const value = row[key];
          return value === null ? '' : Math.round(value * 1000) / 1000;
        }).join(','));
      }
      return lines.join('\r\n');
    },
  };
}

export function downloadDebugLog(csv: string) {
  if (!csv) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  link.download = `minamo-${new Date().toISOString().replaceAll(':', '-')}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
