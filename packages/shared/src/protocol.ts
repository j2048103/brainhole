/**
 * 即時協定（規格第 6 節）。前端與房間之間只用一條 WebSocket，
 * 每則訊息都是帶 `t`（type）的 JSON，進出都經 Zod 驗證。
 *
 * 同步方式：
 * - 連線（或重連）時，房間送 `state`（場次與議程）與目前活動的 `view`（完整現狀）。
 * - 之後房間每 100 毫秒把變化合併廣播：聚合型活動送 `agg`，物件型活動送 `items`。
 * - 重連時一律重新拿完整現狀，所以不需要序號；畫面以最後收到的現狀為準。
 * - 每筆寫入帶 `op`，房間記住處理過的 op，重送時回同一個 ack（冪等）。
 */
import { z } from 'zod';
import {
  ActivityInfo,
  ActivityStatus,
  ActivityType,
  CommonSettings,
  IdentityMode,
  HttpUrl,
  ThemeId,
  fileId,
} from './activities';
import { BoardObj, BoardOp, objId } from './board';

export const PROTOCOL_VERSION = 2;
export const MAX_MESSAGE_BYTES = 64 * 1024;

export const Role = z.enum(['host', 'stage', 'participant']);
export type Role = z.infer<typeof Role>;

const op = z.string().min(6).max(64);

/* ---------- 第 3 階段：脈動回饋、表情、抽籤 ---------- */
/** 脈動回饋：跟得上 / 有點快 / 跟不上 */
export const PULSE = ['ok', 'fast', 'lost'] as const;
export const Pulse = z.enum(PULSE);
export type Pulse = z.infer<typeof Pulse>;
/** 脈動回饋多久沒更新就不算（毫秒） */
export const PULSE_TTL = 10 * 60_000;
/** 表情反應（飄過舞台，不存檔） */
export const EMOTES = ['👍', '👏', '❤️', '😂', '😮', '🤔'] as const;
export const Emote = z.enum(EMOTES);
export type Emote = z.infer<typeof Emote>;

const aid = z.string().min(1).max(24);
const itemId = z.string().min(1).max(64);

/* ---------- 客戶端 → 房間 ---------- */
export const ClientHello = z.object({ t: z.literal('hello'), v: z.literal(PROTOCOL_VERSION) });
export const ClientPing = z.object({ t: z.literal('ping') });
export const ClientPresence = z.object({
  t: z.literal('presence'),
  page: z.number().int().min(0).max(99).optional(),
});
/** 講師預覽其他活動（學員與舞台永遠跟著目前活動） */
export const ClientWatch = z.object({ t: z.literal('watch'), aid: aid.nullable() });

/** 脈動回饋（null = 取消） */
export const ClientPulse = z.object({ t: z.literal('pulse'), op, v: Pulse.nullable() });
/** 表情反應：不需要確認，房間合併後轉給舞台與講師 */
export const ClientEmote = z.object({ t: z.literal('emote'), e: Emote });

/** 送出答案：data 依活動類型驗證（poll/scale/wordcloud/opentext/qa） */
export const ClientSubmit = z.object({ t: z.literal('submit'), op, aid, data: z.unknown() });
/** 修改、刪除自己的內容（開放問答卡、QA、文字雲的詞） */
export const ClientEdit = z.object({ t: z.literal('edit'), op, aid, id: itemId, text: z.string().max(400) });
export const ClientRemove = z.object({ t: z.literal('remove'), op, aid, id: itemId });
/** 按讚、QA 贊同 */
export const ClientReact = z.object({ t: z.literal('react'), op, aid, id: itemId, on: z.boolean() });
/** 作品牆：給一件作品 1–5 顆星（再按一次可以改） */
export const ClientRate = z.object({
  t: z.literal('rate'),
  op,
  aid,
  id: itemId,
  v: z.number().int().min(1).max(5),
});

export const ClientBoardOp = z.object({
  t: z.literal('board.op'),
  op,
  aid,
  ops: z.array(BoardOp).min(1).max(50),
});
/** 拖曳中的暫時位置：不寫入資料庫，合併後轉播 */
export const ClientBoardDrag = z.object({
  t: z.literal('board.drag'),
  aid,
  id: objId,
  x: z.number().finite(),
  y: z.number().finite(),
});
/** 「某人正在編輯」標示 */
export const ClientBoardEditing = z.object({ t: z.literal('board.editing'), aid, id: objId.nullable() });

/* --- 講師（只有講師憑證才會被接受） --- */
/** 研習證明：講師填好主辦單位、時數等；on = 開放學員下載；need = 要先完成的活動（例如課後回饋） */
/** 證明上每一塊文字的位置（中心點，0–1）與大小（倍率） */
export const CertBox = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  s: z.number().min(0.4).max(2.5),
});
export type CertBox = z.infer<typeof CertBox>;
export const CERT_PARTS = ['title', 'name', 'body', 'info', 'sign'] as const;
export type CertPart = (typeof CERT_PARTS)[number];
export const DEFAULT_CERT_LAYOUT: Record<CertPart, CertBox> = {
  title: { x: 0.5, y: 0.2, s: 1 },
  name: { x: 0.5, y: 0.41, s: 1 },
  body: { x: 0.5, y: 0.56, s: 1 },
  info: { x: 0.25, y: 0.76, s: 1 },
  sign: { x: 0.77, y: 0.76, s: 1 },
};
export const CertLayout = z.object({
  title: CertBox,
  name: CertBox,
  body: CertBox,
  info: CertBox,
  sign: CertBox,
});
/**
 * 研習證明：講師填好主辦單位、時數等；on = 已公布（學員可以下載）；need = 要先完成的活動（例如課後回饋）。
 * bg = 講師上傳的底圖（檔案 id）；frame = 畫預設的框線；ink = 字的顏色（深色底圖用 light）；layout = 各塊文字的位置大小。
 */
export const CertSettings = z.object({
  on: z.boolean().default(false),
  org: z.string().trim().max(60).default(''),
  hours: z.number().min(0).max(100).multipleOf(0.5).default(3),
  date: z.string().trim().max(30).default(''),
  signer: z.string().trim().max(40).default(''),
  need: aid.nullable().default(null),
  bg: fileId.nullable().default(null),
  frame: z.boolean().default(true),
  ink: z.enum(['dark', 'light']).default('dark'),
  layout: CertLayout.default(DEFAULT_CERT_LAYOUT),
});
export type CertSettings = z.infer<typeof CertSettings>;
/** 學員取證明的結果：no = 證書字號；why = 還不能取的原因 */
export const CertResult = z.object({
  ok: z.boolean(),
  name: z.string(),
  no: z.string(),
  why: z.string().optional(),
});
export type CertResult = z.infer<typeof CertResult>;

/* ---------- 課程資料與課後複習 ---------- */
/** 一個場次最多幾則課程資料 */
export const MAX_RESOURCES = 30;
/** 課程資料的檔案上限（更大的檔案請放雲端貼連結） */
export const MAX_RES_FILE_BYTES = 10 * 1024 * 1024;
/** 現在給 = 學員馬上看得到；課後才給 = 研習結束後才出現 */
export const RES_WHEN = ['now', 'after'] as const;
export const ResWhen = z.enum(RES_WHEN);
/**
 * 一則課程資料：連結或講師上傳的檔案。
 * url：連結是原網址；檔案是 /d/:sid/:fid 下載路徑（name 是原始檔名）。
 */
export const Resource = z.object({
  id: z.string(),
  kind: z.enum(['link', 'file']),
  title: z.string(),
  note: z.string().default(''),
  url: z.string(),
  when: ResWhen,
  name: z.string().optional(),
  size: z.number().int().optional(),
  mime: z.string().optional(),
  at: z.number(),
});
export type Resource = z.infer<typeof Resource>;
/**
 * 課程資料：add / update / remove / move（to = 新位置）；
 * push = 投影出大 QR 碼、學員手機跳出來（課後才給的會改成現在給）；unpush = 收起。
 */
export const HostRes = z.object({
  t: z.literal('host.res'),
  op,
  action: z.enum(['add', 'update', 'remove', 'move', 'push', 'unpush']),
  id: z.string().min(1).max(24).optional(),
  kind: z.enum(['link', 'file']).optional(),
  title: z.string().trim().max(80).optional(),
  note: z.string().trim().max(200).optional(),
  url: HttpUrl.optional(),
  /** 檔案：先用 POST /api/sessions/:id/resfile 上傳拿到的 id */
  file: fileId.optional(),
  when: ResWhen.optional(),
  to: z.number().int().min(0).max(MAX_RESOURCES).optional(),
});
/** 課後複習頁：on = 開放；days = 研習結束後開放幾天；acts = 公開結果的活動 */
export const REVIEW_DAYS = [7, 30, 90, 365] as const;
export const ReviewSettings = z.object({
  on: z.boolean().default(true),
  days: z.number().int().min(1).max(365).default(30),
  acts: z.array(aid).max(100).default([]),
});
export type ReviewSettings = z.infer<typeof ReviewSettings>;
/** 正在推播的資料（舞台要畫 QR 碼，所以帶網址） */
export const ResPush = z.object({
  id: z.string(),
  title: z.string(),
  kind: z.enum(['link', 'file']),
  url: z.string(),
  at: z.number(),
});
export type ResPush = z.infer<typeof ResPush>;

export const SessionPatch = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  theme: ThemeId.optional(),
  /** 不再接受新學員 */
  locked: z.boolean().optional(),
  /** 忽略詞：符合的內容自動隱藏，等待講師決定 */
  ignoreWords: z.array(z.string().trim().min(1).max(30)).max(100).optional(),
  /** 開放脈動回饋與表情反應 */
  pulse: z.boolean().optional(),
  /** 舞台全螢幕顯示大 QR code（講師可以從手機遙控） */
  bigQr: z.boolean().optional(),
  /** 提問牆：指定一個 QA 活動，學員隨時都能提問（不必是目前活動）；null = 關閉 */
  wall: aid.nullable().optional(),
  /** 舞台全螢幕顯示分組名單 */
  showGroups: z.boolean().optional(),
  /** 把一則提問放大投影到舞台；null = 收起 */
  spot: z.object({ aid, id: itemId }).nullable().optional(),
  /** 研習證明設定 */
  cert: CertSettings.optional(),
  /** 課後複習頁設定 */
  review: ReviewSettings.optional(),
});
export type SessionPatch = z.infer<typeof SessionPatch>;

export const HostSession = z.object({ t: z.literal('host.session'), op, patch: SessionPatch });
export const HostAdd = z.object({
  t: z.literal('host.add'),
  op,
  type: ActivityType,
  title: z.string().trim().max(80).default(''),
  config: z.unknown().optional(),
  common: CommonSettings.partial().optional(),
  /** 放在哪個活動後面；沒給就放最後 */
  after: aid.nullable().optional(),
});
export const HostUpdate = z.object({
  t: z.literal('host.update'),
  op,
  aid,
  title: z.string().trim().max(80).optional(),
  /** 設定的部分欄位，房間會合併後重新驗證 */
  config: z.record(z.string(), z.unknown()).optional(),
  common: CommonSettings.partial().optional(),
});
export const HostRemove = z.object({ t: z.literal('host.remove'), op, aid });
export const HostMove = z.object({ t: z.literal('host.move'), op, aid, to: z.number().int().min(0) });
export const HostStatus = z.object({ t: z.literal('host.status'), op, aid, status: ActivityStatus });
/** 停止活動的限時倒數（活動維持開放，不會自動截止） */
export const HostCountdown = z.object({ t: z.literal('host.countdown'), op, aid, action: z.literal('stop') });
/** 切換目前活動（所有學員與舞台同步跳轉）；null = 回等待畫面 */
export const HostCurrent = z.object({ t: z.literal('host.current'), op, aid: aid.nullable() });
/** 審核：隱藏、置頂、標記已回答、鎖定、刪除任何內容 */
export const HostModerate = z.object({
  t: z.literal('host.moderate'),
  op,
  aid,
  id: itemId,
  hidden: z.boolean().optional(),
  pinned: z.boolean().optional(),
  answered: z.boolean().optional(),
  locked: z.boolean().optional(),
  remove: z.boolean().optional(),
});
/** 文字雲：一鍵隱藏某個詞 */
export const HostWord = z.object({
  t: z.literal('host.word'),
  op,
  aid,
  word: z.string().max(40),
  hidden: z.boolean(),
});
/** 清除活動的所有作答（白板可只清一頁） */
export const HostClear = z.object({
  t: z.literal('host.clear'),
  op,
  aid,
  frame: z.string().max(16).optional(),
});
/** 開放問答卡：從題庫隨機抽一題 */
export const HostDraw = z.object({ t: z.literal('host.draw'), op, aid });
/** 白板：依顏色或背景欄位自動排列 */
export const HostArrange = z.object({
  t: z.literal('host.arrange'),
  op,
  aid,
  frame: z.string().max(16),
  by: z.enum(['color', 'region']),
});
/** 封鎖學員（之後的寫入一律拒絕） */
export const HostBlock = z.object({
  t: z.literal('host.block'),
  op,
  pid: z.string().max(32),
  blocked: z.boolean(),
});

/** 脈動回饋歸零（換段落時） */
export const HostPulseReset = z.object({ t: z.literal('host.pulseReset'), op });
/** 抽籤：從在線學員隨機抽一位；fresh = 排除已抽過的 */
export const HostPick = z.object({ t: z.literal('host.pick'), op, fresh: z.boolean().default(true) });
/** 清空抽籤紀錄 */
export const HostPickReset = z.object({ t: z.literal('host.pickReset'), op });

/* ---------- 研習工具：大計時器、流程 ---------- */
/**
 * 整場共用的大計時器（和活動的限時分開）：start 從 secs 開始倒數；pause/resume；
 * add 加減 secs 秒；reset 回到原本的秒數並暫停；hide 結束並收起；big 切換舞台全螢幕。
 */
/**
 * 大計時器的外觀與聲音（整場共用，講師改了舞台立刻換）：
 * style = 畫面樣式；full = 全螢幕；corner/size = 縮在角落時的位置與大小；tick = 最後 10 秒滴答聲；
 * end = 時間到的音效；music = 倒數時的背景音樂；lock = 時間到自動截止目前的活動。
 */
export const TIMER_STYLES = ['ring', 'hourglass', 'blocks', 'marble', 'city', 'flip'] as const;
/** 舊版的「青蛙」已經換成彈珠瀑布：存過 frog 的場次讀進來自動改名 */
const TimerStyleField = z.preprocess((v) => (v === 'frog' ? 'marble' : v), z.enum(TIMER_STYLES));
export const TIMER_CORNERS = ['br', 'bl', 'tr', 'tl'] as const;
export const TIMER_SIZES = ['s', 'm', 'l'] as const;
export const TIMER_ENDS = ['bell', 'chime', 'whistle', 'none'] as const;
export const TIMER_MUSIC = ['none', 'calm', 'bright'] as const;
export const TimerLook = z.object({
  style: TimerStyleField.default('ring'),
  /** 開始計時時舞台直接全螢幕 */
  full: z.boolean().default(false),
  corner: z.enum(TIMER_CORNERS).default('br'),
  size: z.enum(TIMER_SIZES).default('m'),
  tick: z.boolean().default(true),
  end: z.enum(TIMER_ENDS).default('bell'),
  music: z.enum(TIMER_MUSIC).default('none'),
  lock: z.boolean().default(false),
});
export type TimerLook = z.infer<typeof TimerLook>;
/** 只改其中幾項（不帶預設值，沒給的欄位維持原樣） */
export const TimerLookPatch = z.object({
  style: TimerStyleField.optional(),
  full: z.boolean().optional(),
  corner: z.enum(TIMER_CORNERS).optional(),
  size: z.enum(TIMER_SIZES).optional(),
  tick: z.boolean().optional(),
  end: z.enum(TIMER_ENDS).optional(),
  music: z.enum(TIMER_MUSIC).optional(),
  lock: z.boolean().optional(),
});
export type TimerStyle = TimerLook['style'];

export const HostTimer = z.object({
  t: z.literal('host.timer'),
  op,
  /** look = 只改外觀與聲音（計時器沒開也可以先設定） */
  action: z.enum(['start', 'pause', 'resume', 'add', 'reset', 'hide', 'big', 'look']),
  secs: z
    .number()
    .int()
    .min(-3600)
    .max(4 * 3600)
    .optional(),
  label: z.string().trim().max(40).optional(),
  big: z.boolean().optional(),
  look: TimerLookPatch.optional(),
});
/** 下一步：截止目前活動、開放並投影議程的下一個；有預計時間就開始計時 */
/** 講師介面語言：伺服器替講師產生的文字（分組名稱、計時標題）用這個語言 */
const uiLang = z.enum(['zh', 'en']).optional();
export const HostNext = z.object({ t: z.literal('host.next'), op, lang: uiLang });
/** 學員取研習證明：name = 證明上的姓名（匿名場次要自己填） */
export const CertGet = z.object({ t: z.literal('cert.get'), op, name: z.string().trim().max(30).optional() });

/* ---------- 研習工具：分組 ---------- */
export const GROUP_BY = ['random', 'mix', 'answer'] as const;
export const GroupBy = z.enum(GROUP_BY);
export type GroupBy = z.infer<typeof GroupBy>;
export const MAX_GROUPS = 20;
/**
 * 分組（在線學員）：make = 重新分組；fill = 把還沒分到組的人補進人最少的組；
 * clear = 解散；rename = 改組名。依答案分組時 aid 是投票或小測驗。
 */
export const HostGroups = z.object({
  t: z.literal('host.groups'),
  op,
  action: z.enum(['make', 'fill', 'clear', 'rename']),
  by: GroupBy.default('random'),
  n: z.number().int().min(2).max(MAX_GROUPS).default(4),
  aid: aid.optional(),
  names: z.array(z.string().trim().min(1).max(20)).max(MAX_GROUPS).optional(),
  lang: uiLang,
});

export const ClientMessage = z.discriminatedUnion('t', [
  ClientPulse,
  ClientEmote,
  HostPulseReset,
  HostPick,
  HostPickReset,
  HostGroups,
  HostRes,
  HostTimer,
  HostNext,
  HostCountdown,
  CertGet,
  ClientHello,
  ClientPing,
  ClientPresence,
  ClientWatch,
  ClientSubmit,
  ClientEdit,
  ClientRemove,
  ClientReact,
  ClientRate,
  ClientBoardOp,
  ClientBoardDrag,
  ClientBoardEditing,
  HostSession,
  HostAdd,
  HostUpdate,
  HostRemove,
  HostMove,
  HostStatus,
  HostCurrent,
  HostModerate,
  HostWord,
  HostClear,
  HostDraw,
  HostArrange,
  HostBlock,
]);
export type ClientMessage = z.infer<typeof ClientMessage>;
/** 需要 ack 的訊息（帶 op） */
export type ClientOpMessage = Extract<ClientMessage, { op: string }>;

/* ---------- 房間 → 客戶端 ---------- */
export const SessionStatus = z.enum(['live', 'ended', 'archived']);
export type SessionStatus = z.infer<typeof SessionStatus>;

export const SessionState = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  mode: IdentityMode,
  theme: ThemeId,
  status: SessionStatus,
  locked: z.boolean(),
  /** 目前活動；null = 等待畫面 */
  current: z.string().nullable(),
  /** 忽略詞（只給講師） */
  ignoreWords: z.array(z.string()).optional(),
  /** 脈動回饋與表情反應是否開放（舊場次沒有這個欄位 = 開放） */
  pulse: z.boolean().default(true),
  /** 舞台正在全螢幕顯示大 QR code */
  bigQr: z.boolean().default(false),
  /** 提問牆（QA 活動 id）；null = 沒有 */
  wall: z.string().nullable().default(null),
  /** 舞台正在放大的提問 */
  spot: z
    .object({
      aid: z.string(),
      id: z.string(),
      text: z.string(),
      likes: z.number().int(),
      at: z.number(),
      /** 作品牆：放大的作品圖片 */
      img: z.string().optional(),
      /** 作品牆：作品連結 */
      url: z.string().optional(),
      name: z.string().optional(),
    })
    .nullable()
    .default(null),
  /** 大計時器：left = 送出時還剩幾毫秒（各裝置用自己的時鐘接著倒數，不怕時鐘不準） */
  timer: z
    .object({
      total: z.number().int(),
      left: z.number().int(),
      running: z.boolean(),
      label: z.string(),
      big: z.boolean(),
      at: z.number(),
    })
    .nullable()
    .default(null),
  /** 大計時器的外觀與聲音（舊場次沒有 = 預設） */
  timerLook: TimerLook.prefault({}),
  /** 分組：組名、每組人數；講師與舞台另外拿到每組名單 */
  groups: z
    .object({
      names: z.array(z.string()),
      sizes: z.array(z.number().int()),
      members: z.array(z.array(z.string())).optional(),
      show: z.boolean(),
      at: z.number(),
    })
    .nullable()
    .default(null),
  /** 研習證明設定；null = 沒設定 */
  cert: CertSettings.nullable().default(null),
  /** 抽籤紀錄（只給講師），新的在前 */
  picks: z.array(z.object({ pid: z.string(), name: z.string(), at: z.number() })).optional(),
  /** 課程資料：講師拿到全部；學員只拿到看得到的（研習結束後全部）；舞台不拿 */
  res: z.array(Resource).default([]),
  /** 正在推播的資料 */
  push: ResPush.nullable().default(null),
  /** 課後複習頁設定；until = 開放到什麼時候（還沒結束 = null） */
  review: ReviewSettings.extend({ until: z.number().nullable().default(null) }).prefault({}),
  createdAt: z.number(),
});
export type SessionState = z.infer<typeof SessionState>;

/* --- 各活動的聚合結果 --- */
export const PollAgg = z.object({ counts: z.array(z.number().int()), voters: z.number().int() });
export const ScaleAgg = z.object({
  n: z.number().int(),
  items: z.array(
    z.object({ avg: z.number().nullable(), n: z.number().int(), dist: z.array(z.number().int()) }),
  ),
});
export const WordAgg = z.object({
  people: z.number().int(),
  words: z.array(z.object({ w: z.string(), n: z.number().int(), hidden: z.boolean().optional() })),
});
/** 排序：每個選項的平均名次（1 = 第一名）與每個名次的人數 */
export const RankAgg = z.object({
  n: z.number().int(),
  avg: z.array(z.number().nullable()),
  dist: z.array(z.array(z.number().int())),
});
/** 象限矩陣：每個人的位置（0–1，不帶身分）與平均位置 */
export const QuadAgg = z.object({
  n: z.number().int(),
  pts: z.array(z.tuple([z.number(), z.number()])),
  mean: z.tuple([z.number(), z.number()]).nullable(),
});
/** 小測驗：各選項人數；正確答案與答對人數在公布前不給學員與舞台（null） */
export const QuizAgg = z.object({
  counts: z.array(z.number().int()),
  voters: z.number().int(),
  answer: z.number().int().nullable(),
  right: z.number().int().nullable(),
});
export type PollAgg = z.infer<typeof PollAgg>;
export type ScaleAgg = z.infer<typeof ScaleAgg>;
export type WordAgg = z.infer<typeof WordAgg>;
export type RankAgg = z.infer<typeof RankAgg>;
export type QuadAgg = z.infer<typeof QuadAgg>;
export type QuizAgg = z.infer<typeof QuizAgg>;
// 欄位較多的放前面：Zod 的 union 取第一個符合的，且會丟掉多出來的欄位
export const Agg = z.union([QuizAgg, RankAgg, QuadAgg, PollAgg, ScaleAgg, WordAgg]);
export type Agg = z.infer<typeof Agg>;

/** 自己送出過的答案（只給本人） */
export const Mine = z.object({
  choices: z.array(z.number().int()).optional(),
  ratings: z.array(z.number().int().nullable()).optional(),
  words: z.array(z.object({ id: z.string(), w: z.string() })).optional(),
  /** 排序 */
  order: z.array(z.number().int()).optional(),
  /** 象限矩陣 */
  pt: z.tuple([z.number(), z.number()]).optional(),
  /** 小測驗 */
  choice: z.number().int().optional(),
});
export type Mine = z.infer<typeof Mine>;

/** 開放問答卡的卡片、QA 的問題 */
export const TextItem = z.object({
  id: z.string(),
  text: z.string(),
  /** 開放問答卡：作答時的題目 */
  prompt: z.string().optional(),
  name: z.string().optional(),
  own: z.boolean(),
  likes: z.number().int(),
  liked: z.boolean(),
  hidden: z.boolean(),
  pinned: z.boolean(),
  answered: z.boolean(),
  at: z.number(),
  /** 作品牆：圖片網址（原圖、縮圖）、作品連結、平均星數、評分人數、自己給的星數 */
  img: z.string().optional(),
  url: z.string().optional(),
  thumb: z.string().optional(),
  stars: z.number().optional(),
  votes: z.number().int().optional(),
  mystar: z.number().int().optional(),
});
export type TextItem = z.infer<typeof TextItem>;

export const Item = z.union([BoardObj, TextItem]);
export type Item = z.infer<typeof Item>;

export const ActivityView = z.object({
  aid: z.string(),
  /** 聚合結果；作答期間隱藏結果時學員與舞台收到 null */
  agg: Agg.nullable().optional(),
  mine: Mine.optional(),
  items: z.array(Item).optional(),
});
export type ActivityView = z.infer<typeof ActivityView>;

export const ServerState = z.object({
  t: z.literal('state'),
  seq: z.number().int(),
  session: SessionState,
  /** 講師拿到整份議程；學員與舞台只拿到目前活動 */
  agenda: z.array(ActivityInfo),
  /** 學員：提問牆的活動資訊（講師從議程裡找） */
  wall: ActivityInfo.nullable().optional(),
  you: z.object({
    pid: z.string(),
    role: Role,
    name: z.string(),
    /** 學員：自己在第幾組（0 起算）、組名與組員 */
    group: z
      .object({ i: z.number().int(), name: z.string(), mates: z.array(z.string()) })
      .nullable()
      .optional(),
    /** 自己目前的脈動回饋與幾毫秒前按的 */
    pulse: z.object({ v: Pulse, age: z.number() }).nullable().optional(),
  }),
});
export const ServerView = z.object({ t: z.literal('view'), seq: z.number().int(), view: ActivityView });
/** 提問牆的完整現狀（和目前活動分開送；之後的變化用 items 送，aid 是提問牆） */
export const ServerWall = z.object({ t: z.literal('wall'), seq: z.number().int(), view: ActivityView });
export const ServerAgg = z.object({
  t: z.literal('agg'),
  seq: z.number().int(),
  aid: z.string(),
  agg: Agg.nullable(),
});
export const ServerItems = z.object({
  t: z.literal('items'),
  seq: z.number().int(),
  aid: z.string(),
  up: z.array(Item),
  rm: z.array(z.string()),
});
export const ServerDrag = z.object({
  t: z.literal('drag'),
  aid: z.string(),
  moves: z.array(z.object({ id: z.string(), x: z.number(), y: z.number() })),
});
export const ServerEditing = z.object({
  t: z.literal('editing'),
  aid: z.string(),
  /** 物件 id → 正在編輯的人 */
  by: z.record(z.string(), z.string()),
});
export const Person = z.object({
  pid: z.string(),
  name: z.string(),
  online: z.boolean(),
  blocked: z.boolean(),
});
export type Person = z.infer<typeof Person>;
export const ServerPresence = z.object({
  t: z.literal('presence'),
  online: z.number().int(),
  byRole: z.object({ host: z.number().int(), stage: z.number().int(), participant: z.number().int() }),
  /** 名單（只給講師） */
  people: z.array(Person).optional(),
});
/** 脈動回饋（只給講師）：在線學員的回饋，age = 幾毫秒前按的 */
export const ServerPulse = z.object({
  t: z.literal('pulse'),
  online: z.number().int(),
  votes: z.array(z.tuple([Pulse, z.number()])),
});
/** 表情反應（舞台與講師）：這 100 毫秒內各表情的次數 */
export const ServerEmotes = z.object({
  t: z.literal('emotes'),
  counts: z.record(z.string(), z.number().int()),
});
/** 抽籤結果（所有人）：舞台放大顯示，被抽到的學員會收到提示 */
export const ServerPicked = z.object({
  t: z.literal('picked'),
  pid: z.string(),
  name: z.string(),
  at: z.number(),
  /** 還有幾位在線且沒抽過 */
  left: z.number().int(),
});
export type ServerPicked = z.infer<typeof ServerPicked>;
export const ServerAck = z.object({
  t: z.literal('ack'),
  op: z.string(),
  /** 送出後自己的答案（樂觀更新轉為確認） */
  mine: Mine.optional(),
  /** 新建立項目的 id */
  id: z.string().optional(),
  /** cert.get 的結果 */
  cert: CertResult.optional(),
});
export const ErrCode = z.enum([
  'bad_message',
  'forbidden',
  'rate_limited',
  'too_large',
  'closed',
  'limit',
  'not_found',
  'invalid',
]);
export type ErrCode = z.infer<typeof ErrCode>;
export const ServerErr = z.object({
  t: z.literal('err'),
  op: z.string().optional(),
  code: ErrCode,
  msg: z.string().optional(),
});
export const ServerPong = z.object({ t: z.literal('pong') });
/** 場次被刪除或憑證失效：客戶端停止重連 */
export const ServerBye = z.object({
  t: z.literal('bye'),
  reason: z.enum(['deleted', 'blocked', 'stage_reset']),
});

export const ServerMessage = z.discriminatedUnion('t', [
  ServerState,
  ServerView,
  ServerWall,
  ServerAgg,
  ServerItems,
  ServerDrag,
  ServerEditing,
  ServerPresence,
  ServerPulse,
  ServerEmotes,
  ServerPicked,
  ServerAck,
  ServerErr,
  ServerPong,
  ServerBye,
]);
export type ServerMessage = z.infer<typeof ServerMessage>;
export type ServerState = z.infer<typeof ServerState>;

/** 解析並驗證一則客戶端訊息；失敗回傳 null。 */
export function parseClientMessage(raw: string | ArrayBuffer): ClientMessage | null {
  const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
  if (text.length > MAX_MESSAGE_BYTES) return null;
  try {
    const r = ClientMessage.safeParse(JSON.parse(text));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** 解析房間送來的訊息（前端與機器人用）。 */
export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const r = ServerMessage.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/* ---------- HTTP API ---------- */
export const Me = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  admin: z.boolean(),
  /** 在白名單內才能建立場次；只受邀當共同講師的人不行 */
  canCreate: z.boolean().default(true),
  /** 從「體驗入口」進來的示範講師：資料會自動刪除，不能邀請共同講師 */
  demo: z.boolean().default(false),
  /** 用通行碼登入（共用帳號）：沒有白名單和共同講師 */
  key: z.boolean().default(false),
});
export type Me = z.infer<typeof Me>;

/** 體驗入口（擁有者在管理頁開關）：目前狀態與正在使用的示範講師、場次數 */
export const DemoStatus = z.object({
  enabled: z.boolean(),
  teachers: z.number(),
  sessions: z.number(),
});
export type DemoStatus = z.infer<typeof DemoStatus>;
export const DemoUpdateReq = z.object({
  enabled: z.boolean().optional(),
  /** 立即清除所有體驗資料 */
  purge: z.boolean().optional(),
});
/** 儲存空間（擁有者的管理頁）：Cloudflare 用量與 Google 雲端硬碟連接狀態 */
export const StorageStatus = z.object({
  /** 所有場次在 Cloudflare 用掉的空間與本站自訂上限（bytes） */
  used: z.number(),
  limit: z.number(),
  drive: z.object({
    /** 網站有沒有設定 Google 用戶端；沒有就不能連接 */
    configured: z.boolean(),
    connected: z.boolean(),
    /** 新檔案要不要搬到硬碟 */
    on: z.boolean(),
    email: z.string(),
    /** 硬碟資料夾網址 */
    link: z.string(),
    /** revoked = 要重新連接；full = 硬碟滿了 */
    error: z.enum(['', 'revoked', 'full']),
    files: z.number(),
    bytes: z.number(),
    quota: z.object({ limit: z.number(), used: z.number() }).nullable(),
  }),
});
export type StorageStatus = z.infer<typeof StorageStatus>;
export const DriveUpdateReq = z.object({
  on: z.boolean().optional(),
  disconnect: z.boolean().optional(),
});

/** 體驗入口的限制：示範講師保留時間、每人最多場次、同時最多幾位 */
export const DEMO_TTL_HOURS = 24;
export const DEMO_MAX_SESSIONS = 3;
export const DEMO_MAX_TEACHERS = 200;

export const SessionRow = z.object({
  id: z.string(),
  title: z.string(),
  code: z.string(),
  mode: IdentityMode,
  status: SessionStatus,
  createdAt: z.number(),
  updatedAt: z.number(),
  participants: z.number().int(),
  /** 我是這個場次的擁有者還是共同講師 */
  role: z.enum(['owner', 'cohost']).default('owner'),
  /** 共同講師看到的擁有者名稱 */
  ownerName: z.string().optional(),
});
export type SessionRow = z.infer<typeof SessionRow>;

export const CreateSessionReq = z.object({
  title: z.string().trim().min(1).max(80),
  mode: IdentityMode.default('anonymous'),
  theme: ThemeId.default('blue'),
  /** 從議程範本建立：內建範本是 "b:" 開頭，自己的範本是範本 id */
  template: z.string().max(40).optional(),
  /** 講師介面語言：內建範本、預設題目用這個語言 */
  lang: z.enum(['zh', 'en']).optional(),
});
export const UpdateSessionReq = z.object({
  title: z.string().trim().min(1).max(80).optional(),
  status: SessionStatus.optional(),
});
export const DeleteSessionReq = z.object({ confirm: z.string() });

export const JoinInfo = z.object({
  title: z.string(),
  mode: IdentityMode,
  theme: ThemeId,
  open: z.boolean(),
  /** 研習已結束、課後複習頁開放中 */
  review: z.boolean().default(false),
});
export type JoinInfo = z.infer<typeof JoinInfo>;
export const JoinReq = z.object({
  code: z.string(),
  name: z.string().trim().max(30).optional(),
  /** 同一台裝置重新加入：帶上舊憑證就沿用身分 */
  token: z.string().max(2048).optional(),
  /** 學員介面語言：匿名代號用這個語言 */
  lang: z.enum(['zh', 'en']).optional(),
});
export const JoinRes = z.object({ token: z.string(), pid: z.string(), name: z.string(), sid: z.string() });
export const TicketRes = z.object({ token: z.string() });
export const StageRes = z.object({ token: z.string() });
export const AllowEntry = z.object({ email: z.string(), addedAt: z.number(), owner: z.boolean() });
/** DELETE /api/admin/allow：purge 時連同該講師所有場次、範本與學員資料永久刪除（擁有者不能被刪） */
export const RemoveAllowReq = z.object({ email: z.string().max(120), purge: z.boolean().optional() });
export type RemoveAllowReq = z.infer<typeof RemoveAllowReq>;
export type AllowEntry = z.infer<typeof AllowEntry>;

/* --- 議程範本 --- */
export const TemplateRow = z.object({
  id: z.string(),
  name: z.string(),
  /** 活動數 */
  count: z.number().int(),
  builtin: z.boolean(),
  /** 活動類型（顯示用） */
  types: z.array(ActivityType),
  createdAt: z.number(),
});
export type TemplateRow = z.infer<typeof TemplateRow>;
export const SaveTemplateReq = z.object({ name: z.string().trim().min(1).max(60) });

/* --- 共同講師 --- */
export const Cohost = z.object({ id: z.string(), email: z.string(), name: z.string(), addedAt: z.number() });
export type Cohost = z.infer<typeof Cohost>;
export const InviteRes = z.object({ url: z.string(), token: z.string() });
export const InviteInfo = z.object({ sid: z.string(), title: z.string(), owner: z.string() });
export type InviteInfo = z.infer<typeof InviteInfo>;

/* --- 上傳圖片 --- */
export const UploadRes = z.object({ id: z.string(), url: z.string() });

/* --- 報告（列印／存成 PDF） --- */
export const ReportActivity = z.object({ info: ActivityInfo, view: ActivityView });
export const Report = z.object({
  title: z.string(),
  mode: IdentityMode,
  createdAt: z.number(),
  participants: z.number().int(),
  activities: z.array(ReportActivity),
  /** 研習證明設定與每位學員的證明（講師批次下載用） */
  cert: CertSettings.nullable().optional(),
  certs: z.array(CertResult).optional(),
});
export type Report = z.infer<typeof Report>;

/**
 * 課後複習頁（GET /api/review?code=）：研習結束後，不必登入、換手機也能看。
 * 帶學員憑證（Authorization）時，另外附上自己的作答（mine = true 的活動只給本人）。
 */
export const ReviewActivity = z.object({
  info: ActivityInfo,
  view: ActivityView,
  /** 講師公開的結果；false = 只是這位學員自己的作答 */
  pub: z.boolean(),
});
export type ReviewActivity = z.infer<typeof ReviewActivity>;
export const ReviewInfo = z.object({
  sid: z.string(),
  title: z.string(),
  theme: ThemeId,
  mode: IdentityMode,
  until: z.number().nullable(),
  res: z.array(Resource),
  acts: z.array(ReviewActivity),
  /** 有帶憑證：學員的名字，以及能不能下載研習證明 */
  you: z.object({ name: z.string(), cert: z.boolean() }).nullable(),
});
export type ReviewInfo = z.infer<typeof ReviewInfo>;
