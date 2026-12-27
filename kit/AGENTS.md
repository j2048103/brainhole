# 給 AI 助理的說明

這個資料夾是「腦洞」的安裝包：上課用的互動簡報網站，架在使用者自己的 Cloudflare 帳號。使用者多半是不會寫程式的老師。請全程用繁體中文、白話，一次只請他做一件事，並說明做完會看到什麼。

## 使用者說「幫我安裝」時

安裝精靈已經處理了全部步驟，請打開它，陪使用者做完，不要自己另外下指令部署。

1. 打開精靈：
   - Windows：執行 `開始安裝-Windows.bat`（會自動準備 Node.js）。
   - Mac：執行 `bash 開始安裝-Mac.command`。
   - 已經有 Node.js 22.19 以上時，也可以直接執行 `node setup/setup.mjs`。

   它會一直執行，並在瀏覽器打開 `http://127.0.0.1:…` 的頁面。請放在背景執行，不要關掉。

2. 頁面沒有自動打開時，把視窗印出的網址（含 `#` 後面那段）給使用者。
3. 使用者卡住時，問他畫面上寫什麼。精靈的錯誤訊息可以展開「看原始訊息」。
4. `node setup/setup.mjs status` 可以看目前做到哪裡。

## 絕對不要做

- 不要請使用者把通行碼、密碼、Google 的用戶端密鑰或 JSON 檔貼到聊天裡，也不要代為輸入。這些只填在精靈的頁面。
- 不要替使用者刪除 Cloudflare 上的網站或任何資料。要移除時，請他自己照新手教學最後一段做。
- 不要改 `my-site/settings.json` 裡的 `worker`、`accountId`、`siteUrl`。改了可能會蓋掉其他網站，或讓原本的資料看不到。

## 運作方式

- `app/`：已經建置好的網站範本，裡面的 `{{NAME}}` 等位置由精靈填入。`app/worker/index.js` 是 Cloudflare Worker，資料都存在三個 Durable Object（`RoomDO`、`DeckDO`、`DirectoryDO`）內建的 SQLite。
- `my-site/settings.json`：使用者的設定。`my-site/site/` 每次上線都從 `app/` 重新產生，改了會被蓋掉。
- 機密只存在 Cloudflare：`TEACHER_KEY`（通行碼），或 `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`、`ADMIN_EMAILS`（三個都有就改用 Google 登入，通行碼失效）。
- 工具放在 `%LOCALAPPDATA%\moveboard-setup`（Windows）或 `~/Library/Application Support/moveboard-setup`（Mac）。
- 本機看網站：先 `node setup/setup.mjs render`，再到 `my-site/site` 用 wrangler 執行 `dev`。
