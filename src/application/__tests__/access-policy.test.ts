import { describe, expect, it } from 'vitest';
import { applyAccessPolicy, isAllowed, PERSONAL_ENGAGEMENT } from '../access-policy';
import type { BoundedContext, UseCase } from '../use-case';

function stub(name: string, context: BoundedContext, kind: 'query' | 'command'): UseCase {
  return { name, context, kind } as unknown as UseCase;
}

const ALL = [
  stub('login_start', 'identity', 'command'),
  stub('auth_status', 'identity', 'query'),
  stub('get_price_history', 'market-data', 'query'),
  stub('get_account_summary', 'portfolio', 'query'),
  stub('get_watchlists', 'engagement', 'query'),
  stub('create_watchlist', 'engagement', 'command'),
  stub('get_notifications', 'engagement', 'query'),
  stub('mark_notifications_read', 'engagement', 'command'),
];
const names = (list: UseCase[]) => list.map((u) => u.name);

describe('access policy', () => {
  it('privacy mode keeps login, market data, watchlists and alerts', () => {
    expect(names(applyAccessPolicy(ALL, { accountAccess: false, allowWrites: true }))).toEqual([
      'login_start',
      'auth_status',
      'get_price_history',
      'get_watchlists',
      'create_watchlist',
    ]);
  });

  it('the write lock keeps login and every query', () => {
    expect(names(applyAccessPolicy(ALL, { accountAccess: true, allowWrites: false }))).toEqual([
      'login_start',
      'auth_status',
      'get_price_history',
      'get_account_summary',
      'get_watchlists',
      'get_notifications',
    ]);
  });

  it('both switches together keep login, market data and watchlist reads', () => {
    expect(names(applyAccessPolicy(ALL, { accountAccess: false, allowWrites: false }))).toEqual([
      'login_start',
      'auth_status',
      'get_price_history',
      'get_watchlists',
    ]);
  });

  it('account access with writes keeps the full list', () => {
    expect(applyAccessPolicy(ALL, { accountAccess: true, allowWrites: true })).toHaveLength(ALL.length);
  });

  it('never removes login commands', () => {
    const locked = { accountAccess: false, allowWrites: false };
    expect(isAllowed(stub('login_complete', 'identity', 'command'), locked)).toBe(true);
    expect(isAllowed(stub('logout', 'identity', 'command'), locked)).toBe(true);
  });

  it('lists the personal engagement use cases', () => {
    expect([...PERSONAL_ENGAGEMENT].sort()).toEqual(['get_notifications', 'mark_notifications_read']);
  });
});
