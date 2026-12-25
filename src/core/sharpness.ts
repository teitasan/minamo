/** 速さを見直す間隔（ミリ秒） */
const WINDOW = 800;
/** これより長い間は、裏に回っていたなど、描画の重さとは関係がない */
const BREAK = 250;
/** 細かさを変えた直後は、作り直しで遅れるので、数えないコマの数 */
const SETTLE = 8;
/** 一度に細かくする割合（画素の数）。長さでは 3% ほどで、変わったことが目に見えない */
const RISE = 1.06;
/** 一度に粗くする割合の、最も大きいときと小さいとき */
const [PLUNGE, EASE] = [0.75, 0.94];
/** 目標に届いているかの境目。1コマの長さの、目標に対する割合 */
const [LATE, SPARE] = [1.06, 0.86];
/** 余裕があると分かっているときに、次に細かくするまでの間（ミリ秒） */
const STRIDE = 4000;
/** 目標より速く書き換えられる画面だと分かる、最も短いコマの、目標に対する割合 */
const SWIFT = 0.75;
/** 余裕があるか分からないときに、試しに細かくするまでの間。遅くなるたびに、次に試すまでを倍に延ばす */
const [EAGER, WARY, PATIENT] = [2500, 30_000, 240_000];

interface Settings {
  /** 保ちたい速さ */
  readonly fps: number;
  /** 始めに描く画素の数 */
  readonly start: number;
  /** 端末の細かさに対する、最も粗いときの割合 */
  readonly least: number;
}

/** 描く細かさを、描画の速さに合わせて少しずつ変える。表示する範囲や物の数は変えない */
export interface Sharpness {
  /** 画面の広さ（CSS の画素の数）と端末の細かさから、いまの細かさを決める */
  fit(area: number, most: number): number;
  /** 前のコマからの間（ミリ秒）を渡す。変えるときだけ、新しい細かさを返す */
  frame(gap: number): number | null;
}

export function createSharpness({ fps, start, least }: Settings): Sharpness {
  const goal = 1000 / fps;
  /** 間に合うと見ている画素の数。画面の広さが変わっても、そのまま使う */
  let budget = start;
  let [area, most, ratio] = [1, 1, 1];
  let gaps: number[] = [];
  let spent = 0;
  let skip = 0;
  let calm = 0;
  let wait = EAGER;
  /** 速い画面では、余裕があれば必ず目標より速く回るので、試しに細かくする必要がない */
  let swift = false;

  const apply = () => {
    ratio = Math.min(most, Math.max(most * least, Math.sqrt(budget / area)));
    return ratio;
  };
  const change = (share: number): number | null => {
    const before = ratio;
    budget = ratio * ratio * area * share;
    [skip, calm] = [SETTLE, 0];
    return apply() === before ? null : ratio;
  };
  return {
    fit(nextArea, nextMost) {
      [area, most] = [nextArea, nextMost];
      [gaps, spent, skip] = [[], 0, SETTLE];
      return apply();
    },
    frame(gap) {
      if (gap > BREAK) {
        [gaps, spent] = [[], 0];
        return null;
      }
      if (skip > 0) {
        skip--;
        return null;
      }
      gaps.push(gap);
      spent += gap;
      if (spent < WINDOW) return null;
      // たまに引っかかった一コマに振り回されないよう、長い方の1割は除く
      const usual = gaps.sort((a, b) => a - b).slice(0, Math.ceil(gaps.length * 0.9));
      const pace = usual.reduce((a, b) => a + b, 0) / usual.length / goal;
      swift ||= usual[Math.floor(usual.length * 0.1)]! < goal * SWIFT;
      calm += spent;
      [gaps, spent] = [[], 0];
      if (pace > LATE) {
        wait = Math.min(PATIENT, Math.max(WARY, wait * 2));
        return change(Math.min(EASE, Math.max(PLUNGE, 2 - pace)));
      }
      const spare = pace < SPARE;
      if (ratio >= most || (swift && !spare) || calm < (spare ? STRIDE : wait)) return null;
      return change(RISE);
    },
  };
}
