"""サイトのアドレスの正本（2026-12-12。独自ドメインに移した）。

変えるときは、ここと、Supabase の Edge Function の秘密の値 SITE_URL（stripe-checkout・stripe-portal・exam・line-webhook が読む）を合わせる。
学習画面の JS は、開いているページのアドレスから組み立てるので直さなくてよい。
"""
from urllib.parse import urlparse

SITE_URL = "https://satellite-to-decision.com/"
BASE = urlparse(SITE_URL).path  # サイトのいちばん上の絶対パス（独自ドメインなら "/"）
OLD_SITE_URL = "https://spacify-jp.github.io/sdb-course/"  # 前のアドレス。GitHub Pages が新しいアドレスへ自動で転送する
