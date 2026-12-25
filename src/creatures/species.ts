import type { Hunt } from '../rules/appetite';
import type { Hours } from '../rules/day';

export type SpeciesId =
  | 'insect' | 'cicada' | 'eveningcicada' | 'acrida' | 'darter' | 'goldenring' | 'mayfly' | 'firefly' | 'strider' | 'earthworm' | 'divingbeetle' | 'waterbug'
  | 'shrimp' | 'marshshrimp' | 'prawn' | 'crayfish' | 'nativecrayfish' | 'streamcrab' | 'mittencrab' | 'redclawcrab'
  | 'treefrog' | 'pondfrog' | 'bullfrog' | 'tadpole' | 'pondturtle' | 'slider' | 'softshell' | 'newt' | 'salamander' | 'giantsalamander'
  | 'minnow' | 'dace' | 'sweetfish' | 'hunter' | 'bass' | 'apex';

/** 図鑑での仲間分け。並びも、この順 */
export const KINDS = { fish: '魚', bug: '虫・ミミズ', crustacean: '甲殻類', herp: '両生類・爬虫類' } as const;
export type Kind = keyof typeof KINDS;

/** 生まれてから死ぬまで。時間は秒、体長は cm */
export interface Life {
  /** 生まれたときと、産めるようになる体長 */
  readonly birth: number;
  readonly mature: number;
  /** 満腹のまま成熟するまでの秒数 */
  readonly matureTime: number;
  /** 空腹で活力の最大値が減る速さ（毎秒） */
  readonly hunger: number;
  /** 一度に産む数と、両親がそれぞれ失う活力の最大値、次に産めるまでの秒数 */
  readonly brood: number;
  readonly cost: number;
  readonly rest: number;
  /** 土台の餌（水底では藻、水中ではプランクトン）を食べる速さ（毎秒）。体長が until を超えると食べない */
  readonly graze: { readonly rate: number; readonly until: number };
  /** 混み合うと産まない。池にこの数がいれば増えない */
  readonly crowd: number;
  /** 相手を見つける距離。鳴き声やにおいで呼び合う、数の少ない種だけ。省けば CONFIG.life.breedRange */
  readonly call?: number;
  /** 子が違う姿で生まれる種の、子の種。子は mature まで育つと、親の種に変わる */
  readonly larva?: SpeciesId;
}

/** 着くたびに share の割合で足を止める。水面で休む種は、頭を tilt だけ上げて浮く */
export interface Rest {
  readonly at: 'bed' | 'surface';
  readonly share: number;
  readonly tilt?: number;
  /** 水面で休むときの、水面から体の真ん中までの深さ。体長に対する割合。省けば、背が出るほど浅い 0.05 */
  readonly depth?: number;
}

export interface Species {
  readonly id: SpeciesId;
  readonly kind: Kind;
  readonly name: string;
  /** 図鑑に載せる説明 */
  readonly note: string;
  /** 動き方。surface は空から落ちて水面を滑り、sink は落ちて水底まで沈み、bottom は水底を這い、swim は泳ぐ */
  readonly motion: 'surface' | 'sink' | 'bottom' | 'swim';
  /** 大人の体長の範囲（cm） */
  readonly size: readonly [min: number, max: number];
  /** 池での、始めたときの数。虫は、減ると空から落ちてきてこの数に戻る。ほかの水域の数は world/areas.ts にある */
  readonly population: number;
  /** ふだんいる高さの範囲（水底が 2 前後、水面が 30） */
  readonly height: readonly [min: number, max: number];
  /** 水底がこれより高い、浅い所だけを行き先に選ぶ */
  readonly shallows?: number;
  /** 空から落ちてくる時間帯。過ぎると飛び去る。省けば一日中 */
  readonly hours?: Hours;
  /** 水底に着いたときの、体の真ん中の高さ（体長に対する割合） */
  readonly stance?: number;
  /** 横に歩くか。跳ねずに、走って逃げる */
  readonly sideways?: boolean;
  /** 泳ぐ種のうち、水底に沿って動くか */
  readonly hugs?: boolean;
  /** 水面へ息をしに上がる間隔（秒） */
  readonly breath?: number;
  readonly rests?: Rest;
  readonly cruise: number;
  /** 追うとき、逃げるときの速さ */
  readonly burst: number;
  /** 獲物が見える距離 */
  readonly sight: number;
  /** 天敵に気づいて逃げ始める距離 */
  readonly alarm: number;
  readonly diet: readonly SpeciesId[];
  /** どれだけ腹が減ると狩りをするか。獲物を食べない種は null。小さな種はまめに食べ、大きな種ほど待つ。産める値（CONFIG.life.breedAt）を大きく下回るまで待たせると、子が産まれず絶えやすい */
  readonly hunt: Hunt | null;
  /** 大人がプレイヤーに噛みついたときに、活力の最大値を削る量 */
  readonly damage: number;
  /** 群れの数。0 なら単独 */
  readonly schools: number;
  /** 石や水底に生えた藻を、口で削り取って食べるか */
  readonly scrapes?: boolean;
  /** なければ、育ちも産みもせず、腹も減らない */
  readonly life: Life | null;
}

const ALWAYS = Infinity;

/** 食べるものをまとめて書くための組 */
const FALLEN: readonly SpeciesId[] = ['insect', 'cicada', 'eveningcicada', 'acrida', 'darter', 'goldenring', 'mayfly', 'firefly', 'strider'];
const PONDBUGS: readonly SpeciesId[] = ['earthworm', 'divingbeetle', 'waterbug'];
const SHRIMPS: readonly SpeciesId[] = ['shrimp', 'marshshrimp', 'prawn'];
const CRAYFISHES: readonly SpeciesId[] = ['crayfish', 'nativecrayfish'];
const FROGS: readonly SpeciesId[] = ['tadpole', 'treefrog', 'pondfrog'];

export const SPECIES: readonly Species[] = [
  {
    id: 'insect', kind: 'bug', name: 'トノサマバッタ',
    note: '岸から水に落ちて、もがいている。緑のものと、褐色のものがいる。水面の波紋が目印。',
    motion: 'surface', size: [3, 5], population: 19, height: [30, 30],
    cruise: 0.5, burst: 1.6, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'cicada', kind: 'bug', name: 'アブラゼミ',
    note: '茶色い翅のセミ。昼に落ちてきて、翅をばたつかせて水面でもがく。大きくて食べごたえがある。',
    motion: 'surface', size: [5, 6], population: 3, height: [30, 30], hours: 'day',
    cruise: 0.4, burst: 1.4, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'eveningcicada', kind: 'bug', name: 'ヒグラシ',
    note: '透きとおった翅に、緑の混じった細い体。朝夕の薄暗い時間にだけ落ちてくる。',
    motion: 'surface', size: [4, 5], population: 3, height: [30, 30], hours: 'twilight',
    cruise: 0.4, burst: 1.4, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'acrida', kind: 'bug', name: 'ショウリョウバッタ',
    note: 'とがった頭と、細長い体のバッタ。脚を伸ばして水面を漂う。',
    motion: 'surface', size: [5, 8], population: 3, height: [30, 30], hours: 'day',
    cruise: 0.5, burst: 1.6, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'darter', kind: 'bug', name: 'アキアカネ',
    note: '赤とんぼ。昼、卵を産みに来て水に落ちる。小さな体でも一口になる。',
    motion: 'surface', size: [3.5, 4.5], population: 3, height: [30, 30], hours: 'day',
    cruise: 0.4, burst: 1.4, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'goldenring', kind: 'bug', name: 'オニヤンマ',
    note: '黒に黄色の輪、緑の目をもつ日本でいちばん大きなトンボ。めったに落ちてこない。',
    motion: 'surface', size: [9, 11], population: 1, height: [30, 30], hours: 'day',
    cruise: 0.4, burst: 1.4, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'mayfly', kind: 'bug', name: 'カゲロウ',
    note: '朝夕、流れの上でいっせいに羽化する。立てた翅と、長い尾が目印。',
    motion: 'surface', size: [1.5, 2.5], population: 8, height: [30, 30], hours: 'twilight',
    cruise: 0.2, burst: 0.8, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'firefly', kind: 'bug', name: 'ホタル',
    note: '夜、腹の先を光らせて落ちてくる。暗い水面にともる、小さな明かりを探そう。',
    motion: 'surface', size: [1.5, 2], population: 4, height: [30, 30], hours: 'night',
    cruise: 0.2, burst: 0.8, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'strider', kind: 'bug', name: 'アメンボ',
    note: '長い脚で水面をすいすい滑る。空から見えなくても、小さな波紋でわかる。近づくと素早く逃げる。',
    motion: 'surface', size: [1.5, 2.7], population: 8, height: [30, 30],
    cruise: 1.4, burst: 4.5, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'earthworm', kind: 'bug', name: 'ミミズ',
    note: '岸から落ち、身をくねらせて沈んでいく。水底に着いてからも、逃げられない。',
    motion: 'sink', size: [5, 9], population: 4, height: [30, 30], shallows: 10, stance: 0.03,
    cruise: 0.3, burst: 1.2, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'divingbeetle', kind: 'bug', name: 'ゲンゴロウ',
    note: '黄色く縁どられた緑の背中。後ろ脚を櫂のようにそろえて泳ぎ、時々、尻から息を吸いに上がる。',
    motion: 'swim', size: [3.5, 4.5], population: 5, height: [4, 26], breath: 28, rests: { at: 'bed', share: 0.5 },
    cruise: 1.8, burst: 6, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.5, mature: 3.5, matureTime: 80, hunger: 0.08, brood: 2, cost: 35, rest: 90, graze: { rate: 1.5, until: ALWAYS }, crowd: 8, call: 60 },
  },
  {
    id: 'waterbug', kind: 'bug', name: 'タガメ',
    note: '鎌のような前脚で、小魚やオタマジャクシを抱え込む。枯れ葉そっくりの姿で、水面の下にじっと構える。',
    motion: 'swim', size: [5, 7], population: 3, height: [4, 29], shallows: 12, rests: { at: 'surface', share: 0.9, tilt: -0.7, depth: 0.36 },
    cruise: 1.2, burst: 7, sight: 6, alarm: 5, diet: ['tadpole', 'treefrog', 'marshshrimp', 'minnow'], hunt: { from: 95, full: 70 }, damage: 10, schools: 0,
    life: { birth: 2, mature: 5, matureTime: 100, hunger: 0.12, brood: 2, cost: 35, rest: 120, graze: { rate: 0.08, until: ALWAYS }, crowd: 5, call: 60 },
  },
  {
    id: 'shrimp', kind: 'crustacean', name: 'テナガエビ',
    note: '体ほどもある長いはさみ脚で、水底の藻や死骸を食べる。驚くと後ろへ跳ねて砂に潜る。そっと近づくこと。',
    motion: 'bottom', size: [5, 8], population: 26, height: [0, 8],
    cruise: 0.5, burst: 9, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2, mature: 5, matureTime: 60, hunger: 0.29, brood: 2, cost: 46, rest: 30, graze: { rate: 2.5, until: ALWAYS }, crowd: 40 },
  },
  {
    id: 'marshshrimp', kind: 'crustacean', name: 'ヌマエビ',
    note: '透きとおった小さなエビ。水草や石をつまんで、藻を食べ続ける。はさみは目立たない。',
    motion: 'bottom', size: [1.5, 3], population: 14, height: [0, 14],
    cruise: 0.4, burst: 7, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 0.7, mature: 1.5, matureTime: 45, hunger: 0.08, brood: 3, cost: 30, rest: 30, graze: { rate: 2, until: ALWAYS }, crowd: 22, call: 60 },
  },
  {
    id: 'prawn', kind: 'crustacean', name: 'スジエビ',
    note: '透けた体に、黒い筋が走る。夜に活発に歩き回り、死骸にも集まる。',
    motion: 'bottom', size: [3, 5], population: 10, height: [0, 12],
    cruise: 0.5, burst: 8, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.2, mature: 3, matureTime: 55, hunger: 0.08, brood: 3, cost: 32, rest: 45, graze: { rate: 2, until: ALWAYS }, crowd: 16, call: 60 },
  },
  {
    id: 'crayfish', kind: 'crustacean', name: 'アメリカザリガニ',
    note: '真っ赤な体と、大きなはさみ。驚くと尾をたたいて後ろへ飛ぶ。育つまでは、一口では食べられない。',
    motion: 'bottom', size: [7, 12], population: 6, height: [0, 16],
    cruise: 0.5, burst: 8, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2.5, mature: 7, matureTime: 95, hunger: 0.07, brood: 2, cost: 38, rest: 90, graze: { rate: 1.8, until: ALWAYS }, crowd: 9, call: 60 },
  },
  {
    id: 'nativecrayfish', kind: 'crustacean', name: 'ニホンザリガニ',
    note: '茶色くずんぐりした、小さなザリガニ。冷たく澄んだ流れの石の下にいる。もともと日本にいたのはこの種だけ。',
    motion: 'bottom', size: [4, 6.5], population: 0, height: [0, 20],
    cruise: 0.4, burst: 6.5, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.5, mature: 4, matureTime: 90, hunger: 0.07, brood: 2, cost: 36, rest: 90, graze: { rate: 1.8, until: ALWAYS }, crowd: 1, call: 60 },
  },
  {
    id: 'streamcrab', kind: 'crustacean', name: 'サワガニ',
    note: 'きれいな流れの石のあいだを、横向きに走る。赤いもの、褐色のもの、青いものがいる。',
    motion: 'bottom', size: [4, 7], population: 0, height: [0, 24], shallows: 13, sideways: true,
    cruise: 0.7, burst: 4.5, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.5, mature: 4, matureTime: 90, hunger: 0.07, brood: 2, cost: 36, rest: 90, graze: { rate: 1.8, until: ALWAYS }, crowd: 1, call: 60 },
  },
  {
    id: 'mittencrab', kind: 'crustacean', name: 'モクズガニ',
    note: 'はさみに、藻のような毛が生えている。川でいちばん大きなカニ。甲羅が硬く、大きく育たないと歯が立たない。',
    motion: 'bottom', size: [12, 19], population: 0, height: [0, 18], sideways: true,
    cruise: 0.8, burst: 5.5, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 4, mature: 12, matureTime: 130, hunger: 0.07, brood: 2, cost: 38, rest: 150, graze: { rate: 1.8, until: ALWAYS }, crowd: 1, call: 60 },
  },
  {
    id: 'redclawcrab', kind: 'crustacean', name: 'アカテガニ',
    note: '赤いはさみと、笑ったような顔の甲羅。水ぎわの浅い所を歩き、危なくなると石の陰へ走る。',
    motion: 'bottom', size: [6, 10], population: 4, height: [0, 25], shallows: 15, sideways: true,
    cruise: 0.8, burst: 5, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2, mature: 6, matureTime: 100, hunger: 0.07, brood: 2, cost: 36, rest: 100, graze: { rate: 1.8, until: ALWAYS }, crowd: 6, call: 60 },
  },
  {
    id: 'treefrog', kind: 'herp', name: 'アマガエル',
    note: '目を通る黒い筋が目印の、小さなカエル。岸ぎわの水面に浮いて、虫を待つ。',
    motion: 'swim', size: [2.5, 4], population: 5, height: [20, 30], shallows: 14, rests: { at: 'surface', share: 0.85, tilt: 0.45 },
    cruise: 1.2, burst: 6, sight: 7, alarm: 5, diet: [...FALLEN], hunt: { from: 97, full: 75 }, damage: 0, schools: 0,
    life: { birth: 1.5, mature: 2.6, matureTime: 60, hunger: 0.12, brood: 6, cost: 35, rest: 60, graze: { rate: 0.08, until: ALWAYS }, crowd: 8, call: 60, larva: 'tadpole' },
  },
  {
    id: 'pondfrog', kind: 'herp', name: 'トノサマガエル',
    note: '背中のまん中を通る明るい線と、黒い斑。後ろ脚をそろえて強く蹴り、一気に逃げる。',
    motion: 'swim', size: [5, 9], population: 4, height: [18, 30], shallows: 13, rests: { at: 'surface', share: 0.8, tilt: 0.45 },
    cruise: 1.5, burst: 8, sight: 8, alarm: 6, diet: [...FALLEN, 'earthworm'], hunt: { from: 97, full: 75 }, damage: 0, schools: 0,
    life: { birth: 2.5, mature: 5, matureTime: 80, hunger: 0.12, brood: 6, cost: 36, rest: 80, graze: { rate: 0.08, until: ALWAYS }, crowd: 6, call: 60, larva: 'tadpole' },
  },
  {
    id: 'bullfrog', kind: 'herp', name: 'ウシガエル',
    note: '目より大きな鼓膜をもつ、いちばん大きなカエル。ほかのカエルやザリガニまで飲み込む。',
    motion: 'swim', size: [11, 17], population: 2, height: [16, 30], shallows: 12, rests: { at: 'surface', share: 0.85, tilt: 0.4 },
    cruise: 1.6, burst: 9, sight: 9, alarm: 7, diet: [...FALLEN, 'earthworm', 'tadpole', 'treefrog', 'pondfrog', ...CRAYFISHES], hunt: { from: 95, full: 70 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 11, matureTime: 130, hunger: 0.12, brood: 6, cost: 38, rest: 120, graze: { rate: 0.08, until: ALWAYS }, crowd: 4, call: 60, larva: 'tadpole' },
  },
  {
    id: 'tadpole', kind: 'herp', name: 'オタマジャクシ',
    note: 'カエルの子。浅い水底で、群れて藻を食べる。育つと脚が生え、カエルになって離れていく。',
    motion: 'swim', size: [2, 4.5], population: 16, height: [4, 24], shallows: 9,
    cruise: 1.3, burst: 5, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 2,
    life: { birth: 1, mature: 3.6, matureTime: 110, hunger: 0.08, brood: 0, cost: 0, rest: 0, graze: { rate: 2, until: ALWAYS }, crowd: 24 },
  },
  {
    id: 'pondturtle', kind: 'herp', name: 'クサガメ',
    note: '背中に三本の筋が通る、黒っぽいカメ。時々、水面へ首を伸ばして息をする。甲羅が硬い。',
    motion: 'swim', size: [15, 24], population: 2, height: [4, 24], breath: 45, stance: 0.13, rests: { at: 'bed', share: 0.6 },
    cruise: 1.3, burst: 6.5, sight: 8, alarm: 6, diet: [...SHRIMPS, 'earthworm', 'tadpole', ...CRAYFISHES, 'streamcrab'], hunt: { from: 92, full: 60 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 15, matureTime: 170, hunger: 0.12, brood: 2, cost: 38, rest: 200, graze: { rate: 0.08, until: ALWAYS }, crowd: 3, call: 60 },
  },
  {
    id: 'slider', kind: 'herp', name: 'ミドリガメ',
    note: 'ミシシッピアカミミガメ。目の後ろの赤い模様が目印。池でいちばんよく見かけるカメになってしまった。',
    motion: 'swim', size: [14, 26], population: 3, height: [4, 26], breath: 40, stance: 0.13, rests: { at: 'bed', share: 0.45 },
    cruise: 1.5, burst: 7, sight: 8, alarm: 6, diet: [...SHRIMPS, 'earthworm', 'tadpole', ...CRAYFISHES], hunt: { from: 92, full: 60 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 14, matureTime: 170, hunger: 0.12, brood: 2, cost: 38, rest: 200, graze: { rate: 0.08, until: ALWAYS }, crowd: 4, call: 60 },
  },
  {
    id: 'softshell', kind: 'herp', name: 'スッポン',
    note: '平たく柔らかい甲羅と、管のような鼻。ふだんはおとなしいが、噛みつくと離さない。手を出すなら覚悟して。',
    motion: 'swim', size: [22, 34], population: 2, height: [2, 16], breath: 70, stance: 0.07, hugs: true, rests: { at: 'bed', share: 0.75 },
    cruise: 1.5, burst: 9.5, sight: 9, alarm: 6, diet: [...SHRIMPS, 'earthworm', 'tadpole', ...CRAYFISHES, 'mittencrab', 'pondfrog'], hunt: { from: 88, full: 58 }, damage: 32, schools: 0,
    life: { birth: 5, mature: 22, matureTime: 200, hunger: 0.12, brood: 2, cost: 38, rest: 220, graze: { rate: 0.08, until: ALWAYS }, crowd: 3, call: 60 },
  },
  {
    id: 'newt', kind: 'herp', name: 'イモリ',
    note: '黒い背中に、真っ赤な腹。水草の間を、尾をくねらせてゆっくり泳ぐ。赤い腹は、毒があるしるし。',
    motion: 'swim', size: [8, 12], population: 4, height: [2, 22], shallows: 12, breath: 60, stance: 0.06, hugs: true, rests: { at: 'bed', share: 0.7 },
    cruise: 0.9, burst: 5, sight: 6, alarm: 5, diet: ['earthworm', 'tadpole', 'marshshrimp'], hunt: { from: 95, full: 70 }, damage: 0, schools: 0,
    life: { birth: 3, mature: 8, matureTime: 110, hunger: 0.12, brood: 2, cost: 36, rest: 120, graze: { rate: 0.1, until: ALWAYS }, crowd: 6, call: 60 },
  },
  {
    id: 'salamander', kind: 'herp', name: 'カスミサンショウウオ',
    note: '小さな褐色のサンショウウオ。浅い水底で落ち葉にまぎれ、ほとんど動かない。尾の黄色い縁が目印。',
    motion: 'swim', size: [7, 11], population: 3, height: [2, 25], shallows: 13, breath: 60, stance: 0.06, hugs: true, rests: { at: 'bed', share: 0.85 },
    cruise: 0.7, burst: 4.5, sight: 6, alarm: 5, diet: ['earthworm', 'tadpole', 'marshshrimp'], hunt: { from: 95, full: 70 }, damage: 0, schools: 0,
    life: { birth: 3, mature: 7, matureTime: 110, hunger: 0.12, brood: 2, cost: 36, rest: 120, graze: { rate: 0.1, until: ALWAYS }, crowd: 5, call: 60 },
  },
  {
    id: 'giantsalamander', kind: 'herp', name: 'オオサンショウウオ',
    note: '世界最大級の両生類。川底の石になりきり、近づいた魚を一瞬で吸い込む。この川の主。',
    motion: 'swim', size: [50, 70], population: 0, height: [2, 16], breath: 110, stance: 0.07, hugs: true, rests: { at: 'bed', share: 0.9 },
    cruise: 0.9, burst: 12, sight: 10, alarm: 0, diet: [...SHRIMPS, 'nativecrayfish', 'streamcrab', 'mittencrab', 'pondfrog', 'minnow', 'dace', 'sweetfish', 'hunter', 'bass'], hunt: { from: 72, full: 45 }, damage: 48, schools: 0,
    life: { birth: 9, mature: 50, matureTime: 300, hunger: 0.09, brood: 2, cost: 37, rest: 260, graze: { rate: 1.6, until: 16 }, crowd: 1, call: 60 },
  },
  {
    id: 'minnow', kind: 'fish', name: 'オイカワ',
    note: '銀色の群れで泳ぎ回る。育った雄は青緑と朱に色づく。散ったところを1匹に絞って追う。',
    motion: 'swim', size: [6, 10], population: 96, height: [9, 27],
    cruise: 3, burst: 8.5, sight: 9, alarm: 8, diet: FALLEN, hunt: { from: 95, full: 80 }, damage: 0, schools: 6,
    life: { birth: 2.5, mature: 6, matureTime: 58, hunger: 0.2, brood: 3, cost: 43, rest: 106, graze: { rate: 2.3, until: ALWAYS }, crowd: 150 },
  },
  {
    id: 'dace', kind: 'fish', name: 'カワムツ',
    note: 'えらから尾まで続く、太い紺の帯が目印。オイカワの群れを追う。小さいうちは、こちらが追われる側になる。',
    motion: 'swim', size: [10, 14], population: 22, height: [8, 26],
    cruise: 3.1, burst: 9.6, sight: 12, alarm: 11, diet: [...FALLEN, 'earthworm', ...SHRIMPS, 'tadpole', 'treefrog', 'minnow'], hunt: { from: 85, full: 60 }, damage: 25, schools: 0,
    life: { birth: 3.5, mature: 10, matureTime: 100, hunger: 0.25, brood: 3, cost: 45, rest: 130, graze: { rate: 1.6, until: 7 }, crowd: 32 },
  },
  {
    id: 'sweetfish', kind: 'fish', name: 'アユ',
    note: '胸の後ろの黄色い斑と、大きな背びれが目印。川の浅瀬で流れに頭を向け、石の藻をはむ。池にはいない。',
    motion: 'swim', size: [13, 19], population: 0, height: [0, 27], shallows: 13,
    cruise: 3.4, burst: 10.4, sight: 0, alarm: 11, diet: [], hunt: null, damage: 0, schools: 0, scrapes: true,
    life: { birth: 4, mature: 12, matureTime: 110, hunger: 0.22, brood: 3, cost: 44, rest: 150, graze: { rate: 2, until: ALWAYS }, crowd: 1 },
  },
  {
    id: 'hunter', kind: 'fish', name: 'ブルーギル',
    note: 'えらの後ろの黒い耳と、暗い横帯が目印。虫も小魚も食べる働き者。体が近い大きさなら無視される。',
    motion: 'swim', size: [15, 22], population: 11, height: [6, 25],
    cruise: 3.2, burst: 10.5, sight: 15, alarm: 13, diet: [...FALLEN, ...PONDBUGS, ...SHRIMPS, 'streamcrab', ...FROGS, 'minnow', 'dace', 'sweetfish'], hunt: { from: 75, full: 50 }, damage: 35, schools: 0,
    life: { birth: 5, mature: 15, matureTime: 143, hunger: 0.23, brood: 3, cost: 46, rest: 240, graze: { rate: 1.6, until: 8 }, crowd: 15 },
  },
  {
    id: 'bass', kind: 'fish', name: 'ハス',
    note: '「へ」の字に裂けた大きな口で、ブルーギルまで丸呑みにする。腹が減ると、しつこく獲物を探し回る。',
    motion: 'swim', size: [24, 34], population: 5, height: [6, 22],
    cruise: 3.1, burst: 11.8, sight: 18, alarm: 14, diet: ['earthworm', ...SHRIMPS, ...FROGS, 'minnow', 'dace', 'sweetfish', 'hunter'], hunt: { from: 65, full: 42 }, damage: 42, schools: 0,
    life: { birth: 6.5, mature: 24, matureTime: 195, hunger: 0.2, brood: 2, cost: 45, rest: 240, graze: { rate: 1.6, until: 11 }, crowd: 7 },
  },
  {
    id: 'apex', kind: 'fish', name: 'カムルチー',
    note: 'ライギョとも呼ばれる、池でいちばん大きな魚。体に並ぶ黒い斑紋が見えたら、水草か岩陰へ。',
    motion: 'swim', size: [35, 50], population: 2, height: [6, 18],
    cruise: 3, burst: 13, sight: 22, alarm: 14, diet: [...FROGS, 'bullfrog', ...CRAYFISHES, 'minnow', 'dace', 'sweetfish', 'hunter', 'bass'], hunt: { from: 64, full: 40 }, damage: 50, schools: 0,
    life: { birth: 8, mature: 35, matureTime: 245, hunger: 0.18, brood: 2, cost: 37, rest: 228, graze: { rate: 1.6, until: 13 }, crowd: 3 },
  },
];

export function speciesOf(id: SpeciesId): Species {
  return SPECIES.find((s) => s.id === id)!;
}
