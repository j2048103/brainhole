# 腦洞 Brainhole（IRS）

> 腦洞 — 大家的點子，一起開 · Brainhole — live ideas, together

研習講師用的即時互動工具：講師投影、30–50 位學員（上限 100）用手機加入同一個房間即時互動。
正式網域 **irs.winnie.tw**，全部跑在 Cloudflare 免費額度。完整規格見〈WsIRS 2.0 產品與技術規格書〉。

## 目前進度：第 3 階段（打磨）

| 項目                                                                                      | 狀態             |
| ----------------------------------------------------------------------------------------- | ---------------- |
| 第 0 階段地基：monorepo、PWA、設計系統、協定、房間骨架、CI 與部署                         | ✅               |
| 講師 Google 登入、白名單管理頁 `/admin`、我的場次 `/host`                                 | ✅               |
| 場次：實名／匿名、主題色、加入碼與 QR、換新加入碼、暫停接受新學員、複製、結束、封存、刪除 | ✅               |
| 議程與舞台 `/stage/:id`：一鍵開放並投影、截止、公布結果、倒數計時                         | ✅               |
| 活動：投票、文字雲、開放問答卡（破冰題庫、抽題）、量表、QA 提問、協作白板第一期           | ✅               |
| 內容審核：隱藏、忽略詞、置頂、已回答、封鎖學員                                            | ✅               |
| 匯出：單一活動 CSV、整場 CSV、完整備份 JSON；刪除帳號與所有資料                           | ✅               |
| **過關條件：50 人壓測情境全部通過**                                                       | ✅ `pnpm ci:e2e` |
| 過關條件：10–20 人真人試用                                                                | 等 Winnie 安排   |
| **第 2 階段**：排序、象限矩陣、小測驗（公布前不洩漏答案）                                 | ✅               |
| 白板第 2 期：點點投票、圖片（背景或素材）、連線箭頭、框選分群並命名、表情貼紙             | ✅               |
| 議程範本（3 個內建 + 自己存）、共同講師（邀請連結，不能刪場次）、列印報告／存成 PDF       | ✅               |
| 過關條件：一場完整 3 小時真實研習使用成功                                                 | 等 Winnie 安排   |
| **第 3 階段**：脈動回饋（跟得上／有點快／跟不上＋表情）、抽籤（可排除已抽過的）           | ✅               |
| 無障礙：axe 自動檢查 40 個畫面（淺色／深色）0 項問題；尊重「減少動態效果」                | ✅               |
| 效能：100 人壓測全部通過（CI 同時跑 50 與 100 人）；修正一批超過 100 個物件時廣播遺失     | ✅               |
| 英文版預留（學員畫面可切換 English，`?lang=en`）、使用說明 `/help`                        | ✅               |

白板圖片先存在每個場次房間的 SQLite（每張壓縮到 1.5 MB 以內、每場上限 200 MB），
不必另外開通 R2；網址 `/f/場次/檔案` 是猜不到的長亂數，學員與舞台不需登入就能看。

講師、白名單與場次清單存在一個「目錄」Durable Object（`DirectoryDO`，內建 SQLite），
不需要另外建立 D1 資料庫；每個場次的內容存在自己的房間 `RoomDO`。

## 目錄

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
