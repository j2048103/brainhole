/**
 * 使用說明的內容（只有打開 /help 才下載）：依介面語言選中文或英文版。
 * 中文內容在 strings.help.zh.ts，英文在 strings.help.en.ts；兩邊結構要一致。
 * 英文版的截圖用英文介面拍，放在 public/help/en/。
 */
import { lang } from './i18n';
import * as zh from './strings.help.zh';
import * as en from './strings.help.en';

export type { HelpPic, HelpStep, HelpTip } from './strings.help.zh';

const H = lang === 'en' ? en : zh;
export const helpIntro = H.helpIntro;
export const helpToc = H.helpToc;
export const helpSteps = H.helpSteps;
export const helpActivities = H.helpActivities;
export const helpTools = H.helpTools;
export const helpTips = H.helpTips;
export const helpFaq = H.helpFaq;
export const quickSteps = H.quickSteps;

/** 說明截圖的網址：英文版用英文介面拍的截圖（public/help/en/，tools/shots/help-en.mjs 產生） */
export const helpImg = (name: string) => (lang === 'en' ? `/help/en/${name}.webp` : `/help/${name}.webp`);
/** 快速上手 PDF（內容改了就換新檔名，避免手機拿到舊快取） */
export const quickPdf = lang === 'en' ? '/help/quickstart-en-v1.pdf' : '/help/quickstart-v2.pdf';
