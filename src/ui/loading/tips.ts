import { SPECIES } from '../../creatures/species';
import { parseRecords } from '../../rules/records';

/** 待つ間に見せる言葉 */
export interface Tip {
  readonly title: string;
  readonly text: string;
}

/** 遊び方の知恵。書いてある効き目は、どれもゲームの規則のとおり */
const LORE: readonly Tip[] = [
  { title: '水草', text: '水草の中でじっとしていれば、まず見つからない。息の戻りも速くなる。' },
  { title: '忍び寄る', text: '速く泳ぐほど、遠くから気づかれる。獲物には、ゆっくり近づこう。' },
  { title: '朝と夕', text: '大きな魚がよく狩りをする時間。右下の地図を囲む輪で、時刻がわかる。' },
  { title: '追われたら', text: '水草に飛び込むか、岩の陰で視線を切れば、振り切れる。' },
  { title: '枠の色', text: '緑なら食べられる。橙に近いほど逃げられやすい。赤い相手も、噛んで弱らせれば食べられる。' },
  { title: '群れ', text: '一度噛みつくと、群れは散る。1匹に絞って追おう。' },
  { title: 'ルアー', text: '釣り人の仕掛けは、本物と同じ姿をしている。近づいても逃げない生き物は、疑ってみよう。' },
  { title: '腹具合', text: '満腹に近いほど、早く育つ。食べる物の大きさが、自分に近いほど腹が膨れる。' },
  { title: '食べたもの', text: '狩る魚を食べれば噛む力が、殻のあるものを食べれば丈夫さがつく。どの力がつくかは、図鑑で分かる。' },
  { title: '大滝', text: '川の果ての大滝は、大きく育っただけでは越えられない。水面の虫やカエルを食べ、何代もかけて跳ぶ力を鍛えよう。' },
  { title: '一族', text: '食べて身についた力は、半分が子に伝わる。同じものを食べ続ければ、代を重ねるごとに強くなる。' },
  { title: '跳ぶ', text: '勢いをつけて水面へ向かうと、高く跳べる。' },
  { title: '砂の中', text: 'エビは驚くと砂に潜る。離れて待てば、また出てくる。' },
  { title: '針に掛かったら', text: 'まだ終わりではない。引かれる向きの逆へダッシュ。岩や流木にこすりつけても切れる。' },
];

/** 遊び方の知恵に、もう図鑑に載せた生き物の話を混ぜて、混ぜた順に返す。まだの種は、名前を明かさない */
export function gatherTips(saved: string | null, random: () => number = Math.random): readonly Tip[] {
  const { eaten } = parseRecords(saved, SPECIES.map((s) => s.id));
  const met = SPECIES.filter(({ id }) => eaten[id]).map(({ name, note }) => ({ title: name, text: note }));
  const shuffle = (tips: readonly Tip[]) => tips.map((tip) => [random(), tip] as const).sort(([a], [b]) => a - b).map(([, tip]) => tip);
  const [lore, tales] = [shuffle(LORE), shuffle(met)];
  // 知恵を2つ見せるごとに、生き物の話を1つ挟む
  return lore.flatMap((tip, i) => (i % 2 && tales[(i - 1) / 2] ? [tip, tales[(i - 1) / 2]!] : [tip]));
}
