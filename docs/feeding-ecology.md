# 見えない餌と、生き物の食べ分け

画面に出さない4つの餌と、種ごとの食べ方をまとめる。種の割合は [species.ts](../src/creatures/species.ts) の `graze`、場所ごとの豊かさは [bounty.ts](../src/rules/bounty.ts)、量と速さは [config.ts](../src/config.ts) の `life.pasture` と `life.forage` にある。

**割合の数字は、資料の「主に」「よく」「時に」をゲーム用に置き換えた見当で、測った値ではない。** 食性は地域、季節、体長で変わる。資料が見つからなかった種は、最後にまとめた。

## 4つの餌

| 餌 | 中身 | 多い所 | 少ない所 |
|---|---|---|---|
| 付着藻類（`algae`） | 石、岩、水草に付く藻 | 日の届く浅い石底、瀬 | 深い所、砂と泥の底 |
| プランクトン（`plankton`） | 植物・動物プランクトン、ミジンコ、ボウフラなど | 池、沼、湖の開けた水 | 流れの速い瀬 |
| 底生小動物（`benthos`） | アカムシ、小さな水生昆虫、微小な底の動物 | 泥底、砂れき、石の隙間 | 砂だけの底、暗い深み |
| 有機物（`detritus`） | 落ち葉、その砕けたもの | 淵、泥底、落ち葉だまり | 流れの速い石底 |

- 底質、水深、流れ、落ち葉、水草、石や倒木のそばかどうかから決める。向かない所でも少しは採れるので、餌場の一点に固まらない。
- 1m四方の区画ごとに減り、ゆっくり増える。食べ尽くした所を離れ、別の所へ移る理由になる。
- プレイヤーは食べられない。

## どこで食べられるか

- **プランクトンは、水底から離れて泳いでいるとき**だけ食べられる。
- **藻、底生小動物、有機物は、水底に口が届くとき**だけ食べられる。水底で暮らす種はいつでも、泳ぐ魚は、石を削るか水底を探っている間。
- 流れのある所では、はがれて流されてくる底生小動物を、泳ぎながらでも食べられる。渓流の魚が流れに頭を向けて待つ理由になる。
- 好みと、そこに残っている量の両方で食べ分ける。好物が尽きた所では、次の餌に頼る。

## 魚

「稚魚」は、大人になる体長の45%まで。「まで」のある種は、その体長を超えると見えない餌をほとんど食べず、狩りで暮らす。

| 種 | 見えない餌の割合 | 稚魚のとき | 根拠 |
|---|---|---|---|
| アユ | 藻10 | プランクトン6、底生4 | 稚魚は動物プランクトン、川を上ると石の藻（[神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/ayu.html)、[山口県](https://www.pref.yamaguchi.lg.jp/uploaded/attachment/59679.pdf)） |
| ワカサギ | プランクトン10 | 同じ | 主にプランクトン（[秋田県](https://www.pref.akita.lg.jp/uploads/public/archive_0000001308_00/242-267.pdf)、[枝角類とワムシ](https://www.publish.csiro.au/MF/MF12168)） |
| オイカワ | 藻5、プランクトン3、底生2 | プランクトン8、藻2 | 藻寄りの雑食（[国土交通省](https://www.skr.mlit.go.jp/tokushima/river/event/yoshikouza/no07/text07-5-2-2.pdf)） |
| カワムツ | 底生7、藻3（7cmまで。後は少し） | 底生6、プランクトン4 | 落ちてくる虫寄りの雑食（[国土交通省](https://www.skr.mlit.go.jp/tokushima/river/event/yoshikouza/no07/text07-5-2-2.pdf)） |
| ウグイ | 底生6.5、藻3.5 | 半々 | 底生動物寄りの雑食（[国土交通省](https://www.skr.mlit.go.jp/tokushima/river/event/yoshikouza/no07/text07-5-2-2.pdf)） |
| アブラハヤ | 底生5.5、藻4.5 | 底生6、プランクトン4 | 藻、水生昆虫、陸の虫（[長野県](https://www.pref.nagano.lg.jp/suisan/joho/sakanatachi/aburahaya.html)） |
| モツゴ | 藻3.5、底生3.5、プランクトン3 | プランクトン8、藻2 | ユスリカなどの虫と藻（[長野県](https://www.pref.nagano.lg.jp/suisan/joho/sakanatachi/motsugo.html)）、プランクトンも（[茨城県](https://www.pref.ibaraki.jp/soshiki/seikatsukankyo/kasumigauraesc/05_gakushu/supporterdata/documents/20170111_04kasumigaurafish.pdf)） |
| タナゴ | 藻5、プランクトン3、底生2 | プランクトン8、藻2 | 近縁のヤリタナゴは小さな虫、甲殻類、藻（[茨城県](https://www.pref.ibaraki.jp/soshiki/seikatsukankyo/kasumigauraesc/05_gakushu/supporterdata/documents/20170111_04kasumigaurafish.pdf)） |
| メダカ | プランクトン8、藻2 | 同じ | 動植物プランクトンと落ちた虫（[環境省](https://www.env.go.jp/guide/info/ecojin/quiz/20210915.html)） |
| ギンブナ | 底生3.5、有機物3、プランクトン2、藻1.5 | プランクトン8、藻2 | 動物プランクトン、藻、底生動物（[茨城県](https://www.pref.ibaraki.jp/soshiki/seikatsukankyo/kasumigauraesc/05_gakushu/supporterdata/documents/20170111_04kasumigaurafish.pdf)） |
| ヘラブナ | プランクトン9、藻1 | 同じ | 仔魚はミジンコ、のちに植物プランクトン（[環境省](https://www.env.go.jp/water/report/h14-03/08.pdf)） |
| コイ | 底生6、有機物2.5、藻1.5 | プランクトン7、底生3 | 泥ごと吸い込み、貝やイトミミズを選り分ける（[長野県](https://www.pref.nagano.lg.jp/suisan/joho/sakanatachi/koi.html)） |
| ニゴイ | 底生7.5、藻2.5 | 半々 | 水生昆虫、小魚、藻。砂泥ごと吸い込む（[長野県](https://www.pref.nagano.lg.jp/suisan/joho/sakanatachi/nigoi.html)） |
| ドジョウ | 底生5.5、有機物3.5、藻1 | 同じ | ユスリカやカイミジンコ（[論文](https://www.jstage.jst.go.jp/article/aquaculturesci1953/55/1/55_1_109/_article/-char/ja/)）、泥の有機物と小さな虫（[宮城県](https://www.pref.miyagi.jp/documents/18841/67520.pdf)） |
| ヨシノボリ | 底生7.5、藻2.5 | 同じ | 育つにつれ底生動物へ（[環境省](https://www.env.go.jp/water/report/h14-03/08.pdf)） |
| ヤマメ、アマゴ | 底生10 | 同じ | 9月は陸の虫、ほかの時期は水生動物が主（[神奈川県](https://www.pref.kanagawa.jp/documents/27320/917909.pdf)）、アマゴと陸の虫（[京都大学](https://www.kyoto-u.ac.jp/ja/research-news/2025-05-21)） |
| イワナ | 底生10（12cmまで。後は少し） | 同じ | 渓流魚の資料（[神奈川県](https://www.pref.kanagawa.jp/documents/27320/917909.pdf)）。稚魚はユスリカやコカゲロウ |
| ニジマス | 底生8、プランクトン2（13cmまで。後は少し） | 半々 | 渓流魚の資料から推した |
| ハス | プランクトン10（11cmまで） | 同じ | 幼魚は動物プランクトン（[国土交通省](https://www.qsr.mlit.go.jp/chikugo/siryo/02-kawa/01_chikugo/gyorui/hasu.html)） |
| ブルーギル | 底生5、プランクトン3、藻2（8cmまで。後は少し） | プランクトン7、底生3 | 直接の資料は集めていない |
| カムルチー | プランクトン6、底生4（13cmまで） | 同じ | 資料なし |
| ナマズ、イトウ | 底生10（13cmまで） | 同じ | 資料なし |
| ウナギ | 底生10（少しずつ） | 同じ | 直接の資料は集めていない |
| スズキ | 底生6、プランクトン4（23cmまで） | 同じ | 幼魚は涸沼でアミ類を多く食べる（[茨城県](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/048_suzuki.pdf)）。育つと魚と甲殻類（[千葉県](https://www.pref.chiba.lg.jp/shizen/sanbanze/database/seibutsu/suzuki.html)） |
| アカメ | 底生6、プランクトン4（28cmまで） | 同じ | 食べ物を直接調べた資料は見つけていない。口の大きさから、魚とエビ、カニとした |
| ボラ | 藻5.5、有機物4.5 | プランクトン8、藻2 | 石に付いた藻と、海底の沈殿物（[ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/bora/)） |
| クロダイ | 底生10 | 底生5、プランクトン5 | 二枚貝、甲殻類、ゴカイなどと、海藻や小魚（[ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/kurodai/)） |
| マルタ | 底生10 | プランクトン5、底生5 | 貝、ゴカイ、甲殻類、小魚（[日本語版ウィキペディア](https://ja.wikipedia.org/wiki/%E3%83%9E%E3%83%AB%E3%82%BF_%28%E9%AD%9A%29)）。[北海道](https://www.pref.hokkaido.lg.jp/sr/gid/fis008.html)は、同属をまとめて雑食とする |
| コノシロ | プランクトン10 | 同じ | カイアシ類などの動物プランクトンが主で、二枚貝や底の生き物も（[千葉県](https://www.pref.chiba.lg.jp/shizen/sanbanze/database/seibutsu/konoshiro.html)）。ゲームではプランクトンだけにした |
| サヨリ | プランクトン10 | 同じ | 小型の甲殻類と動物プランクトン（[茨城県](https://www.pref.ibaraki.jp/nourinsuisan/suishi/teichaku/documents/r7sayori.pdf)） |
| マハゼ | 底生10 | 同じ | ゴカイ類とアミ類（[茨城県](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/073_mahaze.pdf)） |
| クサフグ | 底生10 | 同じ | この種の食べ物を直接調べた資料は見つけていない。フグの仲間の一般的な説明から、底の虫、エビ、カニとした |
| カダヤシ | プランクトン6、底生2、藻2 | プランクトン10 | 落ちた昆虫、水生昆虫、動植物プランクトンを食べる雑食（[国立環境研究所 侵入生物データベース「カダヤシ」](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50230.html)） |
| カワバタモロコ | プランクトン5、藻3、底生2 | プランクトン10 | 付着藻類を中心に、水生昆虫も食べる雑食（[京都府レッドデータブック2015「カワバタモロコ」](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0003.html)） |
| イトヨ | 底生6、プランクトン4 | プランクトン8、底生2 | 小さなエビの仲間や水生昆虫（[栃木県「希少な魚『イトヨ』の生息調査」](https://www.pref.tochigi.lg.jp/g65/documents/itoyo.pdf)） |
| タイリクバラタナゴ | 藻6、プランクトン4 | プランクトン8、藻2 | 付着藻類や動物プランクトンを食べる雑食（[国立環境研究所 侵入生物データベース「タイリクバラタナゴ」](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50080.html)） |
| アブラボテ | 藻5、底生4、プランクトン1 | プランクトン8、藻2 | ユスリカの幼虫など、小型の底生動物を好む雑食（[京都府レッドデータブック「アブラボテ」](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0028.html)） |
| タモロコ | 底生6、藻3、プランクトン1 | プランクトン7、底生3 | 底生動物を中心に食べる、動物食の強い雑食（[Wikipedia「タモロコ」](https://ja.wikipedia.org/wiki/タモロコ)） |
| ホンモロコ | プランクトン9、底生1 | プランクトン10 | 動物プランクトン（[京都府レッドデータブック2015「ホンモロコ」](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0038.html)） |
| カワヒガイ | 底生8.5、藻1.5 | プランクトン5、底生5 | 水生昆虫、小型の巻貝、付着藻類（[Wikipedia「カワヒガイ」](https://ja.wikipedia.org/wiki/カワヒガイ)） |
| ヒイラギ | 底生7、プランクトン3 | プランクトン10 | ゴカイ、ヨコエビ、エビなどの底生動物（[国土交通省 利根川下流の資料「ヒイラギ」](https://www.ktr.mlit.go.jp/ktr_content/content/000941118.pdf)） |
| ビリンゴ | 底生5、プランクトン5 | プランクトン10 | ゴカイやヨコエビなどの小動物（[国土交通省関東地方整備局（利根川下流）](https://www.ktr.mlit.go.jp/ktr_content/content/000941119.pdf)） |
| ルリヨシノボリ | 藻5、底生5 | 同じ | 小型の水生生物と藻類（[Wikipedia「ルリヨシノボリ」](https://ja.wikipedia.org/wiki/ルリヨシノボリ)） |
| カジカ | 底生10 | 同じ | 主に水生昆虫（[兵庫県の資料「カジカ」](https://www.kankyo.pref.hyogo.lg.jp/download_file/view/2055/20724)） |
| アカザ | 底生10 | 同じ | 主に水生昆虫（[京都府レッドデータブック2015](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0021.html)） |
| ホトケドジョウ | 底生7、プランクトン2、藻1 | プランクトン6、底生4 | 水生昆虫や藻類を食べる（[富士市「ホトケドジョウ」](https://www2.city.fuji.shizuoka.jp/kankyomap/image/pdf/tansui_gyorui/hotokedojou.pdf)） |
| ツチフキ | 底生6、有機物4 | 同じ | 雑食。ユスリカの幼虫、イトミミズ、泥の中の有機物、浮遊動物、付着藻類（[国立環境研究所 侵入生物データベース](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50450.html)） |
| カマツカ | 底生8、有機物1、藻1 | 同じ | 底生動物が中心の雑食。口を突き出して砂ごと吸い込み、砂をえらから出す（[神奈川県 淡水魚類図鑑](https://www.pref.kanagawa.jp/docs/a4y/images/kamatuka.html)） |
| オヤニラミ | 底生6、プランクトン4（6cmまで。後は少し） | 同じ | エビ、昆虫、小魚など（[京都府レッドデータブック](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0023.html)） |
| ドンコ | 底生10（8cmまで。後は少し） | 同じ | 小魚、甲殻類、水生昆虫（[神奈川県水産技術センター研究報告 第1号](https://www.pref.kanagawa.jp/documents/11497/533828.pdf)） |
| ギギ | 底生10 | 同じ | 主に小動物。底生動物、エビ、小魚を食べ、大きいものは魚をよく食べる（[Honda釣魚図鑑](https://www.honda.co.jp/fishing/picture-book/gigi/)） |
| ワタカ | 藻7.5、プランクトン2.5 | プランクトン8、藻2 | 雑食で、主に水草。陸の草の若芽や虫も食べる（[いばらき魚顔帳「ワタカ」](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/082_wataka.pdf)）。水草は、藻に置き換えた |
| オショロコマ | 底生10 | 同じ | 主に昆虫。河口ではヨコエビやサケの卵も食べる（[北海道立総合研究機構「オショロコマ」](https://www.hro.or.jp/upload/36089/o7u1kr00000006ko.pdf)） |
| ヒメマス | プランクトン9、底生1 | プランクトン10 | 主に動物プランクトン（[北海道立総合研究機構「ベニザケ（ヒメマス）」](https://www.hro.or.jp/upload/36160/o7u1kr0000000cdj.pdf)）。小魚を食べるという資料は見つけていない。ワカサギを追うのはゲームの演出 |
| タウナギ | 底生10 | 同じ | 夜に小魚、水生昆虫、イモリ、ヒルなどを食べる（[Wikipedia「タウナギ」](https://ja.wikipedia.org/wiki/タウナギ)）。エビとカエルは、開いた資料では確かめていない |
| ビワコオオナマズ | 底生6、プランクトン4（30cmまで） | 同じ | フナやアユなどの魚（[京都府レッドデータブック2015](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0040.html)） |

## 水底の生き物

| 種 | 割合 | 根拠 |
|---|---|---|
| カゲロウの幼虫 | 藻8、有機物2 | シロタニガワカゲロウは石に張りつき、藻を食べる（[国土交通省](https://www.skr.mlit.go.jp/tokushima/river/event/yoshikouza/no05/text05-4-3-1.pdf)） |
| カワゲラの幼虫 | 底生10。カゲロウの幼虫も狩る | 近縁の種の資料が、有機物食と捕食性に分かれている。ゲームでは肉食とする |
| テナガエビ | 底生4.5、有機物3.5、藻2 | 淡水エビの中では肉食寄り |
| スジエビ | 底生3.5、有機物3.5、藻3 | 定量した資料なし |
| ヌマエビ | 藻6、有機物4 | 定量した資料なし |
| ニホンザリガニ | 有機物8、底生1、藻1 | 主に落ち葉（環境省） |
| アメリカザリガニ | 有機物4.5、底生3、藻2.5 | 資料なし |
| サワガニ | 有機物4、藻3、底生3 | 藻、水生昆虫、ミミズ、死骸（富士市） |
| モクズガニ | 有機物7.5、藻1.5、底生1 | 胃の中は枯れた植物が中心（[Kobayashi 2009](https://www.jstage.jst.go.jp/article/pbr/4/2/4_2_77/_article/-char/ja)） |
| アカテガニ | 有機物7、底生3 | 資料なし |
| オタマジャクシ | 藻6、有機物4 | 種別の資料なし |
| ミドリガメ | 藻6、底生2.5、有機物1.5 | 水草、藻、魚、甲殻類、水生昆虫（環境省） |
| クサガメ | 底生5、藻2.5、有機物2.5 | 資料なし。雑食として扱う |

イモリと小さなサンショウウオは、水底の虫をつまみながら、ミミズやオタマジャクシも狩る。カエル、タガメ、スッポンは狩りで暮らし、飢えをわずかに和らげる程度だけ、見えない餌を食べる。

## 新しい3種と、食べる側

- **ワカサギ**：湖の沖、中ほどの深さを4群で巡る。ニジマス、イトウ、ハス、カムルチー、ナマズ、ブルーギルが狙う。
- **カゲロウの幼虫**：渓流から中流、小川、湖から出る川の、石と砂れき。藻をはむ。
- **カワゲラの幼虫**：渓流から中流と、湖から出る川の、石の陰。カゲロウの幼虫を追って捕まえる。
- 幼虫を食べるのは、カワムツ、アブラハヤ、ウグイ、ヤマメ、アマゴ、イワナ、ニジマス、ニゴイ、ブルーギル。カゲロウの幼虫はヨシノボリとイモリ、カワゲラの幼虫はウナギも食べる。イトヨ、カワヒガイ、カマツカ、ルリヨシノボリ、カジカ、アカザ、オヤニラミ、ドンコ、ギギ、オショロコマは、両方を食べる。

## わからなかったこと

- **オオヤマカワゲラの幼虫の食性**を直接調べた資料は見つからなかった。近縁のヒメオオヤマカワゲラを有機物食とする[資料](https://www.skr.mlit.go.jp/tokushima/river/event/yoshikouza/no05/text05-4-3-1.pdf)（表に乱れがある）と、同じ科のカミムラカワゲラを捕食性とする[論文](https://link.springer.com/article/10.1007/s10201-007-0210-8)があり、分かれている。ゲームでは肉食とする。
- **ナマズ、カムルチー、アメリカザリガニ、クサガメ、オタマジャクシの種ごとの違い、ヌマエビとスジエビの割合**は、根拠になる資料を見つけていない。教材として使う前に、図鑑か論文で確かめる。
- **アカメとクサフグの食べ物**は、その種を直接調べた資料を見つけていない。アカメは、大きな口から魚とエビ、カニを食べるとした。
- **ヒメマスがワカサギやホンモロコを追うこと、タウナギがエビとカエルを食べること**は、開いた資料では確かめられなかった。ゲーム側の判断で入れた。
- 餌の増える速さと量は、生き物の数が保たれるように決めた。実際の生産量とは比べていない。
