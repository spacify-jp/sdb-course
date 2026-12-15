// 衛星データビジネス活用講座 第1章 観測の仕組み（センサーと分解能）（無料で公開する章。非公開のリポジトリの scripts/certs_marketer.py で作る。手で直さない）
(function(){
SDB.registerChapter({
 "id": "ch01",
 "no": 1,
 "title": "観測の仕組み（センサーと分解能）",
 "skill": "課題の条件（天候・昼夜・対象の大きさ・頻度）から、向いているセンサーと分解能を選べる",
 "storageKey": "sdb-cert-marketer-ch01-v1",
 "meta": {
  "syllabus": "Ver.1.0",
  "rev": 2,
  "drafted": "2026-12-08",
  "revised": "2026-12-12"
 },
 "free": [
  "s1",
  "s2",
  "s3",
  "s4",
  "s5",
  "x1",
  "x2",
  "tf",
  "test"
 ],
 "figures": {
  "m01-cloud": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NDAgNDAwIiB3aWR0aD0iNjQwIiBoZWlnaHQ9IjQwMCIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSLjgYLjgovlnLDln5/jga7mnIjjgZTjgajjga7lubPlnYfjga7pm7LooqvopobnjociIGZvbnQtZmFtaWx5PSJIaXJhZ2lubyBTYW5zLCBIaXJhZ2lubyBLYWt1IEdvdGhpYyBQcm9OLCBIZWx2ZXRpY2EgTmV1ZSwgQXJpYWwsIE1laXJ5bywgc2Fucy1zZXJpZiI+PHJlY3Qgd2lkdGg9IjY0MCIgaGVpZ2h0PSI0MDAiIGZpbGw9IiNmZmYiLz48dGV4dCB4PSI3MCIgeT0iMzIiIGZvbnQtc2l6ZT0iMjAiIGZvbnQtd2VpZ2h0PSI3MDAiIGZpbGw9IiMxMjMxNGYiPuOBguOCi+WcsOWfn+OBruaciOOBlOOBqOOBruW5s+Wdh+OBrumbsuiiq+imhueOhzwvdGV4dD48bGluZSB4MT0iNzAiIHgyPSI2MjAiIHkxPSIzMzAuMCIgeTI9IjMzMC4wIiBzdHJva2U9IiNkNWRkZTYiLz48dGV4dCB4PSI2MiIgeT0iMzM2LjAiIGZvbnQtc2l6ZT0iMTgiIHRleHQtYW5jaG9yPSJlbmQiIGZpbGw9IiM4YTk3YTYiPjA8L3RleHQ+PGxpbmUgeDE9IjcwIiB4Mj0iNjIwIiB5MT0iMjYxLjUiIHkyPSIyNjEuNSIgc3Ryb2tlPSIjZDVkZGU2Ii8+PHRleHQgeD0iNjIiIHk9IjI2Ny41IiBmb250LXNpemU9IjE4IiB0ZXh0LWFuY2hvcj0iZW5kIiBmaWxsPSIjOGE5N2E2Ij4yNTwvdGV4dD48bGluZSB4MT0iNzAiIHgyPSI2MjAiIHkxPSIxOTMuMCIgeTI9IjE5My4wIiBzdHJva2U9IiNkNWRkZTYiLz48dGV4dCB4PSI2MiIgeT0iMTk5LjAiIGZvbnQtc2l6ZT0iMTgiIHRleHQtYW5jaG9yPSJlbmQiIGZpbGw9IiM4YTk3YTYiPjUwPC90ZXh0PjxsaW5lIHgxPSI3MCIgeDI9IjYyMCIgeTE9IjEyNC41IiB5Mj0iMTI0LjUiIHN0cm9rZT0iI2Q1ZGRlNiIvPjx0ZXh0IHg9IjYyIiB5PSIxMzAuNSIgZm9udC1zaXplPSIxOCIgdGV4dC1hbmNob3I9ImVuZCIgZmlsbD0iIzhhOTdhNiI+NzU8L3RleHQ+PGxpbmUgeDE9IjcwIiB4Mj0iNjIwIiB5MT0iNTYuMCIgeTI9IjU2LjAiIHN0cm9rZT0iI2Q1ZGRlNiIvPjx0ZXh0IHg9IjYyIiB5PSI2Mi4wIiBmb250LXNpemU9IjE4IiB0ZXh0LWFuY2hvcj0iZW5kIiBmaWxsPSIjOGE5N2E2Ij4xMDA8L3RleHQ+PHJlY3QgeD0iODYuNSIgeT0iMjA2LjciIHdpZHRoPSI1OC43IiBoZWlnaHQ9IjEyMy4zIiByeD0iMyIgZmlsbD0iIzFmNWY5OSIvPjx0ZXh0IHg9IjExNS44IiB5PSIzNTYiIGZvbnQtc2l6ZT0iMTgiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZpbGw9IiMxMjMxNGYiPjTmnIg8L3RleHQ+PHJlY3QgeD0iMTc4LjIiIHk9IjE5My4wIiB3aWR0aD0iNTguNyIgaGVpZ2h0PSIxMzcuMCIgcng9IjMiIGZpbGw9IiMxZjVmOTkiLz48dGV4dCB4PSIyMDcuNSIgeT0iMzU2IiBmb250LXNpemU9IjE4IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmaWxsPSIjMTIzMTRmIj415pyIPC90ZXh0PjxyZWN0IHg9IjI2OS44IiB5PSIxMTAuOCIgd2lkdGg9IjU4LjciIGhlaWdodD0iMjE5LjIiIHJ4PSIzIiBmaWxsPSIjZTBhMjFiIi8+PHRleHQgeD0iMjk5LjIiIHk9IjM1NiIgZm9udC1zaXplPSIxOCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZmlsbD0iIzEyMzE0ZiI+NuaciDwvdGV4dD48cmVjdCB4PSIzNjEuNSIgeT0iMTI0LjUiIHdpZHRoPSI1OC43IiBoZWlnaHQ9IjIwNS41IiByeD0iMyIgZmlsbD0iI2UwYTIxYiIvPjx0ZXh0IHg9IjM5MC44IiB5PSIzNTYiIGZvbnQtc2l6ZT0iMTgiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZpbGw9IiMxMjMxNGYiPjfmnIg8L3RleHQ+PHJlY3QgeD0iNDUzLjIiIHk9IjIyMC40IiB3aWR0aD0iNTguNyIgaGVpZ2h0PSIxMDkuNiIgcng9IjMiIGZpbGw9IiMxZjVmOTkiLz48dGV4dCB4PSI0ODIuNSIgeT0iMzU2IiBmb250LXNpemU9IjE4IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmaWxsPSIjMTIzMTRmIj445pyIPC90ZXh0PjxyZWN0IHg9IjU0NC44IiB5PSIxNzkuMyIgd2lkdGg9IjU4LjciIGhlaWdodD0iMTUwLjciIHJ4PSIzIiBmaWxsPSIjMWY1Zjk5Ii8+PHRleHQgeD0iNTc0LjIiIHk9IjM1NiIgZm9udC1zaXplPSIxOCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZmlsbD0iIzEyMzE0ZiI+OeaciDwvdGV4dD48dGV4dCB4PSI3MCIgeT0iMzg2IiBmb250LXNpemU9IjE4IiBmaWxsPSIjOGE5N2E2Ij7ljZjkvY3jga8l44CA5p6256m644Gu5pWw5a2XPC90ZXh0Pjwvc3ZnPg==",
  "m01-pix": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NDAgMzQwIiB3aWR0aD0iNjQwIiBoZWlnaHQ9IjM0MCIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSIxMG3ntJrjga7nlLvlg4/jgavlhpnjgaPjgZ/jgIHluYUzMG3jga7lu7rnianvvIjkuIrjgYvjgonopovjgZ/lm7PvvIkiIGZvbnQtZmFtaWx5PSJIaXJhZ2lubyBTYW5zLCBIaXJhZ2lubyBLYWt1IEdvdGhpYyBQcm9OLCBIZWx2ZXRpY2EgTmV1ZSwgQXJpYWwsIE1laXJ5bywgc2Fucy1zZXJpZiI+PHJlY3Qgd2lkdGg9IjY0MCIgaGVpZ2h0PSIzNDAiIGZpbGw9IiNmZmYiLz48dGV4dCB4PSIyMCIgeT0iMzIiIGZvbnQtc2l6ZT0iMjAiIGZvbnQtd2VpZ2h0PSI3MDAiIGZpbGw9IiMxMjMxNGYiPjEwbee0muOBrueUu+WDj+OBq+WGmeOBo+OBn+OAgeW5hTMwbeOBruW7uueJqe+8iOS4iuOBi+OCieimi+OBn+Wbs++8iTwvdGV4dD48cmVjdCB4PSIxNzYuMCIgeT0iNjAiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjEyLjAiIHk9IjYwIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjI0OC4wIiB5PSI2MCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyODQuMCIgeT0iNjAiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzIwLjAiIHk9IjYwIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjM1Ni4wIiB5PSI2MCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzOTIuMCIgeT0iNjAiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iNDI4LjAiIHk9IjYwIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjE3Ni4wIiB5PSI5NiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyMTIuMCIgeT0iOTYiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iIzFmNWY5OSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjQ4LjAiIHk9Ijk2IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiMxZjVmOTkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjI4NC4wIiB5PSI5NiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjMWY1Zjk5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzMjAuMCIgeT0iOTYiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzU2LjAiIHk9Ijk2IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjM5Mi4wIiB5PSI5NiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSI0MjguMCIgeT0iOTYiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMTc2LjAiIHk9IjEzMiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyMTIuMCIgeT0iMTMyIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiMxZjVmOTkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjI0OC4wIiB5PSIxMzIiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iIzFmNWY5OSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjg0LjAiIHk9IjEzMiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjMWY1Zjk5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzMjAuMCIgeT0iMTMyIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjM1Ni4wIiB5PSIxMzIiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzkyLjAiIHk9IjEzMiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSI0MjguMCIgeT0iMTMyIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjE3Ni4wIiB5PSIxNjgiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjEyLjAiIHk9IjE2OCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjMWY1Zjk5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyNDguMCIgeT0iMTY4IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiMxZjVmOTkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjI4NC4wIiB5PSIxNjgiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iIzFmNWY5OSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzIwLjAiIHk9IjE2OCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzNTYuMCIgeT0iMTY4IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjM5Mi4wIiB5PSIxNjgiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iNDI4LjAiIHk9IjE2OCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIxNzYuMCIgeT0iMjA0IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjIxMi4wIiB5PSIyMDQiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjQ4LjAiIHk9IjIwNCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyODQuMCIgeT0iMjA0IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjMyMC4wIiB5PSIyMDQiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzU2LjAiIHk9IjIwNCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzOTIuMCIgeT0iMjA0IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjQyOC4wIiB5PSIyMDQiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjAiIHk9IjMwMCIgd2lkdGg9IjIyIiBoZWlnaHQ9IjIyIiBmaWxsPSIjMWY1Zjk5Ii8+PHRleHQgeD0iNTAiIHk9IjMxOCIgZm9udC1zaXplPSIxOCIgZmlsbD0iIzEyMzE0ZiI+5bu654mp44GM5Y2g44KB44KL55S757Sg77yIMeODnuOCue+8nTEwbeWbm+aWue+8iTwvdGV4dD48dGV4dCB4PSI2MjAiIHk9IjMxOCIgZm9udC1zaXplPSIxOCIgdGV4dC1hbmNob3I9ImVuZCIgZmlsbD0iIzhhOTdhNiI+M8OXM++8nTnnlLvntKA8L3RleHQ+PC9zdmc+"
 },
 "steps": [
  {
   "id": "s1",
   "title": "衛星データとは何か　広く、繰り返し、過去にさかのぼれる",
   "min": 5,
   "fig": null,
   "lead": "衛星データは、人工衛星から地表を観測したデータです。広い範囲を、同じ条件で、繰り返し見られることと、過去の記録にさかのぼれることが強みです。",
   "body": "<p>衛星データは、地球を回る人工衛星に積んだセンサーで、地表や海、大気を離れた所から測ったデータです。離れた所から測ることを<b>リモートセンシング</b>と呼びます。買う側から見た特徴は、次の3つにまとめられます。</p><ul><li><b>広い</b>。1回の観測で、数十〜数百kmの幅（観測幅）を一度に見られる</li><li><b>繰り返し</b>見られる。同じ場所を、決まった間隔で何度も観測する</li><li><b>過去にさかのぼれる</b>。撮りためたデータ（アーカイブ）から、何年も前の様子を確かめられる</li></ul><p>反対に、衛星が苦手なこともはっきりしています。建物の中や地下は見えません。光学の衛星は雲の下と夜は撮れません。1枚ごとの細かさは、ドローンや航空写真にかなわないことがほとんどです。</p><p>この資格で問うのは、衛星データを<b>使う側の判断</b>です。センサーの物理を深く覚えるより、「この課題なら、どのデータが向くか」を選べることが大切です。</p>",
   "checks": [
    {
     "id": "ch01-s1-1",
     "subject": 1,
     "keywords": [],
     "level": 1,
     "tag": "易",
     "q": "衛星データの強みとして、最も適切なものはどれですか。",
     "choices": [
      {
       "t": "建物の中の様子まで見られる",
       "why": "建物の中や地下は、衛星からは見えません。"
      },
      {
       "t": "1枚ごとの細かさは、ドローンより常に上である",
       "why": "細かさは、ドローンや航空写真のほうが上のことがほとんどです。"
      },
      {
       "t": "広い範囲を同じ条件で繰り返し見られ、過去の記録にもさかのぼれる",
       "why": "広さ・繰り返し・アーカイブの3つが、衛星の強みです。",
       "ok": true
      },
      {
       "t": "雲があっても、どの衛星でも必ず撮れる",
       "why": "雲を通して撮れるのはSARなど一部です。光学の衛星は雲に弱いです。"
      }
     ]
    }
   ]
  },
  {
   "id": "s2",
   "title": "光学とSARの見え方と、得意・不得意",
   "min": 6,
   "fig": null,
   "lead": "光学センサーは太陽の光の反射をとらえ、写真に近い画像になります。SARは衛星から電波を出してはね返りをとらえ、雲や夜でも観測できます。",
   "body": "<p><b>光学センサー</b>は、太陽の光が地表で反射した光をとらえます。人の目で見る景色に近い画像になるので、だれでも読み取りやすいのが強みです。白黒の細かい画像（パンクロマチック）と、色ごとに分けて撮る画像（マルチスペクトル）があります。目に見えない近赤外を、赤に割り当てて表示する<b>フォールスカラー</b>では、元気な植物が赤く目立ちます。</p><p>弱点は、雲と夜です。雲がかかった所は写りませんし、太陽の光がない夜は撮れません。光学のデータを買うときは、<b>雲被覆率</b>（画像のうち雲が占める割合）を必ず確かめます。</p><p><b>SAR（合成開口レーダー）</b>は、衛星から電波（マイクロ波）を地表に当て、はね返ってきた強さ（後方散乱）をとらえます。電波は雲を通り抜け、自分で電波を出すので夜でも撮れます。台風や大雨のあとの浸水の範囲を知りたいとき、雲が残っていても観測できるのはSARです。</p><p>一方で、SARの画像は白黒で、写真とは見え方が違います。斜めから電波を当てるので、高い建物や山が手前に倒れ込んで見えたり（レイオーバー）、影になって何も写らない所ができたりします。画像のざらつき（スペックル）もあります。読み取りには慣れが要るので、解析の結果として受け取ることが多いデータです。</p><table class=\"cmp\"><thead><tr><th></th><th>光学</th><th>SAR</th></tr></thead><tbody><tr><td>とらえるもの</td><td>太陽の光の反射</td><td>衛星が出した電波のはね返り</td></tr><tr><td>雲・夜</td><td>撮れない</td><td>撮れる</td></tr><tr><td>見え方</td><td>写真に近く、読みやすい</td><td>白黒で、慣れが要る</td></tr><tr><td>向く例</td><td>土地の利用、植物の状態</td><td>浸水、地面のわずかな動き、船の検出</td></tr></tbody></table><p>SARの電波には波長の違う種類（Xバンド、Cバンド、Lバンドなど）があります。波長の長いLバンドは森の枝葉を通り抜けやすく、地面の様子をとらえやすいことが知られています。</p>",
   "checks": [
    {
     "id": "ch01-s2-1",
     "subject": 1,
     "keywords": [],
     "level": 1,
     "tag": "易",
     "q": "梅雨の時期、雲が厚い日に、大雨で浸水した範囲をすぐに知りたい。最も向いているデータはどれですか。",
     "choices": [
      {
       "t": "SARの画像",
       "why": "SARは電波を使うので、雲があっても浸水の範囲をとらえられます。",
       "ok": true
      },
      {
       "t": "光学のフォールスカラー画像",
       "why": "表示の色を変えても、雲の下は写りません。"
      },
      {
       "t": "光学の高分解能の画像",
       "why": "雲がかかっていると、光学の画像には地面が写りません。"
      },
      {
       "t": "1年前のアーカイブの光学画像",
       "why": "今の浸水の範囲は、1年前の画像では分かりません。"
      }
     ]
    }
   ]
  },
  {
   "id": "s3",
   "title": "そのほかのセンサー（熱赤外、ハイパースペクトル、温室効果ガス）",
   "min": 4,
   "fig": null,
   "lead": "光学とSARのほかにも、熱をとらえるセンサー、細かく色を分けるセンサー、温室効果ガスを測るセンサーなどがあります。何が分かるかを押さえておきます。",
   "body": "<p><b>熱赤外センサー</b>は、地表が出す熱をとらえ、<b>地表面温度</b>を推定します。都市の暑さ（ヒートアイランド）や、火災の把握に使われます。地表面温度は、地面や屋根の表面の温度で、天気予報の<b>気温</b>（地上1.5mほどの空気の温度）とは違います。</p><p><b>ハイパースペクトルセンサー</b>は、光を数十から数百の細かい波長帯（バンド）に分けて撮ります。植物の種類や状態、鉱物、水質など、見た目の色では分からない違いを見分ける手がかりになります。</p><p><b>温室効果ガス観測衛星</b>は、大気の中の二酸化炭素やメタンの量を測ります。日本の「いぶき」シリーズがその例です。ほかに、船や通信機器が出す<b>電波（RF）を受信する衛星</b>もあります。</p><p class=\"note\">センサーの名前を覚えるより、「何が分かるか」と「何が分からないか」を組にして覚えると、試験でも仕事でも迷いません。</p>",
   "checks": [
    {
     "id": "ch01-s3-1",
     "subject": 1,
     "keywords": [],
     "level": 2,
     "tag": "中",
     "q": "都市の暑さ対策のため、熱赤外センサーで地表面温度の地図を作った。この地図の読み方として正しいものはどれですか。",
     "choices": [
      {
       "t": "地図の値は、地上1.5mの気温と同じである",
       "why": "地表面温度は、地面や屋根の表面の温度で、気温とは違います。"
      },
      {
       "t": "建物の中の室温が分かる",
       "why": "建物の中は見えません。"
      },
      {
       "t": "屋根や道路の表面の温度の違いが分かり、気温そのものとは区別して説明する",
       "why": "地表面温度は暑さの分布をつかむ手がかりですが、気温とは別のものとして扱います。",
       "ok": true
      },
      {
       "t": "夜でも雲の下の温度が分かる",
       "why": "熱赤外も雲の下は見えません。"
      }
     ]
    }
   ]
  },
  {
   "id": "s4",
   "title": "3つの分解能（細かさ・頻度・色の分け方）",
   "min": 6,
   "fig": null,
   "lead": "分解能には、空間（どれだけ細かく）、時間（どれだけ頻繁に）、スペクトル（どれだけ色を分けて）の3つがあります。",
   "body": "<p><b>空間分解能</b>は、1画素（ピクセル）が地上の何m四方にあたるかで表します。「地上分解能3m」なら、1画素が地上の約3m四方です。見分けたい物の大きさに対して、数画素以上の大きさで写ることが目安になります。車を数えたいなら数十cm級、畑の1枚ごとの状態なら数m〜10m級、県全体の土地の利用なら数十m級、という具合です。</p><p><b>時間分解能</b>は、同じ場所をどれだけの間隔で観測できるかです。1機の衛星が同じ軌道に戻ってくる日数（<b>回帰日数</b>）、衛星の機数（多数の衛星を連携させる<b>コンステレーション</b>）、真下から外れた方向を斜めに撮る<b>オフナディア</b>観測で、頻度は上がります。ただし斜めに撮るほど画像はゆがみ、細かさも落ちます。</p><p><b>スペクトル分解能</b>は、いくつの波長帯（バンド）で、どれだけ細かく分けて撮るかです。バンドが多いほど、植物、水、土、鉱物などを見分けやすくなります。</p><p>地球観測衛星の多くは、毎日ほぼ同じ時刻に同じ場所の上空を通る<b>太陽同期軌道</b>を回ります。日の当たり方がそろうので、時期の違う画像を比べやすくなります。</p>",
   "checks": [
    {
     "id": "ch01-s4-1",
     "subject": 1,
     "keywords": [],
     "level": 2,
     "tag": "中",
     "q": "ある光学衛星が1機で、同じ地点を約10日ごとに観測できる。同じ性能の衛星をもう1機、間隔をずらして飛ばすと、どうなりますか。",
     "choices": [
      {
       "t": "2機あわせて、同じ地点をおよそ5日ごとに観測できるようになる",
       "why": "機数を増やすと、同じ地点を撮る間隔が縮みます。",
       "ok": true
      },
      {
       "t": "1機ごとの回帰日数が5日に縮む",
       "why": "回帰日数は1機ごとの軌道で決まり、機数では変わりません。"
      },
      {
       "t": "空間分解能が2倍細かくなる",
       "why": "機数を増やしても、1枚ごとの細かさは変わりません。"
      },
      {
       "t": "雲があっても撮れるようになる",
       "why": "光学の衛星は、何機あっても雲の下は撮れません。"
      }
     ]
    }
   ]
  },
  {
   "id": "s5",
   "title": "トレードオフと、撮れないリスク",
   "min": 5,
   "fig": null,
   "lead": "細かく撮るほど一度に撮れる範囲は狭く、価格は高くなりやすくなります。必要十分な分解能を、見たい物の大きさから決めます。光学では雲で撮れない日があることも、計画に入れておきます。",
   "body": "<p>空間分解能を上げると、1回に撮れる幅（観測幅）が狭くなり、広い地域を覆うには何回も撮る必要があります。データの量も増え、価格は高くなりやすくなります。「細かいほど良い」ではなく、<b>課題に必要十分な細かさ</b>を選ぶのが基本です。</p><p>例えば、市内の農地が耕作されているかを毎年確かめるなら、10m級の無償データで足りることが多く、全域を数十cm級で撮るのは過剰です。一方、倒れた電柱を1本ずつ見つけたいなら、10m級では写りません。</p><p>光学の衛星では、雲のせいで<b>撮れない日</b>があります。梅雨や冬の日本海側のように雲の多い時期・地域では、撮影を頼んでも何週間も撮れないことがあります。撮影を依頼するときは、雲被覆率の上限や、撮れなかったときの扱い（撮り直し、期間の延長）を、前もって決めておきます（第8章）。</p><p class=\"note\">選び方の手順は、①見たい物の大きさ → 空間分解能、②どれだけの間隔で変化を追うか → 時間分解能、③何を見分けるか → スペクトル分解能、④天候と昼夜 → 光学かSARか。</p>",
   "checks": [
    {
     "id": "ch01-s5-1",
     "subject": 1,
     "keywords": [],
     "level": 2,
     "tag": "中",
     "q": "市が、市内全域の農地について、年に1回、耕作されているかどうかの候補を絞り込みたい。最初に検討するデータとして、最も適切なものはどれですか。",
     "choices": [
      {
       "t": "温室効果ガス観測衛星のデータを使う",
       "why": "温室効果ガスのデータでは、耕作の有無は分かりません。"
      },
      {
       "t": "10m級の無償の光学データで、生育の時期の画像を比べる",
       "why": "畑の1枚ごとの状態をつかむには10m級で足りることが多く、まず無償データで試すのが基本です。",
       "ok": true
      },
      {
       "t": "市内全域を、数十cm級の商用データで毎月撮る",
       "why": "目的に対して細かさも頻度も過剰で、費用が大きくなります。"
      },
      {
       "t": "気象衛星の画像を使う",
       "why": "気象衛星の画像は粗すぎて、畑の1枚ごとの状態は分かりません。"
      }
     ]
    }
   ]
  },
  {
   "id": "x1",
   "title": "例題　必要な細かさと、撮れる見込みを数字で考える",
   "min": 10,
   "fig": null,
   "lead": "「何m級の画像なら見分けられるか」「この時期に撮れそうか」は、簡単な割り算と掛け算で見当がつきます。本試験でも、問題で与えた数字で考え方を問います。",
   "body": "<h3>1. 対象が何画素で写るか</h3><p>対象の大きさ ÷ 空間分解能 ＝ 1辺の画素の数、です。幅30mの建物を10m級の画像で見ると、30 ÷ 10 ＝ 3画素。上から見れば3×3＝約9画素の小さなかたまりです。</p><p><!--fig:m01-pix|幅30mの建物は、10m級の画像では3×3画素ほどのかたまりになる--></p><p>本文の目安は「見分けたい物が、数画素以上の大きさで写ること」でした。幅5mの車は、3m級では2画素足らずで、1台ずつ数えるには足りません。50cm級なら10画素になり、形まで見えます。</p><table class=\"cmp\"><thead><tr><th>対象（幅）</th><th>10m級</th><th>3m級</th><th>50cm級</th></tr></thead><tbody><tr><td>畑の1枚（50m）</td><td>5画素</td><td>約17画素</td><td>100画素</td></tr><tr><td>建物（30m）</td><td>3画素</td><td>10画素</td><td>60画素</td></tr><tr><td>車（5m）</td><td>0.5画素（写らない）</td><td>約1.7画素</td><td>10画素</td></tr></tbody></table><h3>2. 雲の多い時期に、撮れる見込み</h3><p><!--fig:m01-cloud|雲の多い月（6〜7月）は、光学で撮れる日が限られる--></p><p>光学の衛星が月に4回その場所を通り、1回ごとに晴れて撮れる見込みが2割（雲被覆率がおよそ8割の月）なら、見込みで数えると、撮れる回数は 4 × 0.2 ＝ <b>0.8回</b>。1か月のあいだに1枚も撮れないことも十分ありえます。晴れの見込みが5割の月なら 4 × 0.5 ＝ 2回です。</p><p class=\"note\">実際の雲は日によって偏るので、これは目安です。それでも「雲の多い月に光学のタスキングを1回だけ頼む」のが危ないことは、この計算で説明できます。SARに切り替える、期間を延ばす、撮れなかったときの扱いを契約に書く（第8章）、のどれかを考えます。</p>",
   "checks": [
    {
     "id": "ch01-x1-1",
     "subject": 1,
     "keywords": [],
     "level": 1,
     "tag": "易",
     "q": "幅60mの区画が、空間分解能20mの画像で何画素の幅で写るか。最も近いものはどれか。",
     "choices": [
      {
       "t": "60画素",
       "why": "大きさをそのまま画素にしています。"
      },
      {
       "t": "3画素",
       "why": "60 ÷ 20 ＝ 3。1辺が3画素ほどで写ります。",
       "ok": true
      },
      {
       "t": "1,200画素",
       "why": "掛け算になっています。"
      },
      {
       "t": "20画素",
       "why": "分解能の数字そのものです。"
      }
     ]
    },
    {
     "id": "ch01-x1-2",
     "subject": 1,
     "keywords": [],
     "level": 2,
     "tag": "中",
     "q": "月に6回その場所の上を通る光学の衛星がある。その月の晴れて撮れる見込みが1回ごとに3割なら、見込みで数えた撮れる回数はどれか。",
     "choices": [
      {
       "t": "約3回",
       "why": "晴れの見込みを5割で数えています。"
      },
      {
       "t": "約1.8回",
       "why": "6 × 0.3 ＝ 1.8回です。",
       "ok": true
      },
      {
       "t": "0.3回",
       "why": "回数を掛けていません。"
      },
      {
       "t": "6回",
       "why": "雲を考えていません。"
      }
     ]
    }
   ],
   "after": "<h3>自分の言葉で説明してください</h3><p>上司に「来月、工場の敷地の様子を光学の衛星で1回撮っておいて」と頼まれました。来月は雲の多い時期です。上の計算を使って、どんな危うさがあり、どう頼み方を変えるとよいかを、3文で説明してみてください。</p><details><summary>答えの例</summary><p>来月は雲が多く、通る回数に晴れの見込みを掛けると、1か月で1枚も撮れないこともありえます。1回だけ頼むと、雲だらけの画像になるか、撮れずに終わるおそれがあります。雲でも撮れるSARにするか、観測期間を延ばし、雲の量の上限と撮れなかったときの扱いを決めて頼みます。</p></details>"
  },
  {
   "id": "x2",
   "title": "実務演習　工場と倉庫を見たい会社の相談",
   "min": 12,
   "fig": null,
   "lead": "架空の会社の担当者の立場で、データの選び方を判断します。本試験の「事例の連問」と同じ形です。",
   "body": "<h3>事例</h3><p>あなたは物流会社「ミナト運輸」（架空）の担当者です。会社では、次のことを衛星で知りたいと考えています。<ul><li>全国にある自社の倉庫20か所の、<b>駐車場の大型トラック（幅約2.5m・長さ約12m）の台数</b>を、週に1回知りたい</li><li>倉庫は日本海側の雪の多い地域にもあり、<b>冬も止めずに</b>続けたい</li><li>別の目的で、倉庫の周り<b>半径5kmの土地の使われ方</b>を、年に1回、大まかに知りたい</li></ul></p><p>第1章の選び方の手順（①見たい物の大きさ → 空間分解能、②間隔 → 時間分解能、③何を見分けるか → スペクトル分解能、④天候と昼夜 → 光学かSARか）に当てはめて、次の問題に答えてください。</p>",
   "checks": [
    {
     "id": "ch01-x2-1",
     "subject": 1,
     "keywords": [],
     "level": 2,
     "tag": "中",
     "q": "（1）トラックの台数を数えるための空間分解能として、最も適切なものはどれか。",
     "choices": [
      {
       "t": "細かさは関係なく、撮影の頻度だけで決める",
       "why": "まず見たい物の大きさで細かさを決めます。"
      },
      {
       "t": "10m級。無償で、広く撮れる",
       "why": "トラックは1画素にも満たず、数えられません。"
      },
      {
       "t": "数十m級。県全体の土地の利用を見る細かさ",
       "why": "粗すぎます。"
      },
      {
       "t": "数十cm級。幅2.5mのトラックが数画素以上で写る",
       "why": "2.5m ÷ 0.5m ＝ 5画素。1台ずつ見分けられます。",
       "ok": true
      }
     ]
    },
    {
     "id": "ch01-x2-2",
     "subject": 1,
     "keywords": [],
     "level": 2,
     "tag": "中",
     "kind": "multi",
     "q": "（2）冬も週1回続けるために、考えるべきことをすべて選べ。",
     "choices": [
      {
       "t": "複数の衛星（コンステレーション）を使うと、観測の機会を増やせること",
       "why": "機数が多いほど、同じ場所を撮れる機会が増えます。",
       "ok": true
      },
      {
       "t": "SARなら雲の下も撮れるが、画像の見え方が写真と違い、読み取りに慣れが要ること",
       "why": "SARの画像は白黒で、解析の結果として受け取ることが多いデータです。",
       "ok": true
      },
      {
       "t": "雲や雪の日が多いので、光学だけでは撮れない週が出ること",
       "why": "日本海側の冬は雲が多く、光学では撮れない日が続きます。",
       "ok": true
      },
      {
       "t": "細かい画像ほど観測幅が広くなり、1回で20か所すべてを撮れること",
       "why": "逆です。細かいほど観測幅は狭くなります。"
      }
     ]
    },
    {
     "id": "ch01-x2-3",
     "subject": 1,
     "keywords": [],
     "level": 2,
     "tag": "中",
     "q": "（3）倉庫の周り半径5kmの土地の使われ方を年に1回、大まかに見る方法として、最も適切なものはどれか。",
     "choices": [
      {
       "t": "熱赤外センサーで地表面温度を見る",
       "why": "土地の使われ方を大まかに見るには、まず普通の画像です。"
      },
      {
       "t": "10m級の無償データで、晴れた日の画像を選んで見る",
       "why": "広く大まかに年1回なら、10m級の無償データで足りることが多いです。",
       "ok": true
      },
      {
       "t": "数十cm級のタスキングで、全域を毎月撮る",
       "why": "目的に対して細かすぎ、頻度も多すぎて過剰です。"
      },
      {
       "t": "温室効果ガス観測衛星のデータを使う",
       "why": "大気の中のガスを測る衛星で、土地の使われ方は見られません。"
      }
     ]
    },
    {
     "id": "ch01-x2-4",
     "subject": 1,
     "keywords": [],
     "level": 1,
     "tag": "易",
     "kind": "order",
     "q": "（4）この検討を進めるときの、第1章の選び方の手順を、本文の順に並べよ。",
     "choices": [
      {
       "t": "どれだけの間隔で変化を追うかから、時間分解能を決める",
       "why": "②です。週1回。",
       "pos": 2
      },
      {
       "t": "見たい物の大きさから、空間分解能を決める",
       "why": "①です。トラックの大きさから数十cm級。",
       "pos": 1
      },
      {
       "t": "何を見分けるかから、スペクトル分解能を決める",
       "why": "③です。",
       "pos": 3
      },
      {
       "t": "天候と昼夜から、光学かSARかを決める",
       "why": "④です。冬の雲を考えます。",
       "pos": 4
      }
     ]
    }
   ],
   "after": "<h3>自分の言葉で説明してください</h3><p>上司に、「トラックの台数と、周りの土地の使われ方では、なぜ違うデータを使うのか」を、細かさと費用の両方にふれて説明してみてください。</p><details><summary>答えの例</summary><p>トラックは幅2.5mほどなので、数画素以上で写る数十cm級の細かい画像が要ります。周りの土地の使われ方は、広い範囲を大まかに見ればよいので、10m級の無償データで足ります。細かい画像は観測幅が狭く高くなりやすいので、目的ごとに必要十分な細かさを選ぶと、費用を抑えられます。</p></details>"
  },
  {
   "id": "tf",
   "title": "よくある誤解を見抜く",
   "min": 3,
   "kind": "tf",
   "lead": "選択肢の誤りは、たいてい次のような思い込みからできています。○か✕で答えてください。",
   "tf": [
    {
     "s": "SARは電波を使うので、雲があっても、夜でも観測できる",
     "a": true,
     "why": "SARは自分で電波を出し、雲を通り抜ける波長を使います。"
    },
    {
     "s": "空間分解能は、細かければ細かいほど、どんな課題でも良い",
     "a": false,
     "why": "細かくすると観測幅が狭くなり、費用も上がりやすくなります。必要十分な細かさを選びます。"
    },
    {
     "s": "地表面温度は、天気予報で使う気温と同じものである",
     "a": false,
     "why": "地表面温度は地面や屋根の表面の温度で、空気の温度である気温とは違います。"
    },
    {
     "s": "同じ衛星を2機に増やしても、1機ごとの回帰日数は変わらない",
     "a": true,
     "why": "回帰日数は軌道で決まります。縮むのは、2機で同じ地点を撮る間隔のほうです。"
    }
   ]
  },
  {
   "id": "test",
   "title": "章末テスト（12問）",
   "min": 18,
   "kind": "test"
  }
 ],
 "test": [
  {
   "id": "ch01-t01",
   "subject": 1,
   "keywords": [],
   "level": 1,
   "tag": "易",
   "q": "光学センサーの説明として、正しいものはどれですか。",
   "choices": [
    {
     "t": "雲を通して地表を撮れる",
     "why": "光学は雲の下を撮れません。"
    },
    {
     "t": "自分で電波を出し、はね返りをとらえる",
     "why": "それはSARの説明です。"
    },
    {
     "t": "夜でも昼と同じように撮れる",
     "why": "太陽の光がない夜は、ふつうの光学センサーでは撮れません。"
    },
    {
     "t": "太陽の光の反射をとらえ、写真に近い画像になる",
     "why": "光学センサーは反射した太陽の光をとらえます。",
     "ok": true
    }
   ]
  },
  {
   "id": "ch01-t02",
   "subject": 1,
   "keywords": [],
   "level": 1,
   "tag": "易",
   "q": "「地上分解能50cm」のデータの意味として、正しいものはどれですか。",
   "choices": [
    {
     "t": "50の波長帯で撮る",
     "why": "それはスペクトル分解能の話です。"
    },
    {
     "t": "50日ごとに同じ場所を撮る",
     "why": "それは時間分解能（回帰日数）の話です。"
    },
    {
     "t": "50cm以下の物は必ず写らない",
     "why": "小さな物でも、明るさの違いで写ることはあります。見分けられるかは別の話です。"
    },
    {
     "t": "1画素が地上の約50cm四方にあたる",
     "why": "地上分解能は、1画素が地上で何mにあたるかを表します。",
     "ok": true
    }
   ]
  },
  {
   "id": "ch01-t03",
   "subject": 1,
   "keywords": [],
   "level": 2,
   "tag": "中",
   "q": "植物の元気さを見るのにフォールスカラー画像がよく使われる理由として、最も適切なものはどれですか。",
   "choices": [
    {
     "t": "画像の細かさが上がるから",
     "why": "表示の色を変えても、空間分解能は変わりません。"
    },
    {
     "t": "夜の画像を明るくできるから",
     "why": "夜は光学センサーで撮れません。"
    },
    {
     "t": "元気な植物が強く反射する近赤外を、目立つ色で表示できるから",
     "why": "近赤外を赤に割り当てると、元気な植物が赤く目立ちます。",
     "ok": true
    },
    {
     "t": "雲を取り除けるから",
     "why": "表示の色を変えても、雲は取り除けません。"
    }
   ]
  },
  {
   "id": "ch01-t04",
   "subject": 1,
   "keywords": [],
   "level": 2,
   "tag": "中",
   "q": "SARの画像の特徴として、正しいものはどれですか。",
   "choices": [
    {
     "t": "写真と同じ見え方なので、だれでもすぐに読み取れる",
     "why": "SARは白黒で、見え方が写真と違い、読み取りに慣れが要ります。"
    },
    {
     "t": "ざらつき（スペックル）は起きない",
     "why": "SARの画像には、スペックルと呼ばれるざらつきがあります。"
    },
    {
     "t": "高い建物や山が手前に倒れ込んで見えたり、影になる所ができたりする",
     "why": "斜めから電波を当てるため、レイオーバーや影（シャドウ）が生じます。",
     "ok": true
    },
    {
     "t": "色の違いで植物の種類を見分けるのが得意である",
     "why": "それはマルチスペクトルやハイパースペクトルの光学センサーが得意なことです。"
    }
   ]
  },
  {
   "id": "ch01-t05",
   "subject": 1,
   "keywords": [],
   "level": 2,
   "tag": "中",
   "q": "ハイパースペクトルセンサーの説明として、最も適切なものはどれですか。",
   "choices": [
    {
     "t": "大気中のメタンの量だけを測る専用のセンサーである",
     "why": "温室効果ガスの観測は別の衛星の役目です。"
    },
    {
     "t": "雲の下の地表を撮る",
     "why": "ハイパースペクトルも光学なので、雲の下は撮れません。"
    },
    {
     "t": "光を数十〜数百の細かい波長帯に分けて撮り、見た目では分からない違いを見分ける手がかりになる",
     "why": "細かく色を分けることで、植物の種類や鉱物などを見分けやすくなります。",
     "ok": true
    },
    {
     "t": "地面のわずかな沈下をmm単位で測る",
     "why": "それは干渉SARの得意なことです。"
    }
   ]
  },
  {
   "id": "ch01-t06",
   "subject": 1,
   "keywords": [],
   "level": 3,
   "tag": "難",
   "q": "ある衛星事業者が「オフナディア観測で、撮影の機会を増やせます」と説明した。この説明について、買う側が気をつけることとして最も適切なものはどれですか。",
   "choices": [
    {
     "t": "斜めに撮った画像は、ゆがみが大きく細かさも落ちやすいので、用途に合うかを確かめる",
     "why": "撮影の機会は増えますが、見え方や精度への影響を確かめる必要があります。",
     "ok": true
    },
    {
     "t": "オフナディア観測をすると、雲の下も撮れる",
     "why": "撮る角度を変えても、光学では雲の下は撮れません。"
    },
    {
     "t": "オフナディア観測をすると、回帰日数そのものが短くなる",
     "why": "軌道は変わらないので、回帰日数そのものは変わりません。"
    },
    {
     "t": "斜めに撮るほど、画像は細かくなる",
     "why": "斜めに撮るほど、距離が伸びて細かさは落ちます。"
    }
   ]
  },
  {
   "id": "ch01-t07",
   "subject": 1,
   "keywords": [],
   "level": 2,
   "tag": "中",
   "q": "太陽同期軌道を回る地球観測衛星の利点として、正しいものはどれですか。",
   "choices": [
    {
     "t": "雲のない時刻を選んで飛べる",
     "why": "軌道で雲を避けることはできません。"
    },
    {
     "t": "1日に何十回も同じ地点を撮れる",
     "why": "1機で同じ地点を撮れる回数は限られます。"
    },
    {
     "t": "いつも赤道の上の同じ所にとどまれる",
     "why": "それは静止軌道の特徴です。"
    },
    {
     "t": "同じ地点の上空を、毎回ほぼ同じ地方時に通るので、日の当たり方がそろう",
     "why": "時期の違う画像を同じ条件で比べやすくなります。",
     "ok": true
    }
   ]
  },
  {
   "id": "ch01-t08",
   "subject": 1,
   "keywords": [],
   "level": 3,
   "tag": "難",
   "q": "ある自治体が、冬の日本海側の沿岸部で、毎週の積雪の様子を光学の衛星で必ず撮りたいと考えている。この自治体の担当者の判断として、最も適切なものはどれですか。",
   "choices": [
    {
     "t": "分解能を細かくすれば、雲を避けて撮れる",
     "why": "分解能を変えても、雲は避けられません。"
    },
    {
     "t": "熱赤外のデータに切り替えれば、雲の下も見える",
     "why": "熱赤外も雲の下は見えません。"
    },
    {
     "t": "雲の多い時期・地域なので、撮れない週が出る前提で、SARの利用や撮れなかったときの扱いを検討する",
     "why": "天候による撮影の失敗を計画に入れ、センサーの選び方と契約の条件を考えます。",
     "ok": true
    },
    {
     "t": "光学の衛星なら、依頼すれば毎週必ず撮れる",
     "why": "冬の日本海側は雲が多く、光学では撮れない週が続くおそれがあります。"
    }
   ]
  },
  {
   "id": "ch01-t09",
   "subject": 1,
   "keywords": [],
   "level": 1,
   "tag": "易",
   "kind": "multi",
   "q": "光学の衛星が苦手なことを、すべて選べ。",
   "choices": [
    {
     "t": "雲の下を撮ること",
     "why": "雲がかかった所は写りません。",
     "ok": true
    },
    {
     "t": "建物の中を見ること",
     "why": "衛星は、どのセンサーでも建物の中は見えません。",
     "ok": true
    },
    {
     "t": "植物の元気さを見ること",
     "why": "近赤外を使って、植物の状態を見るのは得意です。"
    },
    {
     "t": "夜に撮ること",
     "why": "太陽の光の反射をとらえるので、夜は撮れません。",
     "ok": true
    }
   ]
  },
  {
   "id": "ch01-t10",
   "subject": 1,
   "keywords": [],
   "level": 2,
   "tag": "中",
   "q": "幅40mの貯水池を、空間分解能10mの画像で見る。上から見て、池はおよそ何画素ぶんの広さで写るか。",
   "choices": [
    {
     "t": "約400画素",
     "why": "分解能で割っていません。"
    },
    {
     "t": "約4画素",
     "why": "1辺の画素の数です。広さは縦×横で数えます。"
    },
    {
     "t": "約40画素",
     "why": "大きさをそのまま画素にしています。"
    },
    {
     "t": "約16画素（4×4）",
     "why": "40 ÷ 10 ＝ 4。4×4＝16画素ほどです。",
     "ok": true
    }
   ],
   "pre": "<figure><img src=\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NDAgMzQwIiB3aWR0aD0iNjQwIiBoZWlnaHQ9IjM0MCIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSIxMG3ntJrjga7nlLvlg4/jgavlhpnjgaPjgZ/jgIHluYUzMG3jga7lu7rnianvvIjkuIrjgYvjgonopovjgZ/lm7PvvIkiIGZvbnQtZmFtaWx5PSJIaXJhZ2lubyBTYW5zLCBIaXJhZ2lubyBLYWt1IEdvdGhpYyBQcm9OLCBIZWx2ZXRpY2EgTmV1ZSwgQXJpYWwsIE1laXJ5bywgc2Fucy1zZXJpZiI+PHJlY3Qgd2lkdGg9IjY0MCIgaGVpZ2h0PSIzNDAiIGZpbGw9IiNmZmYiLz48dGV4dCB4PSIyMCIgeT0iMzIiIGZvbnQtc2l6ZT0iMjAiIGZvbnQtd2VpZ2h0PSI3MDAiIGZpbGw9IiMxMjMxNGYiPjEwbee0muOBrueUu+WDj+OBq+WGmeOBo+OBn+OAgeW5hTMwbeOBruW7uueJqe+8iOS4iuOBi+OCieimi+OBn+Wbs++8iTwvdGV4dD48cmVjdCB4PSIxNzYuMCIgeT0iNjAiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjEyLjAiIHk9IjYwIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjI0OC4wIiB5PSI2MCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyODQuMCIgeT0iNjAiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzIwLjAiIHk9IjYwIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjM1Ni4wIiB5PSI2MCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzOTIuMCIgeT0iNjAiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iNDI4LjAiIHk9IjYwIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjE3Ni4wIiB5PSI5NiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyMTIuMCIgeT0iOTYiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iIzFmNWY5OSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjQ4LjAiIHk9Ijk2IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiMxZjVmOTkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjI4NC4wIiB5PSI5NiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjMWY1Zjk5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzMjAuMCIgeT0iOTYiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzU2LjAiIHk9Ijk2IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjM5Mi4wIiB5PSI5NiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSI0MjguMCIgeT0iOTYiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMTc2LjAiIHk9IjEzMiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyMTIuMCIgeT0iMTMyIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiMxZjVmOTkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjI0OC4wIiB5PSIxMzIiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iIzFmNWY5OSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjg0LjAiIHk9IjEzMiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjMWY1Zjk5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzMjAuMCIgeT0iMTMyIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjM1Ni4wIiB5PSIxMzIiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzkyLjAiIHk9IjEzMiIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSI0MjguMCIgeT0iMTMyIiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjE3Ni4wIiB5PSIxNjgiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjEyLjAiIHk9IjE2OCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjMWY1Zjk5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyNDguMCIgeT0iMTY4IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiMxZjVmOTkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjI4NC4wIiB5PSIxNjgiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iIzFmNWY5OSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzIwLjAiIHk9IjE2OCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzNTYuMCIgeT0iMTY4IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjM5Mi4wIiB5PSIxNjgiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iNDI4LjAiIHk9IjE2OCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIxNzYuMCIgeT0iMjA0IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjIxMi4wIiB5PSIyMDQiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjQ4LjAiIHk9IjIwNCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIyODQuMCIgeT0iMjA0IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjMyMC4wIiB5PSIyMDQiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMzU2LjAiIHk9IjIwNCIgd2lkdGg9IjM2IiBoZWlnaHQ9IjM2IiBmaWxsPSIjZjNmNmY5IiBzdHJva2U9IiNmZmYiLz48cmVjdCB4PSIzOTIuMCIgeT0iMjA0IiB3aWR0aD0iMzYiIGhlaWdodD0iMzYiIGZpbGw9IiNmM2Y2ZjkiIHN0cm9rZT0iI2ZmZiIvPjxyZWN0IHg9IjQyOC4wIiB5PSIyMDQiIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgZmlsbD0iI2YzZjZmOSIgc3Ryb2tlPSIjZmZmIi8+PHJlY3QgeD0iMjAiIHk9IjMwMCIgd2lkdGg9IjIyIiBoZWlnaHQ9IjIyIiBmaWxsPSIjMWY1Zjk5Ii8+PHRleHQgeD0iNTAiIHk9IjMxOCIgZm9udC1zaXplPSIxOCIgZmlsbD0iIzEyMzE0ZiI+5bu654mp44GM5Y2g44KB44KL55S757Sg77yIMeODnuOCue+8nTEwbeWbm+aWue+8iTwvdGV4dD48dGV4dCB4PSI2MjAiIHk9IjMxOCIgZm9udC1zaXplPSIxOCIgdGV4dC1hbmNob3I9ImVuZCIgZmlsbD0iIzhhOTdhNiI+M8OXM++8nTnnlLvntKA8L3RleHQ+PC9zdmc+\" alt=\"参考。幅30mの建物は、10m級の画像では3×3＝9画素で写る\" style=\"width:100%;max-width:640px;height:auto\"><figcaption>参考。幅30mの建物は、10m級の画像では3×3＝9画素で写る（数字は架空）</figcaption></figure>"
  },
  {
   "id": "ch01-t11",
   "subject": 1,
   "keywords": [],
   "level": 2,
   "tag": "中",
   "q": "図は、ある地域の月ごとの平均の雲被覆率である。この地域で、光学の衛星で田んぼを撮るタスキングを頼むとき、最も撮れない危険が大きい月の組はどれか。",
   "choices": [
    {
     "t": "8月と9月",
     "why": "8月は雲被覆率40%で、最も撮りやすい月です。"
    },
    {
     "t": "どの月も同じ",
     "why": "図では月ごとに大きく違います。"
    },
    {
     "t": "6月と7月",
     "why": "雲被覆率が75〜80%と高く、撮れない危険が最も大きい月です。",
     "ok": true
    },
    {
     "t": "4月と5月",
     "why": "6〜7月より雲は少なめです。"
    }
   ],
   "pre": "<figure><img src=\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NDAgNDAwIiB3aWR0aD0iNjQwIiBoZWlnaHQ9IjQwMCIgcm9sZT0iaW1nIiBhcmlhLWxhYmVsPSLjgYLjgovlnLDln5/jga7mnIjjgZTjgajjga7lubPlnYfjga7pm7LooqvopobnjociIGZvbnQtZmFtaWx5PSJIaXJhZ2lubyBTYW5zLCBIaXJhZ2lubyBLYWt1IEdvdGhpYyBQcm9OLCBIZWx2ZXRpY2EgTmV1ZSwgQXJpYWwsIE1laXJ5bywgc2Fucy1zZXJpZiI+PHJlY3Qgd2lkdGg9IjY0MCIgaGVpZ2h0PSI0MDAiIGZpbGw9IiNmZmYiLz48dGV4dCB4PSI3MCIgeT0iMzIiIGZvbnQtc2l6ZT0iMjAiIGZvbnQtd2VpZ2h0PSI3MDAiIGZpbGw9IiMxMjMxNGYiPuOBguOCi+WcsOWfn+OBruaciOOBlOOBqOOBruW5s+Wdh+OBrumbsuiiq+imhueOhzwvdGV4dD48bGluZSB4MT0iNzAiIHgyPSI2MjAiIHkxPSIzMzAuMCIgeTI9IjMzMC4wIiBzdHJva2U9IiNkNWRkZTYiLz48dGV4dCB4PSI2MiIgeT0iMzM2LjAiIGZvbnQtc2l6ZT0iMTgiIHRleHQtYW5jaG9yPSJlbmQiIGZpbGw9IiM4YTk3YTYiPjA8L3RleHQ+PGxpbmUgeDE9IjcwIiB4Mj0iNjIwIiB5MT0iMjYxLjUiIHkyPSIyNjEuNSIgc3Ryb2tlPSIjZDVkZGU2Ii8+PHRleHQgeD0iNjIiIHk9IjI2Ny41IiBmb250LXNpemU9IjE4IiB0ZXh0LWFuY2hvcj0iZW5kIiBmaWxsPSIjOGE5N2E2Ij4yNTwvdGV4dD48bGluZSB4MT0iNzAiIHgyPSI2MjAiIHkxPSIxOTMuMCIgeTI9IjE5My4wIiBzdHJva2U9IiNkNWRkZTYiLz48dGV4dCB4PSI2MiIgeT0iMTk5LjAiIGZvbnQtc2l6ZT0iMTgiIHRleHQtYW5jaG9yPSJlbmQiIGZpbGw9IiM4YTk3YTYiPjUwPC90ZXh0PjxsaW5lIHgxPSI3MCIgeDI9IjYyMCIgeTE9IjEyNC41IiB5Mj0iMTI0LjUiIHN0cm9rZT0iI2Q1ZGRlNiIvPjx0ZXh0IHg9IjYyIiB5PSIxMzAuNSIgZm9udC1zaXplPSIxOCIgdGV4dC1hbmNob3I9ImVuZCIgZmlsbD0iIzhhOTdhNiI+NzU8L3RleHQ+PGxpbmUgeDE9IjcwIiB4Mj0iNjIwIiB5MT0iNTYuMCIgeTI9IjU2LjAiIHN0cm9rZT0iI2Q1ZGRlNiIvPjx0ZXh0IHg9IjYyIiB5PSI2Mi4wIiBmb250LXNpemU9IjE4IiB0ZXh0LWFuY2hvcj0iZW5kIiBmaWxsPSIjOGE5N2E2Ij4xMDA8L3RleHQ+PHJlY3QgeD0iODYuNSIgeT0iMjA2LjciIHdpZHRoPSI1OC43IiBoZWlnaHQ9IjEyMy4zIiByeD0iMyIgZmlsbD0iIzFmNWY5OSIvPjx0ZXh0IHg9IjExNS44IiB5PSIzNTYiIGZvbnQtc2l6ZT0iMTgiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZpbGw9IiMxMjMxNGYiPjTmnIg8L3RleHQ+PHJlY3QgeD0iMTc4LjIiIHk9IjE5My4wIiB3aWR0aD0iNTguNyIgaGVpZ2h0PSIxMzcuMCIgcng9IjMiIGZpbGw9IiMxZjVmOTkiLz48dGV4dCB4PSIyMDcuNSIgeT0iMzU2IiBmb250LXNpemU9IjE4IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmaWxsPSIjMTIzMTRmIj415pyIPC90ZXh0PjxyZWN0IHg9IjI2OS44IiB5PSIxMTAuOCIgd2lkdGg9IjU4LjciIGhlaWdodD0iMjE5LjIiIHJ4PSIzIiBmaWxsPSIjZTBhMjFiIi8+PHRleHQgeD0iMjk5LjIiIHk9IjM1NiIgZm9udC1zaXplPSIxOCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZmlsbD0iIzEyMzE0ZiI+NuaciDwvdGV4dD48cmVjdCB4PSIzNjEuNSIgeT0iMTI0LjUiIHdpZHRoPSI1OC43IiBoZWlnaHQ9IjIwNS41IiByeD0iMyIgZmlsbD0iI2UwYTIxYiIvPjx0ZXh0IHg9IjM5MC44IiB5PSIzNTYiIGZvbnQtc2l6ZT0iMTgiIHRleHQtYW5jaG9yPSJtaWRkbGUiIGZpbGw9IiMxMjMxNGYiPjfmnIg8L3RleHQ+PHJlY3QgeD0iNDUzLjIiIHk9IjIyMC40IiB3aWR0aD0iNTguNyIgaGVpZ2h0PSIxMDkuNiIgcng9IjMiIGZpbGw9IiMxZjVmOTkiLz48dGV4dCB4PSI0ODIuNSIgeT0iMzU2IiBmb250LXNpemU9IjE4IiB0ZXh0LWFuY2hvcj0ibWlkZGxlIiBmaWxsPSIjMTIzMTRmIj445pyIPC90ZXh0PjxyZWN0IHg9IjU0NC44IiB5PSIxNzkuMyIgd2lkdGg9IjU4LjciIGhlaWdodD0iMTUwLjciIHJ4PSIzIiBmaWxsPSIjMWY1Zjk5Ii8+PHRleHQgeD0iNTc0LjIiIHk9IjM1NiIgZm9udC1zaXplPSIxOCIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZmlsbD0iIzEyMzE0ZiI+OeaciDwvdGV4dD48dGV4dCB4PSI3MCIgeT0iMzg2IiBmb250LXNpemU9IjE4IiBmaWxsPSIjOGE5N2E2Ij7ljZjkvY3jga8l44CA5p6256m644Gu5pWw5a2XPC90ZXh0Pjwvc3ZnPg==\" alt=\"ある地域の月ごとの平均の雲被覆率\" style=\"width:100%;max-width:640px;height:auto\"><figcaption>ある地域の月ごとの平均の雲被覆率（数字は架空）</figcaption></figure>"
  },
  {
   "id": "ch01-t12",
   "subject": 1,
   "keywords": [],
   "level": 2,
   "tag": "中",
   "q": "センサーと、それで分かることの組み合わせとして、最も適切なものはどれか。　ア 熱赤外　イ ハイパースペクトル　ウ SAR　a 雲の下の浸水の範囲　b 地表面温度　c 見た目の色では分からない植物の種類の違い",
   "choices": [
    {
     "t": "ア－b、イ－c、ウ－a",
     "why": "熱赤外は地表面温度、ハイパースペクトルは細かい波長の違い、SARは雲の下の浸水です。",
     "ok": true
    },
    {
     "t": "ア－a、イ－b、ウ－c",
     "why": "熱赤外で雲の下の浸水は見られません。"
    },
    {
     "t": "ア－b、イ－a、ウ－c",
     "why": "ハイパースペクトルは光学のセンサーで、雲の下は見えません。"
    },
    {
     "t": "ア－c、イ－a、ウ－b",
     "why": "SARは地表面温度を測るセンサーではありません。"
    }
   ]
  }
 ],
 "sources": [],
 "sourceNote": "この講座の問題は、試験の問題とは別に作っています。場面・社名・数字はすべて架空です。",
 "glossary": [],
 "sns": []
});
})();
