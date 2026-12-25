/** 影絵の枠。図鑑の絵と同じ縦横比で、体長は枠の幅の約0.74倍 */
export const FRAME = { width: 640, height: 320 } as const;

/** 閉じた線。x, y を交互に並べる */
export type Line = readonly number[];
/** 影絵。外形、明るい所、いちばん明るい所の順に重ねる */
export type Outline = readonly Line[][];

/** ' と \ と ` を除いた、文字列にそのまま書ける文字 */
const LETTERS = Array.from({ length: 92 }, (_, i) => String.fromCharCode(35 + i)).filter((c) => !"'\\`".includes(c)).join('');
const BASE = LETTERS.length;
const HALF = (BASE - 1) / 2;

/** 隣の点との差を1文字ずつで書く。線の区切りは空白、段の区切りは ! */
export const pack = (outline: Outline): string =>
  outline
    .map((lines) =>
      lines
        .map((line) => {
          const at = [Math.round(line[0]!), Math.round(line[1]!)] as [number, number];
          let text = at.map((n) => LETTERS[Math.floor(n / BASE)]! + LETTERS[n % BASE]!).join('');
          for (let i = 2; i < line.length; i += 2) {
            const to = [Math.round(line[i]!), Math.round(line[i + 1]!)] as const;
            // 1文字で書けないほど離れていれば、途中に点を足す
            while (at[0] !== to[0] || at[1] !== to[1]) {
              const reach = Math.min(1, HALF / Math.max(Math.abs(to[0] - at[0]), Math.abs(to[1] - at[1])));
              const step = [Math.trunc((to[0] - at[0]) * reach), Math.trunc((to[1] - at[1]) * reach)] as const;
              text += LETTERS[step[0] + HALF]! + LETTERS[step[1] + HALF]!;
              at[0] += step[0];
              at[1] += step[1];
            }
          }
          return text;
        })
        .join(' '),
    )
    .join('!');

export function unpack(text: string): Outline {
  const value = (c: string | undefined) => LETTERS.indexOf(c ?? '');
  return text.split('!').map((level) =>
    level.split(' ').filter(Boolean).map((line) => {
      let [x, y] = [value(line[0]) * BASE + value(line[1]), value(line[2]) * BASE + value(line[3])];
      const points = [x, y];
      for (let i = 4; i < line.length; i += 2) points.push((x += value(line[i]) - HALF), (y += value(line[i + 1]) - HALF));
      return points;
    }),
  );
}

/** 塗るための形。穴も線で表しているので、evenodd で塗る */
export function pathOf(lines: readonly Line[]): Path2D {
  const path = new Path2D();
  for (const line of lines) {
    path.moveTo(line[0]!, line[1]!);
    for (let i = 2; i < line.length; i += 2) path.lineTo(line[i]!, line[i + 1]!);
    path.closePath();
  }
  return path;
}
