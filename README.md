<p align="center">
  <img src="apps/web/brand/default/public/icon-192-kit.png" width="96" alt="腦洞 Brainhole">
</p>

<h1 align="center">腦洞 Brainhole</h1>

<p align="center">
  研習和上課用的即時互動網站，免費，可以架在你自己的 Cloudflare 帳號。<br>
  先試試看：<a href="https://irs.winnie.tw/demo">免登入體驗</a>　·　<a href="https://irs.winnie.tw/help">使用說明</a>　·　<a href="#english">English</a>
</p>

投票、文字雲、便利貼白板、測驗、分組、計時都在同一個網站。講師把畫面投影到大螢幕，30 到 100 位學員用手機掃一次 QR code 就加入，不用下載 App，也不用註冊。講師切換活動，學員的手機畫面跟著變，結果馬上出現在大螢幕上。

| 講師控制台（電腦）                                             | 學員（手機）                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![講師控制台](apps/web/brand/default/public/help/console.webp) | ![學員手機作答](apps/web/brand/default/public/help/phone-poll.webp) |

## 下載安裝

**[下載安裝包（ZIP）](https://github.com/j2048103/brainhole/releases/latest/download/brainhole-kit.zip)**

1. 把 ZIP 解壓縮（一定要先解壓縮），放在不會誤刪的地方，例如「文件」。
2. Windows 雙擊「開始安裝-Windows.bat」。Mac 打開「開始安裝-Mac.command」，第一次怎麼打開見「新手教學.html」。
3. 瀏覽器會出現中文的安裝精靈，照著畫面做，大約 15 分鐘。

不用會寫程式。第一次使用，請先打開資料夾裡的「新手教學.html」，每一步都有說明。請下載上面的安裝包，不要用 GitHub 的「Code → Download ZIP」，那是給開發者的原始碼。

![安裝精靈](kit/setup/img/look.webp)

### 要準備什麼

- 一台 Windows 10、11 或 Mac 電腦，和網路。安裝時會自動下載約 250 MB 的工具，請不要用手機流量。
- 一個 Email，用來註冊 Cloudflare。免費方案就夠用，不用填信用卡，也不用自己買網址。

名字、顏色、圖示和頁尾都能在精靈裡改。講師用通行碼登入；好幾位講師要各自管理場次，或想把照片和講義存到自己的 Google 雲端硬碟，再照精靈的步驟改用 Google 登入。

安裝流程每次改版都會自動從頭測到尾，但還沒有在各種 Windows 和 Mac 電腦上實際裝過，遇到問題歡迎[回報](https://github.com/j2048103/brainhole/issues)。

### 請 AI 助理幫忙

解壓縮後，用 Claude Code 或 Codex 打開那個資料夾，輸入「請幫我安裝這個網站」。

### 更新到新版

重新下載安裝包，解壓縮後雙擊裡面的「開始安裝」，會自動找到原本的網站。網址、名字、場次和學員作答都會保留。

### 資料放在哪裡

都在你自己的 Cloudflare 帳號（有連接的話，照片和檔案在你的 Google 雲端硬碟），不會傳給作者。通行碼和密鑰只存在 Cloudflare，不會寫進電腦的檔案。要分享給別人，請給這個頁面的網址，不要給安裝過的資料夾。

## 功能

**九種互動活動**

| 活動          | 說明                               | 活動        | 說明                           |
| ------------- | ---------------------------------- | ----------- | ------------------------------ |
| 📊 投票       | 單選／多選，長條圖或圓環圖         | 🔢 排序     | 把選項排順序，看平均名次       |
| ☁️ 文字雲     | 越多人寫的詞越大                   | 🎯 象限矩陣 | 每人在兩個軸上放點，看分布     |
| 💬 開放問答   | 破冰、反思題，每人寫一張卡         | ✅ 小測驗   | 公布前不洩漏答案，只看答對率   |
| 📏 量表       | 幾個項目各打 1–5 分，看平均        | 🙋 QA 提問  | 學員提問，按「我也想問」排先後 |
| 🗒️ 便利貼白板 | 便利貼、點點投票、圖片、連線、分群 |             |                                |

**研習工具**：匿名提問牆、分組、計時器與流程（多種倒數畫面、時間到自動截止）、抽籤點名、
節奏回饋（跟得上／有點快）與表情、作品牆（學員拍照或貼作品連結）、課程資料推播（可修改與排序）、課後複習頁、
研習證明（學員自己下載 PDF）、成果報告（PDF、Excel）。

**體驗入口**：不用登入就能用示範講師身分試一整場；每位訪客資料獨立、24 小時自動刪除、有次數上限，擁有者在管理頁一鍵開關。

| 大螢幕：投票結果                                                 | 大螢幕：便利貼白板                                                     |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| ![投票結果](apps/web/brand/default/public/help/stage-poll.webp)  | ![便利貼白板](apps/web/brand/default/public/help/act-board.webp)       |
| **大螢幕：文字雲**                                               | **倒數計時的不同樣式**                                                 |
| ![文字雲](apps/web/brand/default/public/help/act-wordcloud.webp) | ![倒數樣式](apps/web/brand/default/public/help/tool-timer-styles.webp) |

## 設計重點

- **學員零門檻**：掃 QR 就能用，可匿名或實名；手機畫面大字、大按鈕。
- **中英雙語**：每一頁右上角都能切換 English／中文。學員、講師控制台、我的場次、投影、使用說明、報告與 Excel 匯出、內建範本與預設題目都有英文版；英文字串集中在 `apps/web/src/lib/strings.en.ts`，型別檢查會擋下漏翻的字。
- **教室網路慢也能用**：學員手機下載的程式控制在 150 KB（gzip）以內，CI 每次自動檢查；不載入網路字型。
- **可安裝成 App（PWA）**：加到主畫面就像 App，改版時會提示更新。
- **無障礙**：以 axe 自動檢查 40 個畫面（淺色、深色）0 項問題；尊重「減少動態效果」設定。
- **資料安全**：所有權限都在伺服器端判斷；講師用通行碼或 Google 帳號登入；講師可匯出或刪除自己的全部資料。

## 授權

程式以 [MIT 授權](LICENSE)釋出，可以免費使用、修改、分享，請保留授權聲明。軟體依現狀提供，不附任何保證。用到的其他程式見 [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)。

**例外**：[`apps/web/brand/winnie/`](apps/web/brand/winnie/LICENSE) 裡 Winnie 的頭像、標誌影片、圖示、名稱和頁尾文字保留一切權利，請不要用在你的網站。安裝包和預設建置都不含這些內容。

<a id="english"></a>

## English

Brainhole is a free live-interaction site for workshops and classrooms: polls, word clouds, sticky-note boards, quizzes, groups and timers. Participants join by scanning a QR code. Every screen can switch between Chinese and English.

Self-hosting runs on Cloudflare's free plan. Download the [installer](https://github.com/j2048103/brainhole/releases/latest/download/brainhole-kit.zip), unzip it and double-click the start file; the setup wizard itself is in Traditional Chinese. The code is MIT licensed, except for the artwork and names in `apps/web/brand/winnie/`.

---

以下給想看或想改程式的人。

## 開發方式：Winnie 與 AI（Claude）協作

本作品由 **Winnie（Winnie Lab）** 主導，與 Anthropic 的 AI 程式助理 **Claude（Claude Code）** 協作完成。我們在這裡誠實說明分工：

| Winnie 負責                                                                | Claude 負責                                                       |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 提出需求：從自己帶研習的痛點出發，決定要做哪些活動與工具                   | 依規格書撰寫前端、後端與共用協定的程式碼                          |
| 規格與教學情境：每個功能在課堂上怎麼用、學員和講師各看到什麼               | 撰寫自動測試、壓力測試機器人，跑格式、型別、單元與 50／100 人壓測 |
| 介面與美感：選定「暖紙手帳」風格，親自用 AI 繪圖工具產出吉祥物、插圖與標誌 | 用真實瀏覽器截圖自我檢查手機、電腦、大螢幕畫面，對照規格逐項驗證  |
| 每個階段驗收：看截圖與實際上課試用，決定要改什麼、能不能上線               | 每次修改開一個 Pull Request，說明改了什麼、怎麼驗證               |
| 拍板決定：功能取捨、版權、何時發布正式站                                   | 依 Winnie 的回饋修正，並更新使用說明                              |

**工作流程**：Winnie 先和 Claude 一起寫出完整規格書，再依規格書的分階段計畫（第 0～3 階段）一段一段做；
每段由 Claude 寫程式並自我測試，Winnie 確認後才合併、上線。實際帶研習試用後，再依現場回饋做「實測修正」與優化。
倉庫裡的 [`CLAUDE.md`](CLAUDE.md) 是 Winnie 給 Claude 的固定開發規則（介面一律繁體中文、只用設計變數上色、權限一律伺服器端判斷、PWA 規則、改完必跑全部測試）。

**開發紀錄**：每一次修改都是一個 Pull Request，提交紀錄中都標註 `Co-Authored-By: Claude`，可在 GitHub 的
[Pull requests](https://github.com/j2048103/brainhole/pulls?q=is%3Apr+is%3Amerged) 逐一查看。
從規格書到英文版使用說明共 57 個 PR，完整清單與重點見 **[開發歷程.md](開發歷程.md)**。

| 時間       | 里程碑                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------- |
| 2026-11-27 | 規格書 → 第 0～3 階段（地基、九種活動、白板、無障礙、100 人壓測）→ 上線；介面改版、換上 AI 插圖 |
| 2026-11-28 | 研習工具（提問牆、分組、計時、證明、作品牆、報告匯出）；真人實測後修正 4 輪                     |
| 2026-12    | 深色模式、五種視覺化倒數、我的場次、舊 iPhone 相容、課程資料與課後複習頁                        |
| 2026-12-19 | 競賽公開準備、五項優化、冷門功能全面檢查、講師端與使用說明全部可切換英文                        |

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
apps/web/brand    兩套外觀：default（分享版，中性）、winnie（irs.winnie.tw 專用，不在 MIT 範圍）
kit               安裝精靈、新手教學、給 AI 助理的說明
tools/kit         打包安裝包、自動測試安裝流程、重拍說明截圖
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

```bash
node tools/kit/build.mjs --zip         # 打包安裝包 → out/
node tools/kit/test.mjs                # 用真的瀏覽器走一遍安裝精靈（假的 Cloudflare 帳號、真的網站）
node tools/kit/help-shots.mjs          # 介面改了之後，重拍分享版的說明截圖
```

前端預設建置成分享版的外觀；要看 irs.winnie.tw 的外觀，在指令前加 `BRAND=winnie`。

## 維護 irs.winnie.tw 的部署設定

自己架站請用上面的安裝包，不需要看這一段。

一次性設定（都填在 GitHub 倉庫 Settings → Secrets and variables → Actions）：

1. `CLOUDFLARE_API_TOKEN`（Cloudflare 範本「Edit Cloudflare Workers」）與 `CLOUDFLARE_ACCOUNT_ID`。
2. `TOKEN_SECRET`（選填）：一串長的隨機字。沒填的話，網站第一次啟動時會自動產生一把並存在目錄 Durable Object 裡。
3. Google 登入：在 Google Cloud Console 建立「OAuth 用戶端 ID（網頁應用程式）」，
   已授權的重新導向 URI 填 `https://irs.winnie.tw/api/auth/callback`，把用戶端 ID 與密鑰存成 `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`。
4. `OWNER_EMAILS`：擁有者 Email（逗號分隔），永遠可以登入，也能管理白名單。
5. **第一次**請到 GitHub Actions → Deploy → Run workflow 選 `production`，建立 Worker、Durable Object 與 irs.winnie.tw 自訂網域。

部署時會自動把有填的密鑰一起上傳到 Cloudflare。

### 選用：檔案存到擁有者的 Google 雲端硬碟

沒有連接時，照片與課程檔案存在 Cloudflare（免費方案整個帳號共 5 GB）。連接後會在背景搬到擁有者的硬碟，講師和學員不必授權：

1. 在同一個 Google Cloud 專案啟用 [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)。
2. 在 Google 後台的「品牌」頁填首頁網址與隱私權政策網址（網站的 `/privacy`），再把 OAuth 的發布狀態改成「實際運作中」（In production）。停在「測試中」的話，授權 7 天就會失效。
3. 擁有者登入後到 `/admin` 的「儲存空間」按「連接 Google 雲端硬碟」。

沿用登入的用戶端與回呼網址（`/api/auth/callback`），不需要新的密鑰。權限只用 `drive.file`，網站只看得到自己建立的檔案。
體驗入口的檔案與 64 KB 以下的小圖留在 Cloudflare。

部署時一定要用 `BRAND=winnie` 建置前端（`deploy.yml` 已設定），否則會變成分享版的外觀。合併到 `main` 會自動上傳預覽版本；確認沒問題再手動發布 `production`。

## PWA 規則（每次改版都要遵守）

- 換圖示一律用新檔名（`icon-192-v6.png`…），改 `apps/web/brand/<外觀>/site.json` 的檔名後綴，其他地方會自動跟著換。
- 每次部署把 `public/sw.js` 的 `CACHE_NAME` 版本號 +1。
- iPhone／iPad 主畫面圖示不會自動更新，需移除後重新「加入主畫面」。

---

🐻 Winnie EdTech Lab
© 2026 Developed by Winnie Lab｜專業讓你稱職 熱情使你傑出 🚀
