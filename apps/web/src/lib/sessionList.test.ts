import { describe, expect, it } from 'vitest';
import type { SessionRow } from '@irs/shared';
import { countByStatus, filterSessions, matchQuery } from './sessionList';

const row = (p: Partial<SessionRow>): SessionRow => ({
  id: p.id ?? Math.random().toString(36).slice(2),
  title: 'x',
  code: 'ABC123',
  mode: 'anonymous',
  status: 'ended',
  createdAt: 0,
  updatedAt: 0,
  participants: 0,
  role: 'owner',
  ...p,
});

const list = [
  row({
    id: 'a',
    title: '11/28 教師研習',
    code: 'B577DF',
    status: 'ended',
    createdAt: 1,
    updatedAt: 50,
    participants: 30,
  }),
  row({
    id: 'b',
    title: '數學科 共備',
    code: 'K2M9QX',
    status: 'live',
    createdAt: 2,
    updatedAt: 10,
    participants: 5,
  }),
  row({
    id: 'c',
    title: 'Apple 工作坊',
    code: 'Z9Z9Z9',
    status: 'archived',
    createdAt: 3,
    updatedAt: 90,
    participants: 80,
  }),
  row({
    id: 'd',
    title: '國文科研習',
    code: 'P0P0P0',
    status: 'ended',
    createdAt: 4,
    updatedAt: 20,
    participants: 12,
  }),
];
const ids = (l: SessionRow[]) => l.map((s) => s.id).join('');

describe('我的場次：搜尋', () => {
  it('名稱或加入碼都找得到，不分大小寫與全半形', () => {
    expect(matchQuery(list[0]!, '研習')).toBe(true);
    expect(matchQuery(list[0]!, 'b577')).toBe(true);
    expect(matchQuery(list[2]!, 'ａｐｐｌｅ')).toBe(true);
    expect(matchQuery(list[1]!, '研習')).toBe(false);
  });
  it('多個關鍵字要全部符合', () => {
    expect(ids(filterSessions(list, 'all', '研習 國文', 'recent'))).toBe('d');
  });
});

describe('我的場次：篩選與排序', () => {
  it('「全部」不含已封存，進行中排最前', () => {
    expect(ids(filterSessions(list, 'all', '', 'recent'))).toBe('bad');
  });
  it('只看已封存', () => {
    expect(ids(filterSessions(list, 'archived', '', 'recent'))).toBe('c');
  });
  it('依建立日期、名稱、學員數排序', () => {
    expect(ids(filterSessions(list, 'ended', '', 'created'))).toBe('da');
    expect(ids(filterSessions(list, 'ended', '', 'people'))).toBe('ad');
    expect(ids(filterSessions(list, 'all', '', 'title'))[0]).toBe('b');
  });
  it('各狀態數量', () => {
    expect(countByStatus(list)).toEqual({ all: 3, live: 1, ended: 2, archived: 1 });
  });
});
