/**
 * 議程範本（規格第 12 節第 2 階段）：講師可把一場的議程存成範本，建立場次時套用。
 * 這裡是內建範本；講師自己的範本存在目錄（DirectoryDO）。
 */
import { z } from 'zod';
import {
  ActivityType,
  CommonSettings,
  ICEBREAKER_BANK,
  defaultCommonFor,
  defaultConfig,
  parseConfig,
  type AnyConfig,
} from './activities';

export const AgendaDef = z.object({
  type: ActivityType,
  title: z.string().max(80).default(''),
  common: CommonSettings.partial().optional(),
  config: z.unknown(),
});
export type AgendaDef = {
  type: ActivityType;
  title: string;
  common?: Partial<CommonSettings>;
  config: unknown;
};

/** 驗證並補齊一份議程；格式不對的活動略過 */
export function normalizeAgenda(
  defs: unknown[],
  /** 補齊設定用的預設值（英文介面傳 en.ts 的 defaultConfigFor） */
  baseFor: (type: ActivityType) => AnyConfig = defaultConfig,
): { type: ActivityType; title: string; common: CommonSettings; config: AnyConfig }[] {
  const out: { type: ActivityType; title: string; common: CommonSettings; config: AnyConfig }[] = [];
  for (const raw of defs.slice(0, 100)) {
    const d = AgendaDef.safeParse(raw);
    if (!d.success) continue;
    const base = baseFor(d.data.type) as object;
    const config = parseConfig(d.data.type, { ...base, ...(d.data.config as object) });
    if (!config) continue;
    out.push({
      type: d.data.type,
      title: d.data.title,
      common: CommonSettings.parse({ ...defaultCommonFor(d.data.type), ...d.data.common }),
      config,
    });
  }
  return out;
}

export interface BuiltinTemplate {
  id: string;
  name: string;
  agenda: AgendaDef[];
}

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  {
    id: 'b:opening',
    name: '研習開場（破冰）',
    agenda: [
      { type: 'opentext', title: '破冰', config: { prompt: ICEBREAKER_BANK[0], bank: ICEBREAKER_BANK } },
      { type: 'wordcloud', title: '', config: { question: '用一個詞形容你對今天主題的期待', perPerson: 3 } },
      {
        type: 'poll',
        title: '',
        config: { question: '你對今天主題的熟悉程度？', options: ['完全陌生', '聽過', '用過一些', '很熟'] },
      },
    ],
  },
  {
    id: 'b:workshop',
    name: '工作坊討論',
    agenda: [
      {
        type: 'board',
        title: '腦力激盪',
        config: { prompt: '把想法寫成便利貼', frames: [{ id: 'f1', bg: 'blank' }] },
      },
      {
        type: 'board',
        title: '分類與投票',
        config: {
          prompt: '把便利貼拖到對應的欄位，再用點點投票',
          frames: [{ id: 'f1', bg: 'cols3' }],
          dots: 3,
        },
      },
      {
        type: 'ranking',
        title: '',
        config: { question: '請排出優先順序', options: ['選項 A', '選項 B', '選項 C'] },
      },
      { type: 'quadrant', title: '', config: { question: '這件事有多重要、多緊急？' } },
    ],
  },
  {
    id: 'b:flow',
    name: '三小時研習流程（含時間）',
    agenda: [
      {
        type: 'segment',
        title: '開場與報到',
        common: { plan: 10 },
        config: { kind: 'talk', note: '掃 QR code 加入，手機上就能互動' },
      },
      {
        type: 'wordcloud',
        title: '',
        common: { plan: 5 },
        config: { question: '用一個詞形容你對今天的期待', perPerson: 3 },
      },
      { type: 'segment', title: '主題講解', common: { plan: 40 }, config: { kind: 'talk', note: '' } },
      {
        type: 'segment',
        title: '休息',
        common: { plan: 10 },
        config: { kind: 'break', note: '喝口水，十分鐘後回來' },
      },
      {
        type: 'segment',
        title: '小組討論',
        common: { plan: 30 },
        config: { kind: 'discuss', note: '把想法寫在分組白板上' },
      },
      {
        type: 'board',
        title: '小組分享',
        common: { plan: 20 },
        config: { prompt: '每組貼上三個重點', frames: [{ id: 'f1', bg: 'cols3' }] },
      },
      { type: 'segment', title: '休息', common: { plan: 10 }, config: { kind: 'break', note: '' } },
      { type: 'segment', title: '實作練習', common: { plan: 40 }, config: { kind: 'discuss', note: '' } },
      {
        type: 'scale',
        title: '課後回饋',
        common: { plan: 10 },
        config: { question: '今天的研習', items: ['內容實用', '講師清楚', '願意推薦給同事'] },
      },
      {
        type: 'opentext',
        title: '',
        common: { plan: 5 },
        config: { prompt: '今天最大的收穫是什麼？', bank: [] },
      },
    ],
  },
  {
    id: 'b:closing',
    name: '課後回饋',
    agenda: [
      {
        type: 'quiz',
        title: '',
        config: { question: '快速確認：', options: ['', '', '', ''], correct: 0 },
      },
      {
        type: 'scale',
        title: '',
        config: { question: '今天的研習', items: ['內容實用', '講師清楚', '願意推薦給同事'] },
      },
      { type: 'qa', title: '', config: { prompt: '還有什麼想問的？' } },
      { type: 'opentext', title: '', config: { prompt: '今天最大的收穫是什麼？', bank: [] } },
    ],
  },
];
