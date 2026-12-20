/**
 * 活動定義（規格第 3、10 節）。每種活動有自己的設定格式與學員送出格式，
 * 前後端共用這份定義；房間負責驗證、權限、限流、寫入與廣播。
 */
import { z } from 'zod';

export const ACTIVITY_TYPES = [
  'poll',
  'wordcloud',
  'opentext',
  'scale',
  'qa',
  'board',
  'ranking',
  'quadrant',
  'quiz',
  'segment',
  'gallery',
] as const;
export const ActivityType = z.enum(ACTIVITY_TYPES);
export type ActivityType = z.infer<typeof ActivityType>;

/** 草稿（學員看不到）、開放（可作答）、已截止（不再收答）、已公布（顯示最終結果） */
export const ActivityStatus = z.enum(['draft', 'open', 'closed', 'revealed']);
export type ActivityStatus = z.infer<typeof ActivityStatus>;

export const IdentityMode = z.enum(['anonymous', 'named']);
export type IdentityMode = z.infer<typeof IdentityMode>;

export const THEME_IDS = ['blue', 'olive', 'coral', 'amber', 'violet', 'teal', 'corn', 'graphite'] as const;
export const ThemeId = z.enum(THEME_IDS);
export type ThemeId = z.infer<typeof ThemeId>;

const text = (max: number) => z.string().trim().max(max);
const line = (max: number) => text(max).transform((s) => s.replace(/\s+/g, ' '));

/** 跨活動的共同設定（規格第 3 節「跨活動的共同行為」） */
export const CommonSettings = z.object({
  /** 實名場次：大螢幕與其他學員是否看到姓名 */
  showNames: z.boolean().default(false),
  /** 學員可以修改或刪除自己的答案 */
  allowEdit: z.boolean().default(true),
  /** 作答期間隱藏結果（避免跟風），截止或公布後才顯示 */
  hideResults: z.boolean().default(false),
  /** 限時秒數，0 = 不限時；開放時開始倒數，時間到自動截止 */
  timeLimit: z.number().int().min(0).max(3600).default(0),
  /** 流程：這一步預計幾分鐘；按「下一步」切到這裡時自動開始大計時器（0 = 不計時） */
  plan: z.number().int().min(0).max(240).default(0),
});
export type CommonSettings = z.infer<typeof CommonSettings>;
export const defaultCommon = (): CommonSettings => CommonSettings.parse({});
/** 各活動的共同設定預設值：小測驗預設限時 30 秒、作答期間隱藏結果、不能改答案 */
export function defaultCommonFor(type: ActivityType): CommonSettings {
  if (type === 'quiz') return CommonSettings.parse({ hideResults: true, allowEdit: false, timeLimit: 30 });
  return defaultCommon();
}

/* ---------- 投票 ---------- */
export const PollConfig = z.object({
  question: text(200),
  options: z.array(line(80)).min(2).max(10),
  multi: z.boolean().default(false),
  /** 多選時最多選幾項 */
  maxChoices: z.number().int().min(1).max(10).default(2),
  chart: z.enum(['bar', 'donut']).default('bar'),
});
export type PollConfig = z.infer<typeof PollConfig>;
export const PollSubmit = z.object({ choices: z.array(z.number().int().min(0).max(9)).min(1).max(10) });

/** 舊版的 4 組題型範本，保留為預設範本 */
export const POLL_TEMPLATES: { name: string; options: string[] }[] = [
  { name: '是／否', options: ['是', '否'] },
  { name: '同意程度', options: ['非常同意', '同意', '普通', '不同意', '非常不同意'] },
  { name: '滿意度', options: ['非常滿意', '滿意', '普通', '不滿意'] },
  { name: 'ABCD', options: ['A', 'B', 'C', 'D'] },
];

/* ---------- 文字雲 ---------- */
export const WordcloudConfig = z.object({
  question: text(200),
  suggestions: z.array(line(20)).max(20).default([]),
  /** 每人最多送出幾個詞 */
  perPerson: z.number().int().min(1).max(10).default(3),
});
export type WordcloudConfig = z.infer<typeof WordcloudConfig>;
export const WORD_MAX = 20;
export const WordcloudSubmit = z.object({ word: line(WORD_MAX).pipe(z.string().min(1)) });

/** 詞彙合併：大小寫、全形半形、空白正規化（規格第 3 節） */
export function normalizeWord(w: string): string {
  return w
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '')
    .toLowerCase();
}

/* ---------- 開放問答卡（破冰暖身卡） ---------- */
export const OpenTextConfig = z.object({
  prompt: text(200),
  /** 題庫：講師可一鍵抽題 */
  bank: z.array(line(200)).max(50).default([]),
  perPerson: z.number().int().min(1).max(5).default(1),
});
export type OpenTextConfig = z.infer<typeof OpenTextConfig>;
export const TEXT_MAX = 280;
export const TextSubmit = z.object({ text: text(TEXT_MAX).pipe(z.string().min(1)) });

/** 預設破冰題庫 */
export const ICEBREAKER_BANK = [
  '用三個詞形容你今天的心情',
  '你最近學到最有用的一件事是什麼？',
  '如果可以瞬間學會一項技能，你想學什麼？',
  '你最喜歡的一本書或一部電影？為什麼？',
  '今天的研習，你最想帶走什麼？',
  '分享一個讓你印象深刻的教學時刻',
  '你的工作中最有成就感的是什麼？',
  '假如明天放假一天，你會做什麼？',
];

/* ---------- 量表 ---------- */
export const ScaleConfig = z.object({
  question: text(200),
  items: z.array(line(80)).min(1).max(8),
  max: z.union([z.literal(5), z.literal(10)]).default(5),
  minLabel: line(20).default('非常不同意'),
  maxLabel: line(20).default('非常同意'),
});
export type ScaleConfig = z.infer<typeof ScaleConfig>;
export const ScaleSubmit = z.object({
  ratings: z.array(z.number().int().min(1).max(10).nullable()).min(1).max(8),
});

/* ---------- QA 提問 ---------- */
export const QaConfig = z.object({
  prompt: text(200),
  perPerson: z.number().int().min(1).max(20).default(5),
  /** 匿名提問：連講師（與匯出）都看不到是誰問的。舊活動沒有這個欄位 = 不匿名 */
  anonymous: z.boolean().default(true),
  /** 先審後上：新問題先藏起來，講師核准後大家才看得到 */
  moderate: z.boolean().default(false),
});
export type QaConfig = z.infer<typeof QaConfig>;

/* ---------- 協作白板（設定；物件定義在 board.ts） ---------- */
export const BG_TEMPLATES = ['blank', 'grid', 'cols2', 'cols3', 'quad', 'kwl', 'proscons'] as const;
export const BgTemplate = z.enum(BG_TEMPLATES);
export type BgTemplate = z.infer<typeof BgTemplate>;
export const BoardMode = z.enum(['all', 'own', 'add', 'readonly']);
export type BoardMode = z.infer<typeof BoardMode>;
export const MAX_FRAMES = 20;
/** 上傳檔案的 id（房間裡的圖片） */
export const fileId = z.string().regex(/^[A-Za-z0-9_-]{16,32}$/);
export const BoardFrame = z.object({
  id: z.string().min(1).max(16),
  bg: BgTemplate.default('blank'),
  /** 講師上傳的背景圖（檔案 id） */
  img: fileId.optional(),
  /** 頁名（分組白板：第 1 組…） */
  label: z.string().trim().max(30).optional(),
});
export type BoardFrame = z.infer<typeof BoardFrame>;
export const BoardConfig = z.object({
  prompt: text(200).default(''),
  frames: z.array(BoardFrame).min(1).max(MAX_FRAMES),
  /** 權限模式：人人可編輯全部、只能動自己的（預設）、只能新增不能動、唯讀 */
  mode: BoardMode.default('own'),
  /** 盲寫：學員只看得到自己的便利貼，講師按揭曉後全部顯示 */
  blind: z.boolean().default(false),
  revealed: z.boolean().default(false),
  /** 講師翻頁時學員跟隨 */
  follow: z.boolean().default(true),
  /** 講師目前所在頁（frames 的索引） */
  page: z
    .number()
    .int()
    .min(0)
    .max(MAX_FRAMES - 1)
    .default(0),
  /** 點點投票：每位學員可以貼幾顆點（0 = 關閉） */
  dots: z.number().int().min(0).max(10).default(0),
  /** 學員可以上傳圖片（預設關閉） */
  studentImages: z.boolean().default(false),
  /** 分組白板：第 k 頁給第 k 組，學員只能在自己組那一頁寫 */
  groups: z.boolean().default(false),
});
export type BoardConfig = z.infer<typeof BoardConfig>;

/* ---------- 排序 ---------- */
export const RankingConfig = z.object({
  question: text(200),
  options: z.array(line(80)).min(2).max(8),
});
export type RankingConfig = z.infer<typeof RankingConfig>;
/** 學員送出的順序：選項索引由第 1 名排到最後一名，必須剛好包含每個選項一次 */
export const RankingSubmit = z.object({ order: z.array(z.number().int().min(0).max(7)).min(2).max(8) });

/* ---------- 象限矩陣 ---------- */
export const QuadrantConfig = z.object({
  question: text(200),
  xLabel: line(20).default('緊急'),
  xMin: line(20).default('不緊急'),
  xMax: line(20).default('很緊急'),
  yLabel: line(20).default('重要'),
  yMin: line(20).default('不重要'),
  yMax: line(20).default('很重要'),
});
export type QuadrantConfig = z.infer<typeof QuadrantConfig>;
/** 位置：0–1（左下是 0, 0） */
export const QuadrantSubmit = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
});

/* ---------- 小測驗 ---------- */
export const QuizConfig = z.object({
  question: text(200),
  options: z.array(line(80)).min(2).max(6),
  /** 正確答案（選項索引）；公布前不會傳給學員與舞台 */
  correct: z.number().int().min(-1).max(5).default(0),
  /** 公布答案時的說明（選填） */
  explain: text(300).default(''),
});
export type QuizConfig = z.infer<typeof QuizConfig>;
export const QuizSubmit = z.object({ choice: z.number().int().min(0).max(5) });

/* ---------- 流程說明頁（講解、休息、小組討論等不需要作答的步驟） ---------- */
export const SEGMENT_KINDS = ['talk', 'discuss', 'break', 'other'] as const;
export const SegmentConfig = z.object({
  kind: z.enum(SEGMENT_KINDS).default('talk'),
  /** 投影上的說明（選填） */
  note: text(300).default(''),
});
export type SegmentConfig = z.infer<typeof SegmentConfig>;

/** 作品牆：學員上傳作品照片（手機先壓縮），投影成作品牆，大家給星星 */
export const GalleryConfig = z.object({
  prompt: text(200).default(''),
  /** 每人最多幾張 */
  perPerson: z.number().int().min(1).max(3).default(1),
  /** 開放互評（1–5 顆星，不能評自己） */
  rate: z.boolean().default(true),
});
export type GalleryConfig = z.infer<typeof GalleryConfig>;
/** 只接受 http(s) 網址（擋掉 javascript: 之類） */
export function isHttpUrl(u: string): boolean {
  if (!/^https?:\/\/\S+$/i.test(u)) return false;
  try {
    const x = new URL(u);
    // 網域要有點（forms.gle、canva.com…）：學員把說明打進連結欄（「我的作品」）時不能被當成網址
    const host = x.hostname.replace(/^\[|\]$/g, '');
    return (
      (x.protocol === 'http:' || x.protocol === 'https:') &&
      (/\.[a-z0-9-]{2,}$/i.test(host) || host === 'localhost' || /^[\d.]+$|:/.test(host))
    );
  } catch {
    return false;
  }
}
/** 講師貼的網址：沒打 https:// 就自動補上 */
export function normalizeUrl(u: string): string {
  const s = u.trim();
  return /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s;
}
export const HttpUrl = z
  .string()
  .trim()
  .max(2000)
  .transform(normalizeUrl)
  .refine(isHttpUrl, { message: 'url' });
/**
 * 作品牆送出：照片（原圖＋縮圖）或連結，至少要有一個；也可以照片配連結。
 * 連結適合放線上作品（簡報、Padlet、Canva、影片…）。
 */
export const GallerySubmit = z
  .object({
    img: fileId.optional(),
    thumb: fileId.optional(),
    url: HttpUrl.optional(),
    text: line(120).default(''),
  })
  .refine((d) => (!!d.img && !!d.thumb) || (!d.img && !d.thumb && !!d.url), { message: 'empty' });
export type GallerySubmit = z.infer<typeof GallerySubmit>;
export const GALLERY_FULL_PX = 1600;
export const GALLERY_THUMB_PX = 480;

export const CONFIG_SCHEMAS = {
  poll: PollConfig,
  wordcloud: WordcloudConfig,
  opentext: OpenTextConfig,
  scale: ScaleConfig,
  qa: QaConfig,
  board: BoardConfig,
  ranking: RankingConfig,
  quadrant: QuadrantConfig,
  quiz: QuizConfig,
  segment: SegmentConfig,
  gallery: GalleryConfig,
} as const;

export type ConfigOf<T extends ActivityType> = z.infer<(typeof CONFIG_SCHEMAS)[T]>;
export type AnyConfig = ConfigOf<ActivityType>;

export function defaultConfig(type: ActivityType): AnyConfig {
  switch (type) {
    case 'poll':
      return PollConfig.parse({ question: '', options: ['', ''] });
    case 'wordcloud':
      return WordcloudConfig.parse({ question: '' });
    case 'opentext':
      return OpenTextConfig.parse({ prompt: '', bank: ICEBREAKER_BANK });
    case 'scale':
      return ScaleConfig.parse({ question: '', items: [''] });
    case 'qa':
      return QaConfig.parse({ prompt: '' });
    case 'board':
      return BoardConfig.parse({ frames: [{ id: 'f1', bg: 'blank' }] });
    case 'ranking':
      return RankingConfig.parse({ question: '', options: ['', '', ''] });
    case 'quadrant':
      return QuadrantConfig.parse({ question: '' });
    case 'quiz':
      return QuizConfig.parse({ question: '', options: ['', '', '', ''] });
    case 'segment':
      return SegmentConfig.parse({});
    case 'gallery':
      return GalleryConfig.parse({});
  }
}

/** 驗證講師送來的設定；失敗回傳 null */
export function parseConfig(type: ActivityType, raw: unknown): AnyConfig | null {
  const r = CONFIG_SCHEMAS[type].safeParse(raw);
  return r.success ? r.data : null;
}

/** 活動在議程中的摘要（講師看全部、學員與舞台只看目前活動） */
export const ActivityInfo = z.object({
  id: z.string(),
  type: ActivityType,
  title: z.string(),
  status: ActivityStatus,
  common: CommonSettings,
  config: z.unknown(),
  /** 限時截止時間（毫秒）；null = 不限時或未開放 */
  closesAt: z.number().nullable(),
  /** 作答人數（或物件數） */
  count: z.number().int(),
});
export type ActivityInfo = Omit<z.infer<typeof ActivityInfo>, 'config'> & { config: AnyConfig };

/** 每種活動的「結果」形狀：agg 只傳聚合、items 傳公開物件 */
export const ACTIVITY_KIND: Record<ActivityType, 'agg' | 'items'> = {
  poll: 'agg',
  wordcloud: 'agg',
  scale: 'agg',
  opentext: 'items',
  qa: 'items',
  board: 'items',
  ranking: 'agg',
  quadrant: 'agg',
  quiz: 'agg',
  segment: 'items',
  gallery: 'items',
};

/** 活動標題（沒填時用題目） */
export function activityHeadline(a: { title: string; type: ActivityType; config: unknown }): string {
  if (a.title) return a.title;
  const c = a.config as Record<string, unknown>;
  return String(c.question || c.prompt || c.note || '');
}
