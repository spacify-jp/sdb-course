# このリポジトリでの作業ルール（Claude向け）

サテライトデータビジネス検定 対策講座（非公式）の新しいサイト。STUDYing の「公式サイト」と「会員ページ」の2層の構造を参考にしている。旧サイトは spacify-jp/eisei-kouza（https://spacify-jp.github.io/eisei-kouza/）で、当面は両方を動かす。

## 置き場所

| 場所 | 中身 |
|---|---|
| `course/` | 講座のデータ。`course.js`（目次）、`chapters/chNN.js`（章）、`mock/mockN.js`（模擬試験）、`glossary.js`（用語集と10問力試し）、`figdata.js`（図） |
| `learn/` | 学習画面（講座の本体）。`engine.js`（表示）、`focus.js`（連続日数など）、`app.css` |
| `assets/` | 共通。`site.css`（見た目）、`my.js`（学習側の画面）、`store.js`（学習記録の読み書き） |
| `scripts/build.py` | 公開側と学習側のページを `_site/` に作る。特集記事と動画は旧サイトのリポジトリから取り込む |
| `scripts/outline.mjs` | 講座のデータから軽い目次（`assets/outline.js`）を作る。build.py が呼ぶ |
| `data/notices.json` | 学習側の「お知らせ」 |

## 決まりごと

- 学習の記録の読み書きは、必ず `S2D.store`（`assets/store.js`）を通す。localStorage を直接使わない。あとでログインと保存の外部サービス（Supabase、Firebase など）に差し替えるのは、このファイルだけ
- 書体は STUDYing と同じ並び（Hiragino → Helvetica Neue → Arial → Meiryo）。外部から書体を読み込まない。学習画面の本文は17px
- 色は学習画面と同じ（紺 #12314f、青 #1f5f99、金 #e0a21b）
- 特集記事・動画のもとは旧サイトのリポジトリ。記事を直すときは旧サイトのリポジトリで直す（このリポジトリには記事を置かない）
- 講座の誤りを直すときは `course/` の章ファイルを直す
- ログインが要る機能（購入、Q&A、勉強仲間）は、まだ作らない
- 衛星データマーケッター講座と解析エンジニア講座は「COMING SOON」（`scripts/build.py` の `course_cards`）
- main に直接書き込まない。プルリクエストにする（最初の公開を除く）
- 手元で確かめるとき：`CONTENT_DIR=<旧サイトのクローン> python scripts/build.py` のあと `_site/` を `/sdb-course/` として配信して開く

## 会員制（決まったこと。2026-12-06）

- ログイン方式の月額会員制にする。Supabase（メールのリンクでログイン、学習記録の保存、有料の章の非公開の置き場、Stripe の知らせを受けるプログラム）と Stripe（月額課金、購入者用の管理画面）
- 無料：第1〜2章と10問力試し。会員：第3章から第11章と模擬試験
- 有料の章の原稿は、公開リポジトリから非公開のリポジトリへ移す。GitHub Pages には置かない
- 学習記録：ログインした人は Supabase、していない人は今までどおりブラウザの中（`assets/store.js` の差し替えで切り替える）
- 法人ライセンス（担当者が受講者を追加し、進み具合を見る）は、個人の月額のあとに足す
- 料金：月額560円、年額4,000円（どちらも税込）
- 未定：ログインのメールの送信元、Supabase と Stripe のアカウント（利用者が作る）
- 本番の前に：特商法表示（月額の金額、自動更新、解約の方法）、利用規約、プライバシーポリシー、申し込みの最終確認画面
