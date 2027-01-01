/** 調整する数値。長さは 1 = 10cm、体長（size）は cm、時間は秒。 */
export const CONFIG = {
  world: {
    width: 120,
    depth: 120,
    waterLevel: 30,
    fogColor: 0x25808a,
    fogDensity: 0.025,
    /** 水から遠い陸の高さ */
    landHeight: 60,
  },
  /** 川の形は world/river/plan.ts。ここには、置く場所と流れの速さを書く */
  river: {
    /** 池の入り江の口の前の、川の真ん中 */
    center: [205, 0],
    /** 滝と早瀬の、水面の流れの速さ。10cmの魚の泳ぎは 7、ダッシュは 14.5 */
    fallFlow: 16,
    runFlow: 8.5,
    /**
     * 大滝の泡立つ水の、つかみにくさ（0〜1）。尾びれが空を切り、体も支えられずに落ちる。
     * 小さいと、跳ぶ力がなくても、落ちる水の中を泳いで登れてしまう
     */
    froth: 0.6,
    /** 淵の、一番緩い流れ */
    stillest: 0.7,
  },
  /** 流れの緩む所。水底と岩のそば、水草の中に残る流れの割合と、緩みが届く距離。carry は体が流れに乗る早さ */
  current: { floorShelter: 0.35, floorReach: 4, rockShelter: 0.2, rockReach: 3, weedShelter: 0.15, pondDeep: 0.25, carry: 4 },
  size: {
    /** 相手よりこの倍率以上大きければ一口で食べられる */
    swallowRatio: 1.25,
    playerStart: 5,
  },
  /** 育ち方。上限に近づくほど緩やかになり、満腹なほど速い */
  growth: {
    /** 生き物は、満腹度がこれ以下だと育たない。満タンのときに一番速く育つ。プレイヤーには境目がない（vitals.thrivePower） */
    fedAt: 60,
    /** プレイヤーの体長の上限と、満腹のまま peak まで育つのにかかる秒数 */
    playerLimit: 70,
    playerPeak: 62.5,
    playerTime: 840,
    /** 生き物が育ちきる体長の、個体差の下限。種のふつうの最大に対する割合 */
    adult: 0.84,
    /** 体長に対する速さの伸びと、その上限。種の平均の体長を 1 とする */
    speedGrowth: 0.4,
    maxSpeed: 1.15,
  },
  energy: {
    cap: 100,
    /** 満腹度が減る速さ（毎秒） */
    hungerPerSecond: 0.6,
    recoverPerSecond: 12,
    /** 自分と同じ大きさの獲物を食べたときに戻る満腹度 */
    mealRestore: 60,
    /** プレイヤーの腹の膨れ方にかける、大きさの比の指数。大きいほど小物では腹が膨れない */
    mealPower: 1.5,
    /** 息切れが解ける現在値 */
    exhaustionRelease: 20,
    /** 水草の中でじっとしているときの、スタミナの戻りと、傷の治りの速さの倍率 */
    hiddenRest: 2.5,
  },
  /** プレイヤーの体力と満腹度。上限と、減る速さ、スタミナの戻る速さは energy と同じ */
  vitals: {
    /** 腹が空になってから、満タンの体力が尽きるまでの秒数 */
    starveTime: 60,
    /** 満腹のときの、体力の戻る速さ（毎秒） */
    healPerSecond: 0.7,
    /** 腹が減ったときの、育つ速さと傷の治る速さの落ち方。大きいほど、満腹を保つ値打ちが上がる */
    thrivePower: 1.5,
    /** 食べごたえに数える、体長の比の上限。弱らせて食べた大物で、桁外れに膨れないようにする */
    largestMeal: 1.3,
    /** 毒に当たって動きが鈍る秒数と、その間の速さの割合 */
    numbTime: 10,
    numbSpeed: 0.6,
  },
  /** 食べたときの、満腹度の伸ばし方。見た目だけで、効き目はすぐに出る */
  gauge: {
    /** 食べてから伸び始めるまでの秒数 */
    hold: 0.35,
    /** 伸びる速さ（毎秒）と、残りが多いほど速くする割合 */
    growSpeed: 28,
    growEase: 2.5,
    /** 伸びた分の光が消えるまでの秒数 */
    fade: 0.9,
  },
  /** 距離と速さは体長10cmのときの値 */
  bite: {
    cost: 8,
    /** 次に噛みつけるまでの秒数 */
    cooldown: 0.5,
    /** 早めに押した分を覚えておく秒数 */
    buffer: 0.25,
    /** 飛びかかる速さと、相手へ吸い付きながら口を開けている秒数 */
    lungeSpeed: 20,
    lungeTime: 0.25,
    /** 飛びかかった勢いを殺す水の抵抗。速さの2乗に比例し、速いほど強く、遅くなるほど緩やかに効く */
    lungeDrag: 0.35,
    /** 飛びかかれる距離と、体長に対する伸び。逃げる相手にも届くよう、進む距離より短くする */
    range: 1.7,
    rangeGrowth: 0.5,
    /** 狙える範囲。正面から35度まで */
    coneCosine: Math.cos((35 * Math.PI) / 180),
    /** 体長の比がこれ以下の相手には、必ず逃げられる */
    escapeRatio: 0.8,
    /** 逃げられても相手のHPを削る量。同じ体長のときの値と、体長の比にかかる指数。指数が大きいほど、大きな相手に歯が立たない */
    damage: 35,
    damagePower: 1.5,
    /** 相手のHPがこれを切ると、減った割合だけ小さな相手として扱う。空腹なだけの魚が食べやすくならない値にする */
    weakBelow: 60,
    /** 逃げられた相手が傷ついている秒数と、damage だけ削られたときの、その間の速さ */
    woundTime: 5,
    woundSlow: 0.6,
    /** 噛みついたとき、この距離にいる同じ種の仲間が散る */
    startleRange: 7,
  },
  /** 噛みつくときの主人公の動き。見た目だけで、判定には影響しない。時間は秒 */
  strike: {
    /** 尾で蹴る速さ（体長10cmのとき、ラジアン毎秒）と、振れ幅（全力で泳ぐときを 1 とする）。速く何度も振らず、大きくひと振りする */
    beat: 14,
    sweep: 1.7,
    /** 蹴り続ける時間と、収まるまでの時間。息切れして飛び出せないときの蹴りの強さ */
    kickTime: 0.16,
    kickFade: 0.34,
    weakKick: 0.35,
    /** 口が開ききるまでの時間、獲物に届いてから閉じ始めるまでの時間、閉じきるまでの時間 */
    openTime: 0.08,
    hold: 0.05,
    shutTime: 0.1,
    /** のどが口に遅れて下がる時間と、元に戻るまでの時間 */
    throatLag: 0.035,
    throatFall: 0.2,
    /** 口が閉じ始めてからえらが開き始めるまでの時間と、開く、開いたまま、閉じるのにかかる時間 */
    gillLag: 0.02,
    gillTime: 0.08,
    gillHold: 0.06,
    gillFall: 0.26,
    /** ひれを張って止まる時間 */
    brakeTime: 0.28,
    /** 食べた獲物が口の奥へ消えるまでの時間 */
    swallowTime: 0.1,
  },
  /**
   * 尾の振り（creatures/swing.ts）。見た目に効く。速さは体長10cmのときの値で、大きい魚ほどゆっくりにする。
   * calm はふだん尾を振る速さ（ゆっくり, 全力、毎秒ラジアン）、burst は力を込めて振る速さ。strokes は力を込めて振る回数（片側を1回と数える）と、
   * coast はそのあと惰性で進む秒数（急ぎ始め, 全力）。vary はそのばらつき。deep・strike・slack は、急ぐとき、噛みつくとき、惰性の間の振りの深さ。
   * gather は力が乗る速さ、relax は惰性に移って振れ幅が縮む速さ、fade は波がゆっくりになる速さ、settle はふだんの振りに戻る速さ（毎秒）。
   * from はこれより急ぐと蹴って進む境目、surge は速さの伸び縮み、fin は胸びれと背びれが動く速さ
   */
  swing: {
    calm: [4, 24], burst: 26, strokes: [2, 4], coast: [0.55, 0.34], vary: 0.2, deep: 0.6, strike: 1.1, slack: -0.75,
    gather: 16, relax: 10, fade: 4, settle: 3, from: 0.3, surge: 0.22, fin: 5.2,
  },
  /**
   * カメ、イモリ、サンショウウオの足と尾（creatures/limbs.ts）。見た目と、歩く速さに効く。
   * lift は水底からどれだけ離れると泳ぎに移るか（体長に対する割合）、rush は歩く速さの何倍から泳ぐか。launch と land は、泳ぎと歩きへ移る速さ（毎秒）。
   * gather は力の乗る速さ、short はゆっくり歩くときの歩幅の割合、arm はその場で回るときに足が動く半径。
   * idle は水中で止まっている間に足を動かす回数（毎秒、体長10cmのとき）。hop より遠い行き先へは、水底から hover だけ浮いて泳ぐ（どちらも体長の倍率）。
   * 水底で暮らす種は、dash 秒ほど泳いでは底に降り、pause 秒ほどとどまる（最短, 最長）。still はそのうち、足を止めている割合。walk が crawl 以上の種は、ふだんは泳がない。
   * look は、曲がる前に首を行き先へ向ける速さ（毎秒）
   *
   * pivot は水底へ下りる途中で壁に行き当たり、進めないときに、足で掻いて向きを変える速さの上限（毎秒ラジアン）。
   * kinds の walk は泳ぐ速さに対する歩く速さ、stride はひと歩きで進む長さ（体長に対する割合）、duty は足が水底に着いている割合、
   * reach は水中でひと掻きに進む長さ（体長に対する割合）、top は掻く回数の上限（毎秒、体長10cmのとき）、swerve は向きを変える速さ（魚に対する割合）
   */
  limbs: {
    lift: [0.05, 0.22], rush: [1.3, 1.9], launch: 7, land: 4, gather: 6, short: 0.45, arm: 0.15, idle: 0.35, hop: 5, hover: 0.25, dash: [1.5, 4], pause: [2, 7], still: 0.5, crawl: 0.7, look: 5, pivot: 0.3,
    kinds: {
      pondturtle: { walk: 0.45, stride: 0.26, duty: 0.62, reach: 1, top: 2.6, swerve: 0.5 },
      slider: { walk: 0.45, stride: 0.26, duty: 0.62, reach: 1, top: 2.6, swerve: 0.5 },
      softshell: { walk: 0.55, stride: 0.26, duty: 0.6, reach: 1.1, top: 3, swerve: 0.6 },
      alligatorsnapper: { walk: 0.85, stride: 0.26, duty: 0.66, reach: 0.9, top: 2.4, swerve: 0.4 },
      newt: { walk: 0.42, stride: 0.26, duty: 0.56, reach: 0.7, top: 4, swerve: 0.9 },
      salamander: { walk: 0.45, stride: 0.26, duty: 0.56, reach: 0.7, top: 4, swerve: 0.9 },
      giantsalamander: { walk: 0.8, stride: 0.22, duty: 0.56, reach: 0.4, top: 4, swerve: 1 },
    },
  },
  /** 主人公のほかの生き物の、食べる動き。見た目に効く。時間は秒 */
  feeding: {
    /**
     * 種ごとの、獲物の食べ方。
     * coilTime と coil は飛び出す前に体を溜める時間と深さ、open・hold・close は口を開く、開いたまま、閉じる時間。
     * brake はひれを張って止まる強さ、chews は飲み込むまでに口を動かす回数、shakes と shake は首を振る回数と角度
     */
    habits: {
      // 群れから飛び出してついばむ
      minnow: { coilTime: 0, coil: 0, open: 0.06, hold: 0.03, close: 0.07, brake: 0, chews: 2, shakes: 0, shake: 0 },
      // 小魚をくわえたまま泳ぎ抜ける
      dace: { coilTime: 0, coil: 0, open: 0.07, hold: 0.04, close: 0.08, brake: 0.15, chews: 3, shakes: 0, shake: 0 },
      sweetfish: { coilTime: 0, coil: 0, open: 0.07, hold: 0.03, close: 0.08, brake: 0, chews: 1, shakes: 0, shake: 0 },
      // 獲物の前でひれを張って止まり、突き出した口で吸い込む。その場でもぐもぐと噛む
      hunter: { coilTime: 0, coil: 0, open: 0.08, hold: 0.06, close: 0.11, brake: 1, chews: 5, shakes: 0, shake: 0 },
      // 追いついた勢いのまま大口で襲い、走り抜けながら飲み込む
      bass: { coilTime: 0.12, coil: 0.35, open: 0.11, hold: 0.07, close: 0.12, brake: 0, chews: 2, shakes: 0, shake: 0 },
      // 体を S の字に溜めて一気に飛び出し、くわえると首を振って身をひねる
      apex: { coilTime: 0.3, coil: 1, open: 0.12, hold: 0.08, close: 0.1, brake: 0, chews: 2, shakes: 2, shake: 0.2 },
      // 流れてきた虫へ飛び出す
      fatminnow: { coilTime: 0, coil: 0, open: 0.06, hold: 0.03, close: 0.08, brake: 0.1, chews: 2, shakes: 0, shake: 0 },
      redfin: { coilTime: 0, coil: 0, open: 0.07, hold: 0.04, close: 0.09, brake: 0.1, chews: 3, shakes: 0, shake: 0 },
      cherrysalmon: { coilTime: 0.06, coil: 0.25, open: 0.06, hold: 0.04, close: 0.08, brake: 0, chews: 1, shakes: 0, shake: 0 },
      amago: { coilTime: 0.06, coil: 0.25, open: 0.06, hold: 0.04, close: 0.08, brake: 0, chews: 1, shakes: 0, shake: 0 },
      char: { coilTime: 0.12, coil: 0.45, open: 0.08, hold: 0.06, close: 0.1, brake: 0.3, chews: 2, shakes: 1, shake: 0.18 },
      rainbowtrout: { coilTime: 0.1, coil: 0.35, open: 0.09, hold: 0.06, close: 0.1, brake: 0, chews: 2, shakes: 1, shake: 0.16 },
      // 水底の餌の前で止まり、口を伸ばして吸い込む
      goby: { coilTime: 0.05, coil: 0.2, open: 0.06, hold: 0.04, close: 0.08, brake: 0.9, chews: 3, shakes: 0, shake: 0 },
      // 止まらず、水底の餌を吸い込みながら泳ぎ抜ける
      barbel: { coilTime: 0, coil: 0, open: 0.09, hold: 0.07, close: 0.12, brake: 0.2, chews: 5, shakes: 0, shake: 0 },
      // くわえて、体ごとひねる
      eel: { coilTime: 0.12, coil: 0.5, open: 0.07, hold: 0.05, close: 0.08, brake: 0.5, chews: 2, shakes: 3, shake: 0.24 },
      // 大口を一気に開け、水ごと吸い込む
      catfish: { coilTime: 0.18, coil: 0.6, open: 0.08, hold: 0.09, close: 0.11, brake: 0.7, chews: 2, shakes: 1, shake: 0.2 },
      taimen: { coilTime: 0.22, coil: 0.7, open: 0.12, hold: 0.08, close: 0.11, brake: 0, chews: 2, shakes: 2, shake: 0.26 },
      // 離れた所から走り込み、大口で吸い込みながら泳ぎ抜ける
      seabass: { coilTime: 0.1, coil: 0.35, open: 0.1, hold: 0.07, close: 0.11, brake: 0, chews: 2, shakes: 1, shake: 0.18 },
      // 物陰で溜めて飛び出し、水ごと吸い込む
      akame: { coilTime: 0.3, coil: 0.7, open: 0.09, hold: 0.09, close: 0.1, brake: 0.5, chews: 2, shakes: 1, shake: 0.2 },
      // 獲物の前で止まり、強い歯で何度も噛み砕く
      blackbream: { coilTime: 0, coil: 0, open: 0.08, hold: 0.05, close: 0.08, brake: 1, chews: 8, shakes: 0, shake: 0 },
      mahaze: { coilTime: 0.05, coil: 0.2, open: 0.07, hold: 0.05, close: 0.09, brake: 0.9, chews: 3, shakes: 0, shake: 0 },
      // 小さな口で、少しずつかじる
      puffer: { coilTime: 0, coil: 0, open: 0.05, hold: 0.03, close: 0.07, brake: 1, chews: 8, shakes: 0, shake: 0 },
      // 田んぼ、沼、小川、渓流、湖の魚。水底で待つ種は溜めて飛び出し、小さな口の種は止まってついばむ
      mosquitofish: { coilTime: 0, coil: 0, open: 0.06, hold: 0.03, close: 0.07, brake: 0, chews: 2, shakes: 0, shake: 0 },
      stickleback: { coilTime: 0, coil: 0, open: 0.06, hold: 0.03, close: 0.08, brake: 0.1, chews: 2, shakes: 0, shake: 0 },
      higai: { coilTime: 0, coil: 0, open: 0.06, hold: 0.04, close: 0.08, brake: 0.5, chews: 3, shakes: 0, shake: 0 },
      cobaltgoby: { coilTime: 0.05, coil: 0.2, open: 0.06, hold: 0.04, close: 0.08, brake: 0.9, chews: 3, shakes: 0, shake: 0 },
      sculpin: { coilTime: 0.05, coil: 0.2, open: 0.06, hold: 0.04, close: 0.08, brake: 0.9, chews: 3, shakes: 0, shake: 0 },
      torrentcatfish: { coilTime: 0.05, coil: 0.2, open: 0.06, hold: 0.04, close: 0.08, brake: 0.9, chews: 3, shakes: 0, shake: 0 },
      pikegudgeon: { coilTime: 0, coil: 0, open: 0.08, hold: 0.08, close: 0.14, brake: 0.6, chews: 6, shakes: 0, shake: 0 },
      eyespotperch: { coilTime: 0, coil: 0, open: 0.08, hold: 0.06, close: 0.11, brake: 1, chews: 5, shakes: 0, shake: 0 },
      sleeper: { coilTime: 0.1, coil: 0.4, open: 0.05, hold: 0.08, close: 0.09, brake: 0.9, chews: 2, shakes: 0, shake: 0 },
      gigi: { coilTime: 0.12, coil: 0.5, open: 0.07, hold: 0.07, close: 0.1, brake: 0.7, chews: 3, shakes: 1, shake: 0.15 },
      dollyvarden: { coilTime: 0.1, coil: 0.4, open: 0.07, hold: 0.05, close: 0.09, brake: 0.3, chews: 2, shakes: 1, shake: 0.14 },
      kokanee: { coilTime: 0.05, coil: 0.2, open: 0.06, hold: 0.03, close: 0.08, brake: 0, chews: 1, shakes: 0, shake: 0 },
      swampeel: { coilTime: 0.12, coil: 0.5, open: 0.07, hold: 0.05, close: 0.08, brake: 0.5, chews: 2, shakes: 3, shake: 0.24 },
      lakecatfish: { coilTime: 0.12, coil: 0.45, open: 0.09, hold: 0.09, close: 0.12, brake: 0.1, chews: 2, shakes: 1, shake: 0.2 },
      // 大あごでくわえ、頭を振ってかじり取る
      stoneflynymph: { coilTime: 0, coil: 0, open: 0.08, hold: 0.04, close: 0.08, brake: 0, chews: 4, shakes: 0, shake: 0 },
      // 前脚を開いて飛びかかり、抱え込んだまま長く離さない（mouth が前脚の開き）
      waterbug: { coilTime: 0.1, coil: 0.4, open: 0.06, hold: 0.04, close: 0.1, brake: 0.5, chews: 6, shakes: 0, shake: 0 },
      // 舌を出して引き寄せ、目を引っ込めて飲み込む
      treefrog: { coilTime: 0.1, coil: 0.5, open: 0.06, hold: 0.05, close: 0.09, brake: 0.6, chews: 1, shakes: 0, shake: 0 },
      pondfrog: { coilTime: 0.1, coil: 0.5, open: 0.06, hold: 0.05, close: 0.09, brake: 0.6, chews: 1, shakes: 0, shake: 0 },
      bullfrog: { coilTime: 0.14, coil: 0.6, open: 0.08, hold: 0.07, close: 0.11, brake: 0.6, chews: 2, shakes: 0, shake: 0 },
      // 首を縮めてから突き出し、のどを広げて吸い込む（coil が首の縮み）
      pondturtle: { coilTime: 0.18, coil: 0.8, open: 0.1, hold: 0.06, close: 0.1, brake: 0.8, chews: 4, shakes: 0, shake: 0 },
      slider: { coilTime: 0.16, coil: 0.8, open: 0.1, hold: 0.06, close: 0.1, brake: 0.8, chews: 4, shakes: 0, shake: 0 },
      softshell: { coilTime: 0.2, coil: 1, open: 0.07, hold: 0.05, close: 0.06, brake: 0.7, chews: 2, shakes: 3, shake: 0.2 },
      alligatorsnapper: { coilTime: 0.24, coil: 1, open: 0.06, hold: 0.06, close: 0.05, brake: 0.85, chews: 2, shakes: 2, shake: 0.16 },
      // そっと近づき、一瞬で吸い込む
      newt: { coilTime: 0, coil: 0, open: 0.07, hold: 0.04, close: 0.08, brake: 0.7, chews: 2, shakes: 2, shake: 0.18 },
      salamander: { coilTime: 0, coil: 0, open: 0.07, hold: 0.04, close: 0.08, brake: 0.7, chews: 2, shakes: 1, shake: 0.14 },
      giantsalamander: { coilTime: 0, coil: 0, open: 0.05, hold: 0.07, close: 0.09, brake: 0.6, chews: 2, shakes: 2, shake: 0.2 },
    },
    /** 獲物に噛みつかない種の値 */
    plain: { coilTime: 0, coil: 0, open: 0.06, hold: 0.03, close: 0.08, brake: 0, chews: 0, shakes: 0, shake: 0 },
    /** 口を閉じてからも、えらが開いたままの時間と、閉じるのにかかる時間 */
    gillHold: 0.05,
    gillFall: 0.24,
    /** ひれを張って止まる時間と、その間に毎秒失う勢い */
    brakeTime: 0.45,
    /** 飛び出すとき、体のうねりを半分送り出すまでの秒数（体長10cmのとき）。短すぎると、途中の姿が画面に映らず、コマが抜けて見える */
    spring: 0.1,
    brakeDrag: 7,
    /** 口を1回動かす、首を1往復振るのにかかる時間 */
    chewTime: 0.34,
    shakeTime: 0.26,
    /** 獲物が口元まで吸い込まれる時間と、体の大きな獲物を飲み込むのに余分にかかる時間 */
    suckTime: 0.09,
    gulpTime: 0.8,
    /** 食いついた勢いが巡航のこの倍率に落ちるまでは、まっすぐ惰性で進む。落ちたら、ふだんと同じように次の行き先を選ぶ */
    onward: 2.5,
    /** 届かないまま、口を開けている時間 */
    missTime: 0.25,
    /** プランクトンをついばむ間隔と、1回の長さと、前へ出る長さ（体長に対する割合） */
    peckEvery: 1.5,
    peckTime: 0.42,
    peckReach: 0.09,
    /** 石の藻を削る、または水底を探る。距離は、体長 10cm のときの値 */
    scrape: {
      /** 次に削りに行くまでの時間、1回削る時間、続けて削る回数（個体ごとに 2 回まで増える） */
      every: 7,
      strokeTime: 0.72,
      /** 腹が減っているときに、次の一口を急ぐ倍率と、削っている間に食べる速さの倍率 */
      eager: 2,
      /** あたりの餌がこれより少なければ、口を下ろさない（1 が、よく採れる所の目安） */
      least: 0.15,
      mouthful: 2.5,
      strokes: 3,
      /** 石や水底を探す所の数、その散らばり、届く距離、藻なら岩を、ほかなら水底を好む分 */
      looks: 5,
      around: 3,
      range: 12,
      prefer: 5,
      /** 石に対して頭を下げる角度と、着くまで待つ時間、口を下ろしてよい向きのずれ */
      lean: 0.55,
      patience: 4,
      aligned: 0.5,
    },
  },
  /** 獲物を狙い続ける。距離は体長10cmのときの値 */
  lock: {
    /** 狙い始められる距離と、外れる距離 */
    range: 22,
    loseRange: 28,
    /** 狙える範囲。画面の中央から15度まで。広いと、見ていない魚が選ばれる */
    coneCosine: Math.cos((15 * Math.PI) / 180),
    /** 近い相手を優先する強さ。距離1につき、この角度（ラジアン）だけ中央から外れているものとみなす */
    farness: 0.003,
    /** 見ている相手を替えずに保つ強さ（ラジアン）。ほかの相手が、これより中央に近ければ替わる */
    keep: 0.05,
    /** 岩などに遮られてから外れるまでの秒数 */
    loseTime: 1.5,
    /** カメラが相手へ向く強さと、回る速さの上限（ラジアン毎秒） */
    pull: 7,
    turnRate: 3.2,
  },
  danger: {
    /** 噛まれた後と、始めた直後の襲われない秒数 */
    safeTime: 2.5,
    startSafeTime: 6,
    knockback: 12,
    /** 天敵がプレイヤーを狙うときは、満腹度がこれだけ少ないものとして積極さを決める */
    temptation: 22,
    /** プレイヤーに噛みついた天敵が、また襲ってくるまでの秒数 */
    rest: [14, 20],
    /** 気づいてから襲いかかるまでの、構える秒数。噛まれて怒ったときは短い */
    windup: 1,
    angryWindup: 0.5,
    /** 怒った相手に噛まれたときの、体力の減り方の倍率。噛んでは噛まれ、小魚で戻す繰り返しを得にしない */
    angryBite: 1.6,
    /** プレイヤーを追うときの速さ。獲物を追う全力に対する割合 */
    chaseRatio: 0.9,
    /**
     * 視線を切られた時間の合計がこれだけになると、追うのをやめる。その間は最後に見た場所へ向かう。
     * また見えても帳消しにしない。岩の角を回り込まれ続けるのを防ぐ。
     */
    giveUpTime: 0.15,
    /** 振り切られた天敵が、また襲ってくるまでの秒数 */
    evadedRest: [15, 22],
  },
  /** 釣り人。速さと加速は体長10cmのときの値 */
  angling: {
    /** 釣り人の数。それぞれが、ルアーを一つずつ投げ込む */
    anglers: 2,
    /** 二人が並んで立たないように空ける距離 */
    apart: 12,
    /** 始めてから最初に投げ込むまでと、次に投げ込むまでの秒数 */
    firstWait: [25, 45],
    wait: [12, 22],
    /** 投げ込む場所の、プレイヤーからの距離 */
    castDistance: [14, 22],
    /** 投げ込む場所と竿先の、水平距離の下限。近すぎると引き合う間もなく寄せられる */
    minLine: 34,
    /** 食われずにここまで寄せたら、引き上げる */
    retrieveUntil: 27,
    /** 狭い川でも、これだけの秒数は水中に置く。寄せる距離が短ければ、小さく引いて長く止める */
    soak: 15,
    longRest: 1.7,
    longest: 40,
    /** この距離に魚がいれば引き上げずに誘い続け、多くてもこの秒数だけ延ばす。その間の引く速さの割合 */
    teaseRange: 16,
    teaseTime: 10,
    teasePace: 0.25,
    /** 引き上げる速さの、始めと、毎秒の増え方と、上限 */
    liftSpeed: [1, 1.5, 6],
    /** ルアーの、引く秒数と止める秒数。生き物にはない、決まった拍子が手がかりになる */
    twitch: [0.9, 0.8],
    /** 引き始めと止まり際の鋭さ。大きいほど、急に動いてぴたりと止まる */
    snap: 14,
    /**
     * 噛みつきが届く所まで近づくと、この確率で糸が一瞬だけ光る。そばにいれば、引かれるたびにも同じ確率で光る。
     * 泳いできた勢いのまま噛めば、見る間はない。目の前で待った者だけが気づける
     */
    glintChance: 0.35,
    glintTime: 0.2,
    /** 竿先の、足元からの張り出しと水面からの高さ */
    rodReach: 9,
    tipHeight: 14,
    /** 引き合いで、釣り人が引く秒数と緩める秒数 */
    reelTime: [2.6, 3.6],
    slackTime: [1.8, 2.6],
    /** 緩める終わりの、引く前触れの秒数 */
    warnTime: 0.6,
    /** 寄せる速さと、引く力。速さは体長で変えず、慌てる時間をいつも同じだけ残す */
    reelSpeed: 4.5,
    reelPull: 19,
    /** 体長に対する、引く力の伸び。泳ぐ力の伸びより小さく、大きな魚ほど逆らいやすい */
    pullGrowth: 0.35,
    /** 緩めている間に、沖へ逃げられる速さと、それを抑える力 */
    slipSpeed: 1.5,
    holdPull: 22,
    /** 糸の傷み（毎秒。1 で切れる）。張っている間に逆らったときと、岩や流木にこすれたとき */
    swimWear: 0.09,
    dashWear: 0.23,
    rubWear: 0.45,
    /** A/D を切り返して首を振るたびの傷み。糸が張っているときだけ効き、水から跳んでいる間は大きい */
    shakeWear: 0.022,
    airShakeWear: 0.08,
    /** 首振りと数える、切り返しの間隔（秒） */
    shakeGap: [0.1, 0.5],
    /** 竿先の下まで、水平にこれだけ寄せられたら釣り上げられる */
    landDistance: 5,
  },
  /** 速さと加速は体長10cmのときの値 */
  swim: {
    /** W を2回押して、前進し続けるようになるまでの間隔（秒） */
    doubleTap: 0.3,
    speed: 7,
    dashSpeed: 14.5,
    /** 体長に対する速さの伸び。体長が2倍なら 2^0.4 倍 */
    speedGrowth: 0.4,
    thrustDrag: 1.6,
    glideDrag: 0.45,
    brakeDrag: 4.5,
    /** 後ずさりの速さ。通常の最高速に対する割合 */
    reverseRatio: 0.2,
    /** S で止まってから、下がり始めるまでの間（秒） */
    reverseDelay: 0.25,
    /** 横滑りの止まりやすさ。大きいほど向いた方向へ素直に進む */
    sideDrag: 4,
    /** 旋回の速さの上限（ラジアン毎秒） */
    turnRate: 3.8,
    /** A/D で曲がる速さ（ラジアン毎秒） */
    steerRate: 0.73,
    /** A/D で曲がる間、魚の頭をカメラより先に向ける角度（ラジアン） */
    steerLead: 0.12,
    /** 体長に対する旋回の鈍り */
    turnGrowth: -0.25,
    bankAngle: 0.5,
    dashCostPerSecond: 28,
    /** 跳んだときの落ちる速さ。大きいほど低く短く跳ぶ。変えたら、大滝を越えられる条件（river.test.ts）も確かめる */
    gravity: 34,
    /** 小さいうちは、空中で体長（10cm で 1）のこの乗まで軽くする。上る間と、落ちる間。カメラが寄る分、同じ重さだと早回しに見える。気持ちよさのための嘘 */
    float: { rise: 0.7, fall: 1 },
    /** 着水してから、沈む勢いだけを水が受け止める強さ（毎秒、体長10cmのとき）と、効き終わるまでの秒数 */
    splashdown: { drag: 6, time: 0.4 },
    /** 空中で水平に動ける速さと、その加速。現実にはない、気持ちよさのための力 */
    airSpeed: 4,
    airAccel: 10,
    /** 岸で身を曲げる時間（秒）、跳ねる高さと前へ進む距離（体長比）、背骨の曲率、落ちる速さ */
    flop: {
      gravity: 18,
      rest: 0.2, height: 0.4, reach: 1.1, curl: 2.9,
      /** 上り方向へ跳ねられる傾きの限界。法線の上向き成分で、約32度まで */
      minUp: 0.85,
    },
  },
  /** 右下の地図 */
  minimap: {
    /** 地図の中心から縁までの距離。体長10cmのときの値と、体長に対する伸び。育つほど速く遠くへ行けるので、広く見せる */
    range: 62,
    rangeGrowth: 0.2,
    /** 地図の絵の細かさ（長さ1あたりの画素） */
    detail: 3,
    /** 仲間の跳ねた場所を示す秒数 */
    pingTime: 8,
    /** 地図の半径と、まわりを囲む一日の輪の半径と幅。絵全体の半径に対する割合 */
    inside: 0.83,
    ring: { radius: 0.88, width: 0.075 },
  },
  /** M キーで開く、川全体の地図 */
  atlas: {
    /** 川のまわりに残す陸の幅 */
    margin: 110,
    /** 全体の絵と、寄ったときに重ねる絵の細かさ（長さ1あたりの画素） */
    rough: 0.5,
    fine: 2,
    /** 一番寄ったときの、長さ1あたりの画素 */
    closest: 6,
    /** ホイールの回転に対する、拡大の速さ */
    wheel: 0.0018,
  },
  view: {
    /** 作り込んだ魚を、どの細かさで描くかの境目。体長 ÷ カメラからの距離で、0.06 が画面の高さの約5% */
    detail: { near: 0.06, mid: 0.018 },
    /** 描く細かさの自動調整。保ちたい速さ、始めに描く画素の数、端末の細かさに対する下限 */
    sharpness: { fps: 60, start: 3.4e6, least: 0.65 },
    /**
     * 遠くの草や小物の減らし方。whole までは全部を描き、そこから far までの間に、一つずつ背丈を縮めて消す。
     * 水の中では、70 離れると 2割、100 離れると 1割も見えない
     */
    reach: {
      ribbon: { whole: 72, far: 125 },
      pondweed: { whole: 72, far: 125 },
      hornwort: { whole: 66, far: 120 },
      reed: { whole: 80, far: 135 },
      rice: { whole: 90, far: 150 },
      lawn: { whole: 46, far: 100 },
      /** 岸の草木は、水の上から見渡すと遠くまで見える */
      grass: { whole: 100, far: 200 },
      shrub: { whole: 140, far: 240 },
      stones: { whole: 50, far: 95 },
      grit: { whole: 32, far: 70 },
      leaves: { whole: 40, far: 95 },
      twigs: { whole: 46, far: 100 },
      shells: { whole: 40, far: 85 },
      creatures: { whole: 75, far: 105 },
    },
  },
  /** 距離と高さは体長10cmのときの値 */
  camera: {
    distance: 3.8,
    /** 体長に対する距離の伸び */
    distanceGrowth: 0.85,
    /**
     * ホイールで変える距離の倍率。nearest から widest まで。step はホイール1pxあたりの変わり方で、1目盛り（100px）で約15%。
     * 大きな魚で引きすぎると濁りで自分が見えなくなるので、farthest より遠くへは引かない
     */
    zoom: { nearest: 0.45, widest: 2.5, farthest: 30, step: 0.0014 },
    /** 寄せ切ってもう1目盛り回すと入る、魚の目からの視点。体の中心から前と上への位置（体長に対する割合）と、見える広さ */
    eye: { ahead: 0.4, above: 0.08, fov: 78, dashFov: 86 },
    height: 0.6,
    /** 魚のどれだけ先を見るか */
    lookAhead: 1.6,
    maxPitch: (80 * Math.PI) / 180,
    /** マウス1pxあたりの回転（ラジアン） */
    sensitivity: 0.0022,
    fov: 65,
    dashFov: 75,
    radius: 0.25,
    surfaceGap: 0.3,
    /** 水面をまたぐとき、これより近い高さは飛び越す。近すぎると水面が欠けて見える */
    surfaceSkip: 0.2,
    floorGap: 0.5,
  },
  ecosystem: {
    /** 群れる種を、始めに置く範囲。群れの目指す所からの道のり */
    schoolSpan: 40,
    /** プレイヤーから、端までがこの距離より近い水域だけを動かす。生き物が見える距離（view.reach.creatures）より遠くする */
    wakeRange: 125,
    /** 始めたとき、プレイヤーからこの距離より遠くに置く */
    startMinDistance: 12,
    /** 虫が空から落ちてくる間隔（秒） */
    insectInterval: 1,
    /** 水底の生き物が砂に潜っている秒数と、仲間から離れて暮らす距離 */
    buryTime: [7, 13],
    territory: 14,
    /** カメやカエルが足を止めている秒数 */
    restTime: [5, 16],
    /** 時間帯が過ぎた虫が、毎秒飛び立つ割合 */
    leaveRate: 0.08,
    /** 生き物どうしで、獲物を見失ってから諦めるまでの秒数 */
    giveUpTime: 0.6,
    /** 水草の中にいるものが見つかる距離の割合 */
    hiddenRatio: 0.3,
    /** 視野の広さ。正面との角度の余弦がこれ以上なら見える（-0.4 で左右約113度ずつ） */
    viewCosine: -0.4,
    /** 体長10cmの群れが保とうとする間隔と、体長が増えたときの広がり方（1 なら体長に比例）。大きな魚ほど、体長の割には詰めて泳ぐ */
    flockSpacing: 1.3,
    flockGrowth: 0.7,
    /** 群れの仲間が見える距離。間隔が広い群れでは、間隔の何倍まで見えるか */
    flockRange: 10,
    flockReach: 5,
    /** 群れの中心へ寄る強さ */
    flockPull: 0.32,
    /**
     * 群れの行き先が変わったとき、曲がる動きが先頭から後ろへ伝わる速さ（毎秒）と、個体ごとのばらつきの上限（秒）。
     * 泳ぐ速さと同じなら一列に続いて曲がり、速いほど一斉に曲がる
     */
    flockWave: { speed: 11, stray: 0.25 },
    /** 魚どうしの体に空ける余裕（太さの倍率）と、めり込みを毎秒どれだけの割合で解くか、押し離す速さの上限 */
    apart: { margin: 1.15, rate: 12, speed: 5 },
    /**
     * 魚の泳ぎの型。kick は全力に乗る鋭さ（毎秒、全力の何倍まで速くなるか）、lasting は全力の続く秒数、tired は息切れしたときの速さの割合。
     * stalks は間合いまで忍び寄ってから飛び出すか、giveUp は獲物とプレイヤーを見失ってから諦めるまでの秒数、
     * follow は追い始めた相手を見失わない距離（ふだん見える距離に対する倍率）、flee は一度おびえてから逃げ続ける秒数。
     * 型のない生き物は、swim.dashCostPerSecond で息が切れ、life.tiredSpeed まで落ちる
     */
    styles: {
      /** 待ち伏せ。一瞬で仕留め、外したら諦める */
      ambush: { kick: 10, lasting: 1.2, tired: 0.35, stalks: true, giveUp: [0.3, 0.15], follow: 1, flee: [0.9, 1.6] },
      /** 追跡。泳ぎ続けて追い詰める */
      chaser: { kick: 3, lasting: 5, tired: 0.5, stalks: false, giveUp: [1.5, 0.6], follow: 1.8, flee: [0.9, 1.6] },
      /** 俊足。逃げ足が速く、疲れてもよく泳ぐ */
      swift: { kick: 6, lasting: 4, tired: 0.75, stalks: false, giveUp: [0.6, 0.15], follow: 1, flee: [2, 3.2] },
      /** 持久。出だしは鈍いが、長く泳ぐ */
      steady: { kick: 2, lasting: 9, tired: 0.6, stalks: false, giveUp: [0.6, 0.15], follow: 1, flee: [0.9, 1.6] },
      /** のんびり。速さに頼らず、隠れて身を守る */
      gentle: { kick: 4, lasting: 3, tired: 0.45, stalks: false, giveUp: [0.6, 0.15], follow: 1, flee: [0.9, 1.6] },
    },
    /** 死角から近づくものに、水の動きで気づく距離（alarm に対する割合）。相手が速いほど遠くで気づき、止まっていれば気づかない */
    lateral: 0.6,
    /** 忍び寄る間合い（飛び出して進める距離に対する割合。ここで止まって体を溜め、飛び出す）と、忍び寄る間の息の減り方（ダッシュに対する割合） */
    stalk: { reach: 0.27, cost: 0.15 },
    /**
     * 飛びかかる噛みつき（試作。ここに書いた種だけが使い、ほかの種は追いついて口が触れたら噛む）。通り道は飛び出す前に決まり、途中で狙い直さない。
     * range は飛びかかる間合い（口先から相手まで、体長の倍率）、over は間合いよりどれだけ先まで飛ぶか、speed は全力に対する速さ、
     * brace はプレイヤーの前で止まって溜める秒数（0 なら泳ぎながら飛びかかる）、lock はプレイヤーに飛びかかる何秒前に向きを決めるか（生き物が相手なら、飛び出す瞬間に決める）、
     * lead は動きを読み切れる相手の速さ、again は外してから追い直すまでの秒数、tries は諦めるまでに飛びかかる回数。
     * glide は、ひと蹴りで飛び出してから、尾を振らずに滑って止まるまでの長さ（体長の倍率。0 なら尾を振り続けて同じ速さで飛ぶ）。
     * bow は、狙いからどれだけ外れた向きへ飛び出し、弧を描いて回り込むか。tilt は、その弧を上下へ傾ける幅（どちらもラジアン）
     */
    lunges: {
      apex: { range: 2, over: 1.3, speed: 1.5, brace: 0.75, lock: 0.35, lead: 6, again: 0, tries: 1, glide: 3.8, bow: 0.4, tilt: 0.7 },
      bass: { range: 1.2, over: 1.8, speed: 1.25, brace: 0, lock: 0, lead: 4, again: 1.2, tries: 2, glide: 0, bow: 0, tilt: 0 },
    },
    /** 弧を描いて飛びかかる間、体の向きをふだんの何倍の速さで軌道に合わせるか */
    lungeTurn: 4,
    /** 飛びかかる前に止まるとき、勢いを失う割合（毎秒） */
    settle: 6,
    /** 飛びかかる口の広さ（体長に対する割合）。相手の体がここに触れたら噛みつける */
    gape: 0.1,
    /** 巡航より速い魚が、体長の1倍を滑る間に、勢いを水の抵抗で失う割合。抵抗は速さの2乗に比例する。魚が滑るときの抵抗係数、約0.024から求めた */
    coast: 0.5,
    /** その勢いで水底や岩へ向かうとき、面までの距離に対して許す速さ（毎秒。大きいほど間際まで突っ込む）と、向きを面に沿わせる速さ（毎秒） */
    skim: 4,
    pullOut: 18,
    /** 巡航しているときの尾の振りの強さ（0〜1）。全力の速さによらず、ふだんの尾の振り方をそろえる */
    cruiseBeat: 0.25,
    /**
     * 尾を振る強さの決め方（振り方は swing）。rise は力を込めるまでの速さ（毎秒）、lead は加速している間に、何秒先の速さに合わせるか、
     * glide は飛びかかって滑る間の、振りの強さの上限、hold は飛び出す前に溜めている間の、うねりの速さ（毎秒ラジアン）
     */
    beat: { rise: 30, lead: 0.12, glide: 0.32, hold: 2.4 },
    /**
     * 魚がふだんの泳ぎと、食べた後に向きを変えるとき。頭が先に回り、体はそれまでの勢いで滑りながら、遅れて付いてくる。
     * radius は曲がる弧の半径（体長の倍率）、quick は回る速さの上限と heave は回り始める速さと ease は向き終わる前の緩め方（どれも体長10cmのとき、毎秒）、
     * grip は横滑りが止まる速さ（毎秒と、1秒に体長1つぶん進むごとに足す分）、lead は曲がり始める角度、
     * pace は曲がる間に保つ速さと still は振り向かずに留まる遅さ（どちらも巡航の倍率）、drift は留まる間に漂う速さ。
     * stuck は、面をよけて速さがこの割合を切ったら、行き先を選び直す目安。
     * climb は、ふだん上り下りする傾きの限りと、息継ぎや跳躍、狩りでの限り。settle は、水平へ戻る勢い（傾くときの倍率）。
     * lift は、体を傾けずに、ひれだけで上下できる速さ（巡航の倍率）。
     * ebb は、ふだん遅くなるときに、余った速さを毎秒失う割合（体長10cmのとき）。尾を止めて滑るだけより早く、ひれを張り切って止まるより緩い。firm は、餌の前や面の手前で、ひれを張って止まるときの倍率。
     * whip は、sharp より大きく曲がった終わりに、尾を戻して水を蹴る（速さは巡航の倍率、秒数は体長10cmのとき）
     */
    turn: { radius: 0.35, quick: 6, heave: 9, ease: 5, grip: [2.5, 3], lead: 0.5, pace: 0.8, still: 0.25, drift: 0.18, stuck: 0.35, sharp: 0.9, climb: [0.45, 0.9], settle: 0.5, lift: 0.12, ebb: 1.3, firm: 3, flare: 0.55, touch: 0.1, foresee: 0.2, homing: 0.8, whip: { speed: 1.7, time: 0.25 } },
    /** 魚が水面から跳ぶ高さの範囲と、前へ進む速さ、跳べない所で次に試すまでの秒数 */
    leap: { height: [5, 9], speed: 7, retry: 4 },
  },
  /** 世代交代。同じ種の相手と出会い、子に命をつなぐ */
  family: {
    /** 子を残せる体長（cm）。腹の満ち具合は、生き物と同じ life.breedAt で決める */
    adultSize: 40,
    /** 大人になると現れる相手の数、体長の範囲、プレイヤーから離す距離 */
    mates: 2,
    mateSize: [42, 52],
    mateDistance: 38,
    /** 相手が跳ねて居場所を知らせる間隔（秒） */
    leapWait: [9, 15],
    /** 泳ぐ速さ。プレイヤーの速さに対する割合 */
    roamPace: 0.32,
    circlePace: 0.5,
    /** どんな相手かが分かる距離、寄り添える距離、寄り添う秒数 */
    noticeRange: 26,
    courtRange: 8,
    courtTime: 4,
    /** 親が稚魚を守る秒数、守りが届く距離、回る半径 */
    guardTime: 60,
    guardRange: 14,
    guardRadius: 6,
  },
  /** 食べたもので身につき、子に受け継ぐ力 */
  heritage: {
    /**
     * 伸びきったときの効き目。bite は食べられる相手の大きさ、guard は傷の負いにくさ、swim は泳ぐ速さ、
     * store は腹とスタミナの減りにくさ、leap は跳ぶ高さ
     */
    effects: { bite: 0.25, guard: 0.45, swim: 0.2, store: 0.35, leap: 1 },
    /** 一代で身につく量の限り（どの力も 100 で伸びきる） */
    lifetime: 80,
    /** 身につく早さ。これだけ食べると、限りの約6割が身につく。同じ大きさの獲物1匹で mealRestore */
    pace: 400,
    /** 子に伝わる割合 */
    passed: 0.5,
  },
  /** 一日。時刻は 0〜1 で、0 が真夜中、0.5 が正午 */
  day: {
    /** 一日の秒数と、始まりの時刻 */
    length: 360,
    start: 0.3,
    /** 昼を夜より長くする度合い */
    lift: 0.3,
    /** 時刻ごとの暮らし。どれも 0 にすると、その習性がなくなる */
    habits: {
      /** 魚を食べる魚が、朝夕に狩りを早める分と、昼と夜に控える分（満腹度の差） */
      duskHunt: 12,
      dayCalm: 4,
      /** 朝夕に、狩る側の見える距離が伸びる割合と、狩りの間の休みが短くなる割合 */
      duskSight: 0.35,
      duskFrenzy: 0.6,
      nightRest: 12,
      /** 夜に、狩る側の見える距離が落ちる割合と、狙われる側の気づく距離が落ちる割合 */
      nightBlind: 0.45,
      unwary: 0.4,
      /** 夜に、昼の魚の泳ぎが遅くなる割合と、群れがほどける割合 */
      nightSlow: 0.45,
      /** 朝夕に、狩りをする魚が速く泳ぎ回る割合 */
      duskProwl: 0.35,
      scatter: 0.9,
      /** プランクトンを追って上下する幅。いられる高さの範囲に対する割合 */
      rise: 0.45,
      /** 水底の生き物が、昼に立ち止まり、夜に出歩く割合の増減 */
      dayStill: 0.2,
      nightRoam: 0.25,
    },
  },
  /** 生き物の一生。活力は1本のゲージで、減る速さだけ種ごとに違う */
  life: {
    /** 満腹度がこれを下回るほど飢えると、逃げられるかもしれない相手にも噛みつく。least は食べられる確率の下限 */
    desperateAt: 40,
    desperateLeast: 0.3,
    /** 食べた後と、獲物に逃げられた後の、次の狩りまでの秒数。飢えているほど短い */
    mealRest: [2, 4],
    missRest: [5, 11],
    /** 逃げるときの活力の減り。ダッシュに対する割合 */
    fleeCost: 0.6,
    /** 一度おびえてから、逃げ続ける秒数 */
    fleeTime: [0.9, 1.6],
    /** 息切れしたときの速さの割合 */
    tiredSpeed: 0.45,
    /** 産める満腹度と、相手を見つける距離 */
    breedAt: 65,
    /** 見えない餌で暮らす種が産める満腹度。餌が足りない所では、飢える前に、生まれる子が減る */
    breedFull: 80,
    breedRange: 10,
    /**
     * 見えない餌（藻、プランクトン、底生小動物、有機物）。水域を cell 四方に区切る。growth は1区画が毎秒増える量、stock は貯まる上限で、
     * どちらにも、その場所の豊かさ（rules/bounty.ts）を掛ける。every は増やす間隔（秒）。
     * プランクトンは水と一緒に動いて戻るので、速く増やす。
     * 豊かさは、区画の一辺あたり looks か所を、1回の更新に pace か所ずつ見て回って決める
     */
    pasture: { cell: 10, growth: { algae: 0.4, plankton: 0.7, benthos: 0.4, detritus: 0.32 }, stock: 35, every: 0.5, looks: 2, pace: 20 },
    /** 餌の探し方。普段の行き先はすべてこれで決める */
    forage: {
      /** 見比べる行き先の数と、餌があっても割に合わない距離 */
      candidates: 6,
      farthest: 100,
      /** 狩りをする魚が獲物の多さを数える広さと、十分に多いとみなす数 */
      preyRange: 12,
      plenty: 6,
      /** 探しに出た魚が、獲物の気配をたどれる距離と、1回に見比べる獲物の数 */
      scent: 70,
      tracks: 5,
      /** 噛みつき始める空腹より、これだけ早くから探しに出る */
      lead: 10,
      /** 満ち足りているときと、腹が減っているときの、うろつく速さの割合 */
      idlePace: 0.45,
      searchPace: 1.15,
      /** 群れが次の餌場へ移り始める、餌場までの距離 */
      arrive: 5,
      /** 見えない餌の多さを、獲物の多さ（0〜1）と同じ物差しに直す倍率 */
      relish: 1.8,
      /** 見えない餌を食べる間隔（秒）。その間の分を、まとめて食べる */
      every: 0.2,
      /** 成熟する体長のこの割合まで育つ間は、稚魚の餌を食べる */
      fry: 0.45,
      /** プランクトンを食べられる、水底からの高さ。浅い所では、水深に対する afloatShare まで下がる */
      afloat: 2,
      afloatShare: 0.3,
      /** 水底の虫が流されてきて、泳ぎながら食べられる流れの速さ（毎秒） */
      drift: 1.5,
      /** 水底の生き物が、歩く先の餌を見る距離と、満ち足りて立ち止まる割合 */
      browse: 7,
      idle: 0.7,
    },
    /** 死骸が残る秒数、沈む速さ、体長1cmあたりの栄養 */
    carcass: { time: 60, sinkSpeed: 0.9, foodPerCm: 5 },
    /** 水底の生き物が死骸に気づく距離、届く距離、食べる速さ（毎秒）。腹が膨れていれば寄らない */
    scavenge: { range: 9, reach: 1.2, rate: 14, until: 85 },
  },
  /** 音（sound.ts）。大きさは 1 が基準 */
  sound: {
    master: 0.9,
    /** 音量バー（%）。初めの値と刻み。hear は、泳いでいない間にバーを動かしたあと、音を聞かせ続ける長さ（ミリ秒） */
    volume: { initial: 80, step: 5, hear: 2000 },
    /** 鳴り続ける音の大きさ。素材ごとの音量の差は sound/tracks.ts で揃えてあるので、同じ値なら同じくらいに聞こえる */
    loops: {
      underwater_ambience: 1, underwater_bubbles_amb: 0.8,
      mountain_stream_kajika: 0.5, waterfall_1: 1.3, pond_kingfisher: 0.45, frog_pond_b: 0.3,
      river_stream_a: 0.3, river_stream_c: 0.3,
      summer_day_cicada: 0.45, summer_evening_higurashi: 0.5, summer_night_insects: 0.45,
      fishing_reel: 0.6,
    },
    /** 一度だけ鳴る音の大きさ。噛みつく、飛び出す、飛び込む、釣り上げられる、近くの生き物が水をかく */
    shots: { strike: 0.8, leap: 1.6, plunge: 0.9, landed: 2, stir: 0.35 },
    /** 一度だけ鳴る音の、速さの揺らぎ */
    wobble: [0.92, 1.08],
    /** 水の上の音が聞こえなくなる深さ。渓流は浅いので短い */
    reach: { pond: 14, lake: 14, ravine: 8, upstream: 10, midstream: 12, basin: 14, downstream: 14, estuary: 12, brook: 6, farm: 9, marsh: 12 },
    /** 流れの音の、シャワシャワした高い所を抑える。from（Hz）より上を、素材ごとの値（dB）だけ変える */
    soften: { from: 1800, by: { river_stream_a: -12, mountain_stream_kajika: -9, waterfall_1: -6, river_stream_c: -4 } },
    /** 川の音が、深い所でも残る割合 */
    deepStream: 0.15,
    /** 水の上の音で、これより高い所を削る（Hz）。水の外、水面のすぐ下、深い所 */
    muffle: { air: 16000, surface: 5000, deep: 500 },
    /** 川の真ん中の水深で決める、瀬（前の値より浅い）と淵（後の値より深い） */
    riffle: [6, 18],
    /** 滝の音が 1/e に弱まる、滝からの道のり */
    fallReach: 22,
    /** 近くの生き物が水をかく音。届く距離、いちばん強く鳴る速さ、確かめる間隔（秒）、鳴りやすさ */
    stir: { range: 26, pace: 9, every: 0.4, often: 1.2 },
  },
  /** ローディング画面（ui/loading/）。長さは画面の高さを 1 とする */
  loading: {
    /** 水底にいるときの目の高さ、水面のすぐ下までに昇る高さ、着いたときの水面までの高さ */
    eye: 0.42,
    travel: 2.4,
    margin: 0.3,
    /** 進み具合を深さに直す指数。1 より大きいと、水面に近づくほど速く昇る */
    ease: 2.2,
    /** 水面を破って出るまでの秒数 */
    leap: 1,
    /** 主人公の影絵の体長と、食べられる光る虫の数 */
    hero: 0.36,
    motes: 22,
    /** 生き物を何種ずつまとめて用意するか。多いほど早く済むが、現れる間隔が空く */
    crowd: 6,
    /** 川の水底と水面を、いくつに分けて作るか。間に画面が動く */
    river: 12,
    /** 言葉を替える間隔（秒）と、水底にいるときに示す水深（m） */
    tipEvery: 6.5,
    depth: 2.8,
  },
} as const;
