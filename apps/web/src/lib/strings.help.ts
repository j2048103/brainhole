/**
 * 使用說明的內容（只有打開 /help 才下載）。圖文版：每一步一張截圖＋一兩句話。
 * 截圖放在 public/help/*.webp；介面上的按鈕名稱照 strings.ts 寫，改按鈕名稱時這裡也要改。
 */
export interface HelpPic {
  /** public/help/ 底下的檔名（不含副檔名） */
  img: string;
  /** 手機直式截圖 */
  phone?: boolean;
  alt: string;
}
export interface HelpStep extends HelpPic {
  title: string;
  text: string;
}
export interface HelpTip extends HelpPic {
  id: string;
  title: string;
  points: string[];
}

export const helpIntro =
  '學員用手機掃 QR code 就能加入，不用下載、不用註冊。你開活動，結果即時出現在投影上。';

export const helpToc = [
  { id: 'start', title: '五分鐘上手' },
  { id: 'activities', title: '九種活動' },
  { id: 'tools', title: '研習工具' },
  { id: 'tips', title: '小技巧' },
  { id: 'faq', title: '常見問題' },
];

export const helpSteps: HelpStep[] = [
  {
    img: 'create',
    alt: '控制台的建立場次表單',
    title: '建立場次',
    text: '用 Google 登入，取個名字按「建立」。可以從內建範本開始。',
  },
  {
    img: 'console',
    alt: '講師控制台：左邊議程、中間預覽、右邊設定',
    title: '安排活動',
    text: '左邊加活動，右邊改題目。還沒開放的活動學員看不到。',
  },
  {
    img: 'stage-wait',
    alt: '舞台等待畫面，左邊是大大的 QR code',
    title: '投影到大螢幕',
    text: '控制台上就看得到大螢幕的畫面。電腦接投影機按「投影」全螢幕，Esc 回控制台；有第二個螢幕就按「開新視窗」。',
  },
  {
    img: 'join',
    phone: true,
    alt: '學員手機的加入畫面，輸入名字',
    title: '學員掃 QR 加入',
    text: '手機掃 QR code，輸入名字就進來了。',
  },
  {
    img: 'phone-poll',
    phone: true,
    alt: '學員手機上的投票題目',
    title: '學員作答',
    text: '按「開放作答」、「投影這個」，大家的手機會同步跳出題目。',
  },
  {
    img: 'stage-poll',
    alt: '舞台上的投票長條圖',
    title: '結果即時出現',
    text: '舞台即時更新。結束時按「截止」，再按「公布結果」。',
  },
];

export const helpActivities: HelpStep[] = [
  { img: 'stage-poll', alt: '投票結果長條圖', title: '📊 投票', text: '單選或多選，長條圖或圓環圖。' },
  { img: 'act-wordcloud', alt: '文字雲', title: '☁️ 文字雲', text: '越多人寫的詞越大。' },
  { img: 'act-opentext', alt: '開放問答卡牆', title: '💬 開放問答卡', text: '破冰、反思題，每人寫一張卡。' },
  { img: 'act-scale', alt: '量表平均分數', title: '📏 量表', text: '幾個項目各打 1–5 分，看平均。' },
  { img: 'act-qa', alt: 'QA 提問清單與票數', title: '🙋 QA 提問', text: '學員提問，按「我也想問」排先後。' },
  {
    img: 'act-board',
    alt: '三欄白板上的便利貼',
    title: '🗒️ 協作白板',
    text: '便利貼、畫筆、貼紙，像 Jamboard。',
  },
  { img: 'act-ranking', alt: '排序結果與平均名次', title: '🔢 排序', text: '把選項排順序，看平均名次。' },
  {
    img: 'act-quadrant',
    alt: '象限散佈圖',
    title: '🎯 象限矩陣',
    text: '在兩個軸上點位置，例如重要 × 緊急。',
  },
  { img: 'act-quiz', alt: '小測驗答對率', title: '✅ 小測驗', text: '公布後顯示答對率，不做排行榜。' },
];

/** 研習工具：不屬於某個活動、整場都能用的工具 */
export const helpTools: HelpTip[] = [
  {
    id: 'wall',
    img: 'tool-wall-phone',
    phone: true,
    alt: '學員手機上的提問牆，大家的問題依票數排列',
    title: '🙋 匿名提問牆',
    points: [
      '按上方「提問牆」→「開啟提問牆」。',
      '學員左下角多了「提問」鈕，隨時都能問。',
      '大家按「我也想問」，熱門的排最上面。',
      '預設匿名，連你都看不到是誰問的。',
    ],
  },
  {
    id: 'wall-spot',
    img: 'tool-wall-spot',
    alt: '舞台上放大顯示一則學員提問',
    title: '投影一題來回答',
    points: [
      '在提問牆按「投影這題」，舞台會放大這題。',
      '回答完按「標記已回答」，舞台自動收起。',
      '怕有人亂問？打開「先審後上」，你核准後才公開。',
    ],
  },
  {
    id: 'groups',
    img: 'tool-groups-stage',
    alt: '舞台上的分組名單，每組一張便利貼',
    title: '👥 分組',
    points: [
      '按上方「分組」，選幾組、按「開始分組」。',
      '「異質」會把答案不同的人分在一起；「同答案同一組」反過來。',
      '按「投影分組名單」，大家一看就知道去哪一組。',
    ],
  },
  {
    id: 'groups-phone',
    img: 'tool-groups-phone',
    phone: true,
    alt: '學員手機跳出「你在第 5 組」與組員名單',
    title: '學員手機與分組白板',
    points: [
      '學員手機跳出自己是第幾組、組員是誰。',
      '晚到的人？按「把新加入的人補進去」。',
      '按「建立分組白板」，每組一頁，只能寫自己組那頁。',
    ],
  },
  {
    id: 'flow',
    img: 'tool-flow-stage',
    alt: '投影上的「小組討論」說明頁與大大的倒數 14:58',
    title: '⏱ 計時器與流程',
    points: [
      '議程裡加「流程說明」（講解、討論、休息），每一項填預計幾分鐘。',
      '上課時只要按「下一步 ▶」：換到下一項、自動開始倒數，離開的投票會自動截止。',
      '臨時要計時？按上方「計時」，選 3、5、10 分鐘。開始後上方直接有「⏸ 暫停」和「結束」，不用再打開視窗。',
    ],
  },
  {
    id: 'flow-phone',
    img: 'tool-flow-phone',
    phone: true,
    alt: '學員手機上方的倒數標籤「你帶過分組討論嗎？ 4:59」',
    title: '學員手機也看得到倒數',
    points: [
      '倒數會出現在學員手機上方，不用一直抬頭看投影。',
      '最後 30 秒變色，時間到投影會輕響一聲。',
      '想直接用現成流程？建立場次時選範本「三小時研習流程（含時間）」。',
    ],
  },
  {
    id: 'cert',
    img: 'tool-cert',
    alt: '研習證明設定：預覽上點選姓名、用滑桿調大小，下方是「已公布」狀態',
    title: '🎓 研習證明與成果報告',
    points: [
      '按上方「研習證明」，填主辦單位、時數、日期、簽署人。',
      '可以上傳自己的底圖，直接在預覽上拖曳文字位置、調大小；確認沒問題再按「確認公布」。',
      '可以設定「要先完成課後回饋」才能下載，誰能取由系統判斷。',
      '「下載全部證明」一次存成一個 PDF，每人一頁；活動報告第二頁是給主辦單位的成果摘要。',
    ],
  },
  {
    id: 'cert-phone',
    img: 'tool-cert-phone',
    phone: true,
    alt: '學員手機上的研習證明視窗：確認姓名後按「下載研習證明」',
    title: '學員自己下載證明',
    points: [
      '按「確認公布」後，學員手機會出現「下載研習證明」按鈕。',
      '學員確認姓名就能存成 PDF；匿名場次的人在這時才填真實姓名。',
      '按「結束研習」後，學員還是可以下載。',
    ],
  },
  {
    id: 'gallery',
    img: 'tool-gallery-stage',
    alt: '投影上的作品牆：八張小組海報照片，每張下面有說明與平均星數',
    title: '🖼 作品牆（學習單、作品上傳）',
    points: [
      '議程新增「作品牆」，填要大家上傳什麼，例如「拍下你們這組的海報」。',
      '投影上自動排成作品牆；點「放大投影」就能全班一起看某一件。',
      '可以開放互評：每人給 1–5 顆星，不能評自己；看不妥的可以隱藏或刪除。',
    ],
  },
  {
    id: 'gallery-phone',
    img: 'tool-gallery-phone',
    phone: true,
    alt: '學員手機選好照片、寫一句說明，準備上傳',
    title: '學員用手機拍照上傳',
    points: [
      '學員按「拍照或選照片」，加一句說明就能上傳。',
      '照片會先在手機上縮小再傳，省流量，也不怕教室網路慢。',
      '活動報告會把作品依星星多寡排好，一起存成 PDF。',
    ],
  },
];

export const helpTips: HelpTip[] = [
  {
    id: 'bigqr',
    img: 'stage-bigqr',
    alt: '舞台全螢幕顯示的大 QR code',
    title: 'QR code 放大',
    points: [
      '點舞台上的 QR code，就會全螢幕放大。',
      '用手機遙控時，在控制台按「📱 大 QR」也可以。',
      '再點一下就收起來。',
    ],
  },
  {
    id: 'pulse',
    img: 'phone-pulse',
    phone: true,
    alt: '學員手機的節奏回饋與表情',
    title: '節奏回饋與表情',
    points: [
      '學員隨時可以按「跟得上／有點快／跟不上」。',
      '控制台上方顯示人數，兩成以上覺得太快會變黃色。',
      '表情會從舞台下方飄上來。',
    ],
  },
  {
    id: 'pick',
    img: 'stage-pick',
    alt: '舞台上顯示抽中的名字',
    title: '抽籤點名',
    points: ['按「🎲 抽籤」，從在線學員隨機抽一位。', '預設不會重複抽到同一個人。'],
  },
  {
    id: 'report',
    img: 'report',
    alt: '整場活動報告',
    title: '匯出與報告',
    points: [
      '按控制台上方的「結束研習」：一步一步開放研習證明、下載 PDF 報告或 Excel、結束研習。',
      'Excel 每個活動一個工作表，含每個人的作答。',
      '把議程存成範本，下次直接用。',
    ],
  },
];

export const helpFaq: { q: string; a: string }[] = [
  { q: '學員連不上？', a: '請他換手機網路試試。有些學校或公司網路會擋即時連線。' },
  { q: '學員斷線怎麼辦？', a: '恢復網路後會自動重連，已送出的答案不會不見。' },
  { q: '可以多少人一起用？', a: '一個場次 100 人同時使用都順暢。' },
  { q: '匿名還是實名？', a: '建立場次時選，進場後不能改。匿名場次連你都看不到真名。' },
  { q: '怎麼和別人一起主持？', a: '在「場次」分頁產生邀請連結傳給對方。共同講師不能刪除場次。' },
  { q: '舞台連結外流了？', a: '到「場次」分頁按「重新產生舞台連結」，舊連結立刻失效。' },
  { q: '擔心有人亂寫？', a: '在「場次」分頁設定忽略詞，符合的內容會先隱藏，由你決定。' },
  { q: '學員覺得字太小？', a: '學員畫面右上方可以調整 A / A+ / A++。' },
  { q: '有英文介面嗎？', a: '學員可以在畫面右上角切換 English。' },
  { q: '網站更新了怎麼辦？', a: '畫面下方出現更新提示時按一下就好。' },
];

/**
 * 講師快速上手（/help/start）：一頁看完、可以列印的六步圖解。
 * 截圖：node tools/shots/quickstart.mjs <dir> → python3 tools/shots/quickstart-crop.py <dir>（public/help/qs-*.webp）。
 * 「」裡的字在頁面上畫成按鈕的樣子，要和介面上的按鈕名稱一致。
 */
export const quickSteps: HelpStep[] = [
  {
    img: 'qs-1',
    alt: '講師登入畫面，框出「用 Google 登入」按鈕',
    title: '登入',
    text: '打開 irs.winnie.tw/host，按「用 Google 登入」。Email 要先加進白名單，請找管理者。',
  },
  {
    img: 'qs-2',
    alt: '建立場次表單：填好名稱、選了範本，框出「建立」按鈕',
    title: '建立場次',
    text: '填場次名稱，挑一個範本（也可以從空白開始），按「建立」。',
  },
  {
    img: 'qs-3',
    alt: '控制台按「新增活動」後跳出的活動選單',
    title: '安排活動',
    text: '按左邊「新增活動」，選投票、文字雲、白板⋯⋯，在右邊改題目。還沒開放，學員看不到。',
  },
  {
    img: 'qs-4',
    alt: '投影畫面上大大的 QR code，旁邊是學員手機的加入畫面',
    title: '投影給學員',
    text: '電腦接投影機，按「投影」就全螢幕。學員用手機掃 QR code，按「加入」。',
  },
  {
    img: 'qs-5',
    alt: '控制台框出「開放並投影」，旁邊學員手機已跳出投票題目',
    title: '開始互動',
    text: '點左邊的活動，按「開放並投影」，學員手機就跳出題目，結果即時上大螢幕。排好流程就一直按「下一步 ▶」。',
  },
  {
    img: 'qs-6',
    alt: '結束研習視窗：1 研習證明、2 下載成果報告、3 結束研習',
    title: '結束研習',
    text: '按右上紅色「結束研習」，照三步走：開放研習證明 → 下載成果報告 → 結束。',
  },
];
