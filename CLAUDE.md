# このリポジトリでの作業ルール（Claude向け）

サテライトデータビジネス検定 対策講座の新しいサイト。STUDYing の「公式サイト」と「会員ページ」の2層の構造を参考にしている。旧サイトは spacify-jp/eisei-kouza（https://spacify-jp.github.io/eisei-kouza/）で、当面は両方を動かす。

## 置き場所

| 場所 | 中身 |
|---|---|
| `course/` | 講座のデータ。`course.js`（目次）、`chapters/ch01.js`・`ch02.js`（無料の章）、`outline-paid.json`（会員の章の目次の控え）、`glossary.js`（用語集と10問力試し）、`figdata.js`（図） |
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
- 講座の誤りを直すときは、第1〜2章は `course/` の章ファイル、第3〜11章と模擬試験は非公開のリポジトリ spacify-jp/sdb-course-private を直す
- ログインが要る機能（購入、Q&A、勉強仲間）は、まだ作らない
- 独自資格の講座（衛星データビジネス活用講座＝衛星データビジネス活用検定〔仮〕、衛星データ解析エンジニア講座＝衛星データ解析実技検定 基礎級）は、2026-12-08 に公開した（講座は会員プラン、検定は受験の申し込みを受付中。試験の形式と日程は予定）。ページは `scripts/certs.py`、中身は `course/certs.json`。講座一覧は「検定対策」と「独自資格」の2つに分ける（`scripts/build.py` の `course_cards`）。運営は Spacify合同会社と書く
- 2026-12-10 に「衛星データマーケッター」を「衛星データビジネス活用」に改名した（佐藤さんの指示。講座＝衛星データビジネス活用講座、検定＝衛星データビジネス活用検定〔仮〕、合格者の名乗り＝SD認定 衛星データビジネス活用、略称＝ビジネス活用講座、英語＝Satellite Data Business Application）。中の名前（講座キー `marketer`、URL の `courses/marketer/`・`my/marketer/`・`learn/marketer/`、Stripe の検索キー `marketer_*`、合格証の番号の頭 SDM、記録のキー `sdb-cert-marketer-…`）は、今までの契約と記録が切れないよう変えない。外部の「サテライトデータビジネス検定」と取り違えられないよう、並べて書くときは当社独自のものだと添える
- 独自資格の社外秘（問題プール、配点、会員向けの模擬試験、実技の正解など）と、もとの引き継ぎ資料は、非公開の spacify-jp/sdb-course-private の `certs/` にだけ置く。ビジネス活用講座の業界本の原稿はサイトに載せない
- main に直接書き込まない。プルリクエストにする（最初の公開を除く）
- 手元で確かめるとき：`CONTENT_DIR=<旧サイトのクローン> python scripts/build.py` のあと `_site/` をいちばん上（`/`）として配信して開く
- 公開のアドレスは独自ドメイン https://satellite-to-decision.com/（2026-12-12。GitHub Pages のカスタムドメイン、DNS は Cloudflare）。正本は `scripts/site_conf.py`。Edge Function は秘密の値 `SITE_URL` を読む。学習画面の JS は開いているページから組み立てる。前の https://spacify-jp.github.io/sdb-course/ は自動で転送されるので、本や印刷物の古いリンクも生きている。新しく書くリンクは新しいアドレスにする

## 教材の書き方（2026-12-15 佐藤さんの決定）

- 全角のコロン「：」を、講座の本文・問題・見出し・図に使わない。2026-12-16 から、サイトのページの文（公開のページ・学習画面・マイページ・規約・フッター。佐藤さん「本文以外のサイトページも消したい」）も同じ。ラベルと値は全角の空白（「正解　B」）か「は」でつなぎ、「運営：〜」は「運営会社　Spacify合同会社」か「Spacify合同会社が運営」にする。`scripts/build.py` の `colon_check` が、作ったページに残る「：」を出す（旧サイトから取り込む記事は旧サイトで直す）（「民間：〜。政府・自治体：〜」のような「見出し語：説明」は AI が書いたと思われる）。文にするか、項目が並ぶときは段落を分けるか箇条書きにして改行する
- 解説は、衛星データを使う側（受け取って判断する側）の視点で書く。「目安として伝える」のような売る側・届ける側の言い方にしない（「目安と受け止める」）

## 上のメニューと4分野（2026-12-14 佐藤さんの決定）

- 上のメニューの順は 私たちについて → サットAIにきく（2026-12-17 佐藤さんの指示。前は「サットAI」） → 学ぶ → 衛星データ解析 → 業界レポート → 法人の方へ → 「…」。`scripts/build.py` の `PUB_NAV`・`NAV_MENUS`
- 2026-12-19 佐藤さんの指示。「業界・市場レポート」は「業界レポート」と呼ぶ。ニュースと言語の切り替えは、いちばん右の「…」（`more_menu`。カーソルでは開かず押すと開く。スマホのメニューでは「ニュース・言語」）にまとめる。解析のツール（`lab/`）は学ぶに含めず、上のメニューの「衛星データ解析」（`ANALYSIS_MENU`、トップは `lab/` の `lab_top`）に置く。公開中のツール（`flood.LAB_READY`）だけをリンクにし、InSAR は `INSAR_ROW`（準備中。できたらリンクにする）
- 学ぶ・業界レポート・ニュースの中は、衛星の4分野（観測・測位・通信・気象。`FIELDS`）の色つきの見出しで分ける。1つのページを複数の分野に出してよい（コピーはしない）。中身は `LEARN_MENU`・`REPORT_MENU`・`NEWS_MENU`。学ぶの中には「トップへ」の行を置かない
- 学ぶのトップは `courses/`（`learn_top`）、業界レポートのトップは `reports/`（`scripts/reports.py`）。上の帯は「私たちについて」と同じ（`ab_hero`）。「月額1,480円で、AIに答えを聞く」（`ai_buy`。2026-12-18 からサットAIのページ `ai/` へ）と、いちばん下の見放題のボタン1つ（`plan_cta`）は離して置く
- 分野の講座（観測・測位・通信・気象の7講座）は 2026-12-15 に公開した（下の「分野の講座」）。測位・通信・気象のレポートは準備中で、予約は `data/waitlist.json` の report-gnss など。講座を足したら `LEARN_MENU` と `FIELD_WAIT` を直す。2026-12-17 佐藤さんの依頼で、分野をまたぐ「衛星開発の基礎講座」（`satdev-basic`、field は cross。`LEARN_MENU` の cross と学ぶのトップの「分野をまたいで学ぶ」・「目的から選ぶ」）を足した
- ニュースの分野は記事の言葉で振り分ける（`FIELD_WORDS`・`fields_of`）。`news/?f=<分野>`
- 宇宙機関の新しい動き（2026-12-16 佐藤さんの依頼）は `agencies/`（`scripts/agencies.py`、中身は `data/agencies.json`）。ESA・NASA・JAXA・ISRO の発表を、日付と出典（一次資料を先に）つきで、使う側の見方を添えて並べる。トップの最初の画面の下に、機関名が小さく流れる帯（`agencies.band`）を置き、ニュースのメニューの「分野をまたぐ」からも行ける。機関名は文字だけで、ロゴは使わず、提携や監修と読める書き方はしない。項目を足すときは出典で日付と数字を確かめ、`updated` も直す
- サイトのトップ（`build_brand`）のデザインは変えず、最初の画面に「AI に聞く」の大きなボタンだけを置く
- 2026-12-16 佐藤さんの依頼で、トップの最初の画面に写実的な衛星の画像（通信・測位・気象・地球観測〔光学・SAR〕）を置いた。PC（幅1180px以上）は見出しの右側、スマホとせまい画面は見出しの下に横1列（`scripts/build.py` の `SAT_ITEMS`・`SATS`、画像は `assets/sats/`、見た目は `assets/site.css` の `.b-sats`）。画像は NASA の公開3Dモデル（Landsat 8・GOES-R・TDRS・SMAP、パブリックドメイン）を背景を透明にして描き出したもの。測位衛星は公開モデルが無いので当社が3Dで作った一般的な形。平面の絵（前の版）には戻さない

## 発信とトップの読者（2026-12-08 決定）

- **メインのターゲットは3つの場面**（佐藤さんの決定。絶対）：1 新しい分野で社内に先輩がいない（役割＝先輩の代わり）、2 転職で社内育成の外に出て自分で学ぶしかない（自習の道筋）、3 新分野で評価の物差しがない（認定という物差し）。サイトのコピー・見出し・説明文（description）・SEO の言葉は、すべてこの3つのどれかに寄せる。全体の決め台詞は「衛星を軸に。」（`BRAND_COPY`。2026-12-09 に「衛星データの、先輩の代わりに。」から変更）。3つの場面の文と入口は `scripts/build.py` の `SCENES`（トップの「3つの場面の、学ぶ場所です」）。決め台詞・SEO の言葉・各 SNS のプロフィール文の正本は eisei-kouza の `patterns/persona.md` の先頭
- トップの「4つの場面」（`SCENES`。4つ目「担当業界の最新活用事例が少ない」は 2026-12-09 に追加、入口は市場を読む）の見出しは、読み手の困りごと（〜できない・〜がない）で書く。「先輩の代わり」のような解決側の言い方は見出しにしない（2026-12-09）
- 講座の路線図（場面ごとの学ぶ順番）は `scripts/build.py` の `ROUTES`。検定対策講座のページ（`courses/sdb/`）に出す（学ぶのトップ `courses/` は 2026-12-14 から「目的から選ぶ」）。章や講座を足したら、ここも見直す
- 無料の「宇宙業界の仕事入門」（場面2 の入口。6ステップ、`career/intro/`）は `scripts/career_intro.py`。2026-12-10 から、検定対策講座と同じ学習画面で学ぶ：`learn/career/`（ステップ）、`my/career/`（学習ページの上のタブ「仕事入門（無料）」）、目次と章は `course/career/` にビルドで作る。ログインは要らない。前のステップのページ `career/intro/s1〜s6/` は学習画面へ転送する（`?from=`・`utm_` を渡す）。中身（本文・練習問題・説明させる問い・出典）も同じファイル。8原則に合わせ、数字は出典を開いて確かめたものだけ。約束（転職・合格・年収）はしない
- 場面3 の物差しは、サテライトデータビジネス検定（外部の検定）と当社の独自資格。当社が検定を認定するように読める書き方はしない
- 「非公式の講座です」「運営団体とは関係ありません」といった注意書きは、サイトのどこにも置かない（2026-12-10 佐藤さんの決定。フッター・利用規約・特商法・FAQ・学習画面・英語版も含めて外した）。そのかわり、公式・公認・監修と読める書き方もしない。最新の日程・範囲は検定の公式サイトへリンクする
- 場面3 の見出しは「名刺や履歴書に書いて、知識の水準を伝えたい」、路線図では「名刺や履歴書に書きたい」（2026-12-10 佐藤さんの指示）。当社の独自資格の合格者は、名刺や履歴書に「SD認定」（SD＝Satellite to Decision）と書ける（例：「SD認定 衛星データビジネス活用」「SD認定 衛星データ解析実技 基礎級」。`course/certs.json` の `sdTitle`）。SD認定と書くときは、当社独自の認定で、サテライトデータビジネス検定とは別のものだと同じ文脈で添える

- 発信（X・note・YouTube・LINE）と、サイトのトップの見出し・最初の導線は、次の2人に向ける。正本は spacify-jp/eisei-kouza の `patterns/persona.md`
  1. **サテライトデータビジネス検定を受けようとしている社会人**（主軸）→ 10問力試し、`exam/`（試験情報と勉強法）、無料の第1章
  2. **宇宙産業への転職を考えている人** → `career/`（宇宙業界で働きたい方へ。「検定は業界の基礎を学んだことを示す材料の1つ」）
- トップ（`scripts/build.py` の `build_brand`）は、見出し・「こんな方のための講座です」・「していること」をこの2人に向ける。法人・自治体・海外向けは、メニューとフッターにだけ置く（ページは消さない）
- 検索される言葉（サテライトデータビジネス検定 勉強法・過去問・対策、宇宙業界 転職 など）を、ページの題名と説明（description）に、中身に合うときだけ入れる
- 「合格できる」「転職できる」「年収が上がる」などの約束はしない。過去問は使っていないと正直に書く。検定の過去問は公表されていないので、自社で作った問題は「オリジナル」ではなく「予想問題」（模擬試験）・「練習問題」（理解チェック・章末テスト）と書く（2026-12-16 佐藤さんの指示。`exam/#kakomon`）。本番に同じ問題が出るとは書かない
- LINE の友だち追加の直後のあいさつは Edge Function `line-webhook`（`supabase/functions/line-webhook/`。2026-12-10）。あいさつのすぐ下で「衛星のこと、このサービスのこと、なんでも聞いて」とサットAIへの質問を呼びかけ（質問の例つき。2026-12-19 佐藤さんの依頼。友だち追加の入口はどれも記事の配信として案内しているため）、2通目のボタンの先頭に「サットAIに聞いてみる」（押すと例の質問 `TRY_Q` がそのまま送られる。2026-12-19）、「Web で会員の学び場を運営中」と書き、無料の会員登録（`login/?from=LINE-welcome`）・10問力試し・仕事入門へ誘う。「コミュニティ」とは書かない（勉強仲間・Q&A を作るまで。佐藤さんの決定）。秘密の値は LINE_CHANNEL_SECRET と LINE_CHANNEL_ACCESS_TOKEN、JWT の確認は切る。LINE Official Account Manager の「あいさつメッセージ」はオフ
- LINE の毎朝の学習案内（2026-12-16 佐藤さんの依頼）：次に学ぶステップと、そのステップの音声・動画を、本人が受け取ると選んだ人だけに毎朝7:30に1通送る。初めは受け取らない。選ぶボタンは学習ページの「記録と設定」（`my/settings/#line`。`assets/my.js` の `lineBox`）と、LINE の中（学習案内の下のボタン、「停止」「再開」の言葉）。LINE のトークの下のボタン（クイックリプライ、`line-webhook` の `quick`）は、学習案内・記事の配信のオンオフと「配信の設定を見る」を、いまの設定に合わせて出す（2026-12-17）。サイトのアカウントと LINE は、記録と設定で出す6桁のコード（30分有効）を公式アカウントに送ってつなぐ（`line-webhook` が受ける）。表と関数は `supabase/line.sql`（line_links。SQL Editor で実行する）。送るのは非公開のリポジトリの `ops/line/daily.py`（止めるのは `ops/switches.json` の line_learn）。火・金の記事の配信の通数を月末まで残し、足りない日は送らない
- LINE で送られたふだんの質問（「停止」「再開」・コード以外で4文字以上）には、LINE の中でサットAIが答える（2026-12-16 佐藤さん「LINEユーザーはその時点で会員登録みたいなものだから、すぐにサットAIを使えるようにして」）。`line-webhook` の `askAI` が、本文に LINE_CHANNEL_SECRET の HMAC（`x-s2d-line`）を付けて `ai-chat` に渡し、まとめて返った答えを LINE の文に直して返信する（期限切れならプッシュ）。サイトとつないでいない友だちは無料で `ai_settings.free_limit` 回（3回。`ai_line_usage`）、つないだ人はサイトと同じ数え方で会話もサイトの履歴に残る（`supabase/ai_line.sql`。ai.sql・line.sql のあとに実行）。会員でない人の全員の1日の上限は、サイトと LINE を合わせて数える
- 講座系のページ（`courses/`、`courses/sdb/`、学習ページのホームとコース）には「音声版解説あり・移動中も耳で楽々」のワッペンを出す（`scripts/build.py` の `audio_badge`、`assets/my.js` の `audioBadge`。2026-12-10）。章の `audio:` から自動で章を書くので、音声のある章を足せば文言も増える。音声の無い章を「音声つき」と書かない
- LINE は「毎朝1問」をやめ、記事の配信にした（2026-12-08。`scripts/ops/line_articles.py`、動かすのは非公開のリポジトリの `.github/workflows/line-articles.yml`、止めるのは `data/line-articles.json` の on）。火・金の朝7:10に1通。2026-12-17 から友だちが一人ずつ止められる（LINE で「記事停止」「記事再開」かトークの下のボタン。`supabase/line.sql` の line_prefs。止めた人がいれば、その人を除いて送る）。火曜は場面1（衛星データのことを、社内で聞ける人がいない）と①に向けて記事＋無料の第1〜2章、金曜は場面2（会社の研修がないので、ひとりで学ぶしかない）と②に向けて記事＋`career/`。見出しは `SCENES` とそろえ、困りごとの側の言い方で書く。記事はサイトの新しいニュース・活用事例から選ぶ（一覧は build.py が作る `assets/articles-feed.json`）。note の投稿が止まっていても届くよう、リンクはこのサイトの記事にする
- 2026-12-09 に佐藤さんの課題マップ（32件、根拠の区分 A/B/C）で更新。題材とページの中身は**優先5課題**（事例を応用につなげる・練習問題・目的に合う衛星とデータを選ぶ・使い道と費用感・スキルが通用するか）から選び、教材は**8原則**（練習問題中心、事例は2つ比べる、説明させる問い、用語は段階的に、できないことの明示、場面と費用感から、スキルの対応表、1単位10〜15分）に合わせる。第1〜2章を直すときもこれに寄せる（一度に書き直さない）
- サイトで研究や調査に触れるときは、著者と年（区分A）か機関と年（区分B）を添え、対象の違い（学生が対象、など）を一言書く。区分C は断定せず問いの形にする（`career/` の「こんなことで迷っていませんか」）。調査の数字は原文で確かめたものだけ

## 会員制（決まったこと。2026-12-06）

- ログイン方式の月額会員制にする。Supabase（メールのリンクでログイン、学習記録の保存、有料の章の非公開の置き場、Stripe の知らせを受けるプログラム）と Stripe（月額課金、購入者用の管理画面）
- 無料：第1〜2章と10問力試し。会員：第3章から第11章と模擬試験
- 有料の章の原稿は、公開リポジトリから非公開のリポジトリへ移す。GitHub Pages には置かない
- 学習記録：ログインした人は Supabase、していない人は今までどおりブラウザの中（`assets/sync.js` が裏で合わせる。画面の側は `S2D.store` のまま）
- 法人ライセンス（担当者が受講者を追加し、進み具合を見る）は、個人の月額のあとに足す
- 会員プランのページ（`my/plan/`）は、契約が確かめられたら「会員になりました」と最初の章へのボタン、その下に「すぐ使える資料」（PDF 5つ。`assets/my.js` の `PLAN_DL`、`assets/dl/`）を出す（2026-12-14 佐藤さんの依頼）。PDF は `python scripts/build.py` のあと `node scripts/downloads.mjs` で作ってコミットする。中身は公開している範囲（目次・ステップの要点・用語集・レポートの要約版・事業者の地図の一部）だけ。章・用語集・要約版を直したら作り直す
- 料金：**個人向けは会員プラン 月額1,480円（税込）の1つだけ**（2026-12-15 佐藤さんの決定。下の「会員プランを1つに」）。Stripe の検索キーは `sdb_monthly_1480`。買い切り3,800円は 2026-12-15、年額4,000円は 2026-12-09 に新しい受付を終了。前の月額560円・780円・買い切り・年額の契約者は、その価格と期限のまま続く
- ログインのメールは Resend から customer.hub@satellite-to-decision.com（独自ドメイン。受信は iCloud）で送る。API キーはリポジトリに書かない（Supabase の画面と GitHub の Secrets にだけある）
- アクセス解析は Cloudflare Web Analytics（Cookie を使わない）。`scripts/build.py` の `write()` が全ページに入れる
- Supabase のプロジェクトは作成済み（東京）。Stripe のアカウントは利用者が作る

## ログインと学習記録の同期（2026-12-06 に作ったもの）

- 表の定義は `supabase/schema.sql`（profiles、progress、subscriptions。どれも本人の行だけ）。表を変えたら、このファイルを直して Supabase の SQL Editor で実行する
- `assets/sync.js`：ログインしている人だけ、`S2D.store` の `sdb-` で始まる記録を progress 表と突き合わせる（あとから直したほうを残す）。ログインしていない人には何もしない
- `assets/login.js` と `login/`：メールのリンクか6桁の番号でログイン。パスワードは使わない
- Supabase のプログラムは `assets/vendor/` に置いたものを使う（外部から読み込まない）
- サイトに書いてよい鍵は publishable key だけ。secret key や service_role の鍵は、リポジトリにもチャットにも出さない
- ログインのメールの文面は `supabase/email-login.html`（Supabase の「Magic link or OTP」と「Confirm sign up」に同じものを入れている）
- 本番の前に：特商法表示（月額の金額、自動更新、解約の方法）、利用規約、プライバシーポリシー、申し込みの最終確認画面

## 会員プランを1つに（2026-12-15）

- 佐藤さんの決定：個人向けは月額1,480円の会員プラン1つで、検定対策講座・ビジネス活用講座・解析エンジニア講座・業界別レポート（全業界）・PDF版・AI に聞く（会員の回数）が見放題。別にかかるのは独自資格の受験料1,000円だけ。トップの最初の画面に「月額1,480円で見放題！」を大きく出す（`scripts/build.py` の `plan_banner`。講座一覧にも帯）
- 判定は `supabase/all_access.sql`：講座キー sdb・marketer・analysis・report のどれか1つに有効な契約（法人の席 plan='org' を含む）があれば、`is_member_of` がどの講座・report にも true。`ai_entitlements` も全講座・レポートを返す。顧問チャット（advisor）は今までどおりその契約だけ。courses.sql・reports.sql・advisor.sql・shop.sql・ai.sql のあとに実行する
- 申し込みは `stripe-checkout` の course=sdb・plan=monthly だけ（ほかは `closed` で断る）。会員の契約がどれか有効なら `already`。表示は `assets/my.js` の `PLAN`・`PLAN_INCLUDES`（`scripts/build.py` の `PLAN_INCLUDES` とそろえる）。講座のタブは無くした
- 前からの契約（買い切り・年額・ビジネス活用の月額/年額・レポート個人版の月額/買い切り・560円/780円）は、その料金と期限のまま全部使える（佐藤さんの決定「今の料金のまま、全部使えるようにする」）
- PDF版：単品の販売は終了。会員は `shop/pdf/` で `pdf_member_order()`（1人1回、amount=0）を呼び、非公開のリポジトリの `ops/shop/deliver.py` が今までどおり透かし入りで送る
- 個人の有料顧問チャットは新しい受付を終了（`assets/advisor.js` の `CLOSED`。今の契約者は解約まで使える）。左のメニューから外した
- 法人・自治体向けは、受験料（団体受験1人1,000円）を除いてすべて「個別にお見積もり」。割引（人数・業界・年払い・自治体）の記載はいったん削除（`data/business-prices.json`、非公開のリポジトリの `ops/rules/pricing-and-gates.json`・`ops/quotes/quote.py`）。ベンダー選定支援も見積もり（佐藤さんの確認済み）

## 会員の章（2026-12-06 に作ったもの）

- 第3〜11章と模擬試験は `course.js` で `paid: true`。原稿はこのリポジトリに置かない（非公開の spacify-jp/sdb-course-private と、Supabase の `course_files` 表にだけある）
- 会員かどうかは Supabase の `is_member()`（`supabase/membership.sql`）。有効な契約で一時停止していない人、支払いの遅れが7日以内の人
- 会員プランは講座ごと（2026-12-08）：検定対策講座 sdb（月額1,480円・買い切り3,800円。買い切りは subscriptions に plan='buyout'、期限は購入日から1年。次回の試験日が出たら `update subscriptions set current_period_end = greatest(current_period_end, <試験日>+90日) where course='sdb' and plan='buyout';` で延ばす）、ビジネス活用講座 marketer（月額1,980円・年額19,800円）、解析エンジニア講座 analysis（2026-12-13 から「超入門」月額480円だけ。検索キー `analysis_monthly_480`。前の月額3,980円・年額39,800円は新しく受け付けない）。契約は人×講座で1行、判定は `is_member_of(講座)`（`supabase/courses.sql`）。Stripe の価格の検索キーは `<講座>_monthly` / `<講座>_yearly`。料金の表示は `assets/my.js` の `PLAN_COURSES`。検定対策講座とビジネス活用講座は `ready: true`（申し込みのボタンを出す）。解析は第2〜6回ができるまで `ready: false`
- 学習ページの上の帯は講座のタブ（`scripts/build.py` の `LEARN_COURSES`）。ビジネス活用講座と解析のホームは `my/marketer/`・`my/analysis/`（`scripts/certs.py` の `build_member`）。講座ごとの記録のキーは `sdb-cert-<講座>-…`（検定対策講座は今までのキーのまま）
- 学習画面（`learn/engine.js`）は、会員なら `S2D.auth.loadPaid()` で原稿を受け取り、会員でなければ鍵の画面を出す
- 会員の章の目次（題名・ステップ・問題数）は `course/outline-paid.json` の控えから作る
- 原稿を公開リポジトリ、旧サイト、記事に貼らない

## 音声解説（試験的。2026-12-07）

- 第1章だけ、ステップごとに本文を読み上げた MP3 を付けている（`assets/audio/ch01/`、長さと声の表記は `index.json`）。章に `audio: "assets/audio/chNN/"` があると、学習画面の各ステップに「音声で聞く」が出る
- 作り方：`python scripts/make_audio.py <章> <声の名前> <旧サイトのクローン>`。声と仕組みは旧サイトの動画と同じ（Style-Bert-VITS2、`video/voices.yaml`）。読み方の直しは `scripts/audio_readings.yaml`（講座だけ）→ 旧サイトの `video/readings.yaml` の順
- 読み方の正本は `scripts/audio_readings.yaml` の1か所。音声を作るときは make_audio.py が自動で当てる。`card: true` の行（佐藤さんが決めた特殊な読み）は、暗記カードの裏にも「読み方」として出る（build.py が `learn/readings.js` に書き出し、`learn/drill.js` が読む。2026-12-10）
- 新しい章の音声を作る前に `python scripts/make_audio.py --check <章>` で、読みが未登録の英字の言葉を出し、佐藤さんに読みを確かめてから表に足す。表（td/th）はセルのあいだに読点を入れて読む（`scripts/narration.mjs`）
- 声は 阿井田茂（YouTube の活用事例の動画で一番多い男性の声）
- 会員の章の音声は、公開リポジトリに置かない（原稿と同じ扱い。広げるときは置き場を決める）
- 本文を直したら、そのステップの音声も作り直す（`ONLY_STEPS=s3` で1つだけ作れる）

## 友だちの紹介と、合格した人の声（2026-12-08）

- 紹介：`supabase/referral.sql`（profiles.ref_code、referrals 表、`my_ref_code()`）。リンクは `?ref=<8文字>`。`assets/store.js` が `sdb-ref-v1` に60日覚え、申し込みのときに `stripe-checkout` へ渡す。初めての申し込みなら Stripe のクーポン `REF_FRIEND_560`（初回560円引き）。`stripe-webhook` が referrals に記録し、紹介した人の Stripe の残高に560円分を足す（会員でなければ会員になったときに足す）。決まりは利用規約の第14条の2
- どのページにも `assets/store.js` を入れる（`scripts/build.py` の `write()`）。紹介の番号を覚えるため
- 合格した人の声：`supabase/voices.sql`。受験のあとの1問で「合格した」かつ満足度4以上の人に、紹介してよいかを確かめて書いてもらう。載せるのは非公開のリポジトリの定期タスクが点検したものだけ（`data/voices.json`）。空ならトップに何も出ない

## 独自資格の講座・受験・合格証（2026-12-08）

- 学習画面：`learn/marketer/`・`learn/analysis/`（`scripts/certs.py` の `build_learn`）。`learn/engine.js` を共有し、`<body data-course>` で講座を分ける。目次は `course/certs/<講座>/course.js`（非公開のリポジトリの `scripts/certs_marketer.py`・`certs_analysis.py` が作る。原稿は入れない）。原稿は Supabase の `course_files` の `<講座>-chNN`（解析は `nbNN` と `common` も）
- ビジネス活用講座は本試験（60問・90分・実務形式）に合わせ、2026-12-12 に各章へ例題・実務演習（事例の連問・図・計算・並べ替え・組み合わせ・誤り探し・すべて選ぶ）と多形式の章末問題を足し、第12章「実務形式の総合演習」（30問・45分）を加えた。学習画面（`learn/engine.js`）は問題の `kind`（single／multi＝すべて選ぶ／order＝並べ替え）、`pre`（事例の本文や図）、`exp` に対応。原稿のもとは非公開のリポジトリの `certs/marketer/course_src/`（`ex/chNN.py`・`ch12.py`）。第1章は無料（`course/certs/marketer/ch01.js` をこのリポジトリに置く。`paid: false`。作るのは非公開のリポジトリの `scripts/certs_marketer.py <このリポジトリ>`）
- 受験：`supabase/exams.sql`（exam_rounds 回、exam_entries 申し込み、certificates 合格証、`verify_certificate()`、`issue_certificates(回)`）。支払いは Edge Function `exam`（`supabase/functions/exam/`。Stripe Checkout の一回払い）。受験番号は `stripe-webhook`（metadata.kind=exam）か、戻ってきたときの `confirm` の早いほうで付く（2026-12-12）。受付のメールは非公開のリポジトリの `ops/exam/notify.py`（1時間おき。exam_entries の email・notified_at）
- 画面は `assets/cert.js`：`courses/<講座>/exam/`（申し込み）、`my/exams/`（申し込みの一覧と受験票 `?ticket=`）、`certificate/?id=`（合格証の確認・英語版・バッジの PNG/SVG・LinkedIn）
- 合格証の照会（2026-12-13）：`certificate/?id=` は見る人で出すものを変える（`supabase/exams.sql` の `verify_certificate(p_id, p_name, p_key)`）。番号だけ（会社の照会・名刺の QR）＝有効か・認定の名前・合格日だけで、お名前と得点は出さない。お名前を入れると一致したか（name_match）だけを返す（お名前は URL に入れない）。本人が配る共有のリンク `&k=<share_key>` ＝お名前つきの合格証。ログインした本人＝共有のリンク（`cert_reset_share` で作り直せる）、名刺・履歴書に書く文、丸いバッジ（SNS）と横長のバッジ（名刺・署名。照会の QR つき。`assets/vendor/qrcode-generator-2.0.4.js`、MIT）。合格証の番号は連番で当てられるので、番号だけでお名前を出す形に戻さない。合格証は `issue_certificates`（自動の合否からも呼ばれる。番号は advisory lock で重ならない）
- 本試験（2026-12-12。日程を決めた一斉受験。カメラ・本人写真は使わない〔佐藤さんの決定〕）：`supabase/exam_live.sql`（exam_items 問題〔正解つき・非公開〕、exam_round_plans 分野ごとの問題数と合格点〔非公開〕、exam_sittings 受験の記録〔操作の回数 events と時刻 event_log、答えた時刻 answer_at〕）。**入るのは受験コード**（exam_entries.access_code。1人ずつ・1回ずつ、12文字。試験の2日前に `exam_issue_codes()` が付け、非公開のリポジトリの `ops/exam/notify.py` がメールで送る）。試験専用ページは `exam/room/`（`assets/exam-room.js`、ページは `scripts/certs.py`。ログインは要らない。パソコンでもスマホでも受けられる。前の `my/exams/take/` は転送）。関数はすべてコードで呼ぶ：`exam_room`・`exam_start`・`exam_questions`（{id, subject, q, choices:[{t}]}。正解は渡さず、問題と選択肢の順は受験者ごとに入れ替える）・`exam_answer`・`exam_event`・`exam_finish`（採点はサーバー。点数は本人に返さない）。問題を入れるのは非公開のリポジトリの `ops/exam/items.py`（台帳 `ledger.json` の live だけ出題）。exam_rounds の starts_at（開始）・ends_at（この時刻までに始める）・minutes を入れると受けられる。流れは コード → 同意 → 開始（全画面にできる端末は全画面）→ 問題 → 提出。不正防止は、ほかのタブやアプリへの切り替え・全画面の解除・コピーの回数と時刻、答えた時刻、画面の受験番号の透かし。受験者には「不正防止のため操作と答えた時刻を記録する」と事実どおりに書く。記録していない監視を「している」と書かない。再受験は前の受験から30日あける（Edge Function `exam` の申し込みで止める）。ブラウザのダイアログは使わない
- 合格の出し方：判定の画面 `exam/desk/`（`assets/exam-desk.js`。advisor_staff だけ）で、問題の分析（正答率・識別力）を見て全員正解にする問題に印を付け、操作の記録が多い人（合わせて5回以上）と、次の答えまで4分以上空いたことが3回以上ある人に印が出るので、その人だけ時刻を確かめ、答えの並びがよく似た2人（`exam_pairs`）も見て、合格点を入れて「合否を確定する」（`exam_decide`。passed / failed と `issue_certificates`）。不正は「不合格にする」（`exam_disqualify`。合格証を revoked に）。本人は `my/exams/` で合否と分野ごとの目安（A〜C、`exam_my_result`）を見る。結果のメールは非公開のリポジトリの `ops/exam/notify.py`。前の SQL Editor での出し方（`update exam_entries …` のあと `select issue_certificates('<回>');`）も使える。採点の基準などの社外秘は非公開のリポジトリにだけ置く
- いつでも受験・運営の手なし（2026-12-13 佐藤さんの決定「全て自動の仕組み」。受験料1,000円）：`supabase/exam_ondemand.sql`。ひな形 `exam_auto`（講座ごと。受験料・問題数・分野ごとの問題数と合格点・印の決まり。非公開。値は非公開のリポジトリの `ops/exam/auto.json`）から、`exam_open_daily()` が毎日「その日の申し込みの回」（id は `marketer-dYYYYMMDD`、`auto=true`、受験番号の頭は `MYYMMDD`）を作る。starts_at はその日の0時、ends_at は14日後の終わり、apply_until はその日の終わり。コードは、本人が `my/exams/` を開くとその場で付いて受験票に出る（`exam_my_code`。`supabase/exam_now.sql`）。メールは `exam_issue_codes()` と notify.py があとから同じコードを送る（2026-12-15。GitHub の1時間おきの実行は半日以上あくことがあるため）。合否は `exam_auto_decide()`：合格点以上で合格・合格証をすぐ出す（結果のメールは notify.py）。印（判定の画面と同じ決まり）が付いたら判定せず（status=cancelled、auto_note=retake）、無料の受け直しの申し込み（retake_of、0円）を作り、受け直しでも印なら不合格（flagged_twice）。`exam_auto_items()` は、答えが30人以上たまった問題のうち正答率が5%未満・97%超か、できる人ほど間違える問題を status=review にして外す。二重決済は `stripe-webhook` があとの支払いを自動で全額返金する。受験の返金の問い合わせは、非公開のリポジトリの `ops/support/sync.py` が決まった文で自動で返す。回づくり・時間切れの採点・合否は Supabase の pg_cron が10分ごとに `exam_auto_decide()` を呼ぶ（`exam_now.sql`。exam_live.sql・exam_ondemand.sql のあとに実行）。非公開のリポジトリの `ops/exam/auto.py`（1時間おきの予定）も残す（重ねて呼んでも同じ結果）。判定の画面 `exam/desk/` は、見たいときに見るだけでよい。表示の受験料と受け方は `course/certs.json` の `examFee`・`examWhen`・`exam`・`examNote`、`scripts/certs.py` の `RULES`、特商法（`scripts/build.py`）、法人の料金表（`data/business-prices.json`）、非公開のリポジトリの `ops/rules/pricing-and-gates.json` をそろえて直す
- 不合格の人を講座へ案内する（2026-12-12）：結果のメール（非公開のリポジトリの `ops/exam/notify.py` の `STUDY`）と `my/exams/` の「次の回に向けて」（`assets/cert.js` の `studyPanel`。`CERTS.<資格>.fields`・`drill`）に、分野ごとの目安 A〜C、学び直す章（C の分野を先に、次に B）、第12章の総合演習、会員でなければ会員プランの案内、次に申し込める日（`exam_my_result` の `retake_after`＝受け終えた時刻＋30日）と受付中の回を出す。点数と問題ごとの正誤は出さない。分野と章の対応を変えたら、この2か所をそろえる。メールのリンクには `?from=mail-exam-result`
- 受験料は申し込み後の返金なし（2026-12-08 決定）。例外は二重決済と、当社の都合で中止したとき（全額返金、希望すれば次の回へ振り替え）。利用規約 第14条の6。`scripts/certs.py` の `RULES` と特商法の表示（`scripts/build.py`）をそろえて直す

## 解析エンジニア講座 超入門（2026-12-13）

- 佐藤さんの決定：解析エンジニア講座を「超入門」（全6回・月額480円）に作り直した。Google Colab で Sentinel-2 の画像を検索して読み、受講者が自分でコードを書いて解析する。データは AWS の Earth Search（`sentinel-2-c1-l2a`。アカウント不要・無料）、解析は Colab の無料枠（代わりに GitHub Codespaces の無料枠か手元の Python）。当社の費用は0円。前の全12回（v0.1）と、カメラ監視・人の採点の実技試験の設計はやめた
- 第1回は無料（ログインなし。`course/certs/analysis/ch01.js`、ノートブック `course/certs/analysis/nb/intro01.ipynb` を Colab で開く）。第2〜6回は会員の回（2026-12-15 公開。`course.js` に file と paid: true があり、原稿とノートブックは Supabase の `analysis-chNN` にだけある）。どれも非公開のリポジトリの `scripts/certs_analysis_intro.py <このリポジトリ>` で作る。手で直さない
- 第5回は浸水域の抽出（Sentinel-1、Microsoft Planetary Computer の `sentinel-1-rtc`。アカウント不要）。原稿は非公開のリポジトリにだけ置く（会員の回）。公開の `course.js` では、申し込みを開くまで file を付けない
- 2026-12-15 に第2〜6回を公開し、`course/certs.json` の `courseOpen: true` にした（会員プランに含む。佐藤さんの指示「作ったらすべてマージして、含めていい」）。第6回の修了課題は、ノートブックで出した値を本文の範囲と照らす自己採点で、修了証は準備中
- 衛星データ解析実技検定 基礎級は、受付を止めた（`course/certs.json` の `examOpen: false`、待機リスト `analysis-exam`）。超入門には検定を付けず、第6回の修了課題（人ごとに違う場所と日付で数値を答える。自動採点）で修了証を出す予定。修了証は「SD認定」と呼ばない
- Sentinel-2 の画像の数値は、配信元の scale・offset で反射率に直してから計算する。Earth Search の旧コレクション `sentinel-2-l2a` は offset の表記と中身が合わないので使わない

## 法人ライセンス（2026-12-08）

- `supabase/org.sql`：orgs（法人。運営者が SQL で作る）と org_seats（受講者）。担当者は orgs.admin_email でログインした人。画面は `my/org/`（`assets/my.js` の pageOrg）
- 受講者は subscriptions に plan='org' の行を入れて会員にする（期限は orgs.ends_at）。is_member_of は変えない。個人で契約している人の行には触らない
- 担当者が見られるのは、終えたステップの数・最後に学んだ日・模擬試験の最高点だけ（org_progress）。受講者の「記録と設定」にそのことを出す
- 2026-12-10 に法人向けのサービスを足した（`business/` の「法人向けのサービス」。`scripts/build.py` の `business_body`、品目は `data/business-prices.json`）：説明用スライド素材（改変可）、提案書・比較表・発注仕様書のテンプレートと添削、チームライセンス（＝講座ライセンスの案内名）、PDF版の社内共有ライセンス、社内勉強会パッケージ、法人研修（講師つき）、顧問契約、ベンダー選定支援、PoC設計レビュー。価格は 2026-12-10 に決定（税込。スライド素材30,000円、テンプレと添削1文書50,000円、PDF社内共有50,000円、勉強会80,000円、顧問契約月100,000円、PoC設計レビュー100,000円。法人研修150,000円から・ベンダー選定支援300,000円からは見積り）。研修はオンラインのみ。インボイスの登録番号はないので、適格請求書とは書かない。領収書は「発行が可能」とだけ書く。ベンダー選定支援は中立性の方針のとおり、事業者から紹介料を受け取らない
- 2026-12-18 佐藤さん「非常にわかりづらい」から2案を見比べ、案B「3つのプランで選ぶ」に決めた（「これでいこう」）。`scripts/build.py` の `business_body`（`PLANS`）、見た目は `assets/business.css`。順は 3つのプラン（チームで学ぶ・社内に伝える〔おすすめ〕・導入を進める。料金表のように横に並べる）→ 要件の相談（会員プランに含む）→ 自治体 → どれを選べばよいか（比べる表）→ ご依頼から始まるまで → よくあるご質問（品目と単位の一覧・支払いの条件はここに畳む）→ お見積もりの依頼（プランを選び、会社名・メール・人数と時期を書くだけ。quote_requests にはプランの品目と、頭に「プラン　〇〇」を付けたご要望を送る）。料金は受験料のほか見積もりなので、品目ごとに「個別にお見積もり」を並べない。飛び先 #g1（伝える）・#g2（学ぶ）・#g3（進める）・#rfp・#services・#municipal・#prices・#paperwork・#quote はトップのタブやほかのページから使うので変えない
- 2026-12-18 佐藤さんの指示で「PDF版の社内共有ライセンス」（pdf_corp）を法人のサービスから外した（`data/business-prices.json`・`business_body`・PDF版のページの案内）。戻さない
- 見積書・請求書・領収書：法人は `business/#paperwork`、個人は お問い合わせ（`contact/?kind=paperwork` で種類が選ばれる）。案内は検定対策講座のページ、会員プラン（`assets/my.js`）、特商法、レポート、PDF版、独自資格の申し込み欄、よくある質問

## ご意見の受け口（2026-12-08）

- 受け口は1つ：`feedback/`（`scripts/build.py` の `feedback_body`）。Supabase の survey 表に kind=fb、page（どこから来たか）で入る。名前もメールも取らない
- 入口：LINE のトークで「ご意見」で始めて送る（`line-webhook` の intent `fb`。サットAIには回さず、survey に kind=fb・page=LINE で入れる。LINE の id は残さない。サイトの「LINE で送る」は「ご意見」を入れた状態で開く。2026-12-18）、全ページのフッター、学習画面のフッター、各章の最後のステップ、10問力試し・章末テスト・模擬試験の結果、「記録と設定」、会員プラン（申し込みの直後・契約中）。LINE の記事の配信は月の最初の1通だけ案内を添える
- 集まった声は、非公開のリポジトリの `ops/guards/collect.py` が `ops/material/feedback.json` に取り込み、教材の見直し（週2回）と週の報告に使う

## 有料顧問チャット（2026-12-08）

- 顧客が質問を送る → Claude が回答の下書き（仮説）を作る → 佐藤さんが確認の画面で直して送る。AI の下書きを自動で顧客に送る仕組みはない
- 顧客の画面は `my/advisor/`、確認の画面は `advisor/desk/`（どちらも `assets/advisor.js`）。表と関数は `supabase/advisor.sql`（確認する人は `advisor_staff` に SQL Editor で入れる。メールアドレスはリポジトリに書かない）
- 個人 月額9,800円・月3問（講座キー advisor、Stripe の検索キー `advisor_monthly`。無ければ stripe-checkout が作る。紹介の割引は付けない）。法人は月額50,000円・月10問で、見積りから手で契約の行（plan = 'corporate'）を入れる
- 受け渡しと下書きの決まりは、非公開のリポジトリの `ops/advisor/`

## 弱点診断（詳細版）と暗記カード（2026-12-10）

- `learn/drill.js`（検定対策講座の日本語の学習画面だけ。`learn/engine.js` の `SDB_ROUTES` で画面を足す）。見た目は `learn/app.css` の最後
- `learn/#diag`：弱点診断（詳細版）。10問力試しの10問＋各章の用語集から2語ずつ（説明を読んで言葉を選ぶ4択。説明の中の言葉そのものは伏せる）、約29問。「分からない」と途中終了あり。章ごとの弱点、次に読む章とステップ（間違えた用語のステップ）、覚え直す言葉を出す。だれでも無料。記録は `sdb-diag-v1`。answer_log には送らない
- `learn/#cards`：暗記カード。科目1・2の束（`FREE_DECKS`。`learn/#cards/s1`・`#cards/s2`）はログインなしで誰でも使える（note で紹介する無料の範囲。2026-12-10）。ほかの束はログインした登録者だけ（会員でなくてよい）。用語集の全語、束は今日の復習・まだ覚えていない・診断で間違えた言葉・科目ごと。まだ＝今日もう一度、あいまい＝明日、覚えた＝3・7・14・30日後。記録は `sdb-cards-v1`
- 言葉は用語集から `DRILL_SKIP`（だれでも分かる一般的な言葉。各国宇宙機関・国際協力・防衛・官民連携・打ち上げコスト）を除き、`DRILL_EXTRA`（第1章の本文に出る専門の言葉。COPUOS、COTS、国際災害チャータなど）を足したもの（どちらも `learn/drill.js`。2026-12-10 佐藤さんの指示）。足した言葉の説明は本文に書いてあることだけにし、本文を直したら合わせる。用語集そのものは変えない
- 入口は学習ページの左のメニュー（`scripts/build.py` の `SIDE`。検定対策講座だけ）、マイページの学習ツール、コースの「力試し・用語集」、10問力試しの結果、用語集、学習画面のフッター。学習画面の左上の題名を押すと、それぞれのトップに戻る

## 問題の分析（2026-12-08）

- 10問力試し・章末テストの通し・模擬試験を解き終わると、`learn/engine.js` の `logAnswers` が選んだ選択肢と点数を Supabase の `answer_log` に送る（`supabase/answers.sql`。名前もだれの解答かも持たない）。2回目からの解き直しは set_id の末尾に `:r` を付けて送り、分析では数えない
- 月1回、非公開のリポジトリの `ops/items/analyze.py` が正答率・識別力・誤答の選ばれ方を集計し、見直す問題を教材の見直しに回す

## 業界別レポートと予約・待機リスト（2026-12-08）

- ページは `scripts/reports.py`（`reports/`、`reports/<id>/` 無料の要約版、`reports/read/?id=`、`waitlist/?p=<商品>`）、画面は `assets/reports.js`。一覧は `data/reports.json`（{id, title, industry, lead, ready, price}）、要約版の本文は `data/reports/<id>-summary.html`（無料なので公開してよい）
- 本文（有料）は Supabase の `course_files` に course='report'、name='report-<id>' で入れる。このリポジトリに置かない
- 本文を読む画面 `reports/read/?id=` は、検定対策講座と同じ学習画面（`learn/engine.js`）の形（2026-12-10）。`assets/report-read.js` が本文を見出し（h2）ごとのステップに分け、白の背景で出す（連続学習日数は出さない）。レポートの本文は h2 で章を区切って書く。`?sample=1` で無料の要約版（`reports/<id>/body.html`）を同じ画面で読める
- 個人版（前の月額2,400円と1業界の買い切り40,000円）は 2026-12-15 に新しい受付を終了し、会員プラン（月額1,480円）に含めた。2026-12-16 に佐藤さんの指示で、40,000円の買い切りの記載とボタンのつなぎ（`data/reports.json` の price、`assets/reports.js` の data-buy）も外した。レポートを単品の価格つきで売る記載を戻さない。前に買った人の記録は `report_purchases`（`stripe-webhook` が書いた）で、今までどおり読める。表と関数は `supabase/reports.sql`
- 予約・待機リスト：`supabase/waitlist.sql`。受け付ける商品は `data/waitlist.json`（{id, title, lead}）と report / report-<id>。人数は非公開のリポジトリが関門2の数字に使う
- 利用規約は第14条の4

## PDF版の販売（2026-12-08）

- 「衛星データビジネスの基礎」PDF版、1,980円の買い切り。ページは `shop/pdf/`（`scripts/reports.py`、画面は `assets/reports.js` の最後）。ログインして申し込む（stripe-checkout の course=pdf・plan=buyout。価格はその場で作る）
- 支払いの知らせで `stripe-webhook` が `pdf_orders` に入れる（`supabase/shop.sql`）。透かし入りの PDF は非公開のリポジトリの `ops/shop/`（GitHub Actions、1時間おき）が作り、Storage の `pdf-orders/<user_id>/<注文番号>.pdf` に置いてメールで送る。本人は `shop/pdf/` から取り直せる
- 元の PDF は非公開のリポジトリにだけ置く。利用規約は第14条の5

## 「市場を読む」（2026-12-08）

- トップ `articles/` は業界を選ぶページ（`scripts/market.py`）。順に、業界のカード → 業界別レポートに含まれるもの（事業者の地図の一部 `data/market-map.json`、約50ページ、AI に読ませるテキスト版）→ 読みものの入口 → 新しいニュース（いちばん下）
- 業界のページ `articles/industry/<id>/`：有料パッケージ（業界別レポート）→ 無料の活用事例集 → レポートのうち無料で読める範囲。業界は `data/industries.json`（日本標準産業分類の大分類に準じて加工。tags と words で記事を振り分ける）。見どころは `data/reports/<id>-teaser.json`
- 前の「特集記事」の一覧は `articles/all/`
- 2026-12-16 佐藤さんの依頼（転職の前に、市場の現場の生声と「飽和しているか・チャンスはあるか・成長するか・夢と現実」を知りたかった）：トップの説明の頭に「市場の、現場の生声を集めました」（声は活用事例＝導入した会社・自治体が公表した結果と限界、と実務者への聞き取りの調査。当社が聞き取ったものではないので出どころを添える）。その下に4つの問い（`data/market-outlook.json`、`scripts/market.py` の `outlook_html`）。数字は出典を開いて確かめたものだけ。可能性の推計（PwC など）といまの売上（Novaspace など）を混ぜない。年1回か、出典の新しい版が出たら直す

## サットAIの特典（2026-12-19）

- 佐藤さんの決定：サットAIの無料の3回を使い切った瞬間に、会員プランの最初の6か月半額（月額740円・税込）の特典コード `SATAI6` を出す。出す場所は、サイトの `ai/` の使い切りのカード（`assets/ai.js` の `errorCard("quota")`）と、LINE の使い切りの返信・最後の1回の答えの下（`line-webhook` の `PROMO_TEXT`）。リンクは `my/plan/?code=SATAI6&from=…`（`assets/store.js` が `sdb-code-v1` に覚え、申し込みの特典コードの欄に入る）
- `stripe-checkout` の `PROMO_CODES`：どの講座も初めての申し込みだけ。Stripe のクーポン `SATAI_HALF_6M`（50%、repeating 6か月。無ければその場で作る）。紹介・紹介パートナー・本の特典と重ねない（紹介の ref_by も付けない）。利用規約 第14条の11、特商法の販売価格の欄にも書いた
- コードは使い切った人だけに出すが、だれでも入れられる共通のコード。人ごとのコードにするときは、ai_line_usage・ai の回数の表と結びつける

## 本の特典（2026-12-08）

- 本（Kindle・紙・PDF）の巻末に特典コード `BOOK1M` と `https://spacify-jp.github.io/sdb-course/my/plan/?code=BOOK1M` を載せる。検定対策講座の会員プランを初めて申し込む人だけ、最初の30日が無料（Stripe のお試し期間。年額にも効く）。コードは `stripe-checkout` の `BOOK_CODES`、覚えておくのは `assets/store.js`（`sdb-code-v1`、60日）、入力欄は `assets/my.js` の会員プラン。利用規約 第14条の7

## 多言語（英語版。2026-12-08）

- 英語版は「Satellite Data Business: An Introduction」として、入口だけを公開する：`en/`（紹介・待機リスト・ご意見・プライバシー）と `en/learn/`（第1〜2章、用語集、10問力試し）。会員の章の訳と英語の申し込みの画面は、まだ作らない
- 英語で売るときの海外の消費税は Stripe Managed Payments に任せる（2026-12-09 決定。Stripe が販売者になり、各国の税の計算・申告・納付をする。手数料は通常に3.5%上乗せ）。`stripe-checkout` に `lang: "en"` を渡すと、`managed_payments[enabled]=true`・米ドル・英語の申し込み画面になる（`EN_PLANS`、価格は `AUTO_PRICES` の `*_usd`、税コード `txcd_20060358`、API の版 `2025-03-31.basil` はこの申し込みだけ）。紹介の割引と本の特典は付けない。日本語の申し込みは今までどおり（円・Managed Payments は使わない）
- 英語で売り始める前に：Stripe の管理画面で Managed Payments を有効にする（審査あり）、英語の利用規約・返金の方針、英語の会員の章、`en/` に申し込みのボタン
- ページは `scripts/intl.py`。言語の一覧は `LANGS`（ready が False の言語は、メニューに「予定」と出すだけ）。予定：简体中文、한국어、Bahasa Indonesia、Tiếng Việt、ไทย
- 文言：`i18n/<言語>.json`（ui＝学習画面の文言。キーは日本語の元の文。site＝入口のページ）。ビルドで `learn/i18n/<言語>.js` になる。`learn/engine.js` と `learn/focus.js` の画面の文言は `tr("日本語")` で包む（日本語の画面ではそのまま出る）。文言を足したら、各言語の ui にも足す
- 教材の訳：`course/<言語>/`（course.js・glossary.js・chapters/）、図は `assets/fig/<言語>/`。日本語の第1〜2章・用語集を直したら、訳も直す。訳の決まりは `i18n/TRANSLATION-BRIEF.md`（回帰日数＝repeat cycle、再訪間隔＝revisit time など）
- 日本語以外の学習画面は、記録のキーを `sdb-<言語>-…` に分け、問題の分析（answer_log）には送らない。ログインも使わない（ブラウザの中だけ）
- 待機リストの商品は `<言語>-course`、ご意見は survey 表の page の頭に `<言語>:` が付く
- 言語の切り替えは、公開側の右上のメニュー（`build.py` の `nav_links`）と、学習ページの右上の3本線のメニュー（`member_page`）にある

## よくある質問（2026-12-08）

- 中身は `data/faq.json`（{q, a, cat?}。a は短い HTML、検定の公式サイトは `{official}`）。トップには先頭の6問（`scripts/build.py` の `FAQ_TOP`）、全部は `faq/`（分類 cat ごと。FAQPage の構造化データ付き）
- 届いた問い合わせ（「AI に質問する」、ご意見）から、同じ質問が2件以上来たものを一般化して足す。根拠（講座の無料の章・用語集、決まりごと、規約・特商法、料金の決まり）があるものだけ。仕組みと決まりは非公開のリポジトリの `ops/faq/README.md`、動かすのは Claude の定期実行「よくある質問の見直し」（火・金）
- 問い合わせの本文、名前、会社名を faq.json に写さない

## お知らせのページ（2026-12-10）

- `news/` は分類のタブ（すべて・講座・サイトの更新・活用事例・業界ニュース）で絞り込む。`?cat=site|cases|news` で開いた状態を残す（`scripts/build.py` の `NEWS_CATS`・`news_tabs`）。`data/notices.json` には `cat`（講座・サイトの更新は site）を付ける。記事は種類（事例・ニュース）から自動で分け、`news/` には新しい順に各 `NEWS_PER_KIND`（10）本まで出す。トップと学習ページのお知らせは今までどおり

## 図解（2026-12-09）

- 講座の図は、各ステップの本文の段落のあいだに `<!--fig:<図の名前>|<図の説明>-->` と書いて置く（1ステップに何枚でも。`learn/engine.js` の `inlineFigs`）。図の名前は章の `figures` に登録する。前からある `fig: [名前, 説明]` は本文の後ろに1枚出す
- 図の中身は `course/figspec/chNN.yaml`（無料の章）。`python scripts/figs.py <旧サイトのクローン> course/figspec/chNN.yaml` で `course/figdata.js` に入る。描き方・型・色は旧サイトの `scripts/figures.py` と `patterns/figures.md` と同じ（年表は flow、対比は split、要点は cards、数字は bar）
- 図の型は「絵の型」（2026-12-09 に全章を描き直し。左から右の流ればかりにしない）：`type: art-icons`（絵のカード）・`art-road`（曲がる道の手順）・`art-timeline`・`art-cycle`・`art-bignum`（大きな数字）・`art-layers`・`art-vs`（場面の絵の対比。`scene` に空・地面・絵）・`art-bar`・`art-range`・`art-scale`。描き方は `scripts/artkit.py`。地図・断面・軌道・場面など型に入らない図は、手で描く `type: custom, fn: chNN/名前`（無料の章は `scripts/figart.py`、会員の章は非公開のリポジトリの `course/figspec/figart_local.py`。figs.py が仕様と同じフォルダから読む）。内容に合わせて形を選び、カードと道ばかりにしない。古い型の仕様を絵の型に直すのは `scripts/art_convert.py`
- 手順・流れの図の標準は「コマ割り」（`type: art-koma`。2026-12-10 佐藤さんの決定）。番号つきの箱を矢印で横に並べる図は作らない。決まりは `docs/figure-standard.md`
- 文字はスマホで読める大きさ（幅640に対して本文18px以上）。作ったら、文字の重なりを確かめる
- 新しく図を書く前に、旧サイトの図の在庫（`data/figure_library.json`、`python scripts/figure_library.py <言葉>`）を探し、合うものは `from: <名前>/<図>` で使う（中身が本文と食い違う所だけ上書きする）
- 図に入れる事実は、そのステップの本文にあるものだけ。数字の図には出どころを書く。会員の章の図の決まりと SVG は非公開のリポジトリに置く（`course/fig/`。upload.py が原稿と一緒に載せる）
- 第1〜2章の図を足したら、英語版（`course/en/`、`assets/fig/en/`）の訳も足す

## 運営の数字（2026-12-09）

- 画面は `admin/`（noindex。`scripts/build.py`、画面は `assets/dash.js`）。見られるのは `advisor_staff` に入っている人だけ
- 数は Supabase の `ops_dashboard()`（`supabase/metrics.sql`）。登録者・会員（講座×プラン）・購入・学習は、開いたときに表から数える。開くたびに今日の会員数の控えを `ops_metrics_daily`（source=db）に書く
- 売上（Stripe）・訪問（Cloudflare）・LINE・X は、非公開のリポジトリの `ops/metrics/daily.py`（毎朝の guards）が前日の分を `ops_metrics_daily`（source=ext）に入れる
- 名前・メールアドレスは出さない。数だけ

## 発信ごとの数字（2026-12-10）

- 「どの発信から来た人が、10問力試し → 無料登録 → 会員まで進んだか」を経路（src）ごとに数える。表と関数は `supabase/channels.sql`（first_visits、answer_log.src、`ops_channels()`、手で入れる数の `ops_manual_put()`）
- 経路は `assets/store.js` が、はじめて来たときに1回だけ決めて `sdb-src-v1` に覚える：`utm_source` → `?from=LINE` など → 参照元のサイト（t.co＝x、youtube、note、google、ai、旧サイト＝eisei など）→ direct。発信のリンクには、参照元が残らない所（LINE・メール・PDF・アプリ）だけ `?from=` か `utm_source=` を付ける
- 2026-12-11 から、どの記事・動画・入口から来たかも覚える（`sdb-src-v1` の `c`、first_visits の campaign）。`utm_campaign`（＋`utm_content`。`:` でつなぐ）、無ければ `?from=` のくわしい名前（line-welcome、yt-old-qr など）。`?from=yt-…` は youtube、`?from=line-…` は line、`utm_source=kindle` は book にそろえる。`?from=mail-…` は mail（営業のメール＝mail-sales、予約・待機リストのお知らせ＝mail-waitlist。2026-12-12）。画面は `admin/` の「どの記事・動画から来たか（28日）」。channels.sql を直したら SQL Editor でもう一度実行する（列が無いあいだは、store.js が列なしで送り直す）
- 機械のアクセスは数えない（2026-12-12）：`assets/store.js` は、自動のブラウザの印（navigator.webdriver・Headless・bot などの名乗り）がある訪問を送らず、人の操作（タップ・クリック・キー・スクロール）が1回あってから first_visits に送る（まだ送っていない間は `sdb-src-v1` に `p:1`）。「来た人」は 2026-12-13 から数える（`supabase/channels.sql`、非公開のリポジトリの `ops/metrics/weekly.py` の `VISITS_FROM`）。それより前の行は人と見分けられないので使わない
- **数字は人だけ**（2026-12-13 佐藤さん「機械のアクセスはカウントするなって言ってるやん！」「これ毎回言わないで済むようにして」）：報告・画面・台帳・プルリクエスト・チャットに出す「来た人」「10問力試し」は、first_visits・answer_log の 2026-12-13 0時（JST）からの人だけの数。機械を含む数（12/12 以前の first_visits、Cloudflare の訪問・ページの表示）は、注を付けても出さない。前の週と比べられないときは「比べられない」と書く。`admin/` の「この7日に来た人」も人だけ（Cloudflare の訪問のグラフ・表は 12/13 に外した）。人の見分け方は `assets/store.js` の `visitWhenHuman`：本物の操作（isTrusted）の押す・キー・タッチ・ホイール（スクロールは数えない）、画面が見えている、開いて1秒たってから。解答（logAnswers）も機械の印があれば送らない。非公開のリポジトリの CLAUDE.md の「数字は人だけ」も同じ
- **数え始め**（2026-12-13 20:50 JST。佐藤さん「ウェブで登録してる人は多分みんな私だから全部ゼロにして」「次の数字から加算するようにして」）：それより前の来た人・解答・登録・会員・購入・売上（MRR）は、すべて数に入れない（データは消さない）。SQL は `supabase/metrics.sql` の `ops_count_from()`（時刻）と `ops_counted(user_id)`（数え始めより後に登録し、運営の印 sdb-internal-v1 が無い人）、`channels.sql` もこれを使う。非公開のリポジトリの `ops/metrics/weekly.py` の `COUNT_FROM`（＝`VISITS_FROM`）と同じ時刻にそろえる。metrics.sql を直したら SQL Editor で metrics.sql → channels.sql の順に実行する
- 運営の人は数えない（2026-12-12 佐藤さんの指示）：`sdb-internal-v1` のあるブラウザは first_visits と answer_log を送らない。付け方は `?internal=on`（外すのは `?internal=off`）か、`admin/` を開くこと（`assets/dash.js` が付ける）。ログインしていれば記録と一緒に保存され、非公開のリポジトリの集計（`ops/metrics/weekly.py` の `internal_ids`）が、その人と GitHub の Secrets の `INTERNAL_EMAILS` の人の登録・契約を数から外す
- よく来るページ（記事・`exam/`・`courses/sdb/`）の最初の画面に「10問力試し（約5分・登録なし）」の入口を置く（`scripts/build.py` の `quiz_cta`。2026-12-12、金曜の報告の「次に直すこと」から）
- 画面は `admin/` の「発信ごとの数字」（`assets/dash.js`）。Kindle（KDP）と note の有料記事の売上は自動で取れないので、同じ画面の「手で入れる数」に週1回入れる
- 週の判定（続ける・様子を見る・入れ替え候補・行き先を直す）は、非公開のリポジトリの `ops/metrics/weekly.py`（月曜）が作り、`ops_metrics_daily` の source='week' に入れる

## お問い合わせの窓口と、購入後の対応の自動化（2026-12-12）

- `contact/` のフォームは Supabase の `support_tickets`（`supabase/support.sql`）に入る（送れないときだけ前の Google フォーム）。種類は `scripts/build.py` の `CONTACT_KINDS`。解約・ログイン・支払い・領収書・情報の削除を選ぶと、待たずに自分でできること（会員プランの「契約の確認・解約」、6桁の番号でのログインなど）を先に出す
- 受け渡しは非公開のリポジトリの `ops/support/`（1時間ごと）。受け付けのメールはすぐ送る。使い方・講座の内容・誤りの受け付けなどは、AI の回答（点検を通ったものだけ、AI と明記）。**解約・返金・支払い・ログインできない・苦情・情報の削除・法人などお金とアカウントに関わるものは、自動では返さず**、Claude の下書きを佐藤さんが確認の画面 `support/desk/`（`assets/support.js`。advisor_staff だけ）で直して「顧客に送る」を押したときだけ送る
- 評価のリンクは `ask/rate/?s=1&id=…&t=…`（`rate_support`）
- support.sql を直したら SQL Editor でもう一度実行する（advisor.sql のあと）

## 紹介パートナー（アフィリエイト。2026-12-14）

- 佐藤さんの決定：宇宙関連の発信者（インフルエンサー）に紹介してもらい、報酬は**自動送金**。率は紹介された人ごとに最初の支払いから3か月は50%、そのあとは15%を続くかぎりずっと。フォロワーは初回10%引き（受験料を除く）。対象は会員プラン・買い切り・受験料・業界別レポート 個人版・PDF版（有料顧問チャット・法人・Kindle・紙の本・note は対象外）
- 表と関数は `supabase/affiliate.sql`（affiliate_settings＝率などの設定の1行、affiliates、affiliate_customers、affiliate_sales、`affiliate_add`・`affiliate_me`）。パートナーの登録は SQL Editor で `select affiliate_add('<メール>', '<コード>', '<名前>');`。「制度の開始から3か月」の読みにするときは `affiliate_settings.intro_until` に終わりの時刻を入れる
- リンクは `?aff=<コード>`（`assets/store.js` が `sdb-aff-v1` に60日。来た人は first_visits の campaign `aff-<コード>`、src は partner）。申し込みの「特典コード」の欄に入れても同じ。`stripe-checkout`・`exam` が metadata[aff] を付け、`stripe-webhook` が「だれの紹介か」（最初の支払いで決まる）と1回払いの報酬を記録する
- 送金は Edge Function `affiliate`（JWT の確認は切る。秘密の値 AFFILIATE_CRON_KEY）。毎日 `.github/workflows/affiliate-payout.yml` が run を呼び、月額の請求書を拾い、保留14日を過ぎて返金・異議申し立てのないものを Stripe Connect（Express、日本の個人、送金だけ）の transfers（source_transaction＝その支払い）で送る。パートナーは `my/partner/`（`assets/partner.js`）で Stripe の本人確認と口座を登録し、数と明細を見る
- 2026-12-14（2）から、パートナーはウェブで自分で申し込む：`my/partner/` でログイン → 名前・コード・発信の URL・決まりへの同意 → `affiliate_apply`（supabase/affiliate.sql）がその場でリンクとコードを出し、続けて Stripe の口座登録へ。既定は申し込んだその場で使える（`affiliate_settings.auto_approve`。承認制にするときは false にし、`update affiliates set active = true where code = …` で承認）。`affiliate_add` は運営が手で入れるとき用に残す
- 候補への提案の下書きは `scripts/ops/partner_outreach.py`（候補の一覧 /mnt/project-files/influencers/ の xlsx から、1人ずつの文面を作る）。Off-Nadir Lab とその運営者は佐藤さんの判断で永久に対象外。送る前に必ず佐藤さんが確かめる
- 説明のページは `partner/`（`scripts/build.py` の `partner_body`、率は `AFF`。affiliate_settings と合わせて直す）、規約は第14条の9、応募は お問い合わせの kind=partner（佐藤さん確認）。投稿に「PR」などの表示を必ず入れてもらう（景品表示法のステマ規制）

## AI に聞く（チャット。2026-12-14）

- 佐藤さんの依頼：サイトの内容だけを根拠に、AI がその場で出典つきで答えるチャット。画面は `ai/`（`scripts/build.py` の `build_ai`、`assets/ai.js`・`ai.css`）。よくあるチャットの形（左に履歴、真ん中に会話、下に入力欄。スマホは履歴を左から出す）。見た目はこのサイトの色と書体で、他社の名前・ロゴは使わない
- 回答は Edge Function `ai-chat`（秘密の値 `ANTHROPIC_API_KEY`）。モデルは Claude Sonnet 5.5（2026-12-14 佐藤さんの指定。前は Haiku 5.5。`ai_settings.model`。考える量は effort low、断られたときは fallbacks で別のモデルへ）。根拠を先に探して渡し（`ai_search`）、ストリーミングで答える。目次と用語集（core）はプロンプトのキャッシュに載せる
- 表と関数は `supabase/ai.sql`。索引（ai_chunks）は非公開のリポジトリの `ops/ai/index.py` が作る（`ai-index.yml`。原稿が main に入ったときと毎朝）
- 回数：会員でない人はログイン（無料の登録）をして3回まで（佐藤さんの決定「3回だけ無料」）。会員は1日60回。会員でない人の全員で1日400回まで。答えに失敗したものは数えない。値は `ai_settings`
- 会員の章・レポートの本文は、読める人の回答にだけ使う。読めない人には題名とリンクだけを「会員の章で詳しく学べます」として出す。模擬試験と独自資格の社外秘は索引に入れない
- 答え方（2026-12-14 佐藤さんの指摘「サイトにありませんと言うと、衛星専門のAIじゃないの？と思われる」）：サイトの資料を先に使って番号で出典を付け、足りないところは衛星データ・リモートセンシングの一般的で確かな知識で補う（番号は付けず「一般的には」と分かる言い方）。「サイトにありません」と断ったり、資料の有無を話題にしたりしない。本当に載っていないときも、「Satellite to Decision には載っていません」「当サイトでは扱っていません」「資料に記載がありません」などの言い換えも含めて言わない（2026-12-15 佐藤さんの念押し）。特定の衛星・会社の最新の仕様・価格・日付は、資料に無ければ作らず、提供元で確かめるよう添える。公開側の上のメニューに「AI に聞く」を置く（`PUB_NAV`）
- 前のめりに答える（2026-12-16 佐藤さん「前のめりな回答がいいよね。逃げたくないあまり」）：先の見通しや「どうなる？」の質問でも、「分かりません」「予測できません」で始めず、見立てを最初に言い切る（見立て → 根拠 → 見立てが変わる条件）。事実・数字・発表は作らず、見立ては見立てと分かる言い方にする。確かめ先は最後に一言だけ。投資の売り買いはすすめない（`ai-chat` の RULES「前のめりに答える」）
- 料金の質問（2026-12-16 佐藤さん「これに答えられないのは不味くない？」）：どのサービスか書かれていない料金の質問や、金額が少し違う質問（1,430円など）も、このサイトの会員プランとして正しい金額を添えて答える。料金と会員プランに含むものは `ai-chat` の RULES「このサイトの料金と会員プラン」に書いてある。料金・`PLAN_INCLUDES`（`assets/my.js`・`scripts/build.py`）を変えたら、ここもそろえる
- 講座の章・レポート・仕事入門を勧めるときは、名前をそのページへのリンクにする（2026-12-15 佐藤さんの依頼）。AI は `[名前](learn/marketer/#ch05)` の形で書き、場所は目次（core）の各行の〔 〕と、会員の章の関連の〔 〕にあるものだけを使う（目次の〔 〕は非公開のリポジトリの `ops/ai/index.py` が付ける）。画面は `assets/ai.js` の `inline` が、このサイトの中の場所だけをリンクにする
- サイトに載っていないことへの質問はメモする（2026-12-14 佐藤さんの依頼）：AI が答えの最後に付ける印〔未掲載：…〕を `ai-chat` が外して `ai_gaps` 表に入れる（質問の文と足りなかったことのまとめだけ。だれの質問かは持たない）。見るのは `admin/` の「AI に聞かれた、サイトに載っていないこと」（`ai_gaps_list`、対応したら印 `ai_gap_done`）。新しい章・記事・よくある質問のネタにする
- 相談の種類（2026-12-14 佐藤さんの依頼。入力欄のすぐ上の小さなボタンから選ぶ。最初の画面の質問の例は外した）：総合・キャリア相談・学習コーチ・衛星・データ選び・活用事例さがし・ベンダー選定・PoC設計・提案書・稟議・コード相談・研修計画（`assets/ai.js` の `MODES`。選んだタブは `sdb-ai-mode-v1`）。いまは選べるだけで、答え方はどのタブも同じ。`ai-chat` に `mode` を送るが、まだ使っていない。タブごとの課題と答え方は検討中
- 記事・講座から「AI に聞く」（2026-12-14 佐藤さんの依頼「各ニュースや記事のページに、AIに聞くボタンを作って」「講座にも入れようか」）：ニュース・活用事例・市場レポートの記事は見出しの下と本文の最後に「この記事についてAIに聞く」、長い記事は右下に小さな「AIに聞く」（`scripts/build.py` の `ask_ai`、出し入れは `assets/ask-ai.js`）。学習画面（検定対策・ビジネス活用・解析・仕事入門・レポートを読む画面）は各ステップの上と最後に「このステップについてAIに聞く」（`learn/engine.js` の `askAI`。レポートは `assets/report-read.js` の `COURSE.ai`）。行き先は `ai/?about=<ページの場所>&t=<題名>&k=<種類>`。`ai/` は入力欄の上に札「記事『…』について質問する ×」を出し、札があるあいだ `ai-chat` に `about` を送る。`ai-chat` はそのページの塊（`ai_chunks` の url が同じもの）を先に渡す（読める人だけ。会員の章は題名とリンクだけ）。索引にまだ無い新しい記事は、公開のページを読んで本文を使う。× で札を外すと、ふだんの「何でも聞ける」に戻る。回数の決まりは変えない。ページの場所の決まり（正規表現）は ask-ai.js・ai.js・engine.js・ai-chat の4か所でそろえる。新しい記事の種類や講座を足したときも、`ask_ai` か学習画面を使えば自動で付く
- 名前は「サットAI」（2026-12-16 佐藤さんの決定）。画面では、行き先のリンク・ボタンは「サットAIに聞く」、会員プランに含むものの一覧などは「サットAI」と書く。AI 自身も「サットAI」と名乗る（`ai-chat` の RULES）。URL（`ai/`）と中の名前（ai_*）は変えない。トップの「私たちが、していること」とお知らせの間に、サットAIの大枠（`ask_ai_section`。左に特長とボタン、右に答えの見本。見本の答えは用語集の「SARセンサ」「光学センサ」と同じことだけ）
- サイトのコンシェルジュ（2026-12-16 佐藤さん「サットAIを Satellite to Decision のコンサルやコンシェルジュという位置付けに」）：サットAIは、このサイトの案内役で学習と仕事の相談役。「このサービス」「ここ」「登録」「会員」は、ほかの名前が無ければいつもこのサイトのことと受け取り、場合分けや聞き返しをしない。答えのあと、目的（検定・仕事・転職・社内での説明）に合う次の一歩を1〜2つリンクで示し、無料で足りる人には無料の範囲を先に、会員プランは目的に合うときに具体的な良さを添えて勧める（押し売り・急かす言い方はしない）。無料の登録で手に入るもの・登録が要る理由は `ai-chat` の RULES「無料の登録と会員プラン」が正本（ログイン・記録・暗記カード・LINE・料金を変えたら、ここもそろえる）。サイトそのものについての質問（`SITE_Q`。外部の機関やデータの名前があるときは除く）には、よくある質問とサイトの案内のページだけを資料に渡し、活用事例・ニュースは渡さない（言葉の重なりで外部のサービスの登録手順などが混ざったため）。ほかの質問でも、いちばん近い資料の点の4割に届かない資料は渡さない（`MIN_REL`）。答えに全角の「：」を使わない
- 衛星と関係の無い雑談（2026-12-16 佐藤さん「答えは控えます。ちなみに、好きな曲は天体観測です、みたいな返答を」）：詳しくは控えると一言 → 宇宙・星にからめた「ちなみに」の好み（サットAIの好みとして）→ 衛星の話へつなぐ一言、の2〜4文。歌詞・詩の引用はしない（曲名だけ）。サイトと LINE の両方の `ai-chat` の RULES に書いてある
- 発信の話し手（2026-12-18 佐藤さんの依頼「顔か声のある発信を自動化して」）：X・LINE・note・動画の自動の発信は、サットAIが話す形にそろえる。顔は S2D の印（佐藤さんが5案から選んだ。`assets/brand/satai.svg`・`satai-icon.png`）。`ai/` の答えの横の顔、LINE の公式アカウントのアイコンに使う（送り主の上書きはしない）。AI だと隠さず、経験・経歴を作らない。決まりの本体は非公開のリポジトリの `ops/persona/README.md`
- このサイトのサービスを先に勧める（2026-12-19 佐藤さん「自社サービスを推奨する意識を持つようにして」。浸水域の質問に外部の発注の話をしていた）：`ai-chat` の RULES「このサイトのサービスを先に勧める」に、浸水域（`lab/flood/`）・新しい建物（`lab/buildings/`）・解析エンジニア講座・要件の相談（`business/rfp/`）・法人・レポート・サットSPACE の行き先を書いた。ツールは学習用の試作として勧め、仕事で要る人は要件の相談へつなぐ。サービス・ツールを足したら、ここにも足す。サットAIは「私」と言わず、自分を「サットAI」と呼ぶ
- LINE の送り主（Messaging API の sender）は上書きしない（2026-12-19。名前を付けると「サットAI from 'サットAI【衛星FAQ対応】'」と出る。公式アカウントの名前とアイコンがサットAIと S2D の印）
- 資料の添付（2026-12-19 佐藤さんの依頼「文書を取り込める機能」）：入力欄の左のクリップ（またはドラッグ）で PDF・Word（.docx）・テキスト（.txt・.md・.csv）を1つ添付し、その資料について質問できる。PDF はそのまま Claude に渡し（図や表も読む）、Word とテキストはブラウザの中で文字に直して送る（`assets/ai.js` の `doc`・`docxText`）。上限は PDF 5MB・50ページ、文字8万字（`DOC_MAX` と `ai-chat` の `DOC_*_MAX` をそろえる）。資料は保存せず、会話の履歴には質問の文だけが残る。添付は × か新しいチャットまで毎回付き、会話のはじめに置いてキャッシュする。LINE では受け付けない。プライバシーポリシーの `#ai` に書いた
- 資料のレビューと実証計画の型（2026-12-19 佐藤さん「資料ごとのレビュー観点をインプットしたい。現場の知見の内容をインプットして」）：`ai-chat` の `REVIEW_RULES`。現場の知見98件（非公開のリポジトリの `ops/knowledge/field/insights.json`）から、実証計画・提案書や稟議書・見積もりや発注仕様書・公募の提案書ごとの観点と、実証計画の型（10項目）を作った。資料を添付したときと、相談の種類が PoC設計・提案書・稟議・ベンダー選定のときに渡す。社名・自治体名・案件が分かる数字は入れない。観点を足したら insights.json の used に "ai-review" を足す
- 前からの `ask/`（メールで答える無料の質問）は残す。`ask/` とよくある質問から `ai/` へ案内している

## 分野の講座（2026-12-15）

- 佐藤さんの依頼で、メニューの4分野の準備中だった7講座を作った：地球観測の基礎講座（eo-basic）、衛星測位（GNSS・みちびき）の基礎講座（gnss-basic）、測位ビジネス活用講座（gnss-biz）、衛星通信の基礎講座（satcom-basic）、衛星通信ビジネス活用講座（satcom-biz）、気象衛星の基礎講座（wx-basic）、気象データ活用講座（wx-data）。どれも会員プラン（月額1,480円・全講座見放題）に含み、第1章は無料
- 2026-12-17 に「衛星開発の基礎講座」（satdev-basic。開発の段階、バスの各系、宇宙の環境と試験、打上げと運用、電波と宇宙活動法の手続き・経験の対応表の全5章）を足した。4分野のどれでもないので field は cross（分野をまたぐ）。会員プランに含むものの書き方は「観測・測位・通信・気象・衛星開発・宇宙輸送・データセンター衛星の講座」（my/plan/ の講座の名前と数は plan_volume が目次から自動で出す）
- 2026-12-17 佐藤さんの依頼で、分野をまたぐ「宇宙輸送の技術とビジネス講座」（`space-transport`、`field: "cross"`、全6章。打ち上げのしくみと選び方・日本の決まり〔宇宙活動法と2026年の改正〕・軌道上サービス〔ランデブ・捕獲・寿命延長・燃料補給・除去〕）を足した。学ぶのメニューと学ぶのトップでは「分野をまたぐ」に出る（`LEARN_MENU` の cross）。第2〜6章は非公開のリポジトリ
- 書き方と形は `docs/field-courses.md`。紹介と目次は `course/fields/<id>/course.json`、無料の第1章は `course/fields/<id>/ch01.json`（このリポジトリ）。第2章からは非公開のリポジトリの `course/fields/<id>/chNN.json` にだけ置き、upload.py が Supabase の `course_files` に name=`<id>-chNN`、course=`sdb` で載せる（講座キーの制約があり、`is_member_of('sdb')` が全講座見放題の判定なので Supabase は変えていない）
- ページは `scripts/fields.py`：紹介 `courses/<id>/`、学習画面 `learn/<id>/`（`learn/engine.js`。course.js の `allAccess: true` で会員の判定を検定対策講座と同じにする）、目次と第1章の JS はビルドで `course/fields/<id>/course.js`・`ch01.js` に作る。メニューは `scripts/build.py` の `LEARN_MENU`（course.json と ch01.json がそろった講座だけ「公開中」でリンク）
- 講座のホームは学習画面の中の `learn/<id>/`（2026-12-15。course.js の `learnHome: true` で、続きから・章ごとの進み具合を出す）。紹介 `courses/<id>/` は、学んだことがある人に「続きから学ぶ」を出す。フッターは course.js の `footer`（資格・シラバスのページは無いので、独自資格の講座のフッターを使わない）
- 用語集（2026-12-15 成長の打ち手）：無料の第1章の `glossary` を、学習画面の `learn/<id>/#glossary`（course.js の `window.GLOSSARY`。章ごとに並ぶ）、紹介 `courses/<id>/#words`（検索に読める普通の HTML）、`glossary/` の「分野の講座の言葉」に出す。term は、その step の本文に出る言葉のまま書く
- 形の確かめは `python scripts/fields_check.py <json>...`。事実・数字・制度には一次資料の出典を付ける
- 2026-12-17 佐藤さんの依頼で「データセンター衛星の基礎講座」（space-dc。全5章、第1章は無料）を足した。分野は `cross`（分野をまたぐ）で、学ぶのトップの「分野をまたいで学ぶ」とメニューの「分野をまたぐ」に出る（`LEARN_MENU`）。エッジ型（軌道上処理）とデータセンター型を分け、光のデータ中継（JAXA の LUCAS、Space Compass）、放熱・放射線・費用の見積もり（ABI Research の最大78倍と BCG の2.5〜3倍を前提つきで並べる）を扱う。構想・研究・実証・契約・商用の段階を混ぜて書かない。新しい発表が多い分野なので、出典の日付と段階を年に1回以上見直す

## 本文の見た目「カード」（2026-12-15）

- 佐藤さんの決定：話のまとまりごとにカード（`<section><h3>見出し</h3>…</section>`。見出しの番号の丸は自動）、要点は金の引用の印の囲み（`<div class="point"><span class="lb">ここがポイント</span><p>…</p></div>`。1ステップに1つまで）、比較表（table.cmp）は行ごとのタイル。見本は `/mnt/project-files/learn-design/`
- まずは検定対策講座の無料の第1〜2章だけ（章に `look: "card"`。`learn/engine.js` が本文に `look-card` を付け、`learn/app.css` の最後の決まりが効く）。ほかの講座・章に広げるかは、様子を見て決める
- 言葉と説明をコロン（：や:）でつながない


## 学習の目安（2026-12-16）

- 佐藤さんの依頼「何ヶ月で勉強が終わるのか、1日何分勉強して何日で終わる講座なのかを、各講座のトップページで示して」「『忙しい毎日の隙間学習』というコピーを適切な場所に」。講座の紹介ページ（`courses/sdb/`・`courses/marketer/`・`courses/analysis/`・分野の7講座・`career/intro/`）の最初に「忙しい毎日の隙間学習」の囲み（1日15分・30分なら何日か、全体の時間）、学ぶのトップ `courses/` のカードに「1日15分で約○日」
- 時間は手で書かない。目次の各ステップ・各章の目安の分を `scripts/study_time.py` が足す。ビジネス活用講座の章の `time` は、非公開のリポジトリの `scripts/certs_marketer.py` が各ステップの min から書く。章を足せば数も変わる

## 衛星データの使いどきカレンダー（2026-12-16）

- 佐藤さんの決定：解析事業の実証から、業界ごとに衛星データを「いつ使うか」を月ごとに並べる。ページは `articles/calendar/`（`scripts/usetime.py`、画面は `assets/usetime.js`・`usetime.css`）、中身は `data/usage-calendar.json`
- いちばん上に年（その年を自動で「2026年」のように）と1〜12月のタブ、その下に業界のタブ。選ぶと、その業界の使い道がカードで出る（時期を大きな文字、12か月の帯、使うデータ、向かない条件）。PC で年を選んだときは、業界別・使い道別を切り替えられる表を出す。色は衛星の種類（`field`。eo・gnss・wx・com、site.css の `.f-eo` など）。災害など「起きたら使う」月（`event`）は斜めの線
- `sample: true` のあいだは見本（仮の例）。上に「見本」の帯を出し、検索に出さず（noindex）、メニューにも載せない。実証の結果に入れ替えて `sample: false` にすると、業界レポートのメニューの「分野をまたぐ」に自動で載る（`_report_menu`）。仮の例を実証の結果のように出さない。顧客名は出せる範囲だけにする
- 事例のページがあるときは、項目の `case` にサイトの中の場所を書くと、カードと表の行がそこへのリンクになる

## 運営・監修メンバーの表示（2026-12-16）

- 佐藤さんの確認：NASA・ESA・JAXA・ISRO・CSA の出身メンバーと、運営にゴールドマン・サックス、ブラックロックの出身者がいる（2026-12-16（3）に外資系コンサルティング会社を外した。会社のロゴは使わない）。名前は出さず機関名だけ。帯（`scripts/build.py` の `team_band`）をトップの最初の画面、学ぶのトップ、各講座の紹介、業界レポート、市場を読むに出し、「私たちについて」に `about/#team`（`team_section`）。中身は `data/team.json`（`show` を false にすると全部消える）
- 2026-12-16（2）佐藤さんの指示で、文は「出身メンバーや現メンバーが運営・監修」。帯・about/#team・トップの会社の欄・会社概要に「ドイツ、カナダ、日本、台湾にて事業展開中」と国旗（`regions`・`regionText`、旗の絵は `FLAGS`。外から読み込まない）。メンバー紹介は `members`（{role, career, name?}）。叩きは /mnt/project-files/team-band/member-intro-drafts.md で、佐藤さんが参画者の事実を当てはめてから入れる
- 2026-12-16（4）佐藤さんの決定で、about/#team に5人のシルエット（`assets/team-silhouettes.svg`。顔は描かない。実在の人の写真やロゴは使わない）と「集まっている知識」の3つの柱（`pillars`）を置いた
- 2026-12-16（5）佐藤さんの指示「本社はカナダ」（カナダに法人がある）。`data/team.json` の `hq`。会社概要は「本社　カナダ」「日本の運営会社　Spacify合同会社」、国旗の行とトップの会社の欄にも出す。特商法・プライバシーポリシーの販売者・運営者（Spacify合同会社、東京都台東区）は変えない
- 2026-12-16（6）佐藤さんの指示で、海外の法人で提供している Satellite to Decision の総登録者数「999人以上（2026年12月時点）」を国旗の行（帯・about・トップの会社の欄）と会社概要の「総登録者数」の行に出す（`data/team.json` の `reach`）。このサイト（日本）の登録者数ではないので、範囲と時点を外さない。会社概要の表は、スマホでは見出しを上・値を下に縦に並べる
- 「出身メンバーや現メンバーが運営・監修」と書き、機関そのものが運営・認定・公認しているように読める書き方はしない。添え書き「各機関・各社が運営・認定しているものではありません」は外さない。機関名は在籍の確認がとれたものだけを足す

## 衛星データの要件の相談（RFI・RFP。2026-12-16）

- 佐藤さんの依頼：衛星データを使う会社・団体から RFI・RFP の水準の要件を受け取り、当社が整えて解析事業者に取り次ぐ。入口は法人の方へ（`business/` の上の案内と `#rfp`）、入力は `business/rfp/`（`scripts/rfp.py` の `STEPS`、画面は `assets/rfp.js`・`rfp.css`）。項目は佐藤さんの表のとおり6ステップ（依頼者の情報・目的・対象・時期・成果物と評価・条件）＋確認
- ステップ1（依頼者の情報）は受注側に見せない。社名は `disclose`（伏せる・確定時に開示・開示可）のとおりに扱う
- 対象の範囲は地図に描くか、KML・KMZ・GeoJSON・SHP（ZIP、緯度経度のもの）を取り込み、面積・延長・地点の数と形を自動で出す。地図は Leaflet（`assets/vendor/leaflet-1.9.4/`、BSD-2）と地理院タイル。タイルは「地図を開いて描く」を押したときだけ読む（プライバシーポリシーの外部送信に記載）
- 新規撮影を「必要」にすると費用の目安を出す。数字は出典（UP42 の最小発注面積の案内）で確かめたものだけ。金額は書かない
- 送り先は Supabase の `rfp_requests`（`supabase/rfp.sql`。SQL Editor で実行する）と、まとめの文を `support_tickets`（kind=business）。受け付けのメールと佐藤さん確認は、お問い合わせと同じ流れ。表を作る前でも support_tickets で届く
- 資料のファイルは受け付けない（受け付けのメールへの返信で添付してもらう）
- 2026-12-17 佐藤さんの決定：月額会員のお客様のみ（何度でも相談できる）。ページは S2D.auth で会員を確かめ、会員でなければ会員プランとログインへの案内だけを出す。最初のステップに「Satellite to Decision からの回答も得る」「データ提供事業者の紹介を希望する」のチェックボックス（どちらか1つは必須）。必須はメールアドレス・社名の扱い・見たいもの・対象の形・更新の頻度・予算感・ライセンスの範囲だけで、ほかは空欄でよい（業種・言語・評価基準・締め切り・新規撮影の要否・正解データ・提案者の条件・相乗り・提供できる資料は外した）。会社名とお名前を任意にしたので、rfp.sql の末尾の alter を SQL Editor で実行する
- 個人向けの入口は、学習ページの学習ツールの「衛星データの要件を相談」と、会員プランのページの一文

## サットSPACE（交流の場。2026-12-17）

- 佐藤さんの依頼：宇宙事業者・非宇宙事業者・宇宙人材・非宇宙人材が出会う場。「事業と事業、人と人が出会って、化学反応を起こす場所」。説明は `space/`、使う画面は `space/app/`（`scripts/space.py`、`assets/space.js`・`space.css`）
- 流れは 登録（プロフィール・区分・ラベル）→ さがす（区分とラベルの掛け合わせ、並びはログイン・登録・更新の新しい順だけ）→ つながりの申請 → 相手が承認したらメッセージ。いきなりメッセージは送れない。ブロックと「運営に知らせる」（support_tickets の complaint にも入る）
- 区分とラベルは `data/space.json`（運営が用意した選択肢。id は変えない、消すときは hidden）。上限（月の申請数・組み合わせの数・見た人・1日のメッセージ数）の正本は `supabase/space.sql` の `space_settings`。data/space.json の plans の文と合わせて直す
- 使えるのは会員プランの人と運営（`space_tier()`）。無料の登録の人にひらくときは `space_settings.free_join` を true にする。表は直接読めず、関数だけを通す。運営の確認済みバッジ・止めるは `space_admin()`
- 「求職中」「採用中」のラベルは入れない（入れるなら職業安定法の届出が先。求職者から料金を取らない、成果連動にしない）。年齢・性別・写真は聞かない（出会い系に見えないように）。利用規約は第14条の10

## 配れる無料レポート（週1本。2026-12-17）

- 佐藤さんの依頼「（無料資料を）もっと高い頻度で出そう」。`reports/world/` を型に、登録なしで読めて PDF を落とせる無料レポートを週1本（木曜）出す。決まり・1週の流れ・題材の台帳は `docs/free-reports.md`
- 一覧は `data/free-reports.json`（status は draft か published）、本文は `data/reports/free/<id>.html`、PDF は `node scripts/free_report_pdf.mjs <id>`（下見は `--out`）。ページ・一覧 `reports/free/`・メニューは `scripts/reports.py` の `build_free_all` と `scripts/build.py` の `_report_menu` が json から作る
- published にするのは佐藤さんの確認のあとだけ。数字は一次資料を開いて確かめたものだけ。社内の情報は載せない


## 浸水域を調べる（学習用の無料ツール。2026-12-18）

- 佐藤さんの依頼「まず、浸水域解析だけで実装して」。地図で範囲（1〜200 km²）を囲み、災害の日を入れると、前後の Sentinel-1 の VV を比べて新しく水に覆われた範囲を推定する。ページは `lab/flood/`（`scripts/flood.py`、`assets/flood.js`・`flood.css`）
- 計算はすべて見る人のブラウザの中。データは Microsoft Planetary Computer の `sentinel-1-rtc`（アカウント不要。STAC で探し、データ API の bbox の切り出し .npy で受け取る）。当社のサーバー・鍵・費用は使わない。外部送信はプライバシーポリシーの `#pc`
- 手順は解析エンジニア講座 超入門の第5回と同じ（dB、5×5のメディアン、しきい値の初期値 −16 dB、後で水・前は水でない画素）。阿武隈川の例で第5回のノートブックとほぼ同じ面積（約1,730ha）になる。どちらかを変えたら、もう片方とそろえる
- 学習用の無料の位置づけ。佐藤さんは衛星解析の事業者に勤めているので、有料の解析サービスとしては出さない。お金を取る形にする前に、必ず佐藤さんに確かめる。「避難や救助の判断に使わない」と「できないこと」を外さない
- 過去の水害を探して選べる（2026-12-18 佐藤さん「災害を探せるようにして」）。一覧は `data/flood-events.json`（{id, region 日本・海外, name, place, date, bbox, orbit, see}）。言葉と地域で絞り込み、選ぶと範囲と日付が入り、`orbit` の組を既定で比べる。載せるのは、実データで前後の組があり、結果を確かめたものだけ。浸水がうまく写らない例（撮影が決壊の前・水が引いたあと）も、`see` でそう書いて学びの例として載せてよい
- 災害の一覧はデータベースともつなぐ（2026-12-18 佐藤さん「データベースに繋げて、その日付の情報と、Sentinelの解析が可能なものだけをラベルで見てわかるように」）。海外は Copernicus EMS Rapid Mapping の水害（2023年から。AOI ごと、1災害3つまで。広い AOI は中心の12km四方）、日本は国土地理院が浸水推定図を出した水害（`scripts/flood_events_db.py` の `JAPAN`。範囲は町のあたり）。どれも lab/flood/ と同じ決まりで前後の Sentinel-1 の組を STAC で探し、`data/flood-events-db.json` の `pair` に入れる。画面は「解析できる／前後の画像なし」と「確かめた例／未確認」の札、撮影の日付を出し、既定は解析できるものだけ。publish.yml がサイトを作るたびに新しい災害の分だけ調べて足す（コミットはしないので、ときどき手元で動かしてコミットすると問い合わせが減る）。GDACS は位置が点だけで範囲が無く、日本もほとんど無いので使わない
- 2026-12-18 佐藤さん「実装していい。ウェブサイトに。」で浸水域を正式に公開した（`scripts/flood.py` の `READY = True`。検索に出し、学ぶのメニューの観測と学ぶのトップに「浸水域を調べる（無料ツール）」）。新しい建物・造成地は試作のまま（`BUILDINGS_READY = False`。noindex で、浸水域のページの切り替えにも出さない。佐藤さんの選択）。植生の変化・水域・森林など、ほかのメニューは浸水域を確かめてから足す
- 2026-12-18 佐藤さんの依頼「新規建物も入れれる？」で、新しい建物・造成地を足した（`lab/buildings/`。`scripts/buildings.py`、`assets/buildings.js`。見た目は flood.css を共有、上の切り替えは flood.py の `lab_menu`・`MENU`）。2つの年の Sentinel-2 L2A（Planetary Computer の `sentinel-2-l2a`）を2か月ごとにいちばん雲の少ない日で集め、SCL で雲・影を除いた NDVI の年の最大が、前の年 > 0.5、後の年 < 0.25（晴れた画像2枚以上）の塊を候補にする（既定は1ha以上）。processing baseline 04.00 以降は値から1000を引く。10m の画素なので家1軒は見分けられず、造成地・裸地・太陽光発電所も入るので、ページでは「変化の候補」と書く。勤め先との重なりは佐藤さんが確認済み（「大丈夫そう」）

- 2026-12-19 佐藤さんの依頼（Sentinel-1・2・3・5P のメニューを「解析できるようにできますか？」）で、ブラウザの中だけで計算できる4つを試作した：植物の育ち（NDVI。`lab/veg/`）、焼け跡・伐採（dNBR。`lab/burn/`）、水域と雪（NDWI・NDSI。`lab/water/`）、土地の使われ方（Impact Observatory・Esri の土地被覆の地図 `io-lulc-annual-v02`、CC BY 4.0、2017〜2023年。`lab/landcover/`）。ページは `scripts/lab.py`（文・例・できないこと）、計算は `assets/lab.js`（道具ごとの決まりは `TOOLS`）。見た目は flood.css を共有。試作のあいだは `scripts/flood.py` の `LAB_READY` が False で noindex、公開のページの切り替えにも出さない。公開するときは True にし、学ぶのメニュー（`LEARN_MENU`）にも足す
- 2026-12-19 佐藤さん「1を実装しようか」で、火山の降灰域（`lab/ash/`。試作）を足した。前の NDVI が0.3以上で、後に0.2以上下がり、後が0.3未満の所を「降灰の候補」にする。数mm の薄い灰・空の噴煙は見ない（できないことに書く）。例は2024年のルアン火山（インドネシア）。日本の外は地理院タイルの背景が出ない
- 2026-12-19 佐藤さん「さっきの検知対象のやつ全部試作して、ウェブ本番に公開して」で、新しい建物・植物・焼け跡・水域と雪・降灰域・土地の使われ方を公開した（`BUILDINGS_READY`・`LAB_READY` を True。検索に出し、衛星データ解析のメニュー `ANALYSIS_MENU` と `lab/` に載る）。ページの「試作」と「できないこと」はそのまま残す
- 2026-12-19 同じ依頼の続きで、田植えと稲の育ち（`lab/rice/`。Sentinel-1 RTC の VH を4〜9月にいちばん多く撮る軌道で全部受け取り、春の最小が−20 dB 以下・夏の最大が−19 dB 以上・差5 dB 以上を水田の候補、春に最小の日を田植えのころ。`assets/lab.js` の `rice`〔series〕、`scripts/lab.py`）と、地面の動き（InSAR。`lab/insar/`。`scripts/insar.py`、`assets/insar.js`）を公開した。InSAR はブラウザで計算できないので、非公開のリポジトリの `ops/insar/`（ASF HyP3、秘密の値 EARTHDATA_TOKEN）で作った能登半島地震の例（`assets/insar/<名前>/`。色の数を減らした PNG と meta.json）を地図に重ねるだけ。変位の0は南の陸にそろえている。北の大きく動いた所は値が当てにならないことを外さない
- 2026-12-19 同じ依頼の続きで、月ごとの地図2つを公開した。大気の汚れ（NO2。`lab/no2/`。KNMI / TEMIS の TROPOMI 月平均 v1.0、0.125度、2019年1月から）と、海の色（植物プランクトン。`lab/ocean/`。NASA OB.DAAC の Sentinel-3 OLCI 月平均のクロロフィルa、4km、2023年1月から。グラフは対数）。ページは `scripts/maps.py`、画面は `assets/maps.js`、画像と場所ごとの平均は `assets/maps/<no2|chl>/`（日本のまわりを Web メルカトルの行に並べ直した PNG と index.json）。作るのは非公開のリポジトリの `ops/maps/monthly.py`（`.github/workflows/maps-monthly.yml`。海の色は秘密の値 EARTHDATA_TOKEN）で、新しい月を足すときはその成果物で `assets/maps/` を置き換える。index.json が無いと、そのツールはメニューに出ない（`flood.LAB_READY`）。水温は見られない（「できないこと」に書いた）
- 船・油の流出は作らない（2026-12-19 佐藤さん「解析しない」。勤め先の解析サービスと重なりやすいため）。InSAR はブラウザでは計算できないので、まず当社が HyP3 で作った例を見せる形から（Earthdata のアカウントが要る）。NO2（Sentinel-5P）と海の色（Sentinel-3）は、上のとおり月ごとの地図にした

## みんなの疑問（2026-12-18）

- 佐藤さん「自動化したい。私は稼働したくない」。X で困っている人が書いた疑問や検索されている言葉に、このサイトのページで答える（`answers/`、`answers/<slug>/`。`scripts/answers.py`、中身は `data/answers.json`、構造化データは QAPage）。他人の投稿への自動の返信は X のルールで禁止なので、答えはサイトに置いて見つけてもらう
- 足すのは非公開のリポジトリの定期実行（`ops/answers/README.md`、週2回・1回3問まで）。事実は無料の教材と一次資料にあるものだけ。会員の章の中身は書かない。最後に「次の一歩」（無料の入口とサットAI）を置く。よくある質問（`faq/`）は講座・料金の質問、みんなの疑問は講座の外の衛星データの疑問で分ける
