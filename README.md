# sdb-course

サテライトデータビジネス検定 対策講座のサイト。運営：Satellite to Decision（Spacify合同会社）。

- 公開先：https://satellite-to-decision.com/（2026-12-12 に独自ドメインへ移した。前の https://spacify-jp.github.io/sdb-course/ は GitHub Pages が自動で転送する）
- 作業のルール（Claude 向け）：CLAUDE.md

## 1. 中身

| 場所 | 中身 |
|---|---|
| トップ（`index.html`） | ブランドサイト。私たちについて・学ぶ・市場を読む・法人の方へ・お知らせ |
| 公開側 | 講座一覧（courses/）、講座紹介（courses/sdb/）、試験情報、特集記事、動画、お問い合わせ、利用規約、プライバシーポリシー、特商法の表示、404 |
| 学習側（`my/`） | マイページ、学習フロー、コース、学習レポート、問題復習、用語検索、マイノート、メモ、チャレンジ、お知らせ、記録と設定、会員プラン |
| 学習画面（`learn/`） | 講座の本体（11章・模擬試験2回・用語集・10問力試し） |
| ログイン（`login/`） | メールのリンクか6桁の番号でログイン・アカウント作成 |

### 3つの立場

| | ログインなし | ログインのみ（無料） | 会員プラン（有料） |
|---|---|---|---|
| 公開側・学習ページ | 使える | 使える | 使える |
| 第1〜2章・10問力試し・用語集 | 使える | 使える | 使える |
| 第3〜11章・模擬試験 | 鍵（目次だけ） | 鍵（目次だけ） | 使える |
| 学習記録 | このブラウザの中 | ほかの端末と同じになる | ほかの端末と同じになる |

## 2. 作り方

```
CONTENT_DIR=<旧サイト eisei-kouza のクローン> python scripts/build.py   # _site/ にサイトができる
```

- 必要なもの：Python 3（pyyaml、markdown）、Node.js（目次づくり）
- 特集記事と動画は、旧サイトのリポジトリ（spacify-jp/eisei-kouza）から取り込む
- 手元で見るとき：`_site/` をサイトのいちばん上（`/`）として配信する（アドレスの正本は `scripts/site_conf.py`）

### 音声解説（第1章だけ、試験的）

```
SBV2_PY=<Style-Bert-VITS2 の入った python> SBV2_MODELS=<モデルの置き場> \
python scripts/make_audio.py ch01 阿井田茂 <eisei-kouza のクローン>
```

- インストールの注意：`pyopenjtalk` を作るときに `CMAKE_POLICY_VERSION_MINIMUM=3.5` が要る
- 読み方の直し：`scripts/audio_readings.yaml`（講座だけ）→ 旧サイトの `video/readings.yaml`

## 3. 使っているサービス

| 役目 | サービス | プラン | 何をしているか |
|---|---|---|---|
| ホスティング | GitHub Pages（spacify-jp/sdb-course） | 無料 | サイトの公開。`.github/workflows/publish.yml` が main への反映時と3時間ごとに作り直す |
| 原稿の保管 | GitHub（spacify-jp/sdb-course-private、非公開） | 無料 | 第3〜11章と模擬試験の原稿 |
| ログイン・データベース | Supabase（プロジェクト「sdb-course」、東京） | Free | メールのリンクと番号でのログイン、学習記録、契約の状態、会員の章の原稿、決済の知らせを受けるプログラム |
| 決済 | Stripe（アカウント名「Satellite to Decision」、本番） | 手数料のみ | 月額・年額の申し込み、更新、解約の画面 |
| メール配信 | Resend（Supabase の SMTP から送る） | 無料枠 | ログインのメール。送信元は customer.hub@satellite-to-decision.com。API キーは Supabase の画面と GitHub の Secrets にだけある |
| お問い合わせ | Google フォーム | 無料 | お問い合わせの受付 |
| 動画 | YouTube | 無料 | 動画の一覧からリンク |
| 音声合成 | Style-Bert-VITS2（AivisSpeech のモデル「阿井田 茂」、ACML 1.0） | 無料 | 第1章の音声解説。手元で作って MP3 を置く |

外部から読み込むプログラムや書体はない（Supabase のプログラム `@supabase/supabase-js` 2.119.1 は `assets/vendor/` に置いている）。アクセス解析と広告は入れていない。

## 4. 設定の一覧

秘密の値（鍵・パスワード）は、ここにもリポジトリにも書かない。名前と置き場所だけを書く。

### Supabase（https://supabase.com/dashboard/project/zwzmcagvyjtxgtvegcxn）

| 項目 | 設定 |
|---|---|
| URL | https://zwzmcagvyjtxgtvegcxn.supabase.co |
| サイトに書く鍵 | publishable key（`assets/sync.js` にある。公開してよい鍵） |
| Data API | オン。新しい表は RLS（本人の行だけ）を自動でオン、API の自動の許可はオフ |
| Auth → URL Configuration | Site URL：https://satellite-to-decision.com/ ／ Redirect URLs：`https://satellite-to-decision.com/**`、`https://spacify-jp.github.io/sdb-course/**`（移行のあいだ）、`http://localhost:8811/**` |
| Auth → Email | メールのリンクと番号でのログイン：オン。番号の桁数：6。期限：3600秒（1時間） |
| Auth → SMTP | オン。smtp.resend.com、ポート465、送信者名「Satellite to Decision」、送信元 customer.hub@satellite-to-decision.com |
| Auth → Rate Limits | メールの送信：1時間に30通 |
| Auth → Email Templates | 「Magic link or OTP」と「Confirm sign up」に `supabase/email-login.html`。件名「【Satellite to Decision】ログインのご案内」 |
| 表 | `profiles`、`progress`、`subscriptions`（`supabase/schema.sql`）、`course_files`（`supabase/membership.sql`） |
| 関数（SQL） | `is_member_of(講座)`・`member_courses()`（講座ごとの会員かどうか。`supabase/courses.sql`）、`is_member()`（検定対策講座の会員かどうか）、`email_registered()`（登録済みのアドレスか）、`handle_new_user()`（登録時に profiles を作る） |
| Edge Functions | `stripe-checkout`（申し込み画面を作る）、`stripe-portal`（解約・支払い方法の画面）、`stripe-webhook`（Stripe の知らせ）。3つとも「Verify JWT with legacy secret」はオフ（中でログインや署名を確かめる）。もとは `supabase/functions/` |
| Edge Functions → Secrets | `STRIPE_SECRET_KEY`（Stripe の秘密の鍵）、`STRIPE_WEBHOOK_SECRET`（知らせの署名の鍵） |

会員の判定は講座ごと（sdb＝検定対策講座、marketer＝ビジネス活用講座、analysis＝解析エンジニア講座。`subscriptions` は人×講座で1行）。契約が有効で一時停止していない人。契約の期間が切れても2日までは有効、支払いの遅れは遅れ始めてから7日まで有効。

### Stripe（https://dashboard.stripe.com）

| 項目 | 設定 |
|---|---|
| 商品 | 「サテライトデータビジネス検定 対策講座 会員」（prod_Vkti8aIWm8VEKQ） |
| 価格 | 月額1,480円（2026-12-14 から。検索キー `sdb_monthly_1480`。無ければ stripe-checkout が作る）、買い切り3,800円（一回払い。その場で価格を作る）。どちらも税込。前の月額780円（`sdb_monthly_780`）・月額560円（`sdb_monthly`）と年額4,000円（`sdb_yearly`）は、すでにある契約のためだけに残す（新しい受付はしない） |
| 商品（ビジネス活用講座） | 「衛星データビジネス活用講座 会員」。月額1,980円（`marketer_monthly`）、年額19,800円（`marketer_yearly`）。税込 |
| 商品（解析エンジニア講座） | 2026-12-13 から「超入門」月額480円（`analysis_monthly_480`。無ければ stripe-checkout が作る）。年額はなし。前の月額3,980円・年額39,800円（`analysis_monthly`・`analysis_yearly`）は新しく受け付けない。税込 |
| Webhook（イベントの送信先） | 「sdb-course-membership」→ `https://zwzmcagvyjtxgtvegcxn.supabase.co/functions/v1/stripe-webhook`。イベント：checkout.session.completed、customer.subscription.created / updated / deleted |
| カスタマーポータル | 解約：請求期間の終了時。支払い方法の更新・請求書の表示：可。プランの切り替え：不可。一時停止：可（アカウント全体の設定。一時停止中はサイトの側で会員として扱わない） |
| API キー | 標準のシークレットキー「satellite to decision」を Supabase の Secrets に入れている |
| API の版 | 関数からは 2024-06-20 を指定。Webhook は 2020-03-02（知らせを受けたら契約を取り直すので、版の違いは影響しない） |
| 申し込み画面の注記 | 自動更新・解約の方法・利用規約とプライバシーポリシーへの同意（`supabase/functions/stripe-checkout`） |

### GitHub

| リポジトリ | 公開 | 役目 |
|---|---|---|
| spacify-jp/sdb-course | 公開 | このサイト。Pages の公開は Actions（`publish.yml`） |
| spacify-jp/sdb-course-private | 非公開 | 会員の章の原稿。main に入ると `upload.yml` が Supabase の `course_files` に載せる（Secrets に `SUPABASE_SECRET_KEY` を入れると動く。未設定なら SQL Editor で載せる） |
| spacify-jp/eisei-kouza | 公開 | 旧サイト。特集記事と動画のもと。検定対策講座は第1〜2章だけ |

## 5. まだのこと

- 申し込みのボタンは隠している（`assets/my.js` の `SALES_OPEN = false`。`my/plan/?preview=1` のときだけ出る）。特商法の表示は書いた（`legal/`）。開けるのは運営者の判断で
- 法人ライセンス
