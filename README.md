<p align="center">
  <img src="apps/web/public/icon-192-v5.png" width="96" alt="腦洞 Brainhole 標誌">
</p>

<h1 align="center">腦洞 Brainhole</h1>

<p align="center">
  大家的點子，一起開 —— 給研習講師用的即時互動教學工具<br>
  <b>正式網站：<a href="https://irs.winnie.tw">irs.winnie.tw</a></b>　·　使用說明：<a href="https://irs.winnie.tw/help">irs.winnie.tw/help</a>
</p>

> © 2026 Winnie Lab，保留一切權利。本倉庫公開僅供閱讀與評審，**不是開放原始碼**，詳見 [LICENSE](LICENSE)。

## 這是什麼

教師研習、工作坊上，講師常要同時開好幾個工具：投票一個、文字雲一個、白板又一個，
學員要掃好幾次 QR、登入好幾次，時間都花在切換上。

**腦洞把這些整合成一個網站**：講師把畫面投影到大螢幕，30–100 位學員用手機掃一次 QR 就加入，
不用下載 App、不用註冊。講師一鍵切換活動，學員手機畫面跟著變，結果即時出現在大螢幕上。

| 講師控制台（電腦）                               | 學員（手機）                                          |
| ------------------------------------------------ | ----------------------------------------------------- |
| ![講師控制台](apps/web/public/help/console.webp) | ![學員手機作答](apps/web/public/help/phone-poll.webp) |

## 功能

**九種互動活動**

| 活動        | 說明                               | 活動        | 說明                           |
| ----------- | ---------------------------------- | ----------- | ------------------------------ |
| 📊 投票     | 單選／多選，長條圖或圓環圖         | 🔢 排序     | 把選項排順序，看平均名次       |
| ☁️ 文字雲   | 越多人寫的詞越大                   | 🎯 象限矩陣 | 每人在兩個軸上放點，看分布     |
| 💬 開放問答 | 破冰、反思題，每人寫一張卡         | ✅ 小測驗   | 公布前不洩漏答案，只看答對率   |
| 📏 量表     | 幾個項目各打 1–5 分，看平均        | 🙋 QA 提問  | 學員提問，按「我也想問」排先後 |
| 🗒️ 協作白板 | 便利貼、點點投票、圖片、連線、分群 |             |                                |

**研習工具**：匿名提問牆、分組、計時器與流程（多種倒數畫面、時間到自動截止）、抽籤點名、
節奏回饋（跟得上／有點快）與表情、作品牆（學員拍照或貼作品連結）、課程資料推播（可修改與排序）、課後複習頁、
研習證明（學員自己下載 PDF）、成果報告（PDF、Excel）。

| 大螢幕：投票結果                                   | 大螢幕：協作白板                                         |
| -------------------------------------------------- | -------------------------------------------------------- |
| ![投票結果](apps/web/public/help/stage-poll.webp)  | ![協作白板](apps/web/public/help/act-board.webp)         |
| **大螢幕：文字雲**                                 | **倒數計時的不同樣式**                                   |
| ![文字雲](apps/web/public/help/act-wordcloud.webp) | ![倒數樣式](apps/web/public/help/tool-timer-styles.webp) |

## 設計重點

- **學員零門檻**：掃 QR 就能用，可匿名或實名；手機畫面大字、大按鈕。
- **中英雙語**：每一頁右上角都能切換 English／中文。學員、講師控制台、我的場次、投影、使用說明、報告與 Excel 匯出、內建範本與預設題目都有英文版；英文字串集中在 `apps/web/src/lib/strings.en.ts`，型別檢查會擋下漏翻的字。
- **教室網路慢也能用**：學員手機下載的程式控制在 150 KB（gzip）以內，CI 每次自動檢查；不載入網路字型。
- **可安裝成 App（PWA）**：加到主畫面就像 App，改版時會提示更新。
- **無障礙**：以 axe 自動檢查 40 個畫面（淺色、深色）0 項問題；尊重「減少動態效果」設定。
- **資料安全**：所有權限都在伺服器端判斷；講師用 Google 登入並經白名單核准；講師可匯出或刪除自己的全部資料。

## 技術架構

| 部分     | 使用技術                                                                        |
| -------- | ------------------------------------------------------------------------------- |
| 前端     | Svelte 5、Vite、Tailwind CSS、PWA（講師、大螢幕、學員共用一個應用）             |
| 後端     | Cloudflare Workers、Durable Objects（每個場次一個房間，內建 SQLite）、WebSocket |
| 共用協定 | TypeScript + Zod，前後端共用同一份訊息格式與驗證                                |
| 部署     | GitHub Actions 自動檢查與部署到 Cloudflare（免費額度即可運作）                  |

```
學員手機 ─┐
大螢幕   ─┼─ WebSocket ─→ Cloudflare Worker ─→ 場次房間 RoomDO（SQLite）
講師電腦 ─┘                                └→ 目錄 DirectoryDO（講師、白名單、場次清單）
```

## 品質與測試

每次修改都會自動執行（GitHub Actions）：

- 格式檢查（Prettier）、型別檢查（TypeScript）、單元測試（Vitest）
- 學員端程式體積檢查（上限 150 KB gzip）
- **壓力測試**：50 個與 100 個機器人同時連進同一個房間，跑完整場研習流程（投票、白板、提問…），確認沒有訊息遺失
- 正式站上線後再用真實瀏覽器（Playwright）自動走一遍並截圖檢查

## 程式碼目錄

```
apps/web          前端（講師控制台、舞台、學員畫面共用一個應用，用路徑區分）
apps/edge         Worker（API、閘道）與 RoomDO（場次房間）
packages/shared   訊息協定、加入碼、型別與驗證（前後端共用）
tools/bots        壓測機器人
```

## 本機開發

需要 Node 22 與 pnpm 10。

```bash
pnpm install
cp apps/edge/.dev.vars.example apps/edge/.dev.vars   # 本機機密（DEV_LOGIN=1 開啟本機測試登入）
pnpm dev            # 建置前端並在 http://127.0.0.1:8787 啟動 Worker + 房間
pnpm dev:web        # （另開）前端熱更新 http://127.0.0.1:5173，API 轉給 8787
```

開 `/host` 用「本機測試登入」（`dev@example.com`）建立場次，再用手機或另一個視窗開 `/j/加入碼` 加入。

## 測試

```bash
pnpm typecheck && pnpm test            # 型別與單元測試
pnpm ci:e2e                            # 啟動本機房間並跑 50 個機器人（BOTS=100 可改人數）
pnpm bots --url http://127.0.0.1:8787 --n 50   # 對已啟動的本機站壓測（需要 DEV_LOGIN=1）
```

報告存在 `reports/`。

## 部署（Cloudflare）

一次性設定（都填在 GitHub 倉庫 Settings → Secrets and variables → Actions）：

1. `CLOUDFLARE_API_TOKEN`（Cloudflare 範本「Edit Cloudflare Workers」）與 `CLOUDFLARE_ACCOUNT_ID`。
2. `TOKEN_SECRET`（選填）：一串長的隨機字。沒填的話，網站第一次啟動時會自動產生一把並存在目錄 Durable Object 裡。
3. Google 登入：在 Google Cloud Console 建立「OAuth 用戶端 ID（網頁應用程式）」，
   已授權的重新導向 URI 填 `https://irs.winnie.tw/api/auth/callback`，把用戶端 ID 與密鑰存成 `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`。
4. `OWNER_EMAILS`：擁有者 Email（逗號分隔），永遠可以登入，也能管理白名單。
5. **第一次**請到 GitHub Actions → Deploy → Run workflow 選 `production`，建立 Worker、Durable Object 與 irs.winnie.tw 自訂網域。

部署時會自動把有填的密鑰一起上傳到 Cloudflare。

之後：合併到 `main` 會自動上傳預覽版本；確認沒問題再手動發布 `production`。

## PWA 規則（每次改版都要遵守）

- 換圖示一律用新檔名（`icon-192-v2.png`…），同步改 `index.html`、`manifest.webmanifest`、`public/sw.js`。
- 每次部署把 `public/sw.js` 的 `CACHE_NAME` 版本號 +1。
- iPhone／iPad 主畫面圖示不會自動更新，需移除後重新「加入主畫面」。

---

🐻 Winnie EdTech Lab
© 2026 Developed by Winnie Lab｜專業讓你稱職 熱情使你傑出 🚀
