/**
 * Excel／CSV 匯出的欄位名稱：講師介面選英文時（?lang=en）換成英文。
 * room.ts 裡寫中文原字，經過 exportLabels(lang) 翻譯；沒列到的字照原樣輸出。
 */
import type { ActivityType } from '@irs/shared';

const EN: Record<string, string> = {
  '、': ', ',
  人數: 'People',
  作答人數: 'Responses',
  作答與貼文數: 'Responses & posts',
  作者: 'Author',
  便利貼: 'Sticky note',
  加入時間: 'Joined',
  匯出時間: 'Exported',
  匿名: 'Anonymous',
  參與人數: 'Participants',
  參與者: 'Participant',
  '參與／物件數': 'Responses / objects',
  名稱: 'Name',
  問題: 'Question',
  回覆: 'Reply',
  圖片: 'Image',
  實名: 'Named',
  工作表: 'Sheet',
  已公布: 'Revealed',
  已回答: 'Answered',
  已封鎖: 'Blocked',
  已截止: 'Closed',
  平均: 'Average',
  平均位置: 'Average position',
  平均名次: 'Average rank',
  平均星數: 'Average stars',
  建立時間: 'Created',
  投票人數: 'Voters',
  文字: 'Text',
  是: 'Yes',
  時間: 'Time',
  最後活動: 'Last active',
  正確答案: 'Correct answer',
  比例: 'Share',
  狀態: 'Status',
  票數: 'Votes',
  答對: 'Correct',
  答對人數: 'Correct',
  答對率: 'Correct rate',
  總覽: 'Overview',
  置頂: 'Pinned',
  草稿: 'Draft',
  評分人數: 'Ratings',
  詞: 'Word',
  說明: 'Caption',
  講師: 'Host',
  讚: 'Likes',
  贊同: 'Upvotes',
  身分: 'Identity',
  連結: 'Link',
  選擇: 'Choice',
  選項: 'Option',
  開放作答: 'Open',
  隱藏: 'Hidden',
  頁: 'Page',
  項目: 'Item',
  題目: 'Question',
  顏色: 'Color',
  類型: 'Type',
};

export const TYPE_EN: Record<ActivityType, string> = {
  poll: 'Poll',
  wordcloud: 'Word cloud',
  opentext: 'Open question',
  scale: 'Rating scale',
  qa: 'Q&A',
  board: 'Sticky-note board',
  ranking: 'Ranking',
  quadrant: 'Quadrant',
  quiz: 'Quiz',
  segment: 'Agenda step',
  gallery: 'Gallery',
};

export function exportLabels(lang: 'zh' | 'en') {
  const en = lang === 'en';
  const f = (s: string) => (en ? (EN[s] ?? s) : s);
  return Object.assign(f, {
    rankCount: (i: number) => (en ? `#${i} count` : `第 ${i} 名人數`),
    rank: (i: number) => (en ? `#${i}` : `第 ${i} 名`),
    axis: (label: string) => (en ? `${label} (0–100)` : `${label}（0–100）`),
    points: (i: number) => (en ? `${i} pt` : `${i} 分`),
    colon: en ? ': ' : '：',
    people: en ? 'Participants' : '參與者',
  });
}
