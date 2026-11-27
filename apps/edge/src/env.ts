import type { RoomDO } from './room';

export interface Env {
  ROOM: DurableObjectNamespace<RoomDO>;
  ASSETS: Fetcher;
  TOKEN_SECRET: string;
  ADMIN_KEY: string;
}
