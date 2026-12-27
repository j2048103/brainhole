import type { DirectoryDO } from './directory';
import type { RoomDO } from './room';

export interface Env {
  ROOM: DurableObjectNamespace<RoomDO>;
  DIRECTORY: DurableObjectNamespace<DirectoryDO>;
  ASSETS: Fetcher;
  /** 簽發各種憑證與講師 session 用的長隨機字串 */
  TOKEN_SECRET: string;
  /** Google OAuth 用戶端（授權重新導向 URI：https://你的網址/api/auth/callback） */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** 擁有者 Email（逗號分隔）：永遠在白名單內，並可管理白名單 */
  OWNER_EMAILS?: string;
  /**
   * 講師通行碼：沒有設定 Google 登入的網站用這個（分享版的預設登入方式）。
   * 知道通行碼的人共用同一個講師帳號，也是擁有者。設定了 Google 登入後這個就失效。
   */
  TEACHER_KEY?: string;
  /** 'off' = 體驗入口預設關閉（分享版）；擁有者可以在管理頁打開 */
  DEMO_DEFAULT?: string;
  /** 只在本機開發與 CI 設為 1：允許不經 Google 直接用 Email 登入 */
  DEV_LOGIN?: string;
  /** 壓測專用金鑰：部署流程從 CLOUDFLARE_API_TOKEN 推導，沒設定時壓測登入關閉 */
  LOADTEST_KEY?: string;
  /** 分享版：安裝時取的網站名字（安裝精靈填的） */
  KIT_NAME?: string;
  /** 只在本機測試（DEV_LOGIN=1）有效：假的 Google 伺服器網址 */
  GOOGLE_MOCK?: string;
}
