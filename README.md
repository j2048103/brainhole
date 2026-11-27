# 腦洞 Brainhole（IRS）

> 腦洞 — 大家的點子，一起開 · Brainhole — live ideas, together

研習講師用的即時互動工具：講師投影、30–50 位學員（上限 100）用手機加入同一個房間即時互動。
正式網域 **irs.winnie.tw**，全部跑在 Cloudflare 免費額度。完整規格見〈WsIRS 2.0 產品與技術規格書〉。

## 目前進度：第 0 階段（地基）

| 項目                                                                                                               | 狀態                   |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| pnpm monorepo、TypeScript、Prettier、Vitest                                                                        | ✅                     |
| 前端 Svelte 5 + Vite + Tailwind 4，PWA（圖示、更新提示、防長按選字、點外側關對話框）                               | ✅                     |
| 設計系統：8 組主題色、淺色／深色／跟隨系統、三段字級、按鈕／輸入框／卡片／對話框／連線橫幅                         | ✅ 預覽頁 `/design`    |
| 協定（Zod，前後端共用）                                                                                            | ✅ `packages/shared`   |
| 房間骨架：每場一個 Durable Object、WebSocket Hibernation、100 ms 合併廣播、序號補送、op 冪等、限流                 | ✅ `apps/edge`         |
| 四種畫面路徑：`/j/:code` 加入、`/room/:code` 學員、`/host/:code` 講師、`/stage/:code` 舞台（QR code 在瀏覽器產生） | ✅ 骨架                |
| **過關條件：50 個機器人連進同一房間並收到廣播**                                                                    | ✅ `pnpm ci:e2e`       |
| CI（每次提交）與部署流程（預覽版本、手動發布正式站）                                                               | ✅ `.github/workflows` |

第 0 階段建立房間暫用「管理金鑰」，第 1 階段改為 Google 登入與白名單管理頁。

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
cp apps/edge/.dev.vars.example apps/edge/.dev.vars   # 本機機密（ADMIN_KEY=dev）
pnpm dev            # 建置前端並在 http://127.0.0.1:8787 啟動 Worker + 房間
pnpm dev:web        # （另開）前端熱更新 http://127.0.0.1:5173，API 轉給 8787
```

首頁輸入管理金鑰 `dev` 建立測試場次，再用手機或另一個視窗開 `/j/加入碼` 加入。

## 測試

```bash
pnpm typecheck && pnpm test            # 型別與單元測試
pnpm ci:e2e                            # 啟動本機房間並跑 50 個機器人（BOTS=100 可改人數）
pnpm bots --url https://irs.winnie.tw --n 50 --admin <ADMIN_KEY>   # 對正式站壓測
```

報告存在 `reports/`。

## 部署（Cloudflare）

一次性設定：

1. Cloudflare 建立 API Token（範本「Edit Cloudflare Workers」），加到 GitHub 倉庫 Secrets：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`。
2. 設定機密：`cd apps/edge && pnpm exec wrangler secret put TOKEN_SECRET`（長隨機字串）與 `ADMIN_KEY`。
3. **第一次**請到 GitHub Actions → Deploy → Run workflow 選 `production`，建立 Worker、Durable Object 與 irs.winnie.tw 自訂網域。

之後：合併到 `main` 會自動上傳預覽版本；確認沒問題再手動發布 `production`。

## PWA 規則（每次改版都要遵守）

- 換圖示一律用新檔名（`icon-192-v2.png`…），同步改 `index.html`、`manifest.webmanifest`、`public/sw.js`。
- 每次部署把 `public/sw.js` 的 `CACHE_NAME` 版本號 +1。
- iPhone／iPad 主畫面圖示不會自動更新，需移除後重新「加入主畫面」。
