# 腦洞 Brainhole（IRS）開發須知

- 規格書：https://claude.ai/artifact/7qCwgMt9mvvgPPWv2mbXMo（Claude Doc）。依第 12 節分階段實作，每階段完成後請 Winnie 確認。
- **有人說「幫我安裝」「我想架一個」**：他要的是安裝包，不是這份原始碼。請照 `AGENTS.md` 開頭那一段做，以下規則是給開發用的。
- 兩套外觀在 `apps/web/brand/`：`default`（分享版，中性，預設）與 `winnie`（irs.winnie.tw，不在 MIT 授權範圍）。程式裡不要寫死 Winnie 的名字、頭像、網址、頁尾，一律從 `$brand` 或 `lib/site.ts` 拿。看 irs.winnie.tw 的樣子用 `BRAND=winnie pnpm dev`。
- 分享版的安裝精靈在 `kit/`，由 `tools/kit/build.mjs` 打包。動到登入、環境變數、`wrangler.jsonc` 或外觀設定時，要跑 `node tools/kit/build.mjs && node tools/kit/test.mjs`，並看 `kit/新手教學.html` 要不要改。發布新安裝包：Actions → Kit → Run workflow。
- 介面與回覆一律繁體中文。介面字串：學員看得到的放 `apps/web/src/lib/strings.ts`，只有講師端（控制台、投影、報告、管理）看得到的放 `apps/web/src/routes/strings.zh.host.ts`。每個字都要有英文：`lib/strings.en.ts`（學員）與 `routes/strings.en.host.ts`（講師），漏翻 typecheck 會報錯。
- 顏色只用 `apps/web/src/app.css` 的設計變數，不寫死色碼（便利貼色票除外）。
- 協定改動先改 `packages/shared/src/protocol.ts`，前後端同時更新。
- 所有權限判斷在 RoomDO（伺服器端），前端只是提示。
- PWA 規則：圖示換新檔名（`brand/<外觀>/site.json`）、`CACHE_NAME` 每次部署 +1、更新提示列、防長按選字、對話框點外側可關閉。
- 改完跑：`pnpm lint && pnpm typecheck && pnpm test && pnpm ci:e2e`。
