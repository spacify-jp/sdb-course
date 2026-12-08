# Translation brief: English edition of the free course (Japanese -> English)

The site is "Satellite to Decision", an independent course on the satellite data business, run from Japan.
The English edition is positioned as **"Satellite Data Business: An Introduction"** (free chapters 1-2, a glossary and a 10-question check).
The Japanese original is an exam-prep course for the Japanese "Satellite Data Business Certification" (サテライトデータビジネス検定), which is held in Japanese.

## Style
- Plain, clear US English for business readers who are new to space. Short sentences. No hype.
- Translate meaning faithfully. Keep every fact, number, date and citation. Do not add facts.
- Dates: "October 4, 1957". Numbers: "36,000 km". Yen amounts: "¥10 billion (about US$...)" only if the source gives it; otherwise just yen.
- Japanese names: given name first is not needed; use the forms used in English by the organization (JAXA, NASDA, ISAS, Cabinet Office, MEXT, Michibiki (QZSS), ALOS-2 "Daichi-2", Himawari, etc.). Japanese laws: give the official English name if one exists (e.g. "Basic Space Act", "Space Activities Act", "Remote Sensing Data Act" = Act on Ensuring Appropriate Handling of Satellite Remote Sensing Records).
- Where the text speaks of "the exam" / 検定 / 本番, keep the meaning but phrase it neutrally, e.g. "the certification exam" -> keep it short; chapter tests are "chapter quiz" ("Chapter quiz (10 questions)"). The practice questions are still 4-choice.
- Difficulty tags: 易 -> "Easy", 中 -> "Medium", 難 -> "Hard".

## Fixed terms (use exactly)
地球観測衛星 Earth observation satellite / 光学 optical / SAR SAR (synthetic aperture radar) / 空間分解能 spatial resolution / 時間分解能(回帰日数) temporal resolution (revisit time); in running text 回帰日数 = "repeat cycle" and 再訪間隔 = "revisit time" / 観測幅 swath width / 低軌道(LEO) low Earth orbit (LEO) / 中軌道(MEO) medium Earth orbit (MEO) / 静止軌道(GEO) geostationary orbit (GEO) / 太陽同期軌道(SSO) sun-synchronous orbit (SSO) / 準回帰軌道 near-repeat orbit / 各国宇宙機関 national space agencies / 国際協力 international cooperation / 官民連携 public-private partnership / 小型衛星 small satellite / 衛星コンステレーション satellite constellation / 打ち上げコスト launch cost / ライドシェア rideshare / スペースデブリ space debris / 気象衛星 weather satellite / 通信衛星 communications satellite / 測位衛星 navigation (positioning) satellite / 防衛 defense / 宇宙条約 Outer Space Treaty / 宇宙基本法 Basic Space Act / 宇宙活動法 Space Activities Act / 衛星リモートセンシング法 Remote Sensing Data Act / 衛星データ satellite data / 衛星データビジネス satellite data business

## Code rules (critical)
- Output is a JavaScript file that must parse (check with `node --check <file>`).
- Keep the structure, every key, every `id`, `step`, `subject`, `level`, `answer`, `ok`, `link`, `ch`, `url`, `checked`, `keywords` value, and the order of all arrays and choices EXACTLY. The correct-answer positions must not change.
- Leave `keywords` arrays (inside questions) in Japanese: they are internal ids.
- Keep all HTML tags and attributes, and every `${S(n)}` citation marker exactly where the fact is.
- Translate: title, skill, lead, body, step titles, fig captions, q, choices text, why, tf statements, glossary term/summary, sources `t` (translate the title into English and keep the publisher; e.g. `NASA "Space Station Facts and Figures"`; for Japanese-only pages append " (in Japanese)").
- Do NOT translate or change: `storageKey` (set it as instructed), `meta`, `free`, `url`.
- Do not run any build. Do not touch other files. Do not use git.
