# minamo

PS2『うお 7つの水と伝説のヌシ』の精神的後継作を目指す、Three.js のブラウザゲーム。日本語で回答する。

## 読む順
1. `docs/design.md`：決定事項。仕様書と食い違う場合はこちらを優先
2. `docs/spec-reference.md`：ユーザーの元の仕様書。参照用で、書き換えない
3. `docs/research-uo.md`：原作の調査結果と出典
4. `docs/wiki/index.html`：全種の生息域、食性、大きさの図鑑。1種ぶんは `grep -A 45 'id="sweetfish"' docs/wiki/index.html` で読める。自動で作るので、直接は書き換えない
5. `docs/fish-modeling.md`：生き物を1種作り、ゲームに入れるまでの手順。新しい種を作るとき（魚以外も）に読む

## コマンド
- `npm run dev`：開発サーバー
- `npm test`：規則のテスト
- `npm run build`：型検査とビルド
- `npm run wiki`：図鑑（`docs/wiki/`）を作り直す。種のデータ、水域の数、`docs/fish-habitats.md`、`docs/feeding-ecology.md` を変えたら動かす。姿を変えたら、先に開発サーバーの `/wiki-photos.html` を開いて写真を撮り直す

`main` に送ると、GitHub Actions が https://teitasan.github.io/minamo/ へ自動で公開する（`.github/workflows/deploy.yml`）。

## 約束
- 調整する数値は `src/config.ts`、種の追加は `src/creatures/species.ts` に書く。
- `src/rules/` は Three.js を読み込まない純粋な関数だけにし、変更したらテストも直す。
- 長さは 1 = 10cm、体長（size）は cm。魚の正面は +Z。
- ゲームの更新は `src/core/loop.ts` の固定間隔で行い、描画のフレームレートに依存させない。
- 外部の3Dモデルは使わず、形はコードで作る。原作の題名、キャラクター、素材は使わない。
- 設計を変えたら `docs/design.md` も同じ変更で直す。
