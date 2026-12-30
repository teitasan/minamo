import { ABURABOTE } from './aburabote/skin';
import { ABURAHAYA } from './aburahaya/skin';
import { ABURAZEMI } from './aburazemi/skin';
import { AKAME } from './akame/skin';
import { AKATEGANI } from './akategani/skin';
import { AKAZA } from './akaza/skin';
import { AKIAKANE } from './akiakane/skin';
import { AMAGAERU } from './amagaeru/skin';
import { AMAGO } from './amago/skin';
import { AMENBO } from './amenbo/skin';
import { AYU } from './ayu/skin';
import { BARATANAGO } from './baratanago/skin';
import { BIRINGO } from './biringo/skin';
import { BIWAKOONAMAZU } from './biwakoonamazu/skin';
import { BLUEGILL } from './bluegill/skin';
import { BORA } from './bora/skin';
import { CRAYFISH } from './crayfish/skin';
import { DOJO } from './dojo/skin';
import { DONKO } from './donko/skin';
import { GENGORO } from './gengoro/skin';
import { GIGI } from './gigi/skin';
import { GINBUNA } from './ginbuna/skin';
import { HASU } from './hasu/skin';
import { HERABUNA } from './herabuna/skin';
import { HIGURASHI } from './higurashi/skin';
import { HIIRAGI } from './hiiragi/skin';
import { HIMEMASU } from './himemasu/skin';
import { HONMOROKO } from './honmoroko/skin';
import { HOTARU } from './hotaru/skin';
import { HOTOKEDOJO } from './hotokedojo/skin';
import { IMORI } from './imori/skin';
import { ITOU } from './itou/skin';
import { ITOYO } from './itoyo/skin';
import { IWANA } from './iwana/skin';
import { KADAYASHI } from './kadayashi/skin';
import { KAGERO } from './kagero/skin';
import { KAJIKA } from './kajika/skin';
import { KAMATSUKA } from './kamatsuka/skin';
import { KAMURUCHI } from './kamuruchi/skin';
import { KASUMISANSHO } from './kasumisansho/skin';
import { KAWABATAMOROKO } from './kawabatamoroko/skin';
import { KAWAGERA } from './kawagera/skin';
import { KAWAHIGAI } from './kawahigai/skin';
import { KAWAMUTSU } from './kawamutsu/skin';
import { KOI } from './koi/skin';
import { KONOSHIRO } from './konoshiro/skin';
import { KURODAI } from './kurodai/skin';
import { KUSAFUGU } from './kusafugu/skin';
import { KUSAGAME } from './kusagame/skin';
import { MAHAZE } from './mahaze/skin';
import { MARUTA } from './maruta/skin';
import { MEDAKA } from './medaka/skin';
import { MIDORIGAME } from './midorigame/skin';
import { MIMIZU } from './mimizu/skin';
import { MOKUZUGANI } from './mokuzugani/skin';
import { MOTSUGO } from './motsugo/skin';
import { NAMAZU } from './namazu/skin';
import { NIGOI } from './nigoi/skin';
import { NIHONZARIGANI } from './nihonzarigani/skin';
import { NIJIMASU } from './nijimasu/skin';
import { NUMAEBI } from './numaebi/skin';
import { OIKAWA } from './oikawa/skin';
import { ONIYANMA } from './oniyanma/skin';
import { OSANSHO } from './osansho/skin';
import { OSHOROKOMA } from './oshorokoma/skin';
import { OTAMAJAKUSHI } from './otamajakushi/skin';
import { OYANIRAMI } from './oyanirami/skin';
import type { View } from './portraits';
import { RURIYOSHINOBORI } from './ruriyoshinobori/skin';
import { SAWAGANI } from './sawagani/skin';
import { SAYORI } from './sayori/skin';
import type { Plan } from './shoal';
import { SHORYOBATTA } from './shoryobatta/skin';
import type { SpeciesId } from './species';
import { SUJIEBI } from './sujiebi/skin';
import { SUPPON } from './suppon/skin';
import { SUZUKI } from './suzuki/skin';
import { TAGAME } from './tagame/skin';
import { TAMOROKO } from './tamoroko/skin';
import { TANAGO } from './tanago/skin';
import { TANIGAWA } from './tanigawa/skin';
import { TAUNAGI } from './taunagi/skin';
import { TENAGAEBI } from './tenagaebi/skin';
import { TONOSAMABATTA } from './tonosamabatta/skin';
import { TONOSAMAGAERU } from './tonosamagaeru/skin';
import { TSUCHIFUKI } from './tsuchifuki/skin';
import { UGUI } from './ugui/skin';
import { UNAGI } from './unagi/skin';
import { USHIGAERU } from './ushigaeru/skin';
import { WAKASAGI } from './wakasagi/skin';
import { WANIGAME } from './wanigame/skin';
import { WATAKA } from './wataka/skin';
import { YAMAME } from './yamame/skin';
import { YOSHINOBORI } from './yoshinobori/skin';

/** 種ごとの見た目。作り方は docs/fish-modeling.md */
export const PLANS: Readonly<Record<SpeciesId, Plan>> = {
  insect: TONOSAMABATTA,
  cicada: ABURAZEMI,
  eveningcicada: HIGURASHI,
  acrida: SHORYOBATTA,
  darter: AKIAKANE,
  goldenring: ONIYANMA,
  mayfly: KAGERO,
  firefly: HOTARU,
  strider: AMENBO,
  earthworm: MIMIZU,
  divingbeetle: GENGORO,
  waterbug: TAGAME,
  mayflynymph: TANIGAWA,
  stoneflynymph: KAWAGERA,
  marshshrimp: NUMAEBI,
  prawn: SUJIEBI,
  crayfish: CRAYFISH,
  nativecrayfish: NIHONZARIGANI,
  streamcrab: SAWAGANI,
  mittencrab: MOKUZUGANI,
  redclawcrab: AKATEGANI,
  treefrog: AMAGAERU,
  pondfrog: TONOSAMAGAERU,
  bullfrog: USHIGAERU,
  tadpole: OTAMAJAKUSHI,
  pondturtle: KUSAGAME,
  slider: MIDORIGAME,
  softshell: SUPPON,
  alligatorsnapper: WANIGAME,
  newt: IMORI,
  salamander: KASUMISANSHO,
  giantsalamander: OSANSHO,
  shrimp: TENAGAEBI,
  minnow: OIKAWA,
  dace: KAWAMUTSU,
  sweetfish: AYU,
  hunter: BLUEGILL,
  bass: HASU,
  apex: KAMURUCHI,
  ricefish: MEDAKA,
  smelt: WAKASAGI,
  moroko: MOTSUGO,
  bitterling: TANAGO,
  fatminnow: ABURAHAYA,
  redfin: UGUI,
  goby: YOSHINOBORI,
  loach: DOJO,
  crucian: GINBUNA,
  whitecrucian: HERABUNA,
  barbel: NIGOI,
  carp: KOI,
  rainbowtrout: NIJIMASU,
  cherrysalmon: YAMAME,
  taimen: ITOU,
  catfish: NAMAZU,
  eel: UNAGI,
  amago: AMAGO,
  char: IWANA,
  seabass: SUZUKI,
  akame: AKAME,
  mullet: BORA,
  blackbream: KURODAI,
  maruta: MARUTA,
  gizzardshad: KONOSHIRO,
  halfbeak: SAYORI,
  mahaze: MAHAZE,
  puffer: KUSAFUGU,
  mosquitofish: KADAYASHI,
  goldenmoroko: KAWABATAMOROKO,
  stickleback: ITOYO,
  rosybitterling: BARATANAGO,
  oilybitterling: ABURABOTE,
  fieldgudgeon: TAMOROKO,
  willowgudgeon: HONMOROKO,
  higai: KAWAHIGAI,
  ponyfish: HIIRAGI,
  biringo: BIRINGO,
  cobaltgoby: RURIYOSHINOBORI,
  sculpin: KAJIKA,
  torrentcatfish: AKAZA,
  hotokeloach: HOTOKEDOJO,
  mudgudgeon: TSUCHIFUKI,
  pikegudgeon: KAMATSUKA,
  eyespotperch: OYANIRAMI,
  sleeper: DONKO,
  gigi: GIGI,
  wataka: WATAKA,
  dollyvarden: OSHOROKOMA,
  kokanee: HIMEMASU,
  swampeel: TAUNAGI,
  lakecatfish: BIWAKOONAMAZU,
};

/** 図鑑で、真横から見ると形が分かりにくい種 */
export const VIEWS: Partial<Record<SpeciesId, View>> = {
  cicada: [0.5, 0.5, 0.85],
  eveningcicada: [0.5, 0.5, 0.85],
  acrida: [0.25, 0.25, 0.9],
  darter: [0.5, 0.5, 0.65],
  goldenring: [0.5, 0.5, 0.65],
  mayfly: [0, 0, 0.8, 0.1],
  firefly: [0.3, -0.4, 1],
  strider: [0.5, 0.7, 0.45],
  divingbeetle: [0.5, 0.35, 0.95],
  waterbug: [0.4, 0.6, 0.82, -0.06],
  mayflynymph: [0.5, 0.6, 0.85],
  stoneflynymph: [0.5, 0.6, 0.85],
  crayfish: [0.35, 0.5, 0.74, -0.14],
  nativecrayfish: [0.3, 0.4, 0.85, -0.05],
  streamcrab: [0.9, 0.5, 1.1],
  mittencrab: [0.9, 0.5, 1.1],
  redclawcrab: [0.9, 0.5, 1.1],
  treefrog: [0.5, 0.3, 0.68, 0.16],
  pondfrog: [0.5, 0.3, 0.68, 0.16],
  bullfrog: [0.5, 0.3, 0.68, 0.16],
  tadpole: [0.25, 0.1, 1.05],
  earthworm: [0.4, 0.5, 1.1],
  pondturtle: [0.3, 0.2, 1.05],
  slider: [0.3, 0.2, 1.05],
  softshell: [0.4, 0.4, 1.05],
  alligatorsnapper: [0.35, 0.25, 0.92, 0.14],
  newt: [0.25, 0.15, 1.15],
  salamander: [0.25, 0.3, 1.15],
  giantsalamander: [0.3, 0.35, 1.15],
};
