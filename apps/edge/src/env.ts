import type { DirectoryDO } from './directory';
import type { RoomDO } from './room';

export interface Env {
  ROOM: DurableObjectNamespace<RoomDO>;
  DIRECTORY: DurableObjectNamespace<DirectoryDO>;
  ASSETS: Fetcher;
  /** 簽發各種憑證與講師 session 用的長隨機字串 */
  TOKEN_SECRET: string;
  /** Google OAuth 用戶端（授權重新導向 URI：https://irs.winnie.tw/api/auth/callback） */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** 擁有者 Email（逗號分隔）：永遠在白名單內，並可管理白名單 */
  OWNER_EMAILS?: string;
  /** 只在本機開發與 CI 設為 1：允許不經 Google 直接用 Email 登入 */
  DEV_LOGIN?: string;
  /** 壓測專用金鑰：部署流程從 CLOUDFLARE_API_TOKEN 推導，沒設定時壓測登入關閉 */
  LOADTEST_KEY?: string;
  /** 只在本機測試（DEV_LOGIN=1）有效：假的 Google 伺服器網址 */
  GOOGLE_MOCK?: string;
}
