/**
 * 英文介面用的預設內容（破冰題庫、預設標籤）。
 * 放在獨立的檔、不從 index.ts 匯出（前端用 '@irs/shared/en' 載入），學員手機的程式才不會帶到。
 */
import { defaultConfig, type ActivityType, type AnyConfig } from './activities';
import { BUILTIN_TEMPLATES, type BuiltinTemplate } from './templates';

/** 英文介面用的破冰題庫 */
export const ICEBREAKER_BANK_EN = [
  'Describe your mood today in three words',
  'What is the most useful thing you learned recently?',
  'If you could master one skill instantly, what would it be?',
  'Your favorite book or movie? Why?',
  'What do you most want to take away from today?',
  'Share a teaching moment you still remember',
  'What is the most rewarding part of your work?',
  'If tomorrow were a day off, what would you do?',
];

/** 介面語言（講師端選英文時，預設題目與標籤用英文） */
export type UiLang = 'zh' | 'en';

/** 英文介面的預設設定：只換掉有中文預設字的欄位 */
const EN_DEFAULTS: Partial<Record<ActivityType, Record<string, unknown>>> = {
  opentext: { bank: ICEBREAKER_BANK_EN },
  scale: { minLabel: 'Strongly disagree', maxLabel: 'Strongly agree' },
  quadrant: {
    xLabel: 'Urgent',
    xMin: 'Not urgent',
    xMax: 'Very urgent',
    yLabel: 'Important',
    yMin: 'Not important',
    yMax: 'Very important',
  },
};

/** 依介面語言的預設設定 */
export function defaultConfigFor(type: ActivityType, lang: UiLang = 'zh'): AnyConfig {
  const base = defaultConfig(type);
  return lang === 'en' ? ({ ...base, ...EN_DEFAULTS[type] } as AnyConfig) : base;
}

/** 內建範本的英文版（id 和中文版相同） */
export const BUILTIN_TEMPLATES_EN: BuiltinTemplate[] = [
  {
    id: 'b:opening',
    name: 'Workshop opener (icebreaker)',
    agenda: [
      {
        type: 'opentext',
        title: 'Icebreaker',
        config: { prompt: ICEBREAKER_BANK_EN[0], bank: ICEBREAKER_BANK_EN },
      },
      {
        type: 'wordcloud',
        title: '',
        config: { question: 'One word for what you expect from today’s topic', perPerson: 3 },
      },
      {
        type: 'poll',
        title: '',
        config: {
          question: 'How familiar are you with today’s topic?',
          options: ['Brand new', 'Heard of it', 'Used it a bit', 'Know it well'],
        },
      },
    ],
  },
  {
    id: 'b:workshop',
    name: 'Workshop discussion',
    agenda: [
      {
        type: 'board',
        title: 'Brainstorm',
        config: { prompt: 'Put your ideas on sticky notes', frames: [{ id: 'f1', bg: 'blank' }] },
      },
      {
        type: 'board',
        title: 'Sort and vote',
        config: {
          prompt: 'Drag notes into the right column, then dot-vote',
          frames: [{ id: 'f1', bg: 'cols3' }],
          dots: 3,
        },
      },
      {
        type: 'ranking',
        title: '',
        config: { question: 'Rank these by priority', options: ['Option A', 'Option B', 'Option C'] },
      },
      { type: 'quadrant', title: '', config: { question: 'How important and how urgent is this?' } },
    ],
  },
  {
    id: 'b:flow',
    name: '3-hour workshop (with times)',
    agenda: [
      {
        type: 'segment',
        title: 'Welcome & check-in',
        common: { plan: 10 },
        config: { kind: 'talk', note: 'Scan the QR code to join and interact on your phone' },
      },
      {
        type: 'wordcloud',
        title: '',
        common: { plan: 5 },
        config: { question: 'One word for what you expect today', perPerson: 3 },
      },
      { type: 'segment', title: 'Main talk', common: { plan: 40 }, config: { kind: 'talk', note: '' } },
      {
        type: 'segment',
        title: 'Break',
        common: { plan: 10 },
        config: { kind: 'break', note: 'Grab some water; back in ten minutes' },
      },
      {
        type: 'segment',
        title: 'Group discussion',
        common: { plan: 30 },
        config: { kind: 'discuss', note: 'Write your ideas on the group board' },
      },
      {
        type: 'board',
        title: 'Group sharing',
        common: { plan: 20 },
        config: { prompt: 'Each group posts three key points', frames: [{ id: 'f1', bg: 'cols3' }] },
      },
      { type: 'segment', title: 'Break', common: { plan: 10 }, config: { kind: 'break', note: '' } },
      {
        type: 'segment',
        title: 'Hands-on practice',
        common: { plan: 40 },
        config: { kind: 'discuss', note: '' },
      },
      {
        type: 'scale',
        title: 'Feedback',
        common: { plan: 10 },
        config: {
          question: 'Today’s workshop',
          items: ['Useful content', 'Clear presenter', 'Would recommend to colleagues'],
        },
      },
      {
        type: 'opentext',
        title: '',
        common: { plan: 5 },
        config: { prompt: 'What is your biggest takeaway today?', bank: [] },
      },
    ],
  },
  {
    id: 'b:closing',
    name: 'Closing feedback',
    agenda: [
      {
        type: 'quiz',
        title: '',
        config: { question: 'Quick check:', options: ['', '', '', ''], correct: 0 },
      },
      {
        type: 'scale',
        title: '',
        config: {
          question: 'Today’s workshop',
          items: ['Useful content', 'Clear presenter', 'Would recommend to colleagues'],
        },
      },
      { type: 'qa', title: '', config: { prompt: 'Anything else you’d like to ask?' } },
      { type: 'opentext', title: '', config: { prompt: 'What is your biggest takeaway today?', bank: [] } },
    ],
  },
];

/** 依介面語言的內建範本 */
export const builtinTemplates = (lang: UiLang = 'zh') =>
  lang === 'en' ? BUILTIN_TEMPLATES_EN : BUILTIN_TEMPLATES;

/** 體驗入口的示範場次：一次看到最常用的活動 */
export const demoSession = (lang: UiLang = 'zh'): { title: string; agenda: BuiltinTemplate['agenda'] } =>
  lang === 'en'
    ? {
        title: 'Demo session',
        agenda: [
          {
            type: 'poll',
            title: '',
            config: {
              question: 'How do you usually check understanding in class?',
              options: ['Show of hands', 'Paper quiz', 'Online form', 'I just ask'],
            },
          },
          {
            type: 'wordcloud',
            title: '',
            config: { question: 'One word for your ideal classroom', perPerson: 3 },
          },
          {
            type: 'quiz',
            title: '',
            config: {
              question: 'How do students join Brainhole?',
              options: [
                'Scan the QR code or type the join code',
                'Download an app',
                'Create an account',
                'Sign in with Google',
              ],
              correct: 0,
            },
          },
          {
            type: 'board',
            title: 'Brainstorm',
            config: { prompt: 'Post your ideas as sticky notes', frames: [{ id: 'f1', bg: 'blank' }] },
          },
          {
            type: 'ranking',
            title: '',
            config: {
              question: 'Which feature would you use first?',
              options: ['Live poll', 'Word cloud', 'Sticky-note board', 'Quiz'],
            },
          },
          {
            type: 'scale',
            title: 'Feedback',
            config: {
              question: 'This demo',
              items: ['Easy to use', 'Clear on screen', 'I would use it in class'],
            },
          },
          { type: 'qa', title: '', config: { prompt: 'Any questions?' } },
        ],
      }
    : {
        title: '示範研習',
        agenda: [
          {
            type: 'poll',
            title: '',
            config: {
              question: '你平常怎麼確認學生聽懂了？',
              options: ['舉手', '紙本小考', '線上表單', '直接問'],
            },
          },
          { type: 'wordcloud', title: '', config: { question: '用一個詞形容你理想中的課堂', perPerson: 3 } },
          {
            type: 'quiz',
            title: '',
            config: {
              question: '學員要怎麼加入腦洞？',
              options: ['掃 QR code 或輸入加入碼', '先下載 App', '要註冊帳號', '要用 Google 登入'],
              correct: 0,
            },
          },
          {
            type: 'board',
            title: '腦力激盪',
            config: { prompt: '把想法寫成便利貼', frames: [{ id: 'f1', bg: 'blank' }] },
          },
          {
            type: 'ranking',
            title: '',
            config: {
              question: '你最想先用哪個功能？',
              options: ['即時投票', '文字雲', '便利貼白板', '隨堂測驗'],
            },
          },
          {
            type: 'scale',
            title: '體驗回饋',
            config: { question: '這次體驗', items: ['操作容易', '畫面清楚', '想在課堂上使用'] },
          },
          { type: 'qa', title: '', config: { prompt: '有什麼想問的？' } },
        ],
      };
