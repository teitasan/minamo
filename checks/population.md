# 地形を反映した個体群の検証

## 計測データ

地形、適地、初期配置、食性や成長段階を変えたら、リポジトリ直下で `npm run population:map` を実行する。出力先は `src/ecosystem/population-map.json`。比較用に別ファイルへ出す場合は `npm run population:map -- /tmp/minamo-map.json` のように指定する。

- 初期分布は各区間で乱数種1の配置を測る。変態前のオタマジャクシを変態先ごとに数え、空から来る虫は外部供給にする。
- 各種・段階の代表体長ごとに、水深・底質・流れ・遮蔽・水草・面積・生息適性から格子の選択確率を求める。全格子で両者の確率の小さい方を足した値が捕食者と獲物の重なり。水域内の水平方向の重なりを近似しており、追跡経路や同じ時刻の遊泳深度までは表さない。
- 背景の個体群は初期配置の25倍、餌利用係数0.35、繁殖の密度係数0.55。5秒ごとに餌、捕食、栄養、死亡、成熟、繁殖を更新し、1分ごとに区間間を移動する。各集団の count は実体を含み、各段階の count は実体を除く。
- 実体化中は位置・体長・HP・満腹度・スタミナと近隣の餌で行動する。実体になった個体は背景の抽選から外す。成長後の段階で背景に戻す際には個別の傷や空腹、正確な位置は保持しない。背景の餌と実体用の局所的な餌は別会計。狩り場の回復は実際の移動と離れた適地からの再配置で起こり、固定地点に対する旧実験の3帯は使わない。
- 世代交代は同一プレイの個体群を引き継ぐ。新規開始・再読み込みは初期化する。

## 実行方法

以下は描画を省いた検証。最初の引数が乱数種、次がゲーム内の分数。

```sh
for check in population-idle resident-idle lineage-play; do
  node_modules/.bin/rolldown "checks/$check.ts" -p node -f esm -o "node_modules/.cache/$check.mjs" -e three
done
node node_modules/.cache/population-idle.mjs 1 1440
node node_modules/.cache/resident-idle.mjs 1 60 pond
node node_modules/.cache/lineage-play.mjs 1 22 pond
```

- population-idle は全区間を背景の個体群だけで進め、5秒ごとに収支と絶滅を確認する。第3引数に旧I案の global idle の記録を渡すと毎分の個体数と成体数を照合する。
- resident-idle は指定区間に定点観察者を置き、昼夜を時刻0から進める。指定区間の実体を60Hzで動かし、他の区間は背景だけを計算する。5秒ごとに実体数と総数の整合を確認し、1分ごとに記録する。実体がゼロでも背景に残っていれば絶滅としない。
- lineage-play は開始区間を指定すると初代から2代目の開始までを確認する。地形・獲物・相手の座標を参照して遊泳と噛みつきの入力を生成する。通常の初期体長、空腹、被食、釣り、繁殖条件を使う。開始区間を省略すると池から時間内に何世代も続ける。
- 全区間のIDは `node -e "console.log(Object.keys(require('./src/ecosystem/population-map.json').zones).join(' '))"` で取得できる。
