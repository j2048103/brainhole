# 腦洞動態使用說明網站

給講師看的操作教學，用 Canvas 即時畫出動畫，不需要建置，整個資料夾就是網站。

- `draw.js` 繪圖工具與顏色、`parts.js` 九種活動／八個工具／手機／控制台的畫面、`film.js` 主影片的段落、字幕與音效時間
- `sound.js` 配樂與音效（即時合成，沒有音檔）、`app.js` 播放器與網頁互動
- 改了任何文字之後要重跑 `build-font.sh`，字型只收錄用到的字（思源黑體，授權見 `fonts/OFL.txt`）
- 介面上的按鈕名稱要和 `apps/web` 的字串檔一致
- 每次部署把 `sw.js` 的 `CACHE_NAME` 加一；換圖示要改新檔名
- 本機預覽：`python3 -m http.server`，打開 `index.html`
