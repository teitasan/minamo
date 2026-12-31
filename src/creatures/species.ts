import type { CONFIG } from '../config';
import type { Hunt } from '../rules/appetite';
import type { Hours } from '../rules/day';
import type { Graze } from '../rules/diet';
import type { Trait } from '../rules/lineage';

export type SpeciesId =
  | 'mayflynymph' | 'stoneflynymph'
  | 'insect' | 'cicada' | 'eveningcicada' | 'acrida' | 'darter' | 'goldenring' | 'mayfly' | 'firefly' | 'strider' | 'earthworm' | 'divingbeetle' | 'waterbug'
  | 'shrimp' | 'marshshrimp' | 'prawn' | 'crayfish' | 'nativecrayfish' | 'streamcrab' | 'mittencrab' | 'redclawcrab'
  | 'treefrog' | 'pondfrog' | 'bullfrog' | 'tadpole' | 'pondturtle' | 'slider' | 'softshell' | 'alligatorsnapper' | 'newt' | 'salamander' | 'giantsalamander'
  | 'ricefish' | 'smelt' | 'minnow' | 'moroko' | 'bitterling' | 'dace' | 'fatminnow' | 'goby' | 'loach' | 'sweetfish' | 'hunter' | 'crucian' | 'whitecrucian' | 'redfin'
  | 'cherrysalmon' | 'amago' | 'char' | 'rainbowtrout' | 'barbel' | 'bass' | 'carp' | 'eel' | 'catfish' | 'apex' | 'taimen'
  | 'mahaze' | 'halfbeak' | 'puffer' | 'gizzardshad' | 'maruta' | 'blackbream' | 'mullet' | 'seabass' | 'akame'
  | 'mosquitofish' | 'goldenmoroko' | 'stickleback' | 'rosybitterling' | 'oilybitterling' | 'fieldgudgeon' | 'willowgudgeon' | 'higai' | 'ponyfish' | 'biringo' | 'cobaltgoby' | 'sculpin'
  | 'torrentcatfish' | 'hotokeloach' | 'mudgudgeon' | 'pikegudgeon' | 'eyespotperch' | 'sleeper' | 'gigi' | 'wataka' | 'dollyvarden' | 'kokanee' | 'swampeel' | 'lakecatfish';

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
  /** 満腹度が減る速さ（毎秒） */
  readonly hunger: number;
  /** 一度に産む数と、両親がそれぞれ失う満腹度、次に産めるまでの秒数 */
  readonly brood: number;
  readonly cost: number;
  readonly rest: number;
  /** 見えない餌の食べ方。割合の根拠は docs/feeding-ecology.md */
  readonly graze: Graze;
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

export type SwimStyle = keyof typeof CONFIG.ecosystem.styles;

export interface Species {
  readonly id: SpeciesId;
  readonly kind: Kind;
  readonly name: string;
  /** 図鑑に載せる説明 */
  readonly note: string;
  /** 食べると身につく力。狩る側の生き物は噛む力、殻のあるものは丈夫さ、群れる小魚と渓流の魚は泳ぎ、食べごたえのあるものは蓄え、水面のものは跳ぶ力。poison は、力がつかず体が痺れる */
  readonly gives: Trait | 'poison';
  /** 動き方。surface は空から落ちて水面を滑り、sink は落ちて水底まで沈み、bottom は水底を這い、swim は泳ぐ */
  readonly motion: 'surface' | 'sink' | 'bottom' | 'swim';
  /** ふつうの大人の体長の範囲（cm）。速さと腹の膨れ方は、これを基準にする */
  readonly size: readonly [min: number, max: number];
  /** 泳ぐ魚の胴の、一番太い所の幅の半分と高さの半分（体長に対する割合）。魚どうしがめり込まないよう押し合うのに使う。省けば押し合わない */
  readonly girth?: readonly [wide: number, tall: number];
  /** まれに育つ、いちばんの大物の体長（cm）。省けば size の最大まで */
  readonly giant?: number;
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
  /** 水底の種のうち、跳ねず、頭を先にして走って逃げるか */
  readonly runs?: boolean;
  /** 泳ぐ種のうち、水底に沿って動くか */
  readonly hugs?: boolean;
  /** 夜に狩る種。暗いほど、腹が減っていなくても狩り、明るいと控える */
  readonly nocturnal?: boolean;
  /** 水面へ息をしに上がる間隔（秒） */
  readonly breath?: number;
  readonly rests?: Rest;
  readonly cruise: number;
  /** 追うとき、逃げるときの速さ */
  readonly burst: number;
  /** 魚の泳ぎの型。出だしの鋭さ、全力の続く時間、狩りの仕方が変わる（CONFIG.ecosystem.styles） */
  readonly style?: SwimStyle;
  /** 獲物が見える距離 */
  readonly sight: number;
  /** 天敵に気づいて逃げ始める距離 */
  readonly alarm: number;
  readonly diet: readonly SpeciesId[];
  /** どれだけ腹が減ると狩りをするか。獲物を食べない種は null。小さな種はまめに食べ、大きな種ほど待つ。産める値（CONFIG.life.breedAt）を大きく下回るまで待たせると、子が産まれず絶えやすい */
  readonly hunt: Hunt | null;
  /** 大人がプレイヤーに噛みついたときに、HPを削る量 */
  readonly damage: number;
  /** 群れの数。0 なら単独 */
  readonly schools: number;
  /** 石や水底に生えた藻を、口で削り取って食べるか */
  readonly scrapes?: boolean;
  /** 育った個体が、水面から跳び上がる間隔（秒）。省けば跳ばない */
  readonly leaps?: number;
  /** なければ、育ちも産みもせず、腹も減らない */
  readonly life: Life | null;
}

const ALWAYS = Infinity;

/** 食べるものをまとめて書くための組 */
const FALLEN: readonly SpeciesId[] = ['insect', 'cicada', 'eveningcicada', 'acrida', 'darter', 'goldenring', 'mayfly', 'firefly', 'strider'];
const PONDBUGS: readonly SpeciesId[] = ['earthworm', 'divingbeetle', 'waterbug'];
const SHRIMPS: readonly SpeciesId[] = ['shrimp', 'marshshrimp', 'prawn'];
/** 川の石に付く、カゲロウとカワゲラの幼虫 */
const NYMPHS: readonly SpeciesId[] = ['mayflynymph', 'stoneflynymph'];
const CRAYFISHES: readonly SpeciesId[] = ['crayfish', 'nativecrayfish'];
const FROGS: readonly SpeciesId[] = ['tadpole', 'treefrog', 'pondfrog'];

export const SPECIES: readonly Species[] = [
  {
    id: 'insect', kind: 'bug', name: 'トノサマバッタ', gives: 'leap',
    note: '岸から水に落ちて、もがいている。緑のものと、褐色のものがいる。水面の波紋が目印。',
    motion: 'surface', size: [3, 5], population: 19, height: [30, 30],
    cruise: 0.5, burst: 1.6, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'cicada', kind: 'bug', name: 'アブラゼミ', gives: 'leap',
    note: '茶色い翅のセミ。昼に落ちてきて、翅をばたつかせて水面でもがく。大きくて食べごたえがある。',
    motion: 'surface', size: [5, 6], population: 3, height: [30, 30], hours: 'day',
    cruise: 0.4, burst: 1.4, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'eveningcicada', kind: 'bug', name: 'ヒグラシ', gives: 'leap',
    note: '透きとおった翅に、緑の混じった細い体。朝夕の薄暗い時間にだけ落ちてくる。',
    motion: 'surface', size: [4, 5], population: 3, height: [30, 30], hours: 'twilight',
    cruise: 0.4, burst: 1.4, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'acrida', kind: 'bug', name: 'ショウリョウバッタ', gives: 'leap',
    note: 'とがった頭と、細長い体のバッタ。脚を伸ばして水面を漂う。',
    motion: 'surface', size: [5, 8], population: 3, height: [30, 30], hours: 'day',
    cruise: 0.5, burst: 1.6, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'darter', kind: 'bug', name: 'アキアカネ', gives: 'leap',
    note: '赤とんぼ。昼、卵を産みに来て水に落ちる。小さな体でも一口になる。',
    motion: 'surface', size: [3.5, 4.5], population: 3, height: [30, 30], hours: 'day',
    cruise: 0.4, burst: 1.4, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'goldenring', kind: 'bug', name: 'オニヤンマ', gives: 'leap',
    note: '黒に黄色の輪、緑の目をもつ日本でいちばん大きなトンボ。めったに落ちてこない。',
    motion: 'surface', size: [9, 11], population: 1, height: [30, 30], hours: 'day',
    cruise: 0.4, burst: 1.4, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'mayfly', kind: 'bug', name: 'カゲロウ', gives: 'leap',
    note: '朝夕、流れの上でいっせいに羽化する。立てた翅と、長い尾が目印。',
    motion: 'surface', size: [1.5, 2.5], population: 8, height: [30, 30], hours: 'twilight',
    cruise: 0.2, burst: 0.8, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'firefly', kind: 'bug', name: 'ホタル', gives: 'leap',
    note: '夜、腹の先を光らせて落ちてくる。暗い水面にともる、小さな明かりを探そう。',
    motion: 'surface', size: [1.5, 2], population: 4, height: [30, 30], hours: 'night',
    cruise: 0.2, burst: 0.8, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'strider', kind: 'bug', name: 'アメンボ', gives: 'leap',
    note: '長い脚で水面をすいすい滑る。空から見えなくても、小さな波紋でわかる。近づくと素早く逃げる。',
    motion: 'surface', size: [1.5, 2.7], population: 8, height: [30, 30],
    cruise: 1.4, burst: 4.5, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'earthworm', kind: 'bug', name: 'ミミズ', gives: 'store',
    note: '岸から落ち、身をくねらせて沈んでいく。水底に着いてからも、逃げられない。',
    motion: 'sink', size: [5, 9], population: 4, height: [30, 30], shallows: 10, stance: 0.03,
    cruise: 0.3, burst: 1.2, sight: 0, alarm: 0, diet: [], hunt: null, damage: 0, schools: 0, life: null,
  },
  {
    id: 'divingbeetle', kind: 'bug', name: 'ゲンゴロウ', gives: 'bite',
    note: '黄色く縁どられた緑の背中。後ろ脚を櫂のようにそろえて泳ぎ、時々、尻から息を吸いに上がる。',
    motion: 'swim', size: [3.5, 4.5], population: 5, height: [4, 26], breath: 28, rests: { at: 'bed', share: 0.5 },
    cruise: 1.8, burst: 6, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.5, mature: 3.5, matureTime: 80, hunger: 0.08, brood: 2, cost: 35, rest: 90, graze: { rate: 1.5, until: ALWAYS, eats: { benthos: 0.6, plankton: 0.4 } }, crowd: 8, call: 60 },
  },
  {
    id: 'waterbug', kind: 'bug', name: 'タガメ', gives: 'bite',
    note: '鎌のような前脚で、小魚やオタマジャクシを抱え込む。枯れ葉そっくりの姿で、水面の下にじっと構える。',
    motion: 'swim', size: [5, 7], population: 3, height: [4, 29], shallows: 12, rests: { at: 'surface', share: 0.9, tilt: -0.7, depth: 0.36 },
    cruise: 1.2, burst: 7, sight: 6, alarm: 5, diet: ['tadpole', 'treefrog', 'marshshrimp', 'minnow'], hunt: { from: 95, full: 70 }, damage: 10, schools: 0,
    life: { birth: 2, mature: 5, matureTime: 100, hunger: 0.12, brood: 2, cost: 35, rest: 120, graze: { rate: 0.08, until: ALWAYS, eats: { plankton: 1 } }, crowd: 5, call: 60 },
  },
  {
    id: 'mayflynymph', kind: 'bug', name: 'カゲロウの幼虫', gives: 'leap',
    note: '瀬の石に平たく張りつき、藻を削って食べる。三本の尾と、体の横でそよぐえらが目印。',
    motion: 'bottom', size: [1, 1.5], population: 0, height: [0, 24], stance: 0.09, runs: true,
    cruise: 0.35, burst: 2.6, sight: 0, alarm: 3, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 0.5, mature: 1, matureTime: 45, hunger: 0.08, brood: 3, cost: 32, rest: 40, graze: { rate: 1.5, until: ALWAYS, eats: { algae: 0.8, detritus: 0.2 } }, crowd: 1, call: 60 },
  },
  {
    id: 'stoneflynymph', kind: 'bug', name: 'カワゲラの幼虫', gives: 'guard',
    note: 'オオヤマカワゲラ。冷たい流れの石の裏に潜み、カゲロウの幼虫を襲う。二本の尾と、黄色い模様が目印。',
    motion: 'bottom', size: [2, 3], population: 0, height: [0, 24], stance: 0.1, runs: true,
    cruise: 0.4, burst: 3.2, sight: 4, alarm: 3, diet: ['mayflynymph'], hunt: { from: 88, full: 62 }, damage: 0, schools: 0,
    life: { birth: 0.8, mature: 2, matureTime: 80, hunger: 0.08, brood: 2, cost: 34, rest: 80, graze: { rate: 1, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'shrimp', kind: 'crustacean', name: 'テナガエビ', gives: 'guard',
    note: '体ほどもある長いはさみ脚で、水底の藻や死骸を食べる。驚くと後ろへ跳ねて砂に潜る。そっと近づくこと。',
    motion: 'bottom', size: [5, 8], population: 26, height: [0, 20],
    cruise: 0.5, burst: 9, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2, mature: 5, matureTime: 60, hunger: 0.29, brood: 2, cost: 46, rest: 30, graze: { rate: 2.5, until: ALWAYS, eats: { benthos: 0.45, detritus: 0.35, algae: 0.2 } }, crowd: 40 },
  },
  {
    id: 'marshshrimp', kind: 'crustacean', name: 'ヌマエビ', gives: 'guard',
    note: '透きとおった小さなエビ。水草や石をつまんで、藻を食べ続ける。はさみは目立たない。',
    motion: 'bottom', size: [1.5, 3], population: 14, height: [0, 14],
    cruise: 0.4, burst: 7, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 0.7, mature: 1.5, matureTime: 45, hunger: 0.08, brood: 3, cost: 30, rest: 30, graze: { rate: 2, until: ALWAYS, eats: { algae: 0.6, detritus: 0.4 } }, crowd: 22, call: 60 },
  },
  {
    id: 'prawn', kind: 'crustacean', name: 'スジエビ', gives: 'guard',
    note: '透けた体に、黒い筋が走る。夜に活発に歩き回り、死骸にも集まる。',
    motion: 'bottom', size: [3, 5], population: 10, height: [0, 12],
    cruise: 0.5, burst: 8, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.2, mature: 3, matureTime: 55, hunger: 0.08, brood: 3, cost: 32, rest: 45, graze: { rate: 2, until: ALWAYS, eats: { benthos: 0.35, detritus: 0.35, algae: 0.3 } }, crowd: 16, call: 60 },
  },
  {
    id: 'crayfish', kind: 'crustacean', name: 'アメリカザリガニ', gives: 'guard',
    note: '真っ赤な体と、大きなはさみ。驚くと尾をたたいて後ろへ飛ぶ。育つまでは、一口では食べられない。',
    motion: 'bottom', size: [7, 12], population: 6, height: [0, 16],
    cruise: 0.5, burst: 8, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2.5, mature: 7, matureTime: 95, hunger: 0.07, brood: 2, cost: 38, rest: 90, graze: { rate: 1.8, until: ALWAYS, eats: { detritus: 0.45, benthos: 0.3, algae: 0.25 } }, crowd: 9, call: 60 },
  },
  {
    id: 'nativecrayfish', kind: 'crustacean', name: 'ニホンザリガニ', gives: 'guard',
    note: '茶色くずんぐりした、小さなザリガニ。冷たく澄んだ流れの石の下にいる。もともと日本にいたのはこの種だけ。',
    motion: 'bottom', size: [4, 6.5], population: 0, height: [0, 20],
    cruise: 0.4, burst: 6.5, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.5, mature: 4, matureTime: 90, hunger: 0.07, brood: 2, cost: 36, rest: 90, graze: { rate: 1.8, until: ALWAYS, eats: { detritus: 0.8, benthos: 0.1, algae: 0.1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'streamcrab', kind: 'crustacean', name: 'サワガニ', gives: 'guard',
    note: 'きれいな流れの石のあいだを、横向きに走る。赤いもの、褐色のもの、青いものがいる。',
    motion: 'bottom', size: [4, 7], population: 0, height: [0, 24], shallows: 13, sideways: true,
    cruise: 0.7, burst: 4.5, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.5, mature: 4, matureTime: 90, hunger: 0.07, brood: 2, cost: 36, rest: 90, graze: { rate: 1.8, until: ALWAYS, eats: { detritus: 0.4, algae: 0.3, benthos: 0.3 } }, crowd: 1, call: 60 },
  },
  {
    id: 'mittencrab', kind: 'crustacean', name: 'モクズガニ', gives: 'guard',
    note: 'はさみに、藻のような毛が生えている。川でいちばん大きなカニ。甲羅が硬く、大きく育たないと歯が立たない。',
    motion: 'bottom', size: [12, 19], population: 0, height: [0, 18], sideways: true,
    cruise: 0.8, burst: 5.5, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 4, mature: 12, matureTime: 130, hunger: 0.07, brood: 2, cost: 38, rest: 150, graze: { rate: 1.8, until: ALWAYS, eats: { detritus: 0.75, algae: 0.15, benthos: 0.1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'redclawcrab', kind: 'crustacean', name: 'アカテガニ', gives: 'guard',
    note: '赤いはさみと、笑ったような顔の甲羅。水ぎわの浅い所を歩き、危なくなると石の陰へ走る。',
    motion: 'bottom', size: [6, 10], population: 4, height: [0, 25], shallows: 15, sideways: true,
    cruise: 0.8, burst: 5, sight: 0, alarm: 5, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2, mature: 6, matureTime: 100, hunger: 0.07, brood: 2, cost: 36, rest: 100, graze: { rate: 1.8, until: ALWAYS, eats: { detritus: 0.7, benthos: 0.3 } }, crowd: 6, call: 60 },
  },
  {
    id: 'treefrog', kind: 'herp', name: 'アマガエル', gives: 'leap',
    note: '目を通る黒い筋が目印の、小さなカエル。岸ぎわの水面に浮いて、虫を待つ。',
    motion: 'swim', size: [2.5, 4], population: 5, height: [20, 30], shallows: 14, rests: { at: 'surface', share: 0.85, tilt: 0.45 },
    cruise: 1.2, burst: 6, sight: 7, alarm: 5, diet: [...FALLEN], hunt: { from: 97, full: 75 }, damage: 0, schools: 0,
    life: { birth: 1.5, mature: 2.6, matureTime: 60, hunger: 0.12, brood: 6, cost: 35, rest: 60, graze: { rate: 0.08, until: ALWAYS, eats: { plankton: 1 } }, crowd: 8, call: 60, larva: 'tadpole' },
  },
  {
    id: 'pondfrog', kind: 'herp', name: 'トノサマガエル', gives: 'leap',
    note: '背中のまん中を通る明るい線と、黒い斑。後ろ脚をそろえて強く蹴り、一気に逃げる。',
    motion: 'swim', size: [5, 9], population: 4, height: [18, 30], shallows: 13, rests: { at: 'surface', share: 0.8, tilt: 0.45 },
    cruise: 1.5, burst: 8, sight: 8, alarm: 6, diet: [...FALLEN, 'earthworm'], hunt: { from: 97, full: 75 }, damage: 0, schools: 0,
    life: { birth: 2.5, mature: 5, matureTime: 80, hunger: 0.12, brood: 6, cost: 36, rest: 80, graze: { rate: 0.08, until: ALWAYS, eats: { plankton: 1 } }, crowd: 6, call: 60, larva: 'tadpole' },
  },
  {
    id: 'bullfrog', kind: 'herp', name: 'ウシガエル', gives: 'leap',
    note: '目より大きな鼓膜をもつ、いちばん大きなカエル。ほかのカエルやザリガニまで飲み込む。',
    motion: 'swim', size: [11, 17], population: 2, height: [16, 30], shallows: 12, rests: { at: 'surface', share: 0.85, tilt: 0.4 },
    cruise: 1.6, burst: 9, sight: 9, alarm: 7, diet: [...FALLEN, 'earthworm', 'tadpole', 'treefrog', 'pondfrog', ...CRAYFISHES], hunt: { from: 95, full: 70 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 11, matureTime: 130, hunger: 0.12, brood: 6, cost: 38, rest: 120, graze: { rate: 0.08, until: ALWAYS, eats: { plankton: 1 } }, crowd: 4, call: 60, larva: 'tadpole' },
  },
  {
    id: 'tadpole', kind: 'herp', name: 'オタマジャクシ', gives: 'store',
    note: 'カエルの子。浅い水底で、群れて藻を食べる。育つと脚が生え、カエルになって離れていく。',
    motion: 'swim', size: [2, 4.5], population: 16, height: [4, 24], shallows: 9,
    cruise: 1.3, burst: 5, sight: 0, alarm: 4, diet: [], hunt: null, damage: 0, schools: 2,
    life: { birth: 1, mature: 3.6, matureTime: 110, hunger: 0.08, brood: 0, cost: 0, rest: 0, graze: { rate: 2, until: ALWAYS, eats: { algae: 0.6, detritus: 0.4 } }, crowd: 24 },
  },
  {
    id: 'pondturtle', kind: 'herp', name: 'クサガメ', gives: 'guard',
    note: '背中に三本の筋が通る、黒っぽいカメ。時々、水面へ首を伸ばして息をする。甲羅が硬い。',
    motion: 'swim', size: [15, 24], population: 2, height: [4, 24], breath: 45, stance: 0.13, rests: { at: 'bed', share: 0.6 },
    cruise: 1.3, burst: 6.5, sight: 8, alarm: 6, diet: [...SHRIMPS, 'earthworm', 'tadpole', ...CRAYFISHES, 'streamcrab'], hunt: { from: 92, full: 60 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 15, matureTime: 170, hunger: 0.12, brood: 2, cost: 38, rest: 200, graze: { rate: 0.25, until: ALWAYS, eats: { benthos: 0.5, algae: 0.25, detritus: 0.25 } }, crowd: 3, call: 60 },
  },
  {
    id: 'slider', kind: 'herp', name: 'ミドリガメ', gives: 'guard',
    note: 'ミシシッピアカミミガメ。目の後ろの赤い模様が目印。池でいちばんよく見かけるカメになってしまった。',
    motion: 'swim', size: [14, 26], population: 3, height: [4, 26], breath: 40, stance: 0.13, rests: { at: 'bed', share: 0.45 },
    cruise: 1.5, burst: 7, sight: 8, alarm: 6, diet: [...SHRIMPS, 'earthworm', 'tadpole', ...CRAYFISHES], hunt: { from: 92, full: 60 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 14, matureTime: 170, hunger: 0.12, brood: 2, cost: 38, rest: 200, graze: { rate: 0.25, until: ALWAYS, eats: { algae: 0.6, benthos: 0.25, detritus: 0.15 } }, crowd: 4, call: 60 },
  },
  {
    id: 'softshell', kind: 'herp', name: 'スッポン', gives: 'bite',
    note: '平たく柔らかい甲羅と、管のような鼻。ふだんはおとなしいが、噛みつくと離さない。手を出すなら覚悟して。',
    motion: 'swim', size: [22, 34], population: 2, height: [2, 16], breath: 70, stance: 0.07, hugs: true, rests: { at: 'bed', share: 0.75 },
    cruise: 1.5, burst: 9.5, sight: 9, alarm: 6, diet: [...SHRIMPS, 'earthworm', 'tadpole', ...CRAYFISHES, 'mittencrab', 'pondfrog'], hunt: { from: 88, full: 58 }, damage: 32, schools: 0,
    life: { birth: 5, mature: 22, matureTime: 200, hunger: 0.12, brood: 2, cost: 38, rest: 220, graze: { rate: 0.08, until: ALWAYS, eats: { benthos: 1 } }, crowd: 3, call: 60 },
  },
  {
    id: 'alligatorsnapper', kind: 'herp', name: 'ワニガメ', gives: 'bite',
    note: '尖った甲羅の、巨大なカメ。水底で口を開け、ミミズに似た舌を動かして魚を誘う。一噛みがとても重いので、近づかないこと。',
    motion: 'swim', size: [60, 75], population: 0, height: [2, 14], breath: 90, stance: 0.13, hugs: true, rests: { at: 'bed', share: 0.9 },
    cruise: 0.8, burst: 12, sight: 12, alarm: 0, diet: [...SHRIMPS, ...CRAYFISHES, 'mittencrab', 'pondfrog', 'bullfrog', 'minnow', 'dace', 'moroko', 'bitterling', 'goby', 'loach', 'redfin', 'crucian', 'whitecrucian', 'hunter', 'bass', 'rosybitterling', 'wataka', 'gigi', 'sleeper'], hunt: { from: 88, full: 55 }, damage: 55, schools: 0,
    life: { birth: 10, mature: 60, matureTime: 320, hunger: 0.09, brood: 2, cost: 37, rest: 260, graze: { rate: 1.6, until: 18, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'newt', kind: 'herp', name: 'イモリ', gives: 'poison',
    note: '黒い背中に、真っ赤な腹。水草の間を、尾をくねらせてゆっくり泳ぐ。赤い腹は、毒があるしるし。',
    motion: 'swim', size: [8, 12], population: 4, height: [2, 22], shallows: 12, breath: 60, stance: 0.06, hugs: true, rests: { at: 'bed', share: 0.7 },
    cruise: 0.9, burst: 5, sight: 6, alarm: 5, diet: ['earthworm', 'tadpole', 'marshshrimp', 'mayflynymph'], hunt: { from: 95, full: 70 }, damage: 0, schools: 0,
    life: { birth: 3, mature: 8, matureTime: 110, hunger: 0.12, brood: 2, cost: 36, rest: 120, graze: { rate: 0.22, until: ALWAYS, eats: { benthos: 1 } }, crowd: 6, call: 60 },
  },
  {
    id: 'salamander', kind: 'herp', name: 'カスミサンショウウオ', gives: 'store',
    note: '小さな褐色のサンショウウオ。浅い水底で落ち葉にまぎれ、ほとんど動かない。尾の黄色い縁が目印。',
    motion: 'swim', size: [7, 11], population: 3, height: [2, 25], shallows: 13, breath: 60, stance: 0.06, hugs: true, rests: { at: 'bed', share: 0.85 },
    cruise: 0.7, burst: 4.5, sight: 6, alarm: 5, diet: ['earthworm', 'tadpole', 'marshshrimp'], hunt: { from: 95, full: 70 }, damage: 0, schools: 0,
    life: { birth: 3, mature: 7, matureTime: 110, hunger: 0.12, brood: 2, cost: 36, rest: 120, graze: { rate: 0.22, until: ALWAYS, eats: { benthos: 1 } }, crowd: 5, call: 60 },
  },
  {
    id: 'giantsalamander', kind: 'herp', name: 'オオサンショウウオ', gives: 'bite',
    note: '世界最大級の両生類。川底の石になりきり、近づいた魚を一瞬で吸い込む。この川の主。',
    motion: 'swim', size: [50, 70], giant: 110, population: 0, height: [2, 16], breath: 110, stance: 0.07, hugs: true, rests: { at: 'bed', share: 0.9 },
    cruise: 0.9, burst: 12, sight: 10, alarm: 0, diet: [...SHRIMPS, 'nativecrayfish', 'streamcrab', 'mittencrab', 'pondfrog', 'minnow', 'dace', 'sweetfish', 'hunter', 'bass', 'fatminnow', 'goby', 'cherrysalmon', 'amago', 'char', 'cobaltgoby', 'sculpin', 'dollyvarden'], hunt: { from: 72, full: 45 }, damage: 48, schools: 0,
    life: { birth: 9, mature: 50, matureTime: 300, hunger: 0.09, brood: 2, cost: 37, rest: 260, graze: { rate: 1.6, until: 16, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'minnow', kind: 'fish', name: 'オイカワ', gives: 'swim',
    note: '銀色の群れで泳ぎ回る。育った雄は青緑と朱に色づく。散ったところを1匹に絞って追う。',
    motion: 'swim', size: [6, 10], girth: [0.06, 0.1], population: 28, height: [9, 27],
    cruise: 3, burst: 13.5, style: 'swift', sight: 9, alarm: 8, diet: FALLEN, hunt: { from: 95, full: 80 }, damage: 0, schools: 2,
    life: { birth: 2.5, mature: 6, matureTime: 58, hunger: 0.2, brood: 3, cost: 43, rest: 106, graze: { rate: 2.3, until: ALWAYS, eats: { algae: 0.5, plankton: 0.3, benthos: 0.2 }, fry: { plankton: 0.8, algae: 0.2 } }, crowd: 44 },
  },
  {
    id: 'ricefish', kind: 'fish', name: 'メダカ', gives: 'swim',
    note: '水面のすぐ下に集まる、日本でいちばん小さな魚。青く光る目が目印。小さいうちの、手ごろな獲物。',
    motion: 'swim', size: [3, 4], girth: [0.07, 0.09], population: 24, height: [22, 28],
    cruise: 1.8, burst: 6, style: 'gentle', sight: 0, alarm: 7, diet: [], hunt: null, damage: 0, schools: 2,
    life: { birth: 1.2, mature: 3, matureTime: 50, hunger: 0.15, brood: 3, cost: 40, rest: 100, graze: { rate: 2, until: ALWAYS, eats: { plankton: 0.8, algae: 0.2 } }, crowd: 36 },
  },
  {
    id: 'mosquitofish', kind: 'fish', name: 'カダヤシ', gives: 'swim',
    note: 'メダカに似るが、尾びれが丸く、張った腹に黒い斑が透ける。濁った水路や沼の水面近くに群れる。',
    motion: 'swim', size: [3, 5], girth: [0.079, 0.111], population: 0, height: [20, 28],
    cruise: 1.8, burst: 6, style: 'gentle', sight: 5, alarm: 7, diet: ['mayfly', 'firefly'], hunt: { from: 92, full: 72 }, damage: 0, schools: 0,
    life: { birth: 1.2, mature: 3, matureTime: 48, hunger: 0.15, brood: 3, cost: 40, rest: 95, graze: { rate: 1.9, until: ALWAYS, eats: { plankton: 0.6, benthos: 0.2, algae: 0.2 }, fry: { plankton: 1 } }, crowd: 1 },
  },
  {
    id: 'smelt', kind: 'fish', name: 'ワカサギ', gives: 'swim',
    note: '透きとおるように細い、銀色の魚。湖の沖の中ほどを群れで巡り、ミジンコを食べる。群れの下には、大物がついている。',
    motion: 'swim', size: [8, 12], girth: [0.05, 0.07], population: 0, height: [6, 24],
    cruise: 2.7, burst: 15, style: 'swift', sight: 0, alarm: 9, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2.5, mature: 8, matureTime: 75, hunger: 0.18, brood: 3, cost: 42, rest: 100, graze: { rate: 2.2, until: ALWAYS, eats: { plankton: 1 } }, crowd: 1 },
  },
  {
    id: 'goldenmoroko', kind: 'fish', name: 'カワバタモロコ', gives: 'swim',
    note: '大きな目と丸い腹をもつ小魚で、体長4cmを超えた雄は全身が金色に輝く。田んぼの水路で、小さな群れを探そう。',
    motion: 'swim', size: [4, 6], girth: [0.051, 0.115], population: 0, height: [10, 24],
    cruise: 2, burst: 6.8, style: 'gentle', sight: 0, alarm: 8, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.6, mature: 4, matureTime: 55, hunger: 0.16, brood: 3, cost: 41, rest: 102, graze: { rate: 2.1, until: ALWAYS, eats: { plankton: 0.5, algae: 0.3, benthos: 0.2 }, fry: { plankton: 1 } }, crowd: 1 },
  },
  {
    id: 'stickleback', kind: 'fish', name: 'イトヨ', gives: 'guard',
    note: '背に離れて立つ3本の棘が目印。湧き水の流れに群れ、5cmを超えた雄は、のどから腹が赤く、目が青くなる。',
    motion: 'swim', size: [5, 8], girth: [0.067, 0.107], population: 0, height: [5, 22],
    cruise: 2.2, burst: 8, style: 'gentle', sight: 7, alarm: 7, diet: ['mayfly', ...NYMPHS], hunt: { from: 92, full: 70 }, damage: 0, schools: 0,
    life: { birth: 2, mature: 5, matureTime: 62, hunger: 0.17, brood: 3, cost: 42, rest: 108, graze: { rate: 2, until: ALWAYS, eats: { benthos: 0.6, plankton: 0.4 }, fry: { plankton: 0.8, benthos: 0.2 } }, crowd: 1 },
  },
  {
    id: 'moroko', kind: 'fish', name: 'モツゴ', gives: 'swim',
    note: 'クチボソとも呼ばれる。口先から尾まで黒い線が1本通る。水草のまわりに群れ、藻をつつく。',
    motion: 'swim', size: [6, 9], girth: [0.06, 0.1], population: 26, height: [6, 20],
    cruise: 2.4, burst: 7.5, style: 'gentle', sight: 0, alarm: 8, diet: [], hunt: null, damage: 0, schools: 2,
    life: { birth: 2.2, mature: 6, matureTime: 62, hunger: 0.18, brood: 3, cost: 43, rest: 110, graze: { rate: 2.2, until: ALWAYS, eats: { algae: 0.35, benthos: 0.35, plankton: 0.3 }, fry: { plankton: 0.8, algae: 0.2 } }, crowd: 39 },
  },
  {
    id: 'rosybitterling', kind: 'fish', name: 'タイリクバラタナゴ', gives: 'swim',
    note: '体高の高いひし形の体と、雄の青緑とばら色が目印の外来種。池や田んぼの、流れのない水草のそばで群れを探そう。',
    motion: 'swim', size: [5, 8], girth: [0.055, 0.169], population: 8, height: [6, 20],
    cruise: 2.1, burst: 7.3, style: 'gentle', sight: 0, alarm: 8, diet: [], hunt: null, damage: 0, schools: 1,
    life: { birth: 2, mature: 5, matureTime: 60, hunger: 0.17, brood: 3, cost: 42, rest: 108, graze: { rate: 2.1, until: ALWAYS, eats: { algae: 0.6, plankton: 0.4 }, fry: { plankton: 0.8, algae: 0.2 } }, crowd: 12 },
  },
  {
    id: 'bitterling', kind: 'fish', name: 'タナゴ', gives: 'swim',
    note: '平たい銀の体に、青緑の細い線。育った雄は紅色に染まる。緩い流れを、小さな群れで泳ぐ。',
    motion: 'swim', size: [6, 9], girth: [0.05, 0.12], population: 16, height: [5, 18],
    cruise: 2.2, burst: 7.5, style: 'gentle', sight: 0, alarm: 8, diet: [], hunt: null, damage: 0, schools: 2,
    life: { birth: 2.2, mature: 6, matureTime: 66, hunger: 0.18, brood: 3, cost: 43, rest: 115, graze: { rate: 2.2, until: ALWAYS, eats: { algae: 0.5, plankton: 0.3, benthos: 0.2 }, fry: { plankton: 0.8, algae: 0.2 } }, crowd: 24 },
  },
  {
    id: 'oilybitterling', kind: 'fish', name: 'アブラボテ', gives: 'swim',
    note: '黒ずんだ褐色の体に、橙と黒で縁取られたひれと1対のひげをもつタナゴ。小川の細い流れで探そう。',
    motion: 'swim', size: [5, 7], girth: [0.059, 0.145], population: 0, height: [4, 16],
    cruise: 2.2, burst: 7.5, style: 'gentle', sight: 0, alarm: 8, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2, mature: 5, matureTime: 62, hunger: 0.17, brood: 3, cost: 42, rest: 110, graze: { rate: 2.1, until: ALWAYS, eats: { algae: 0.5, benthos: 0.4, plankton: 0.1 }, fry: { plankton: 0.8, algae: 0.2 } }, crowd: 1 },
  },
  {
    id: 'ponyfish', kind: 'fish', name: 'ヒイラギ', gives: 'swim',
    note: '平たい銀色の体と、うなじの暗い斑が目印。河口の砂泥の上に群れ、口を斜め下へ筒のように伸ばして底の餌を吸う。',
    motion: 'swim', size: [6, 10], girth: [0.054, 0.179], population: 0, height: [4, 18],
    cruise: 2.3, burst: 7.8, style: 'gentle', sight: 0, alarm: 9, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2.2, mature: 6, matureTime: 66, hunger: 0.17, brood: 3, cost: 42, rest: 106, graze: { rate: 2.1, until: ALWAYS, eats: { benthos: 0.7, plankton: 0.3 }, fry: { plankton: 1 } }, crowd: 1 },
  },
  {
    id: 'fieldgudgeon', kind: 'fish', name: 'タモロコ', gives: 'swim',
    note: '太い帯の下に点線のような筋が並び、口角に短いひげがある。用水路や小川の底近くを、小さな群れで泳ぐ。',
    motion: 'swim', size: [7, 11], girth: [0.067, 0.098], population: 0, height: [4, 14],
    cruise: 2.3, burst: 7.8, style: 'gentle', sight: 0, alarm: 8, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2.4, mature: 7, matureTime: 72, hunger: 0.17, brood: 3, cost: 43, rest: 112, graze: { rate: 2.1, until: ALWAYS, eats: { benthos: 0.6, algae: 0.3, plankton: 0.1 }, fry: { plankton: 0.7, benthos: 0.3 } }, crowd: 1 },
  },
  {
    id: 'willowgudgeon', kind: 'fish', name: 'ホンモロコ', gives: 'swim',
    note: 'タモロコより細い銀色の体に、淡い帯が1本走る。湖の沖を群れで回り、春には産卵のため岸へ寄ってくる。',
    motion: 'swim', size: [8, 13], girth: [0.053, 0.08], population: 0, height: [7, 25],
    cruise: 2.8, burst: 15.5, style: 'swift', sight: 0, alarm: 9, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2.6, mature: 8, matureTime: 80, hunger: 0.18, brood: 3, cost: 43, rest: 108, graze: { rate: 2.2, until: ALWAYS, eats: { plankton: 0.9, benthos: 0.1 }, fry: { plankton: 1 } }, crowd: 1 },
  },
  {
    id: 'dace', kind: 'fish', name: 'カワムツ', gives: 'swim',
    note: 'えらから尾まで続く、太い紺の帯が目印。オイカワの群れを追う。小さいうちは、こちらが追われる側になる。',
    motion: 'swim', size: [10, 14], girth: [0.07, 0.1], population: 0, height: [8, 26],
    cruise: 3.1, burst: 17, style: 'swift', sight: 12, alarm: 11, diet: [...FALLEN, 'earthworm', ...SHRIMPS, 'tadpole', 'minnow', 'ricefish', ...NYMPHS], hunt: { from: 85, full: 60 }, damage: 25, schools: 0,
    life: { birth: 3.5, mature: 10, matureTime: 100, hunger: 0.25, brood: 3, cost: 45, rest: 130, graze: { rate: 1.6, until: 7, later: 0.12, eats: { benthos: 0.7, algae: 0.3 }, fry: { benthos: 0.6, plankton: 0.4 } }, crowd: 1 },
  },
  {
    id: 'sweetfish', kind: 'fish', name: 'アユ', gives: 'swim',
    note: '胸の後ろの黄色い斑と、大きな背びれが目印。川の浅瀬で流れに頭を向け、石の藻をはむ。池にはいない。',
    motion: 'swim', size: [13, 19], girth: [0.05, 0.09], population: 0, height: [0, 27], shallows: 13,
    cruise: 3.4, burst: 20, style: 'swift', sight: 0, alarm: 11, diet: [], hunt: null, damage: 0, schools: 0, scrapes: true,
    life: { birth: 4, mature: 12, matureTime: 110, hunger: 0.22, brood: 3, cost: 44, rest: 150, graze: { rate: 2, until: ALWAYS, eats: { algae: 1 }, fry: { plankton: 0.6, benthos: 0.4 } }, crowd: 1 },
  },
  {
    id: 'fatminnow', kind: 'fish', name: 'アブラハヤ', gives: 'swim',
    note: 'ぬめりのある褐色の体に、黒い帯。渓流の淵で群れる。カワムツより細く、うろこが細かい。',
    motion: 'swim', size: [8, 13], girth: [0.07, 0.09], population: 0, height: [4, 24],
    cruise: 2.8, burst: 15.5, style: 'swift', sight: 8, alarm: 9, diet: [...FALLEN, 'earthworm', ...NYMPHS], hunt: { from: 92, full: 72 }, damage: 0, schools: 0,
    life: { birth: 3, mature: 8, matureTime: 85, hunger: 0.2, brood: 3, cost: 44, rest: 120, graze: { rate: 2.1, until: ALWAYS, eats: { benthos: 0.55, algae: 0.45 }, fry: { benthos: 0.6, plankton: 0.4 } }, crowd: 1 },
  },
  {
    id: 'higai', kind: 'fish', name: 'カワヒガイ', gives: 'swim',
    note: '背びれを横切る黒い帯と、小さく丸い頭が目印。砂礫の近くを数匹で泳ぎ、育った雄はほおが紅色に染まる。',
    motion: 'swim', size: [10, 15], girth: [0.065, 0.096], population: 0, height: [3, 13],
    cruise: 2.4, burst: 8.6, style: 'gentle', sight: 7, alarm: 9, diet: ['earthworm', ...NYMPHS], hunt: { from: 90, full: 68 }, damage: 0, schools: 0,
    life: { birth: 3, mature: 10, matureTime: 98, hunger: 0.17, brood: 3, cost: 43, rest: 130, graze: { rate: 1.9, until: ALWAYS, eats: { benthos: 0.85, algae: 0.15 }, fry: { plankton: 0.5, benthos: 0.5 } }, crowd: 1 },
  },
  {
    id: 'gizzardshad', kind: 'fish', name: 'コノシロ', gives: 'swim',
    note: '背びれの後ろの端が、糸のように長く伸びる。肩に黒い斑が1つ。河口を巡る大きな群れの下には、スズキがついている。',
    motion: 'swim', size: [16, 24], girth: [0.05, 0.12], population: 0, height: [10, 26],
    cruise: 3.2, burst: 23, style: 'swift', sight: 0, alarm: 11, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 5, mature: 16, matureTime: 130, hunger: 0.17, brood: 3, cost: 43, rest: 140, graze: { rate: 2.1, until: ALWAYS, eats: { plankton: 1 } }, crowd: 1 },
  },
  {
    id: 'redfin', kind: 'fish', name: 'ウグイ', gives: 'swim',
    note: '川の瀬と淵を大きな群れで行き来する。春に、朱色の筋が3本浮かぶ。遊泳力があり、追うと速い。',
    motion: 'swim', size: [18, 28], girth: [0.06, 0.09], population: 0, height: [5, 24],
    cruise: 3.4, burst: 25, style: 'swift', sight: 11, alarm: 12, diet: [...FALLEN, 'earthworm', 'marshshrimp', 'tadpole', ...NYMPHS], hunt: { from: 88, full: 62 }, damage: 0, schools: 0,
    life: { birth: 4.5, mature: 18, matureTime: 150, hunger: 0.2, brood: 3, cost: 45, rest: 170, graze: { rate: 2, until: ALWAYS, eats: { benthos: 0.65, algae: 0.35 }, fry: { plankton: 0.5, benthos: 0.5 } }, crowd: 1 },
  },
  {
    id: 'goby', kind: 'fish', name: 'ヨシノボリ', gives: 'store',
    note: '腹の吸盤で石に張りつくハゼ。水底でじっとしていて、近づくと短く跳ねて逃げる。',
    motion: 'swim', size: [5, 8], girth: [0.07, 0.08], population: 4, height: [2, 24], stance: 0.12, hugs: true, rests: { at: 'bed', share: 0.85 },
    cruise: 1.2, burst: 9, style: 'ambush', sight: 6, alarm: 6, diet: ['earthworm', 'marshshrimp', 'tadpole', 'mayflynymph'], hunt: { from: 90, full: 65 }, damage: 0, schools: 0,
    life: { birth: 1.8, mature: 5, matureTime: 70, hunger: 0.12, brood: 3, cost: 42, rest: 110, graze: { rate: 1.6, until: ALWAYS, eats: { benthos: 0.75, algae: 0.25 } }, crowd: 6, call: 60 },
  },
  {
    id: 'biringo', kind: 'fish', name: 'ビリンゴ', gives: 'swim',
    note: '体が淡く透ける、目の大きな小さいハゼ。産卵期の雌はひれが黒い。河口の浅場で、底から少し浮いて群れる。',
    motion: 'swim', size: [4, 6], girth: [0.06, 0.07], population: 0, height: [3, 14],
    cruise: 1.5, burst: 6.4, style: 'gentle', sight: 0, alarm: 7, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.6, mature: 4, matureTime: 56, hunger: 0.14, brood: 3, cost: 41, rest: 104, graze: { rate: 1.9, until: ALWAYS, eats: { benthos: 0.5, plankton: 0.5 }, fry: { plankton: 1 } }, crowd: 1 },
  },
  {
    id: 'cobaltgoby', kind: 'fish', name: 'ルリヨシノボリ', gives: 'store',
    note: 'ほおに瑠璃色の点が散る渓流のハゼ。雄は背びれが高く伸びる。早瀬の石の上に、吸盤で張りついている。',
    motion: 'swim', size: [6, 10], girth: [0.082, 0.073], population: 0, height: [2, 24], stance: 0.115, hugs: true, rests: { at: 'bed', share: 0.85 },
    cruise: 1.3, burst: 10.5, style: 'ambush', sight: 6, alarm: 6, diet: ['earthworm', 'marshshrimp', 'tadpole', ...NYMPHS], hunt: { from: 90, full: 65 }, damage: 0, schools: 0,
    life: { birth: 2, mature: 6, matureTime: 76, hunger: 0.12, brood: 3, cost: 42, rest: 115, graze: { rate: 1.6, until: ALWAYS, eats: { algae: 0.5, benthos: 0.5 } }, crowd: 1, call: 60 },
  },
  {
    id: 'mahaze', kind: 'fish', name: 'マハゼ', gives: 'store',
    note: '河口の砂泥に伏せる、淡い砂色のハゼ。尾びれの上側にだけ点が並ぶ。短く跳ねては止まるので、止まった所を狙う。',
    motion: 'swim', size: [10, 18], girth: [0.07, 0.06], population: 0, height: [2, 20], stance: 0.1, hugs: true, rests: { at: 'bed', share: 0.8 },
    cruise: 1.4, burst: 14.5, style: 'ambush', sight: 7, alarm: 7, diet: ['earthworm', ...SHRIMPS], hunt: { from: 90, full: 65 }, damage: 0, schools: 0,
    life: { birth: 3, mature: 10, matureTime: 95, hunger: 0.13, brood: 3, cost: 42, rest: 125, graze: { rate: 1.6, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'sculpin', kind: 'fish', name: 'カジカ', gives: 'store',
    note: '大きな頭と、縞のあるうちわ形の胸びれが目印。早瀬の石底に伏せて動かず、近くへ来た虫に飛びつく。',
    motion: 'swim', size: [8, 14], girth: [0.092, 0.084], population: 0, height: [2, 24], stance: 0.086, hugs: true, rests: { at: 'bed', share: 0.85 },
    cruise: 1.2, burst: 12.5, style: 'ambush', sight: 7, alarm: 6, diet: ['earthworm', 'marshshrimp', ...NYMPHS], hunt: { from: 88, full: 62 }, damage: 0, schools: 0,
    life: { birth: 2.6, mature: 8, matureTime: 92, hunger: 0.12, brood: 3, cost: 42, rest: 128, graze: { rate: 1.6, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'torrentcatfish', kind: 'fish', name: 'アカザ', gives: 'poison',
    note: 'れんが色の体に4対のひげ。昼は浮き石の下に潜み、夜に出てくる。ひれの棘に刺されると、ひどく痛む。',
    motion: 'swim', size: [7, 12], girth: [0.063, 0.066], population: 0, height: [2, 20], stance: 0.085, hugs: true, nocturnal: true, rests: { at: 'bed', share: 0.8 },
    cruise: 1.2, burst: 11.5, style: 'ambush', sight: 6, alarm: 4, diet: ['earthworm', 'marshshrimp', ...NYMPHS], hunt: { from: 90, full: 65 }, damage: 0, schools: 0,
    life: { birth: 2.4, mature: 7, matureTime: 88, hunger: 0.12, brood: 3, cost: 42, rest: 125, graze: { rate: 1.5, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'hotokeloach', kind: 'fish', name: 'ホトケドジョウ', gives: 'store',
    note: 'ドジョウより短く太い体に、4対のひげと丸い尾びれをもつ。底に潜らず、水草の間をふわりと泳ぐ。',
    motion: 'swim', size: [4, 7], girth: [0.069, 0.075], population: 0, height: [4, 16],
    cruise: 1.4, burst: 6.6, style: 'gentle', sight: 0, alarm: 6, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 1.6, mature: 4, matureTime: 60, hunger: 0.13, brood: 3, cost: 41, rest: 108, graze: { rate: 1.8, until: ALWAYS, eats: { benthos: 0.7, plankton: 0.2, algae: 0.1 }, fry: { plankton: 0.6, benthos: 0.4 } }, crowd: 1 },
  },
  {
    id: 'mudgudgeon', kind: 'fish', name: 'ツチフキ', gives: 'store',
    note: '丸く短い鼻先と大きな背びれが、カマツカとの違い。沼や下流の泥底に、数匹から十数匹で伏せている。',
    motion: 'swim', size: [6, 9], girth: [0.068, 0.077], population: 0, height: [2, 18], stance: 0.071, hugs: true, rests: { at: 'bed', share: 0.75 },
    cruise: 1.4, burst: 7, style: 'gentle', sight: 0, alarm: 6, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2.2, mature: 6, matureTime: 72, hunger: 0.13, brood: 3, cost: 42, rest: 115, graze: { rate: 1.7, until: ALWAYS, eats: { benthos: 0.6, detritus: 0.4 } }, crowd: 1, call: 60 },
  },
  {
    id: 'loach', kind: 'fish', name: 'ドジョウ', gives: 'store',
    note: '口に10本のひげ。泥の上をくねり、ときどき水面へ上がって空気を吸う。上がるときが狙いめ。',
    motion: 'swim', size: [8, 13], girth: [0.05, 0.05], population: 4, height: [2, 18], breath: 55, stance: 0.06, hugs: true, rests: { at: 'bed', share: 0.7 },
    cruise: 1.4, burst: 7, style: 'gentle', sight: 0, alarm: 6, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 2.5, mature: 8, matureTime: 90, hunger: 0.12, brood: 3, cost: 42, rest: 120, graze: { rate: 1.6, until: ALWAYS, eats: { benthos: 0.55, detritus: 0.35, algae: 0.1 } }, crowd: 6, call: 60 },
  },
  {
    id: 'pikegudgeon', kind: 'fish', name: 'カマツカ', gives: 'store',
    note: '長い馬面の下に口があり、体側に暗い斑が並ぶ。開けた砂底に胸びれを広げて伏せ、砂ごと餌を吸い込む。',
    motion: 'swim', size: [12, 20], girth: [0.071, 0.073], population: 0, height: [2, 16], stance: 0.067, hugs: true, rests: { at: 'bed', share: 0.7 },
    cruise: 1.7, burst: 8.6, style: 'gentle', sight: 7, alarm: 9, diet: ['earthworm', ...NYMPHS], hunt: { from: 90, full: 65 }, damage: 0, schools: 0,
    life: { birth: 3.2, mature: 12, matureTime: 115, hunger: 0.13, brood: 3, cost: 43, rest: 145, graze: { rate: 1.7, until: ALWAYS, eats: { benthos: 0.8, detritus: 0.1, algae: 0.1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'crucian', kind: 'fish', name: 'ギンブナ', gives: 'store',
    note: '丸みのある銀褐色の体。水底の近くを、のんびりと群れて泳ぐ。体高があるので、大きく見える。',
    motion: 'swim', size: [15, 24], girth: [0.07, 0.15], population: 6, height: [3, 13],
    cruise: 2, burst: 8.5, style: 'gentle', sight: 0, alarm: 10, diet: [], hunt: null, damage: 0, schools: 1,
    life: { birth: 4, mature: 15, matureTime: 140, hunger: 0.14, brood: 3, cost: 44, rest: 170, graze: { rate: 1.9, until: ALWAYS, eats: { benthos: 0.35, detritus: 0.3, plankton: 0.2, algae: 0.15 }, fry: { plankton: 0.8, algae: 0.2 } }, crowd: 9 },
  },
  {
    id: 'whitecrucian', kind: 'fish', name: 'ヘラブナ', gives: 'store',
    note: '白く光る、平たく高い体。水の中ほどを群れで漂い、プランクトンを水ごと吸い込む。',
    motion: 'swim', size: [20, 32], girth: [0.08, 0.18], giant: 50, population: 5, height: [10, 24],
    cruise: 1.9, burst: 8.5, style: 'gentle', sight: 0, alarm: 11, diet: [], hunt: null, damage: 0, schools: 1,
    life: { birth: 5, mature: 20, matureTime: 170, hunger: 0.14, brood: 3, cost: 44, rest: 190, graze: { rate: 1.9, until: ALWAYS, eats: { plankton: 0.9, algae: 0.1 } }, crowd: 8 },
  },
  {
    id: 'halfbeak', kind: 'fish', name: 'サヨリ', gives: 'swim',
    note: '下あごだけが針のように長い、細い銀色の魚。河口の水面のすぐ下を群れで泳ぐ。真下から近づくと、気づかれにくい。',
    motion: 'swim', size: [14, 24], girth: [0.03, 0.04], population: 0, height: [26.5, 28.5],
    cruise: 3.1, burst: 22.5, style: 'swift', sight: 0, alarm: 11, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 4, mature: 14, matureTime: 115, hunger: 0.17, brood: 3, cost: 43, rest: 130, graze: { rate: 2.1, until: ALWAYS, eats: { plankton: 1 } }, crowd: 1 },
  },
  {
    id: 'puffer', kind: 'fish', name: 'クサフグ', gives: 'poison',
    note: '丸い体の背に、白い水玉が散る小さなフグ。近づいてもあまり逃げない。それは、毒があるしるし。',
    motion: 'swim', size: [8, 15], girth: [0.11, 0.12], population: 0, height: [3, 18],
    cruise: 1.5, burst: 6, style: 'gentle', sight: 7, alarm: 4, diet: [...SHRIMPS, 'redclawcrab'], hunt: { from: 90, full: 65 }, damage: 0, schools: 0,
    life: { birth: 2.5, mature: 8, matureTime: 100, hunger: 0.13, brood: 3, cost: 42, rest: 130, graze: { rate: 1.5, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'eyespotperch', kind: 'fish', name: 'オヤニラミ', gives: 'bite',
    note: 'えらぶたの青緑の目玉模様と、頬の赤い筋が目印。流れの緩い物陰に1匹で浮き、通りかかる小魚やエビを吸い込む。',
    motion: 'swim', size: [8, 13], girth: [0.068, 0.149], population: 0, height: [4, 18],
    cruise: 1.8, burst: 12, style: 'ambush', sight: 9, alarm: 8, diet: ['mayfly', 'marshshrimp', 'shrimp', 'ricefish', 'minnow', 'fatminnow', 'goby', 'hotokeloach', ...NYMPHS], hunt: { from: 80, full: 55 }, damage: 16, schools: 0,
    life: { birth: 3, mature: 8, matureTime: 98, hunger: 0.17, brood: 2, cost: 43, rest: 165, graze: { rate: 1.7, until: 6, later: 0.12, eats: { benthos: 0.6, plankton: 0.4 } }, crowd: 1, call: 60 },
  },
  {
    id: 'sleeper', kind: 'fish', name: 'ドンコ', gives: 'bite',
    note: '大きな頭と口、3つの黒い斑が目印の肉食魚。流木や水草の陰に伏せて待ち、小魚やエビを一口で吸い込む。',
    motion: 'swim', size: [12, 22], girth: [0.101, 0.096], population: 0, height: [2, 16], stance: 0.1, hugs: true, nocturnal: true, rests: { at: 'bed', share: 0.9 },
    cruise: 1.1, burst: 16.5, style: 'ambush', sight: 10, alarm: 6, diet: [...SHRIMPS, 'nativecrayfish', 'earthworm', 'tadpole', 'minnow', 'ricefish', 'moroko', 'fieldgudgeon', 'rosybitterling', 'mosquitofish', 'fatminnow', 'hotokeloach', 'mudgudgeon', 'goby', 'loach', ...NYMPHS], hunt: { from: 80, full: 52 }, damage: 26, schools: 0,
    life: { birth: 3.4, mature: 12, matureTime: 135, hunger: 0.13, brood: 2, cost: 43, rest: 195, graze: { rate: 1.6, until: 8, later: 0.09, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'hunter', kind: 'fish', name: 'ブルーギル', gives: 'bite',
    note: 'えらの後ろの黒い耳と、暗い横帯が目印。虫も小魚も食べる働き者。体が近い大きさなら無視される。',
    motion: 'swim', size: [15, 22], girth: [0.08, 0.21], population: 11, height: [6, 25],
    cruise: 3.2, burst: 10.5, style: 'gentle', sight: 15, alarm: 13, diet: [...FALLEN, ...PONDBUGS, ...SHRIMPS, 'streamcrab', ...FROGS, 'minnow', 'dace', 'sweetfish', 'ricefish', 'moroko', 'bitterling', 'goby', ...NYMPHS, 'smelt', 'mosquitofish', 'goldenmoroko', 'rosybitterling', 'oilybitterling', 'fieldgudgeon', 'willowgudgeon', 'hotokeloach'], hunt: { from: 75, full: 50 }, damage: 35, schools: 0,
    life: { birth: 5, mature: 15, matureTime: 143, hunger: 0.23, brood: 3, cost: 46, rest: 240, graze: { rate: 1.6, until: 8, later: 0.12, eats: { benthos: 0.5, plankton: 0.3, algae: 0.2 }, fry: { plankton: 0.7, benthos: 0.3 } }, crowd: 15 },
  },
  {
    id: 'bass', kind: 'fish', name: 'ハス', gives: 'bite',
    note: '「へ」の字に裂けた大きな口で、ブルーギルまで丸呑みにする。腹が減ると、しつこく獲物を探し回る。',
    motion: 'swim', size: [24, 34], girth: [0.05, 0.09], population: 0, height: [6, 22],
    cruise: 3.1, burst: 22.5, style: 'chaser', sight: 18, alarm: 14, diet: ['earthworm', ...SHRIMPS, ...FROGS, 'minnow', 'dace', 'sweetfish', 'hunter', 'moroko', 'bitterling', 'fatminnow', 'redfin', 'smelt', 'rosybitterling', 'willowgudgeon', 'higai', 'wataka'], hunt: { from: 65, full: 42 }, damage: 42, schools: 0,
    life: { birth: 6.5, mature: 24, matureTime: 195, hunger: 0.2, brood: 2, cost: 45, rest: 240, graze: { rate: 1.6, until: 11, eats: { plankton: 1 } }, crowd: 1 },
  },
  {
    id: 'apex', kind: 'fish', name: 'カムルチー', gives: 'bite',
    note: 'ライギョとも呼ばれる、大きな肉食の魚。体に並ぶ黒い斑紋が見えたら、水草か岩陰へ。',
    motion: 'swim', size: [35, 50], girth: [0.07, 0.08], giant: 90, population: 2, height: [6, 18],
    cruise: 3, burst: 28.5, style: 'ambush', sight: 22, alarm: 14, diet: [...FROGS, 'bullfrog', ...CRAYFISHES, 'minnow', 'dace', 'sweetfish', 'hunter', 'bass', 'crucian', 'whitecrucian', 'loach', 'redfin', 'smelt', 'rosybitterling', 'fieldgudgeon', 'wataka', 'mudgudgeon', 'sleeper'], hunt: { from: 64, full: 40 }, damage: 50, schools: 0,
    life: { birth: 8, mature: 35, matureTime: 245, hunger: 0.18, brood: 2, cost: 37, rest: 228, graze: { rate: 1.6, until: 13, eats: { plankton: 0.6, benthos: 0.4 } }, crowd: 3 },
  },
  {
    id: 'wataka', kind: 'fish', name: 'ワタカ', gives: 'store',
    note: '小さな頭と大きな目、上を向いた口が目印。水面近くを群れで速く泳ぎ、水草をついばむ。魚は襲わない。',
    motion: 'swim', size: [18, 28], girth: [0.048, 0.106], population: 0, height: [14, 28],
    cruise: 3.1, burst: 25, style: 'swift', sight: 0, alarm: 11, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 4.5, mature: 18, matureTime: 150, hunger: 0.16, brood: 3, cost: 44, rest: 170, graze: { rate: 2, until: ALWAYS, eats: { algae: 0.75, plankton: 0.25 }, fry: { plankton: 0.8, algae: 0.2 } }, crowd: 1 },
  },
  {
    id: 'gigi', kind: 'fish', name: 'ギギ', gives: 'store',
    note: '深い二股の尾と、棘の立つ背びれ。昼は岩のすき間に隠れ、夜に小魚を襲う。ひれの棘には毒がある。',
    motion: 'swim', size: [15, 25], girth: [0.067, 0.072], giant: 30, population: 0, height: [2, 16], stance: 0.105, hugs: true, nocturnal: true, rests: { at: 'bed', share: 0.75 },
    cruise: 1.8, burst: 18, style: 'ambush', sight: 9, alarm: 7, diet: ['earthworm', ...SHRIMPS, 'goby', 'loach', 'mudgudgeon', 'pikegudgeon', ...NYMPHS], hunt: { from: 86, full: 58 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 15, matureTime: 150, hunger: 0.13, brood: 2, cost: 42, rest: 190, graze: { rate: 1.4, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'maruta', kind: 'fish', name: 'マルタ', gives: 'swim',
    note: 'ウグイの仲間で、ひと回り大きい。海から川へ上り、瀬に群れる。黒い背と朱の帯に染まるのは、産む支度ができたしるし。',
    motion: 'swim', size: [35, 50], girth: [0.07, 0.11], population: 0, height: [4, 22],
    cruise: 3.6, burst: 20.5, style: 'steady', sight: 0, alarm: 13, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 7, mature: 35, matureTime: 230, hunger: 0.17, brood: 3, cost: 44, rest: 210, graze: { rate: 1.9, until: ALWAYS, eats: { benthos: 1 }, fry: { plankton: 0.5, benthos: 0.5 } }, crowd: 1 },
  },
  {
    id: 'blackbream', kind: 'fish', name: 'クロダイ', gives: 'guard',
    note: '銀黒色の高い体に、鋭い背びれの棘。石や倒木のまわりで、カニを殻ごと噛み砕く。物陰を離れた所が狙いめ。',
    motion: 'swim', size: [30, 45], girth: [0.08, 0.18], giant: 60, population: 0, height: [3, 16],
    cruise: 2.6, burst: 19, style: 'steady', sight: 12, alarm: 13, diet: ['earthworm', ...SHRIMPS, 'redclawcrab', 'mittencrab'], hunt: { from: 88, full: 58 }, damage: 0, schools: 0,
    life: { birth: 7, mature: 30, matureTime: 215, hunger: 0.15, brood: 2, cost: 42, rest: 210, graze: { rate: 1.5, until: ALWAYS, eats: { benthos: 1 }, fry: { plankton: 0.5, benthos: 0.5 } }, crowd: 1, call: 60 },
  },
  {
    id: 'barbel', kind: 'fish', name: 'ニゴイ', gives: 'store',
    note: '長い鼻先と、口元の短いひげ。砂底に沿って泳ぎ、エビや虫を吸い込む。大きいがおとなしい。',
    motion: 'swim', size: [28, 42], girth: [0.07, 0.09], giant: 70, population: 0, height: [3, 10],
    cruise: 2.6, burst: 18, style: 'steady', sight: 9, alarm: 12, diet: ['earthworm', ...SHRIMPS, 'goby', 'loach', ...NYMPHS], hunt: { from: 88, full: 60 }, damage: 0, schools: 0,
    life: { birth: 7, mature: 28, matureTime: 210, hunger: 0.14, brood: 2, cost: 42, rest: 210, graze: { rate: 1.6, until: ALWAYS, eats: { benthos: 0.75, algae: 0.25 }, fry: { plankton: 0.5, benthos: 0.5 } }, crowd: 1, call: 60 },
  },
  {
    id: 'carp', kind: 'fish', name: 'コイ', gives: 'store',
    note: '分厚い体に、2対のひげ。水底の餌を吸いながら悠々と泳ぐ。育てば、いちばん食べごたえのある獲物。',
    motion: 'swim', size: [34, 50], girth: [0.08, 0.13], giant: 100, population: 2, height: [3, 12],
    cruise: 1.9, burst: 20.5, style: 'steady', sight: 0, alarm: 11, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 8, mature: 34, matureTime: 240, hunger: 0.13, brood: 2, cost: 40, rest: 230, graze: { rate: 1.8, until: ALWAYS, eats: { benthos: 0.6, detritus: 0.25, algae: 0.15 }, fry: { plankton: 0.7, benthos: 0.3 } }, crowd: 3, call: 60 },
  },
  {
    id: 'cherrysalmon', kind: 'fish', name: 'ヤマメ', gives: 'swim',
    note: '体に並ぶ、小判のような青い斑紋。渓流の淵で、流れてくる虫を待つ。警戒心が強く、素早い。',
    motion: 'swim', size: [15, 23], girth: [0.06, 0.11], population: 0, height: [5, 26],
    cruise: 3.2, burst: 22.5, style: 'swift', sight: 13, alarm: 14, diet: [...FALLEN, 'earthworm', 'marshshrimp', ...NYMPHS], hunt: { from: 88, full: 60 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 15, matureTime: 140, hunger: 0.18, brood: 2, cost: 43, rest: 180, graze: { rate: 1.8, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'amago', kind: 'fish', name: 'アマゴ', gives: 'swim',
    note: 'ヤマメによく似て、体に朱色の点が散る。滝を越えた、源流の淵にだけいる。',
    motion: 'swim', size: [15, 23], girth: [0.06, 0.1], population: 0, height: [5, 26],
    cruise: 3.2, burst: 22.5, style: 'swift', sight: 13, alarm: 14, diet: [...FALLEN, 'earthworm', 'marshshrimp', ...NYMPHS], hunt: { from: 88, full: 60 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 15, matureTime: 140, hunger: 0.18, brood: 2, cost: 43, rest: 180, graze: { rate: 1.8, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'dollyvarden', kind: 'fish', name: 'オショロコマ', gives: 'swim',
    note: '体側に散る朱色の点と、腹側のひれの白い縁が目印。いちばん上流の冷たい流れに、数匹だけがすむ。',
    motion: 'swim', size: [15, 23], girth: [0.06, 0.099], population: 0, height: [4, 24],
    cruise: 2.8, burst: 22.5, style: 'swift', sight: 12, alarm: 12, diet: [...FALLEN, 'earthworm', 'marshshrimp', 'cobaltgoby', 'sculpin', ...NYMPHS], hunt: { from: 86, full: 58 }, damage: 0, schools: 0,
    life: { birth: 4, mature: 15, matureTime: 145, hunger: 0.17, brood: 2, cost: 43, rest: 185, graze: { rate: 1.8, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'char', kind: 'fish', name: 'イワナ', gives: 'bite',
    note: '暗い体に、白い点が散る。渓流の岩陰に構え、サワガニも小魚も丸呑みにする。小さいうちは近寄らないこと。',
    motion: 'swim', size: [20, 30], girth: [0.06, 0.1], population: 0, height: [3, 20],
    cruise: 2.6, burst: 26.5, style: 'swift', sight: 13, alarm: 12, diet: [...FALLEN, 'earthworm', 'marshshrimp', 'streamcrab', 'minnow', 'dace', 'fatminnow', 'goby', ...NYMPHS, 'cobaltgoby', 'sculpin'], hunt: { from: 74, full: 50 }, damage: 32, schools: 0,
    life: { birth: 5, mature: 20, matureTime: 180, hunger: 0.18, brood: 2, cost: 43, rest: 220, graze: { rate: 1.6, until: 12, later: 0.09, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'kokanee', kind: 'fish', name: 'ヒメマス', gives: 'swim',
    note: '黒い点のない銀色の体と、深い二股の尾が目印。湖の深みを泳ぎ、育つと体が紅く頭が緑になるものもいる。',
    motion: 'swim', size: [22, 35], girth: [0.055, 0.1], population: 0, height: [4, 20],
    cruise: 3.3, burst: 28.5, style: 'swift', sight: 14, alarm: 13, diet: ['mayfly', 'smelt', 'willowgudgeon'], hunt: { from: 82, full: 56 }, damage: 0, schools: 0,
    life: { birth: 5.5, mature: 22, matureTime: 180, hunger: 0.17, brood: 2, cost: 43, rest: 200, graze: { rate: 1.9, until: ALWAYS, eats: { plankton: 0.9, benthos: 0.1 }, fry: { plankton: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'rainbowtrout', kind: 'fish', name: 'ニジマス', gives: 'bite',
    note: '体の横を走る、桃色の帯。瀬の下で流れに乗り、虫にも小魚にも勢いよく飛びかかる。',
    motion: 'swim', size: [28, 42], girth: [0.06, 0.11], giant: 70, population: 0, height: [6, 24],
    cruise: 3.4, burst: 25, style: 'chaser', sight: 17, alarm: 14, diet: [...FALLEN, 'earthworm', ...SHRIMPS, ...FROGS, 'minnow', 'dace', 'sweetfish', 'redfin', ...NYMPHS, 'smelt', 'willowgudgeon', 'cobaltgoby', 'kokanee'], hunt: { from: 68, full: 44 }, damage: 42, schools: 0,
    life: { birth: 7, mature: 28, matureTime: 215, hunger: 0.18, brood: 2, cost: 43, rest: 240, graze: { rate: 1.6, until: 13, later: 0.09, eats: { benthos: 0.8, plankton: 0.2 }, fry: { benthos: 0.5, plankton: 0.5 } }, crowd: 1, call: 60 },
  },
  {
    id: 'mullet', kind: 'fish', name: 'ボラ', gives: 'store',
    note: '平たい頭の、銀色の大きな魚。群れで泥の底の藻を吸い、時々、水面から高く跳ぶ。落ちてくる所で待ってみよう。',
    motion: 'swim', size: [35, 55], girth: [0.08, 0.1], giant: 80, population: 0, height: [3, 24], leaps: 45,
    cruise: 3, burst: 21, style: 'steady', sight: 0, alarm: 13, diet: [], hunt: null, damage: 0, schools: 0,
    life: { birth: 7, mature: 35, matureTime: 235, hunger: 0.14, brood: 3, cost: 43, rest: 210, graze: { rate: 1.9, until: ALWAYS, eats: { algae: 0.55, detritus: 0.45 }, fry: { plankton: 0.8, algae: 0.2 } }, crowd: 1 },
  },
  {
    id: 'eel', kind: 'fish', name: 'ウナギ', gives: 'store',
    note: 'ひものように長い体。昼も夜も水底に伏せ、エビやザリガニを探して這うように泳ぐ。',
    motion: 'swim', size: [34, 50], girth: [0.03, 0.03], giant: 100, population: 0, height: [2, 10], stance: 0.045, hugs: true, rests: { at: 'bed', share: 0.8 },
    cruise: 1.6, burst: 9, style: 'gentle', sight: 9, alarm: 9, diet: ['earthworm', ...SHRIMPS, ...CRAYFISHES, 'tadpole', 'goby', 'mahaze', 'loach', 'stoneflynymph', 'cobaltgoby', 'biringo', 'mudgudgeon'], hunt: { from: 88, full: 58 }, damage: 0, schools: 0,
    life: { birth: 7, mature: 34, matureTime: 230, hunger: 0.11, brood: 2, cost: 40, rest: 230, graze: { rate: 0.5, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'swampeel', kind: 'fish', name: 'タウナギ', gives: 'store',
    note: '赤褐色の細長い体に、ひれが見当たらない。昼は田んぼや沼の泥底にひそみ、時々水面へ息をしに上がる。',
    motion: 'swim', size: [35, 55], girth: [0.025, 0.027], giant: 80, population: 0, height: [2, 16], breath: 65, stance: 0.03, hugs: true, nocturnal: true, rests: { at: 'bed', share: 0.85 },
    cruise: 1.4, burst: 9, style: 'gentle', sight: 9, alarm: 8, diet: ['earthworm', ...SHRIMPS, ...CRAYFISHES, 'tadpole', 'pondfrog', 'ricefish', 'mosquitofish', 'goldenmoroko', 'fieldgudgeon', 'loach'], hunt: { from: 86, full: 56 }, damage: 0, schools: 0,
    life: { birth: 7, mature: 35, matureTime: 235, hunger: 0.11, brood: 2, cost: 40, rest: 230, graze: { rate: 0.6, until: ALWAYS, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'catfish', kind: 'fish', name: 'ナマズ', gives: 'bite',
    note: '平たい大きな頭に、長いひげ。濁った水底に伏せて待ち、通りかかった魚を一息に吸い込む。',
    motion: 'swim', size: [34, 50], girth: [0.07, 0.09], giant: 70, population: 2, height: [2, 14], stance: 0.12, hugs: true, nocturnal: true, rests: { at: 'bed', share: 0.8 },
    cruise: 1.7, burst: 28, style: 'ambush', sight: 14, alarm: 10, diet: [...SHRIMPS, ...CRAYFISHES, ...FROGS, 'minnow', 'sweetfish', 'hunter', 'moroko', 'bitterling', 'loach', 'goby', 'mahaze', 'crucian', 'smelt', 'fieldgudgeon', 'goldenmoroko', 'rosybitterling', 'mosquitofish', 'mudgudgeon', 'higai', 'pikegudgeon', 'sleeper', 'wataka'], hunt: { from: 66, full: 42 }, damage: 46, schools: 0,
    life: { birth: 8, mature: 34, matureTime: 240, hunger: 0.13, brood: 2, cost: 38, rest: 230, graze: { rate: 1.6, until: 13, eats: { benthos: 1 } }, crowd: 3, call: 60 },
  },
  {
    id: 'seabass', kind: 'fish', name: 'スズキ', gives: 'bite',
    note: '銀色の大きな体と、しゃくれた下あご。小魚の群れに、離れた所から一気に突っ込む。河口の開けた所では、気を抜かないこと。',
    motion: 'swim', size: [50, 80], girth: [0.06, 0.1], giant: 100, population: 0, height: [5, 25],
    cruise: 3.6, burst: 32, style: 'chaser', sight: 22, alarm: 14, diet: [...SHRIMPS, 'gizzardshad', 'mullet', 'halfbeak', 'mahaze', 'minnow', 'redfin', 'ponyfish', 'biringo'], hunt: { from: 64, full: 40 }, damage: 52, schools: 0,
    life: { birth: 10, mature: 50, matureTime: 290, hunger: 0.17, brood: 2, cost: 37, rest: 240, graze: { rate: 1.6, until: 23, eats: { benthos: 0.6, plankton: 0.4 } }, crowd: 1, call: 60 },
  },
  {
    id: 'taimen', kind: 'fish', name: 'イトウ', gives: 'bite',
    note: '幻とも呼ばれる、大きなサケの仲間。川の深みをゆっくり巡り、自分の半分ほどの魚まで襲う。',
    motion: 'swim', size: [38, 50], girth: [0.06, 0.09], giant: 110, population: 0, height: [4, 18],
    cruise: 3, burst: 29, style: 'chaser', sight: 21, alarm: 14, diet: ['bullfrog', 'minnow', 'sweetfish', 'hunter', 'bass', 'redfin', 'crucian', 'whitecrucian', 'cherrysalmon', 'smelt', 'mullet', 'gizzardshad', 'halfbeak', 'maruta', 'willowgudgeon', 'higai', 'wataka', 'kokanee'], hunt: { from: 64, full: 40 }, damage: 52, schools: 0,
    life: { birth: 8, mature: 38, matureTime: 250, hunger: 0.17, brood: 2, cost: 37, rest: 230, graze: { rate: 1.6, until: 13, eats: { benthos: 1 } }, crowd: 1, call: 60 },
  },
  {
    id: 'lakecatfish', kind: 'fish', name: 'ビワコオオナマズ', gives: 'bite',
    note: 'しゃくれた大口と、紫に光る青黒い体。夜の沖を泳ぎ回り、大きな魚まで襲う湖のヌシ。沖へ出る前に、影を探すこと。',
    motion: 'swim', size: [70, 95], girth: [0.073, 0.08], giant: 120, population: 0, height: [3, 22], stance: 0.115, nocturnal: true, rests: { at: 'bed', share: 0.3 },
    cruise: 2.8, burst: 32, style: 'ambush', sight: 22, alarm: 14, diet: [...SHRIMPS, 'smelt', 'willowgudgeon', 'wataka', 'minnow', 'moroko', 'redfin', 'higai', 'crucian', 'whitecrucian', 'hunter', 'bass', 'rainbowtrout', 'kokanee'], hunt: { from: 62, full: 38 }, damage: 64, schools: 0,
    life: { birth: 13, mature: 70, matureTime: 340, hunger: 0.13, brood: 2, cost: 37, rest: 270, graze: { rate: 1.6, until: 30, eats: { benthos: 0.6, plankton: 0.4 } }, crowd: 1, call: 60 },
  },
  {
    id: 'akame', kind: 'fish', name: 'アカメ', gives: 'bite',
    note: '暗がりで赤く光る目と、盛り上がった背。河口の深みの物陰で待ち、通りかかった魚を水ごと吸い込む。河口でいちばん大きな魚。',
    motion: 'swim', size: [60, 90], girth: [0.07, 0.14], giant: 130, population: 0, height: [3, 14],
    cruise: 2.4, burst: 32, style: 'ambush', sight: 20, alarm: 14, diet: [...SHRIMPS, 'redclawcrab', 'mittencrab', 'mullet', 'gizzardshad', 'blackbream', 'redfin', 'crucian', 'minnow', 'ponyfish'], hunt: { from: 62, full: 38 }, damage: 62, schools: 0,
    life: { birth: 12, mature: 60, matureTime: 330, hunger: 0.14, brood: 2, cost: 37, rest: 260, graze: { rate: 1.6, until: 28, eats: { benthos: 0.6, plankton: 0.4 } }, crowd: 1, call: 60 },
  },
];

export function speciesOf(id: SpeciesId): Species {
  return SPECIES.find((s) => s.id === id)!;
}
