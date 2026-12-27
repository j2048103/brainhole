/**
 * 擁有者的「開發與操作說明」內容（只有打開 /admin/guide 才下載）。
 * 部署方式、密鑰名稱有變動時，這裡要跟著 .github/workflows/deploy.yml 一起改。
 */

export const guideIntro = '給擁有者的白話說明。不用懂程式，看完就知道東西放在哪、改版怎麼走、出事怎麼退回。';

export const guideSummary =
  '你的電腦裡沒有網站檔案，也不需要有。程式碼全部存在 GitHub（雲端的存檔本），網站本身跑在 Cloudflare（雲端主機），講師登入用 Google 帳號。你只需要能上網，跟 Claude 說要改什麼就好。';

export const guidePlaces = [
  { icon: 'book', name: 'GitHub', text: '存檔本。每一次修改都留紀錄，可以隨時翻回舊版。' },
  { icon: 'cloud', name: 'Cloudflare', text: '網站主機。學員打開 irs.winnie.tw 就是連到這裡。' },
  {
    icon: 'lock',
    name: 'Google',
    text: '講師登入的門口，也可以連接你的雲端硬碟，放學員照片和講義檔案。',
  },
] as const;

export type Who = 'you' | 'claude' | 'auto';
export const whoLabel: Record<Who, string> = { you: '你', claude: 'Claude', auto: '自動' };
export const whoHint: Record<Who, string> = { you: '要你動作', claude: 'Claude 來做', auto: '機器自己跑' };

export const guideFlow: { who: Who; title: string; text: string }[] = [
  { who: 'you', title: '你提需求', text: '在專案聊天裡說要改什麼，附截圖最好。' },
  { who: 'claude', title: '在「草稿區」改程式', text: 'GitHub 上叫「分支」。正式站完全不受影響。' },
  {
    who: 'claude',
    title: '送出「修改提案」',
    text: 'GitHub 上叫 PR（Pull Request），裡面寫清楚改了什麼，連結會傳給你。',
  },
  {
    who: 'auto',
    title: '自動健檢',
    text: '檢查程式有沒有錯，再派 50 和 100 個機器人學員同時連進同一間教室壓測。沒過就不能合併。',
  },
  { who: 'you', title: '你回「OK」', text: '你說可以，才會合併。例如「PR5 可合併」就是這一步。' },
  {
    who: 'claude',
    title: '合併進正式存檔',
    text: 'GitHub 上叫「合併到 main」。合併後會自動上傳一份預覽版，還不會動到正式站。',
  },
  {
    who: 'claude',
    title: '正式發布到 irs.winnie.tw',
    text: '按下發布（GitHub Actions 的 Deploy，選 production），約 2 到 3 分鐘後網站就是新版，大家的畫面會出現「有新版本了！」提示列。',
  },
];

export const guideFlowNote =
  '為什麼合併和發布分兩步？這樣上課中不會因為一次合併就突然換版，可以挑沒在上課的時間發布。';

export const guideStages = [
  { tag: '第 0 階段', text: '地基：設計系統、教室骨架、50 個機器人同時連線不卡' },
  { tag: '第 1 階段', text: '第一版：Google 登入、開場次、六種活動、投影舞台、白板第一期' },
  { tag: '第 2 階段', text: '豐富：排序、象限、小測驗、白板第二期、議程範本、共同講師、列印報告' },
  { tag: '第 3 階段', text: '打磨：脈動回饋、抽籤、無障礙、100 人壓測、英文學員畫面、使用說明' },
  { tag: 'PR 5', text: '上線修正：網站密鑰改成自動產生，讓第一次部署順利完成' },
  { tag: '匯出', text: '場次結束時下載 PDF 報告或 Excel（每個活動一個工作表）' },
  { tag: '標誌', text: '標誌換成你的點子小熊動畫（靜音循環），桌面圖示改成滿版' },
  { tag: '白名單頁', text: '講師頁拿掉「刪除我的帳號」，改由你在白名單頁按「刪除資料」（輸入 Email 確認）' },
  { tag: '自動檢查', text: '100 人測試更穩定、正式站檢查不再寄失敗信給你' },
  { tag: '研習工具 1', text: '匿名提問牆：學員隨時提問、按「我也想問」，講師投影一題、先審後上' },
  { tag: '研習工具 2', text: '分組：隨機、異質、同答案同組，投影名單、分組白板（每組一頁）' },
  { tag: '研習工具 3', text: '計時器與流程：六種倒數畫面、音效、時間到自動截止，按「下一步」自動換頁並計時' },
  {
    tag: '研習工具 4',
    text: '研習證明與成果報告：學員完成回饋後自己下載證明，講師一次下載全班，報告附成果摘要',
  },
  { tag: '研習工具 5', text: '作品牆：學員拍照上傳學習單或作品，投影成作品牆，互相給星星' },
  {
    tag: '優化',
    text: '圓環圖在 iPhone 也分色、講義可修改與排序、內容可複製、可改課程名稱、作品牆可貼連結',
  },
  { tag: '英文介面', text: '講師端、投影、報告、使用說明都能切英文' },
  {
    tag: '體驗入口',
    text: '不用登入就能用示範講師試一整場；資料 24 小時自動刪除。你在管理頁用「顯示體驗入口」開關決定要不要給大家看到',
  },
  {
    tag: '雲端硬碟',
    text: '上傳的照片與講義自動搬到你的 Google 雲端硬碟，管理頁看得到用量；網站空間快滿時先停上傳，作答不受影響',
  },
];

export const guideKeysIntro =
  '網站要連 Cloudflare 和 Google 需要幾把「鑰匙」。它們鎖在 GitHub 的保險箱（Settings → Secrets and variables → Actions），發布時自動帶過去，存進去以後誰都看不到內容。';

export const guideKeys = [
  { name: 'CLOUDFLARE_API_TOKEN', text: '讓 GitHub 有權限把網站放上 Cloudflare' },
  { name: 'CLOUDFLARE_ACCOUNT_ID', text: '告訴它放到你的哪個 Cloudflare 帳號' },
  {
    name: 'GOOGLE_CLIENT_ID、GOOGLE_CLIENT_SECRET',
    text: 'Google 登入用，來自 Google Cloud 的專案「brainhole」',
  },
  { name: 'OWNER_EMAILS', text: '擁有者 Email，可以管理講師白名單' },
];

export const guideKeysNote =
  '另外還有一把網站內部用的密鑰，網站第一次啟動時自己產生，不用管。請不要把任何鑰匙貼在聊天裡；要換的時候 Claude 會告訴你到哪一頁貼上。';

export const guideRollback = {
  title: '新版有問題，要退回上一版',
  easy: '最簡單：在專案聊天說「退回上一版」，Claude 會把正式站換回前一個版本，再慢慢修。',
  selfTitle: '要自己來（約 1 分鐘，用電腦）：',
  steps: [
    '登入 Cloudflare 後台 dash.cloudflare.com',
    '左邊選 Workers & Pages，點 brainhole',
    '上方點 Deployments（部署）',
    '在上一個版本那列按「⋯」→ Rollback（回復）→ 確認',
  ],
  note: '退回只換程式，不會刪掉已經開過的場次和學員資料。',
};

export const guideAsk = {
  title: '想改東西，這樣說最快',
  text: '講三件事就夠：哪個畫面、誰看到的（講師、學員、還是投影）、希望變成怎樣。有截圖更好。',
  example: '學員手機的白板畫面，便利貼字太小，希望大一點，顏色像真的便利貼。',
  after: 'Claude 會開一個新的修改提案，附上前後對照截圖。你回 OK，才會合併發布。',
};

export const guideFaq = [
  {
    q: '怎麼把上傳的檔案存到我的 Google 雲端硬碟？',
    a: '先在 Google Cloud 的「brainhole」專案啟用 Google Drive API，並確認 OAuth 的發布狀態是「實際運作中」（停在「測試中」的話，授權每 7 天會失效）。接著到後台管理的「儲存空間」按「連接 Google 雲端硬碟」，用你的帳號同意就好。原有的檔案也會陸續搬過去。',
  },
  {
    q: '硬碟裡的檔案可以自己整理嗎？',
    a: '請不要刪除或搬走「腦洞 Brainhole 上傳檔案」裡的東西，不然網站上會看不到。要刪除就在腦洞裡刪，硬碟上那份會一起永久刪除。',
  },
  {
    q: '為什麼這次檔案放在 GitHub，以前都在我的電腦？',
    a: '以前的小工具是單一網頁檔，放在電腦就能用。腦洞是要給上百人同時連線的正式網站，需要：每次修改都有紀錄可以翻回、改完自動檢查和壓測、合併後自動送上 Cloudflare。這些都要程式碼放在 GitHub 才做得到。另外 Claude 是在雲端工作，不用開著你的電腦，你用手機也能審核。',
  },
  { q: '我需要在電腦上裝什麼嗎？', a: '不需要。全部都在雲端，用手機也能審核和回覆。' },
  {
    q: '程式碼別人看得到嗎？',
    a: '看得到。j2048103/brainhole 是公開的，程式用 MIT 授權，別人可以拿去用和修改。你的頭像、標誌影片、名字和頁尾不在授權範圍，別人架的網站也不會出現。鑰匙鎖在 GitHub 保險箱，公開也看不到。',
  },
  {
    q: '其他老師想要一個自己的腦洞，怎麼給他？',
    a: '把 github.com/j2048103/brainhole 的網址傳給他，照上面的步驟下載安裝包，雙擊就會出現中文安裝精靈。他的網站和資料都在他自己的 Cloudflare 帳號，不會用到你的空間。',
  },
  {
    q: '想自己留一份備份？',
    a: '打開 GitHub 的 brainhole 頁面，按綠色的 Code → Download ZIP，就會下載整份程式碼。平常不必，GitHub 已經保留每一版。',
  },
  {
    q: 'Jamboard 那種便利貼在哪裡？',
    a: '在「便利貼白板」活動。到控制台開場次，在議程新增「便利貼白板」就能用。',
  },
];
