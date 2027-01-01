# minamo の魚58種はどこで暮らすか

[魚種定義](../src/creatures/species.ts) の魚58項目を、野外で出会う場所から引けるように整理した。魚名の下に実装の ID を示す。各表の区分は探すときの目安で、分布の境界ではない。

- **生息域**はその魚が暮らす川の区間や湖沼など。日本各地の資料を合わせており、58種が一つの水系に自然分布するという意味ではない。
- **よく使う場所**は、その水域の中での流れ、深さ、底質、岸や水草との関係。好みを比較した研究と、野外で多く見られる場所を記録した例の両方を含む。
- **行動・条件**は採餌、繁殖、季節、成長などによる違い。産卵床の水深や避難時の位置を、普段の遊泳位置と混同しない。

**用語**　瀬は浅く流れる場所で、波立つ早瀬と比較的穏やかな平瀬がある。淵は深くえぐれた場所で、流れ込む側を淵頭、流れ出る側を淵尻と呼ぶ。ワンドは本流につながる入り江。底層はその場所の川底や湖底に近い層を指すので、浅瀬にも底層がある。

## 魚名の読み替え

[モデル制作記録](fish-modeling.md)と[ヨシノボリの造形](../src/creatures/yoshinobori/form.ts)に合わせた。メダカはミナミメダカ、タナゴは標準和名タナゴ（*Acheilognathus melanogaster*）、ヨシノボリはトウヨシノボリ類を対象とする。イワナはニッコウイワナを造形の手本とし、生態はイワナ一般の資料も使った。ウナギはニホンウナギ、ナマズはマナマズを扱う。ヘラブナはゲンゴロウブナ由来の養殖品種で、下表には原種の知見も含む。

## 渓流と上流

| 魚 | 生息域 | よく使う場所 | 行動・条件 | 出典 |
|---|---|---|---|---|
| **イワナ**<br>`char` | 冷たい山地渓流、とくに源流・上流 | 急流の中でも木や岩の陰で流れが弱まる所。流下する餌を待つ。 | 人工河川の淵で驚かせた実験では底に近い低い覆いをよく利用。これは避難時の結果。 | [宮城県](https://www.pref.miyagi.jp/documents/1101/650742.pdf#page=78)<br>[富山県・ニッコウイワナ](https://www.pref.toyama.jp/documents/49825/08_dai6shou_tansuigyorui.pdf#page=22)<br>[人工河川実験](https://www.jstage.jst.go.jp/article/suisan/86/6/86_20-00010/_article/-char/ja) |
| **ヤマメ**<br>`cherrysalmon` | 冷たい渓流・上流 | 落ち込みの直下、淵の入口の底寄り、瀬の脇で流れてくる虫を待つ。 | 九州の球磨川水系では早瀬と淵が連続する区間の割合と生息密度に相関があった。 | [大阪環農水研](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/2750b34e3c47c34/1950b71361cfd15.html)<br>[球磨川の調査](https://www.jstage.jst.go.jp/article/aquaculturesci1953/41/1/41_1_27/_article/-char/ja/) |
| **アマゴ**<br>`amago` | 冷たい源流・渓流 | 淵の中央から底が浅くなる斜面にかけて。流れてくる餌を一定の位置で待つ。 | 稚魚は岸辺の緩い巻き返しやたまりを使う。産卵は淵の出口から次の瀬に移る小石の多い所。 | [四万十川財団](https://www.shimanto.or.jp/?p=6588)<br>[太田川河川事務所](https://www.cgr.mlit.go.jp/ootagawa/Bio/fishes/index254.htm)<br>[岐阜県水産研究所](https://www.fish.rd.pref.gifu.lg.jp/gijutsu/shingyo-horyu/130213-shingyo-horyu.pdf#page=8) |
| **ニジマス**<br>`rainbowtrout` | 上流などの河川、湖、ダム湖 | 川では比較的流れが速い場所を好む。湖で常用する深さは今回の資料では特定できない。 | 大分県の津房川支流では産卵床と稚魚を確認。ほかの放流水域での自然繁殖は別途確認が必要。 | [国立環境研](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50150.html)<br>[津房川の調査](https://cir.nii.ac.jp/crid/1050845763612813568) |
| **アブラハヤ**<br>`fatminnow` | 冷たい上流、湧水が入る川や支流 | 淵と平瀬の底層。冷水でも急流だけに限らない。 | 春から初夏、淵や平瀬の砂泥・砂礫底で集団産卵する。 | [大阪環農水研](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/2550b2c26477834/9450b5769661f86.html)<br>[神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/aburahaya.html) |
| **オショロコマ**<br>`dollyvarden` | 国内では北海道だけ。主に川の上流 | アメマスと同じ川では、多くがさらに上流。稚魚は浅くゆるい流れから、育つと淵へ移る。 | 10〜11月に産卵する。雄は1歳、雌は2歳から成熟する。 | [北海道立総合研究機構「オショロコマ」](https://www.hro.or.jp/upload/36089/o7u1kr00000006ko.pdf)<br>[Honda 釣魚図鑑「オショロコマ」](https://www.honda.co.jp/fishing/picture-book/osyorokoma/) |
| **ルリヨシノボリ**<br>`cobaltgoby` | 中流から山地の渓流まで。北海道西部から九州、済州島。海と川を行き来し、ダム湖で一生を淡水で過ごすものもいる | 早瀬など、流れの速い所の石や礫の底。 | 吸盤で石に付く。巣は石の下に作る。 | [鈴木ほか（2017）神奈川県立博物館研究報告](https://www.jstage.jst.go.jp/article/bkpmnh/2017/46/2017_79/_article)<br>[Wikipedia「ルリヨシノボリ」](https://ja.wikipedia.org/wiki/ルリヨシノボリ) |
| **カジカ**<br>`sculpin` | 川の上流域 | 瀬の礫底。浮き石のすき間。 | 水底で暮らし、一生を川で過ごす。春に石の下へ卵を産み、雄が守る。 | [兵庫県の資料「カジカ」](https://www.kankyo.pref.hyogo.lg.jp/download_file/view/2055/20724)<br>[いばらき魚顔帳](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/026_kajika.pdf) |
| **アカザ**<br>`torrentcatfish` | 比較的きれいな川の上流から中流 | 瀬の石の下や石の間。大きな転石や浮き石のある所。 | 夜に活動することが多く、昼は石の下に隠れる。 | [京都府レッドデータブック2015](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0021.html)<br>[石川県レッドデータブック](https://www.pref.ishikawa.lg.jp/sizen/reddata/rdb_2009/4_ato/kennsaku2/documents/4-3akaza.pdf) |

## 瀬と淵、川と湖

| 魚 | 生息域 | よく使う場所 | 行動・条件 | 出典 |
|---|---|---|---|---|
| **アユ**<br>`sweetfish` | 春〜夏の中・上流。秋には下流へ移る | 早瀬や平瀬のうち、表面に藻類の育つ石がある場所で採餌する。 | 海と川を往来する型では下流の砂礫底で産卵し、仔魚は海へ下る。 | [大阪環農水研](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/2550b2c26477834/3950b57adfc47f4.html)<br>[岡山水試・付着藻類](https://www.pref.okayama.jp/uploaded/attachment/300174.pdf#page=1) |
| **オイカワ**<br>`minnow` | 中〜下流、用水路、湖岸 | 成魚は浅く開けた所に多い。湖では岩場から砂泥底、まばらな藻場まで幅広く使う。 | 産卵は岸寄りの流れが弱い平瀬の砂礫底。 | [武雄河川事務所](https://www.qsr.mlit.go.jp/takeo/livingthing/matsuura/chujou_fish.html)<br>[太田川河川事務所](https://www.cgr.mlit.go.jp/ootagawa/Bio/fishes/index218.htm) |
| **カワムツ**<br>`dace` | 川の上〜中流、湖沼 | 緩やかな淵、特に柳などが水面を覆う辺りの表層で群れる。 | 落下昆虫や流下昆虫を食べる。産卵は淵の周りの浅瀬や平瀬の砂礫。 | [東京都](https://www.kensetsu.metro.tokyo.lg.jp/river/kankyo/ikimono/ikimono/sakana/500071)<br>[大阪環農水研](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/2150b2c26b1c855/2750b5bb28bcfd8.html) |
| **ウグイ**<br>`redfin` | 上流から下流、湖沼、汽水域まで | 川では淵をよく使い、群れで平瀬にも餌を取りに出る。 | 淡水にとどまる型と海へ下る型がある。産卵には増水後に洗われた浮き石の礫底を利用。 | [東京都](https://www.kensetsu.metro.tokyo.lg.jp/river/kankyo/ikimono/ikimono/sakana/500083)<br>[大阪環農水研](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/2550b2c26477834/8350b70f20d58c0.html) |
| **ハス**<br>`bass` | 湖沼、ダム湖、湖につながる川、大河川 | 川では餌の多い緩流部。成魚は小魚を追う。沖の特定の深さに限る根拠はない。 | 幼魚は動物プランクトンなどから成長とともに魚食へ。砂底・砂礫底の浅い流れで産卵。 | [国交省・筑後川](https://www.qsr.mlit.go.jp/chikugo/siryo/02-kawa/01_chikugo/gyorui/hasu.html)<br>[大阪環農水研](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/6550b2c290c751e/3350b5a40d3ba16.html)<br>[国立環境研](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50610.html) |
| **ワカサギ**<br>`smelt` | 湖沼、汽水域とその流入河川 | 湖では岸から離れた沖まで群れで泳ぐ。常用する深さは今回の資料では絞れない。 | おもにプランクトンを食べる。 | [秋田県](https://www.pref.akita.lg.jp/uploads/public/archive_0000001308_00/242-267.pdf)<br>[諏訪湖の仔魚](https://eprints.lib.hokudai.ac.jp/dspace/bitstream/2115/51918/1/Lim14-1_59-70.pdf) |
| **ホンモロコ**<br>`willowgudgeon` | 琵琶湖の固有種 | 水深5mより深い沖の中層。稚魚は岸の近く。 | 群れで泳ぎ、冬は沖の深い所に集まる。3〜7月に岸へ寄り、ヤナギの根や水草に産卵する。 | [京都府レッドデータブック2015「ホンモロコ」](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0038.html)<br>[滋賀県「ホンモロコ」](https://www.pref.shiga.lg.jp/ippan/shigotosangyou/suisan/18669.html) |
| **カワヒガイ**<br>`higai` | 川の中流から下流、灌漑用水路 | 流れの緩やかな砂礫底。 | 産卵期は3〜7月で、雌が二枚貝の中に卵を産む。 | [京都府レッドデータブック2015](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0018.html)<br>[三重県水産研究所](https://www.pref.mie.lg.jp/suigi/hp/16200017514.htm) |
| **オヤニラミ**<br>`eyespotperch` | 川の上流域の下部から下流域の上部、小川や用水路 | 流れの緩やかな岸辺や淵。ツルヨシなどの草の茂る岸寄り。 | 一年を通して縄張りを作る。雄は草の茎などに産ませた卵を守る。 | [徳島県の資料「オヤニラミ」](https://www.pref.tokushima.lg.jp/file/attachment/464937.pdf)<br>[兵庫県の資料「オヤニラミ」](https://www.kankyo.pref.hyogo.lg.jp/download_file/view/2333/20724)<br>[Honda 釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/oyanirami/) |
| **ヒメマス**<br>`kokanee` | 冷たい水の湖。一生を湖で過ごす | 産卵期は、湧き水のある湖岸や流れ込む川。 | 群れで泳ぎ、プランクトンをこし取る。3〜4歳で成熟し、10〜11月に産卵して死ぬ。 | [北海道立総合研究機構「ベニザケ（ヒメマス）」](https://www.hro.or.jp/upload/36160/o7u1kr0000000cdj.pdf)<br>[北海道「ヒメマス」](https://www.pref.hokkaido.lg.jp/sr/gid/fis020.html) |

## 岸辺、水路、池や沼

| 魚 | 生息域 | よく使う場所 | 行動・条件 | 出典 |
|---|---|---|---|---|
| **メダカ**<br>`ricefish` | 平地の池沼、水田、用水路、小川 | 浅い止水や川岸の穏やかな部分。日中は水面近くを群れで泳ぐ。 | 雌はしばらく卵を体につけて泳ぎ、水草などに付着させる。 | [大阪環農水研](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/8450b2c298b2683/9950b6e7394c5f6.html)<br>[神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/minamimedaka.html) |
| **モツゴ**<br>`moroko` | 池・湖沼、それにつながる細流、川の下流 | 本流から外れたワンドや、泥のたまる淀み。 | 護岸された都市河川でも見られる。水草の密生を必須条件にはできない。 | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/motugo.html)<br>[東京都](https://www.kensetsu.metro.tokyo.lg.jp/river/kankyo/ikimono/ikimono/sakana/500084) |
| **タナゴ**<br>`bitterling` | 平野部の池・湖沼、川の中下流 | 流れの穏やかな水域。底質や常用する深さは資料から絞れない。 | カラスガイやドブガイなどの生きた二枚貝に産卵する。成魚が暮らせても繁殖できるとは限らない。 | [青森県産業技術センター](https://www.aomori-itc.or.jp/soshiki/suisan_naisuimen/naisuimen/tanago.html) |
| **ドジョウ**<br>`loach` | 川、池沼、農業水路と水田のつながる地域 | 流れがほぼないか弱く、砂泥や泥がたまる底。 | 水田と水路を魚道でつないだ調査地では、土水路が越冬場所になった。 | [新潟市水族館](https://www.marinepia.or.jp/picturebook/fish/entry-11574.html)<br>[神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/dojou.html)<br>[水田魚道の実地研究](https://www.jstage.jst.go.jp/article/jsidre1965/2004/234/2004_234_641/_article/-char/ja/) |
| **ギンブナ**<br>`crucian` | 中下流、湖沼、水路、水田、汽水域 | 流れが緩く、底に泥のある場所。 | 春、産卵のため浅い小川や水田にも移動し、植物に卵を付ける。 | [国交省・倉吉](https://www.cgr.mlit.go.jp/kurayoshi/river/mizube/zukan/s09.htm)<br>[国交省・筑後川](https://www.qsr.mlit.go.jp/chikugo/siryo/02-kawa/01_chikugo/gyorui/ginbuna.html) |
| **ヘラブナ**<br>`whitecrucian` | 池、湖沼、川の入り江やたまり | 水中に浮遊するプランクトンを利用し、中層から表層を泳ぐ。 | 春に水面付近の水草に産卵。野生のゲンゴロウブナと養殖品種の区別は下記参照。 | [大阪環農水研](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/2150b2c26b1c855/4050b5a0e04cf39.html)<br>[国立環境研](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50540.html) |
| **ブルーギル**<br>`hunter` | 湖沼や流れの穏やかな川 | 水草帯を利用する。川では流れが弱い部分に注目。 | 浮遊動物、水生昆虫、エビ、水草などを食べ、魚卵や小魚も利用する。 | [東京都](https://www.kensetsu.metro.tokyo.lg.jp/river/kankyo/ikimono/ikimono/sakana/500278)<br>[埼玉県](https://www.pref.saitama.lg.jp/a0505/bluegill.html) |
| **カダヤシ**<br>`mosquitofish` | 流れの緩い川の下流、用水路、ワンド。北アメリカ原産の外来種で、福島県より南に広がる | 流れの緩い水路やワンド。 | 塩分や水の汚れに強く、メダカより攻撃的。5〜10月に、卵ではなく仔魚を産む。 | [国立環境研究所 侵入生物データベース「カダヤシ」](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50230.html)<br>[国土交通省 関東地方整備局の資料「カダヤシ」](https://www.ktr.mlit.go.jp/ktr_content/content/000941088.pdf) |
| **カワバタモロコ**<br>`goldenmoroko` | 静岡県以西の本州太平洋側、四国の瀬戸内側、九州北部の平野の用水やため池 | 水の動きが少ない所の、水面近くから中層。 | 少ない数の群れで泳ぐ。5〜7月に産卵し、雄は鮮やかな黄金色になる。 | [京都府レッドデータブック2015「カワバタモロコ」](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0003.html)<br>[三重県「カワバタモロコ」](https://www.pref.mie.lg.jp/common/content/000967916.pdf) |
| **イトヨ**<br>`stickleback` | 一年中水温の安定した湧き水の川や池 | 水草の生えた、澄んで冷たい流れ。 | 若いうちは群れる。春、雄は縄張りを持ち、水草や藻で巣を作って卵を守る。 | [栃木県「希少な魚『イトヨ』の生息調査」](https://www.pref.tochigi.lg.jp/g65/documents/itoyo.pdf)<br>[Wikipedia「イトヨ」](https://ja.wikipedia.org/wiki/イトヨ) |
| **タイリクバラタナゴ**<br>`rosybitterling` | 低地の池や、河川の流れの緩やかな水域。国外から入った外来種 | 水草が多く、流れのほとんどない所。 | 二枚貝のえらに卵を産む。産卵期の雄は背が青緑、体側が赤くなる。 | [国立環境研究所 侵入生物データベース「タイリクバラタナゴ」](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50080.html)<br>[国土交通省 筑後川「バラタナゴ類」](https://www.qsr.mlit.go.jp/chikugo/siryo/02-kawa/01_chikugo/gyorui/baratanagorui.html) |
| **アブラボテ**<br>`oilybitterling` | 河川の中・下流域、農業用水路、湧き水のある細流 | 比較的流れの速い所。 | 成魚は主に単独で縄張りをもち、稚魚は水草の間で群れる。産卵期の雄は暗い黄緑褐色になる。 | [京都府レッドデータブック「アブラボテ」](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0028.html)<br>[Honda釣り図鑑「アブラボテ」](https://www.honda.co.jp/fishing/picture-book/aburabote/)<br>[Wikipedia「アブラボテ」](https://ja.wikipedia.org/wiki/アブラボテ) |
| **タモロコ**<br>`fieldgudgeon` | 河川の中・下流、用水路、池沼、湖。自然分布は関東以西の本州と四国の一部 | 池沼の中層から低層。湖では岸の近くと、周りの水路。 | 底に近い層を集団で泳ぐ。4〜7月に水草へ産卵する。 | [いばらき魚顔帳「タモロコ」](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/054_tamoroko.pdf)<br>[Wikipedia「タモロコ」](https://ja.wikipedia.org/wiki/タモロコ) |
| **ホトケドジョウ**<br>`hotokeloach` | 湧き水の流れこむ、流れの緩い小川 | 湧水の近くの、水生植物のある所。 | 底や泥に潜らず、水生植物の間を緩やかに泳ぐ。4〜6月に産卵する。 | [富士市「ホトケドジョウ」](https://www2.city.fuji.shizuoka.jp/kankyomap/image/pdf/tansui_gyorui/hotokedojou.pdf)<br>[山梨県「ホトケドジョウ」](https://www.pref.yamanashi.jp/documents/6780/100908hotokedojou.pdf) |
| **ワタカ**<br>`wataka` | もとは琵琶湖・淀川水系。今は関東、北陸などにもいる。ヨシの生える湖や沼、下流のよどみ | ワンドや水路。霞ヶ浦では湖岸から沖まで広く出る。 | 6〜8月に、水面近くの植物へ卵を産みつける。流れてくる虫も食べる。 | [いばらき魚顔帳「ワタカ」](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/082_wataka.pdf)<br>[京都府レッドデータブック2015「ワタカ」](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0036.html)<br>[国立環境研究所 侵入生物データベース「Wataka」](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50600e.html) |

## 川底と湖底の周辺

| 魚 | 生息域 | よく使う場所 | 行動・条件 | 出典 |
|---|---|---|---|---|
| **ヨシノボリ**<br>`goby` | 中下流、湖沼とその流入河川 | 砂礫や小石の間を底に沿って移動する。 | 雄が石の下に産卵室を作り、石の裏に産卵する。ほかのヨシノボリ類に一律には適用しない。 | [太田川河川事務所](https://www.cgr.mlit.go.jp/ootagawa/Bio/fishes/index280.htm)<br>[大隅河川国道事務所](https://www.qsr.mlit.go.jp/osumi/river/ikimono/kimotsuki_river_FISH/f_touyoshinobori.html) |
| **ニゴイ**<br>`barbel` | 川の中下流〜汽水域、湖。中上流での記録もある | 流れの弱い砂底のすぐ上。 | 資料間で上流側の範囲に幅がある一方、砂底の低い位置という点は共通する。 | [東京都](https://www.kensetsu.metro.tokyo.lg.jp/river/kankyo/ikimono/ikimono/sakana/500099)<br>[新潟市水族館](https://www.marinepia.or.jp/picturebook/fish/entry-11611.html) |
| **コイ**<br>`carp` | 池・湖沼、下流〜汽水域など | 穏やかな淵や落ち込みの底、砂泥底。 | 底泥ごと吸い込んで餌を選り分ける。広域の分布には放流の影響がある。 | [国交省・筑後川](https://www.qsr.mlit.go.jp/chikugo/siryo/02-kawa/01_chikugo/gyorui/koi.html)<br>[新潟市水族館・飼育型](https://www.marinepia.or.jp/picturebook/fish/entry-11318.html) |
| **ウナギ**<br>`eel` | 海からつながる河口・感潮域、河川や支流 | 浮き石の隙間や植生などの隠れ場所があり、瀬と淵が混在する環境。 | 福岡県の加茂川感潮域では、当歳魚よりも１歳以上の魚が深い場所を使い、大きな石の下に隠れた。 | [環境省](https://www.env.go.jp/content/900491527.pdf#page=18)<br>[加茂川の調査](https://www.jstage.jst.go.jp/article/aquaculturesci/72/2/72_115/_article/-char/ja) |
| **ツチフキ**<br>`mudgudgeon` | 流れの少ない用水路、湖、池、流れの緩い川 | 浅い所の、泥や砂の底。 | 泥底を好む。繁殖は4〜6月で、雄が巣と卵を守る。 | [国立環境研究所 侵入生物データベース](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50450.html)<br>[Wikipedia「ツチフキ」](https://ja.wikipedia.org/wiki/ツチフキ)<br>[FishBase](https://www.fishbase.se/summary/22903) |
| **カマツカ**<br>`pikegudgeon` | 川の中流から下流、湖の沿岸、灌漑用水路 | 砂底や砂泥底。石の多い底より砂底を好む。 | 水底で暮らし、驚くと砂に潜って目だけを出す。 | [長野県水産試験場](https://www.pref.nagano.lg.jp/suisan/joho/sakanatachi/kamatsuka.html)<br>[神奈川県 淡水魚類図鑑](https://www.pref.kanagawa.jp/docs/a4y/images/kamatuka.html) |
| **ドンコ**<br>`sleeper` | 河川、湖沼、池、細流、水路。一生を淡水で過ごす | 流れのゆるい砂や礫の底。昼は岩、流木、水草の下。 | 主に単独で暮らし、昼より夜によく動く。縄張りをもつ。 | [神奈川県水産技術センター研究報告 第1号](https://www.pref.kanagawa.jp/documents/11497/533828.pdf)<br>[Wikipedia「ドンコ」](https://ja.wikipedia.org/wiki/ドンコ) |
| **ギギ**<br>`gigi` | 川の中流から下流の流れのゆるい所、湖岸 | 岩礁、護岸の石垣の間、岩の下。 | 昼は物陰に隠れ、夜に泳ぎながら餌を探す。 | [Honda釣魚図鑑](https://www.honda.co.jp/fishing/picture-book/gigi/)<br>[Wikipedia「ギギ」](https://ja.wikipedia.org/wiki/ギギ) |
| **タウナギ**<br>`swampeel` | 沼、水路、水田。利根川水系より西の本州から九州に定着 | 泥底と、あぜや土に掘った穴。 | 昼は穴にひそみ、夜に動く。空気を吸うため、時々鼻先を水面へ出す。 | [Wikipedia「タウナギ」](https://ja.wikipedia.org/wiki/タウナギ)<br>[神奈川自然誌資料23「秦野市の水田で発見されたタウナギ」](https://nh.kanagawa-museum.jp/assets/icp/pdf/nhr23_001_002ito.pdf) |

## 大型の捕食魚

| 魚 | 生息域 | よく使う場所 | 行動・条件 | 出典 |
|---|---|---|---|---|
| **カムルチー**<br>`apex` | 池・沼・湖、川の淀みやワンド、水路 | 止水〜緩流の泥底で、水草や身を隠せる物のある浅場をよく使う。空気呼吸のため水面への通路も重要。 | 水草で浮き巣を作り、親が卵や仔稚魚を守る。冬は泥や水草に潜る。海外では冬により深い所を使う報告もある。 | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/kamuruti.html)<br>[国立環境研](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50420.html)<br>[米国地質調査所](https://nas.er.usgs.gov/queries/factsheet.aspx?lv=true&speciesid=2265)<br>[米国追跡研究・抄録](https://onlinelibrary.wiley.com/doi/full/10.1111/j.1600-0633.2010.00437.x) |
| **ナマズ**<br>`catfish` | 中下流、湖・池・沼 | 成魚は比較的浅く、隠れる場所が多い泥底を利用。緩い流れの砂泥底にもいる。 | 深い淵だけに限定すると、浅い泥底の利用を表現できない。 | [国交省・倉吉](https://www.cgr.mlit.go.jp/kurayoshi/river/mizube/zukan/s06.htm)<br>[埼玉県](https://www.pref.saitama.lg.jp/a0505/namazu.html) |
| **イトウ**<br>`taimen` | 北海道の大河川下流、湿原の湖沼、湖と流入河川。海にも出る | 川の成魚には流れの弱い大きな淵と隠れ場所が重要。稚魚は小河川のごく浅い岸際で草木の根の下に入る。 | 春に上流の淵尻で産卵。朱鞠内湖では湖と流入河川を往来する生活史が推定されている。 | [道総研・稚魚](https://www.hro.or.jp/fisheries/publication/ima/o7u1kr000000546i.html)<br>[北海道北部の調査](https://www.jstage.jst.go.jp/article/hozen/28/2/28_2318/_html/-char/ja)<br>[道総研・朱鞠内湖](https://www.hro.or.jp/upload/41319/kenpou924itou.pdf#page=3) |
| **ビワコオオナマズ**<br>`lakecatfish` | 琵琶湖と、そこから流れ出る川 | 沖合。6月下旬から7月の産卵のときは岸へ寄る。 | 夜に沖を泳ぎ回って魚を捕らえる。 | [京都府レッドデータブック2015](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0040.html)<br>[Tomoda（1961）の原記載](https://repository.kulib.kyoto-u.ac.jp/dspace/bitstream/2433/258215/1/mcsuk-b_28_3_347.pdf) |

## 河口と汽水

| 魚 | 生息域 | よく使う場所 | 行動・条件 | 出典 |
|---|---|---|---|---|
| **スズキ**<br>`seabass` | 内湾、河口、川。海との間を行き来する | 春から秋は内湾や川の中で過ごす。宮川では河口から10km以上上流の淡水でも見られる。 | 冬に海で産む。幼魚はアマモ場や汽水域で育つ。 | [茨城県](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/048_suzuki.pdf)<br>[三重県](https://www.pref.mie.lg.jp/suigi/hp/16222017537.htm) |
| **アカメ**<br>`akame` | 高知県、宮崎県などの沿岸と河口。日本の固有種 | 四万十川では、河口から約9kmまでの汽水域で見つかる。昼はヨシ原やブロックの隙間で休む個体がいる。 | 夜に淵から瀬で餌をとる記録が多い。幼魚は河口の藻場で育つ。 | [海洋政策研究所・四万十川の調査](https://www.spf.org/opri/newsletter/289_2.html)<br>[大分県](https://www.pref.oita.jp/10550/reddata2011/pdf/rdb/08/gy016.pdf) |
| **ボラ**<br>`mullet` | 内湾の浅場、汽水域、川 | 内湾の浅い所や汽水域に多い。幼魚は大きな群れで川を上る。 | 秋から冬に海で産む。 | [ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/bora/)<br>[三重県](https://www.pref.mie.lg.jp/suigi/hp/16183017496.htm) |
| **クロダイ**<br>`blackbream` | 水深50mまでの沿岸と汽水域 | 河口の付近でも暮らす。冬は深い所へ移る。 | 春に産む。多くは雄から雌に変わる。 | [ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/kurodai/) |
| **マルタ**<br>`maruta` | 沿岸と河口の汽水域。産むときに川へ上る | ふだんは河口近くの汽水域に多い。 | 春に川を上り、きれいな石の集まった川底に産む。 | [茨城県](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/021_ugui.pdf)<br>[北海道](https://www.pref.hokkaido.lg.jp/sr/gid/fis008.html) |
| **コノシロ**<br>`gizzardshad` | 内湾と、河口の汽水域 | 春から秋は塩分の低い河口に群れ、冬は深い所へ移る。 | 4〜5月に河口へ入り、日没後に産む。 | [千葉県](https://www.pref.chiba.lg.jp/shizen/sanbanze/database/seibutsu/konoshiro.html)<br>[日本語版ウィキペディア](https://ja.wikipedia.org/wiki/%E3%82%B3%E3%83%8E%E3%82%B7%E3%83%AD) |
| **サヨリ**<br>`halfbeak` | 沿岸の表層。汽水域にも入る | 水面の近くを群れで泳ぐ。 | 春から初夏に、藻場や流れ藻に産む。 | [茨城県](https://www.pref.ibaraki.jp/nourinsuisan/suishi/teichaku/documents/r7sayori.pdf)<br>[ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/sayori/) |
| **マハゼ**<br>`mahaze` | 内湾、河口の汽水域。淡水域に上ることもある | 砂泥底。若魚は夏に浅場や淡水域へ出る。 | 冬に、雄が砂泥に掘った穴で産む。 | [茨城県](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/073_mahaze.pdf)<br>[ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/mahaze/) |
| **クサフグ**<br>`puffer` | 浅い海、内湾、河口の汽水域 | 砂礫底や海藻の多い所。川の下流や、淡水へ上ることもある。 | 初夏の新月と満月のころ、大群で波打ち際に押し寄せて産む。肝臓、卵巣、皮、腸に毒がある。 | [日本語版ウィキペディア](https://ja.wikipedia.org/wiki/%E3%82%AF%E3%82%B5%E3%83%95%E3%82%B0)<br>[ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/kusafugu/)<br>[厚生労働省](https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/shokuhin/syokuchu/poison/animal_01.html) |
| **ヒイラギ**<br>`ponyfish` | 沿岸や内湾の浅場から河口域 | 砂や泥の底。 | 群れで泳ぐ。餌を捕るときは口を大きく突き出して吸い込む。繁殖期は5〜7月。 | [国土交通省 利根川下流の資料「ヒイラギ」](https://www.ktr.mlit.go.jp/ktr_content/content/000941118.pdf)<br>[京都府「ヒイラギ」](https://www.pref.kyoto.jp/kaiyo/hiiragi.html) |
| **ビリンゴ**<br>`biringo` | 北海道から屋久島までの、川の下流と河口 | 砂や泥の底の近く。 | 底にはあまり密着せず、流れのない所では中層をよく泳ぐ。春に、アナジャコやゴカイの巣穴に産卵する。 | [国土交通省関東地方整備局（利根川下流）](https://www.ktr.mlit.go.jp/ktr_content/content/000941119.pdf)<br>[Wikipedia「ビリンゴ」](https://ja.wikipedia.org/wiki/ビリンゴ) |

## 実物の大きさ

図鑑に載る成魚の大きさ。多くは全長だが、断っていない資料もある。ふつうの大きさを載せるか、最大を載せるかも、資料ごとに違う。ゲームでの体長は [species.ts](../src/creatures/species.ts) にある。

| 魚 | 大きさ | 出典 |
|---|---|---|
| **イワナ**<br>`char` | 30〜80cm。神奈川県では35cmくらいまで | [神奈川県・ニッコウイワナ](https://www.pref.kanagawa.jp/docs/a4y/images/nikkouiwana.html) |
| **ヤマメ**<br>`cherrysalmon` | 30cmくらいまで | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/yamame.html) |
| **アマゴ**<br>`amago` | 25cmほど。海へ下る型は50cmほど | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/amago.html) |
| **ニジマス**<br>`rainbowtrout` | 3〜4年で40〜50cm、最大80cmくらい | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/nijimasu.html) |
| **アブラハヤ**<br>`fatminnow` | 15cmほどまで | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/aburahaya.html) |
| **アユ**<br>`sweetfish` | 10〜30cm | [島根県](https://www.pref.shimane.lg.jp/industry/suisan/shinkou/kawa_mizuumi/seibutu/ayu.html) |
| **オイカワ**<br>`minnow` | 15cmほど | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/oikawa.html) |
| **カワムツ**<br>`dace` | 3年で11〜16cm | [大阪環農水研](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/2150b2c26b1c855/2750b5bb28bcfd8.html) |
| **ウグイ**<br>`redfin` | 50cmほどまで | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/ugui.html) |
| **ハス**<br>`bass` | 30cm | [国立環境研](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50610.html) |
| **ワカサギ**<br>`smelt` | 14cmほど。琵琶湖などでは20cm以上にもなる | [茨城県・霞ヶ浦](https://www.pref.ibaraki.jp/soshiki/seikatsukankyo/kasumigauraesc/05_gakushu/supporterdata/documents/20170111_04kasumigaurafish.pdf)<br>[神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/wakasagi.html) |
| **メダカ**<br>`ricefish` | 4cm | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/minamimedaka.html) |
| **モツゴ**<br>`moroko` | 8cmほど | [茨城県](https://www.pref.ibaraki.jp/soshiki/seikatsukankyo/kasumigauraesc/05_gakushu/supporterdata/documents/20170111_04kasumigaurafish.pdf) |
| **タナゴ**<br>`bitterling` | 最大10cm | [青森県産業技術センター](https://www.aomori-itc.or.jp/soshiki/suisan_naisuimen/naisuimen/tanago.html) |
| **ドジョウ**<br>`loach` | 約15cm | [新潟市水族館](https://www.marinepia.or.jp/picturebook/fish/entry-11574.html) |
| **ギンブナ**<br>`crucian` | 4〜5年で25cmくらい | [神奈川県](https://www.pref.kanagawa.jp/docs/a4y/images/ginbuna.html) |
| **ヘラブナ**<br>`whitecrucian` | 40cm。大きいものは50cm | [国立環境研・ゲンゴロウブナ](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50540.html) |
| **ブルーギル**<br>`hunter` | 25cm | [国立環境研](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50310.html) |
| **ヨシノボリ**<br>`goby` | 約7cm | [太田川河川事務所](https://www.cgr.mlit.go.jp/ootagawa/Bio/fishes/index280.htm) |
| **ニゴイ**<br>`barbel` | 50cm | [新潟市水族館](https://www.marinepia.or.jp/picturebook/fish/entry-11611.html) |
| **コイ**<br>`carp` | 60cmほど。まれに100cmを超える | [国交省・筑後川](https://www.qsr.mlit.go.jp/chikugo/siryo/02-kawa/01_chikugo/gyorui/koi.html) |
| **ウナギ**<br>`eel` | 最大で約100cm | [茨城県](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/022_unagi.pdf) |
| **カムルチー**<br>`apex` | 70〜80cm | [国立環境研](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50420.html) |
| **ナマズ**<br>`catfish` | 60cmほど | [国交省・倉吉](https://www.cgr.mlit.go.jp/kurayoshi/river/mizube/zukan/s06.htm) |
| **イトウ**<br>`taimen` | 雄は約40cm、雌は約60cm。釣りの図鑑では、最大で100〜150cm | [北海道](https://www.pref.hokkaido.lg.jp/sr/gid/fis016.html)<br>[ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/itou/) |
| **スズキ**<br>`seabass` | 全長100cm。30cmまでをセイゴ、60cmまでをフッコと呼ぶ | [茨城県](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/048_suzuki.pdf) |
| **アカメ**<br>`akame` | 大型は全長1.3m以上 | [海洋政策研究所・四万十川の調査](https://www.spf.org/opri/newsletter/289_2.html) |
| **ボラ**<br>`mullet` | 50cm前後が多く、最大で80cmを超える | [ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/bora/) |
| **クロダイ**<br>`blackbream` | 最大で70cmほど。釣れるのは20〜50cm | [ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/kurodai/) |
| **マルタ**<br>`maruta` | 体長35〜45cm | [北海道](https://www.pref.hokkaido.lg.jp/sr/gid/fis008.html) |
| **コノシロ**<br>`gizzardshad` | 全長30cmほど。三番瀬では14〜25cm | [日本語版ウィキペディア](https://ja.wikipedia.org/wiki/%E3%82%B3%E3%83%8E%E3%82%B7%E3%83%AD)<br>[千葉県](https://www.pref.chiba.lg.jp/shizen/sanbanze/database/seibutsu/konoshiro.html) |
| **サヨリ**<br>`halfbeak` | 1年で全長22cmほど、最大40cm | [茨城県](https://www.pref.ibaraki.jp/nourinsuisan/suishi/teichaku/documents/r7sayori.pdf) |
| **マハゼ**<br>`mahaze` | 全長13〜25cm | [茨城県](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/073_mahaze.pdf) |
| **クサフグ**<br>`puffer` | 15cm前後、最大で25cmほど | [ホンダ釣り倶楽部](https://www.honda.co.jp/fishing/picture-book/kusafugu/) |
| **カダヤシ**<br>`mosquitofish` | 雌は5cm、雄は3cmほど | [国立環境研究所 侵入生物データベース「カダヤシ」](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50230.html) |
| **カワバタモロコ**<br>`goldenmoroko` | 体長3〜6cm。雌のほうが大きい | [三重県「カワバタモロコ」](https://www.pref.mie.lg.jp/common/content/000967916.pdf) |
| **イトヨ**<br>`stickleback` | 陸封型は約5〜7cm | [Wikipedia「イトヨ」](https://ja.wikipedia.org/wiki/イトヨ) |
| **タイリクバラタナゴ**<br>`rosybitterling` | 全長6〜8cm | [国立環境研究所 侵入生物データベース「タイリクバラタナゴ」](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50080.html) |
| **アブラボテ**<br>`oilybitterling` | 体長4〜7cm。大きいもので10cm | [Wikipedia「アブラボテ」](https://ja.wikipedia.org/wiki/アブラボテ) |
| **タモロコ**<br>`fieldgudgeon` | 全長10cmほど、最大12cm前後 | [Wikipedia「タモロコ」](https://ja.wikipedia.org/wiki/タモロコ) |
| **ホンモロコ**<br>`willowgudgeon` | 体長10cmに達する | [京都府レッドデータブック2015「ホンモロコ」](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0038.html) |
| **カワヒガイ**<br>`higai` | 体長7〜13cm | [京都府レッドデータブック2015](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0018.html) |
| **ヒイラギ**<br>`ponyfish` | 成魚5〜15cm | [国土交通省 利根川下流の資料「ヒイラギ」](https://www.ktr.mlit.go.jp/ktr_content/content/000941118.pdf) |
| **ビリンゴ**<br>`biringo` | 成魚4〜7cm | [国土交通省関東地方整備局（利根川下流）](https://www.ktr.mlit.go.jp/ktr_content/content/000941119.pdf) |
| **ルリヨシノボリ**<br>`cobaltgoby` | 全長8〜10cm、最大12cm | [Wikipedia「ルリヨシノボリ」](https://ja.wikipedia.org/wiki/ルリヨシノボリ) |
| **カジカ**<br>`sculpin` | 全長13cm程度 | [兵庫県の資料「カジカ」](https://www.kankyo.pref.hyogo.lg.jp/download_file/view/2055/20724) |
| **アカザ**<br>`torrentcatfish` | 体長約12cm | [京都府レッドデータブック2015](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0021.html) |
| **ホトケドジョウ**<br>`hotokeloach` | 親で5〜7cm | [山梨県「ホトケドジョウ」](https://www.pref.yamanashi.jp/documents/6780/100908hotokedojou.pdf) |
| **ツチフキ**<br>`mudgudgeon` | 全長約10cm | [国立環境研究所 侵入生物データベース](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50450.html) |
| **カマツカ**<br>`pikegudgeon` | 体長15〜20cm | [Wikipedia「カマツカ」](https://ja.wikipedia.org/wiki/カマツカ_%28魚%29) |
| **オヤニラミ**<br>`eyespotperch` | 最大で約10cm | [京都府レッドデータブック](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0023.html) |
| **ドンコ**<br>`sleeper` | 全長は最大で25cmほど | [神奈川県水産技術センター研究報告 第1号](https://www.pref.kanagawa.jp/documents/11497/533828.pdf) |
| **ギギ**<br>`gigi` | 全長15〜30cm | [三重県水産研究所](https://www.pref.mie.lg.jp/suigi/hp/16189017502.htm) |
| **ワタカ**<br>`wataka` | 全長30cm | [いばらき魚顔帳「ワタカ」](https://www.pref.ibaraki.jp/nourinsuisan/naisuishi/gyogancho/documents/082_wataka.pdf) |
| **オショロコマ**<br>`dollyvarden` | 川で育つものは、尾叉長でほとんどが30cm未満 | [北海道立総合研究機構「オショロコマ」](https://www.hro.or.jp/upload/36089/o7u1kr00000006ko.pdf) |
| **ヒメマス**<br>`kokanee` | 尾叉長で40cmほどまで。成熟は20〜40cm | [北海道立総合研究機構「ベニザケ（ヒメマス）」](https://www.hro.or.jp/upload/36160/o7u1kr0000000cdj.pdf) |
| **タウナギ**<br>`swampeel` | ふつう40cmほど、1m前後にもなる | [Wikipedia「タウナギ」](https://ja.wikipedia.org/wiki/タウナギ) |
| **ビワコオオナマズ**<br>`lakecatfish` | 体長100cm程度。最大で全長118cm（FishBase） | [京都府レッドデータブック2015](https://www.pref.kyoto.jp/kankyo/rdb/bio/db/fis0040.html) |

## ゲームで集まる所

[habitat.ts](../src/ecosystem/habitat.ts) の `affinity` を言葉にしたもの。行き先を選ぶときの好みで、ここにしかいないという意味ではない。腹が減ると、餌のある所へも出ていく。式を変えたら、ここも直す。

| 種 | 集まる所 |
|---|---|
| **イワナ**<br>`char` | 石や倒木の陰で、流れの緩い所。水底寄り |
| **ヤマメ**<br>`cherrysalmon` | 速い流れと緩い流れの境目。深い所の、水底寄り |
| **アマゴ**<br>`amago` | 淵の深みで、水底が浅くなり始める斜面。10cmまでは、浅く緩い岸ぎわ |
| **ニジマス**<br>`rainbowtrout` | 川では、流れの速い所。湖では、決まった好みがない |
| **アブラハヤ**<br>`fatminnow` | 水底の近く。流れの緩い所を好む |
| **アユ**<br>`sweetfish` | 流れが速く、藻の付いた石や砂れきのある所 |
| **オイカワ**<br>`minnow` | 浅く開けた所。少し流れのある所を好む |
| **カワムツ**<br>`dace` | 水面の近く。流れが緩く、物陰のある淵 |
| **ウグイ**<br>`redfin` | 深く、流れの緩い所 |
| **ハス**<br>`bass` | 流れが緩く、水草や岩のない開けた所 |
| **ワカサギ**<br>`smelt` | 岸から離れた深い所の、水の中ほど。物陰には寄らない |
| **メダカ**<br>`ricefish` | 浅く、流れの緩い所の、水面の近く |
| **モツゴ**<br>`moroko` | 流れの緩い泥底 |
| **タナゴ**<br>`bitterling` | 流れの緩い所 |
| **ドジョウ**<br>`loach` | 流れの緩い泥底。砂底にもいる |
| **ギンブナ**<br>`crucian` | 泥底の近く。流れの緩い所を好む |
| **ヘラブナ**<br>`whitecrucian` | 水底から離れた、流れの緩い所 |
| **ブルーギル**<br>`hunter` | 水草の中。流れの緩い所を好む |
| **ヨシノボリ**<br>`goby` | 砂れきの底 |
| **ニゴイ**<br>`barbel` | 砂底の近く。流れの緩い所を好む |
| **コイ**<br>`carp` | 泥底と砂底の近く。流れの緩い所を好む |
| **ウナギ**<br>`eel` | 石、倒木、水草の陰。20cmまでは浅い所、育つと深い所 |
| **カムルチー**<br>`apex` | 水草のある浅い所。流れの緩い泥底を好む |
| **ナマズ**<br>`catfish` | 物陰のある泥底。浅く緩い所を好む |
| **イトウ**<br>`taimen` | 川では、深く流れの緩い、物陰のある所。湖では、決まった好みがない |
| **スズキ**<br>`seabass` | 水草や岩のない、開けた深い所。流れの当たる所を好む |
| **アカメ**<br>`akame` | 石、倒木、水草の陰。深い所を好む |
| **ボラ**<br>`mullet` | 浅く、流れの緩い泥底 |
| **クロダイ**<br>`blackbream` | 石や倒木のすぐそばの、水底近く |
| **マルタ**<br>`maruta` | 流れの速い、砂れきの水底近く |
| **コノシロ**<br>`gizzardshad` | 水底から離れた、水草や岩のない開けた所 |
| **サヨリ**<br>`halfbeak` | 水面のすぐ下の、開けた所 |
| **マハゼ**<br>`mahaze` | 流れの緩い、砂や泥の底 |
| **クサフグ**<br>`puffer` | 浅く、流れの緩い砂底 |
| **カダヤシ**<br>`mosquitofish` | 浅く、流れの緩い所の、水面の近く |
| **カワバタモロコ**<br>`goldenmoroko` | 流れの緩い、水草のある浅い所 |
| **イトヨ**<br>`stickleback` | 湖では、北西の湧き水のそば。小川と湖から出る川では、草のある緩い流れ |
| **タイリクバラタナゴ**<br>`rosybitterling` | 流れの緩い、水草のある所 |
| **アブラボテ**<br>`oilybitterling` | 物陰や草のそばの、水底近く。流れの緩い所を好む |
| **タモロコ**<br>`fieldgudgeon` | 流れの緩い泥底の近く |
| **ホンモロコ**<br>`willowgudgeon` | 湖の、水底から離れた深めの所 |
| **カワヒガイ**<br>`higai` | 砂れきの底の近く。石や草のそばを好む |
| **ヒイラギ**<br>`ponyfish` | 流れの緩い、開けた砂底の上 |
| **ビリンゴ**<br>`biringo` | 浅く、流れの緩い泥底の上 |
| **ルリヨシノボリ**<br>`cobaltgoby` | 石と砂れきの底。流れの速い所を好む |
| **カジカ**<br>`sculpin` | 石と砂れきの底。流れの速い所を好む |
| **アカザ**<br>`torrentcatfish` | 石と砂れきの底で、石の陰 |
| **ホトケドジョウ**<br>`hotokeloach` | 水草の中。流れの緩い所を好む |
| **ツチフキ**<br>`mudgudgeon` | 流れの緩い泥底 |
| **カマツカ**<br>`pikegudgeon` | 物陰のない砂底 |
| **オヤニラミ**<br>`eyespotperch` | 石、倒木、水草の陰で、流れの緩い所 |
| **ドンコ**<br>`sleeper` | 石、倒木、水草の陰の水底。流れの緩い所を好む |
| **ギギ**<br>`gigi` | 石、倒木、水草の陰の水底。深い所を好む |
| **ワタカ**<br>`wataka` | 水面の近くで、水草のある緩い所 |
| **オショロコマ**<br>`dollyvarden` | 石や倒木の陰で、流れの緩い深み |
| **ヒメマス**<br>`kokanee` | 湖の深い所の、開けた水 |
| **タウナギ**<br>`swampeel` | 浅い泥底と、物陰 |
| **ビワコオオナマズ**<br>`lakecatfish` | 湖のいちばん深い所と、その上の沖 |
| **カゲロウの幼虫**<br>`mayflynymph` | 石と砂れきの上や、石の陰。流れの速い所を好む |
| **カワゲラの幼虫**<br>`stoneflynymph` | 石と砂れきの上や、石の陰。流れの速い所を好む |

## 地域差と移入をどう読むか

- **ヤマメとアマゴ**は本来の分布を水系や地域で分けて考える。放流で両者の分布が変わった所もある。同じ川で上からオショロコマ、アマゴ、ヤマメという並びは、現在の[ゲーム内配置](../src/world/areas.ts)に固有の演出。[大阪環農水研・ヤマメ](https://www.knsk-osaka.jp/zukan/zukan_database/tansui/2750b34e3c47c34/1950b71361cfd15.html)、[四万十川財団・アマゴ](https://www.shimanto.or.jp/?p=6588)
- **ハス**は琵琶湖・淀川水系や三方湖に自然分布し、筑後川にはアユの放流に伴って移入された。日本在来の魚でも、水系によっては移入された魚になる。[国交省・筑後川](https://www.qsr.mlit.go.jp/chikugo/siryo/02-kawa/01_chikugo/gyorui/hasu.html)
- **イトウ**は北海道の水系を参考にした。湖から川へ移動できるか、稚魚の隠れる岸があるかまで考えたい。湖の沖だけで一生を過ごす設定では、この生活史を表現できない。[道総研・河川環境](https://www.hro.or.jp/fisheries/publication/ima/o7u1kr000000546i.html)、[道総研・朱鞠内湖](https://www.hro.or.jp/upload/41319/kenpou924itou.pdf#page=3)
- **カムルチー、ブルーギル、ニジマス**は国外から日本に持ち込まれた魚。環境が適することと、その水系に入ってきた履歴を区別する。[神奈川県・カムルチー](https://www.pref.kanagawa.jp/docs/a4y/images/kamuruti.html)、[国立環境研・ブルーギル](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50310.html)、[国立環境研・ニジマス](https://www.nies.go.jp/biodiversity/invasive/DB/detail/50150.html)
- **アカメとイトウ**が同じ川にいるのは、ゲームだけの演出。水域は分け、イトウは下流、アカメは河口とそのすぐ上に置く。アカメは高知県や宮崎県などの暖かい沿岸と河口、イトウは北海道の川の魚で、分布は重ならない。
- **クロダイ、サヨリ、コノシロ、クサフグ**は、もともと海や内湾の魚。ゲームには海がないので、河口で一生を過ごす。スズキ、ボラ、マハゼも、実際には海へ下って産む。
- **ホンモロコ、ビワコオオナマズ、ワタカ**は琵琶湖・淀川水系、**オショロコマ**は北海道、**ヒメマス**は冷たい湖、**カワバタモロコ、アブラボテ、オヤニラミ、ドンコ、ギギ、タモロコ**は主に西日本の魚。一つの水系にそろうのは、ゲームだけの演出。
- **タイリクバラタナゴ、カダヤシ**は国外から入った魚。**ワタカ、ツチフキ、オヤニラミ、ギギ、タモロコ**のように、国内のほかの水系へ持ち込まれて増えている魚もいる。
- **ルリヨシノボリ、ビリンゴ、ヒイラギ**は、実際には海ともつながって暮らす。ゲームでは、その水域で一生を過ごす。

## minamo での表現案

以下は上の調査をもとにした設計案。追跡距離、出現率、水深の上限を裏付ける実測値は今回の調査では得ていない。

1. **湖のカムルチー**　湖でも水草が茂る湾奥と開けた沖を分ける。暖かい時期には湾奥で待ち、獲物が草の切れ目を越えて深い沖へ進むにつれ、追うのをやめて岸へ戻りやすくする。米国ポトマック川水系の[電波追跡研究の抄録](https://onlinelibrary.wiley.com/doi/full/10.1111/j.1600-0633.2010.00437.x)にある約88cmは繁殖期に選んだ浅場の値。日本の湖での潜水限界や追跡中止の境界には使えない。
2. **一つの淵**　上流から流れ込む場所にヤマメ、木陰の表層にカワムツ、底近くにアブラハヤがいる光景を、各種の分布が重なる水系で表現する。水深と魚が底からどれだけ離れているかを別々に扱う。
3. **田んぼと水路**　水が入った時期に魚が移動できる経路を考える。水田が干上がる時期にも水が残る土水路や、タナゴが産卵できる二枚貝の有無で、その場所で世代をつなげるかが変わる。

**資料の限界**　各行は出典の図鑑解説、研究報告、論文抄録などの要約。地域や季節が限定された観察を全国共通の数値には換算していない。特に湖の沖での遊泳深度、昼夜の移動、捕食・逃避中に普段の場所をどこまで離れるかは、魚種別の追加調査が必要。
