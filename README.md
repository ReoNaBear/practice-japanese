# 媽媽的日文時光

給長輩從零開始學日文的網頁 App：大字、護眼淺色、一次一小步，30 分鐘提醒休息。

```bash
npm install
npm run dev       # 在電腦上打開
npm test          # 測試
npm run build     # 建置到 dist
node scripts/e2e.mjs          # 用 Chrome 走一遍主要流程（先 build）
node scripts/check-words.mjs  # 檢查簡體字和中國用語
```

## 改課程內容
內容在 `content/*.txt`。漢字後面用方括號標唸法，例如 `食[た]べる|吃`；`=` 開頭是課名、`!` 是說明、`>` 是例句（句子裡的空格是斷句）。`店／人／我` 開頭是對話。插進中間的新課要加 `@編號`，已學的紀錄才不會跑掉。主題單字在 `content/vocab`。N4 的填空題在 `content/cloze.txt`，短文和對話在 `content/reading.txt`，都是自己出的題目。改完執行：

```bash
node scripts/build-content.mjs --diff   # 轉檔，並列出和機器判讀不同的唸法，請人工看一下
python scripts/gen-audio.py             # 補語音，需要 pip install edge-tts
```

## 資料來源
筆順 KanjiVG（CC BY-SA 3.0）、中文維基詞典經 kaikki.org（CC BY-SA 4.0）、JMdict／EDRDG（CC BY-SA 4.0）、重音 kanjium（CC BY-SA 4.0）、JLPT 單字範圍參考 tanos.co.uk、kuromoji.js（Apache 2.0）。
流行歌只收曲名、介紹和單字，不附歌詞；完整歌詞只收公有領域的作品。
