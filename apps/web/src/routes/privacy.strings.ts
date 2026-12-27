/** 隱私權說明（只有打開 /privacy 才下載）。改了存資料的方式，這裡要一起改，並更新日期。 */
import { lang } from '../lib/i18n';

interface Section {
  title: string;
  items: string[];
}

const zh = {
  title: '隱私權說明',
  updated: '最後更新：2026 年 12 月 28 日',
  lead: (brand: string) =>
    `${brand}是研習和上課用的互動工具。我們只存活動需要的資料，不賣資料、不放廣告，也不拿來訓練 AI。`,
  sections: [
    {
      title: '我們存哪些資料',
      items: [
        '學員：不需要帳號。只存自己填的姓名（匿名場次是系統給的代號）、作答、提問、便利貼，以及上傳的照片和連結。',
        '講師：用 Google 登入時，存 Google 帳號的 Email、姓名和帳號代碼，用來確認身分。',
        '講師建立的場次、題目、範本和課程資料。',
        '瀏覽器裡會存登入狀態和加入紀錄，讓你重新整理後不用再登入一次。',
      ],
    },
    {
      title: '誰看得到',
      items: [
        '場次裡的內容，該場講師和共同講師看得到；講師投影或公開的結果，學員也看得到。',
        '知道檔案網址的人就能打開那張照片，請不要上傳不想讓別人看到的內容。',
      ],
    },
    {
      title: '資料放在哪裡',
      items: [
        '網站和資料放在 Cloudflare 的伺服器。Cloudflare 會處理連線資訊（例如 IP 位址）來提供服務和防止攻擊。',
        '網站主人可以連接自己的 Google 雲端硬碟，存放上傳的照片和檔案。這些檔案不會公開分享，由網站代為讀取。',
      ],
    },
    {
      title: 'Google 帳號資料',
      items: [
        '一般講師登入時，只取得 Email、姓名等基本資料，不會要求雲端硬碟權限。',
        '只有網站主人會被要求雲端硬碟權限（drive.file）。網站只能存取它自己建立的檔案，看不到硬碟裡的其他東西。主人可以隨時在後台管理中斷連接。',
        '我們使用和轉移從 Google API 取得的資料時，遵守 Google API 服務使用者資料政策，包括「有限使用」的規定。',
      ],
    },
    {
      title: '保存與刪除',
      items: [
        '場次資料會保存到講師刪除為止。刪除場次會永久刪掉作答和檔案，包括雲端硬碟上的那份；看過的圖片可能在快取裡再留一段時間。',
        '體驗入口的資料在 24 小時後自動刪除。',
        '學員想刪除自己的資料，請聯絡該場講師。講師想刪除帳號資料，請聯絡網站主人。',
      ],
    },
  ] as Section[],
  policy: 'Google API 服務使用者資料政策',
};

const en: typeof zh = {
  title: 'Privacy',
  updated: 'Last updated: December 28, 2026',
  lead: (brand) =>
    `${brand} is an interactive tool for workshops and classes. We only store what the activities need. We don’t sell data, show ads or use it to train AI.`,
  sections: [
    {
      title: 'What we store',
      items: [
        'Participants: no account needed. We store the name you enter (or an assigned alias in anonymous sessions), your responses, questions and sticky notes, and any photos and links you upload.',
        'Hosts: when you sign in with Google, we store your Google account’s email, name and account ID to confirm who you are.',
        'Sessions, questions, templates and course materials created by hosts.',
        'Your browser keeps your sign-in and joined sessions, so you don’t have to sign in again after a refresh.',
      ],
    },
    {
      title: 'Who can see it',
      items: [
        'The host and co-hosts of a session can see its content. Participants can also see results the host presents or shares.',
        'Anyone who has a photo’s web address can open it, so please don’t upload anything you want to keep private.',
      ],
    },
    {
      title: 'Where it’s kept',
      items: [
        'The site and its data are hosted on Cloudflare. Cloudflare processes connection information, such as IP addresses, to run the service and prevent attacks.',
        'The site owner can connect their own Google Drive to hold uploaded photos and files. Those files aren’t shared publicly; the site reads them on your behalf.',
      ],
    },
    {
      title: 'Google account data',
      items: [
        'When hosts sign in, we only receive basic details such as email and name. Hosts are never asked for Drive access.',
        'Only the site owner is asked for Drive access (drive.file). The site can only reach files it created and can’t see anything else in the Drive. The owner can disconnect at any time on the Admin page.',
        'Our use and transfer of information received from Google APIs follows the Google API Services User Data Policy, including the Limited Use requirements.',
      ],
    },
    {
      title: 'Keeping and deleting data',
      items: [
        'Session data is kept until the host deletes it. Deleting a session permanently deletes its responses and files, including copies in Google Drive. Images that were viewed may stay in caches for a while.',
        'Demo data is deleted automatically after 24 hours.',
        'To delete your data as a participant, contact the host of that session. Hosts can contact the site owner to delete their account data.',
      ],
    },
  ],
  policy: 'Google API Services User Data Policy',
};

export const ps = lang === 'en' ? en : zh;
