# 腦洞 Brainhole（IRS）開發須知

- 規格書：https://claude.ai/artifact/7qCwgMt9mvvgPPWv2mbXMo（Claude Doc）。依第 12 節分階段實作，每階段完成後請 Winnie 確認。
- 介面與回覆一律繁體中文。介面字串：學員看得到的放 `apps/web/src/lib/strings.ts`，只有講師端（控制台、投影、報告、管理）看得到的放 `apps/web/src/routes/strings.zh.host.ts`。每個字都要有英文：`lib/strings.en.ts`（學員）與 `routes/strings.en.host.ts`（講師），漏翻 typecheck 會報錯。
- 顏色只用 `apps/web/src/app.css` 的設計變數，不寫死色碼（便利貼色票除外）。
- 協定改動先改 `packages/shared/src/protocol.ts`，前後端同時更新。
- 所有權限判斷在 RoomDO（伺服器端），前端只是提示。
- PWA 規則：圖示換新檔名、`CACHE_NAME` 每次部署 +1、更新提示列、防長按選字、對話框點外側可關閉。
- 改完跑：`pnpm lint && pnpm typecheck && pnpm test && pnpm ci:e2e`。
