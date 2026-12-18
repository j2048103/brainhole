/** 課後複習頁的文字（只有打開複習頁才下載）。 */
import { lang } from '../lib/i18n';

const zh = {
  title: '課後複習',
  loading: '載入中…',
  until: (d: string) => `開放到 ${d}`,
  files: '講師給的資料',
  noFiles: '講師沒有放資料',
  results: '課堂成果回顧',
  mine: '我的作答',
  mineHint: '只有這支手機看得到',
  yourAnswer: '你的回答',
  noAnswer: '（沒有作答）',
  closed: '課後複習頁已經關閉',
  closedHint: '有需要的話，請直接聯絡講師。',
  live: '研習還在進行中',
  goJoin: '前往加入',
  cert: '下載研習證明',
  hi: (n: string) => `${n}，謝謝你的參與！`,
  open: '課後複習',
  openHint: '看資料、全班成果與你的作答',
};

const en: typeof zh = {
  title: 'After-class review',
  loading: 'Loading…',
  until: (d: string) => `Open until ${d}`,
  files: 'From your host',
  noFiles: 'No files shared',
  results: 'Class results',
  mine: 'My answers',
  mineHint: 'Only visible on this phone',
  yourAnswer: 'Your answer',
  noAnswer: '(no answer)',
  closed: 'The review page is closed',
  closedHint: 'Please contact your host if you need the materials.',
  live: 'The session is still live',
  goJoin: 'Join',
  cert: 'Download certificate',
  hi: (n: string) => `Thank you for joining, ${n}!`,
  open: 'Review',
  openHint: 'Files, class results and your answers',
};

export const rt = lang === 'en' ? en : zh;
