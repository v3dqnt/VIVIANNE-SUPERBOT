import { composio, throughAccount } from './composio';

const ACCOUNTS = [
  { id: 'theirs', user_id: 'somebody', toolkit: { slug: 'gmail' } },
  { id: 'mine', user_id: 'me', toolkit: { slug: 'gmail' } },
  { id: 'drive', user_id: 'me', toolkit: { slug: 'drive' } },
];

test('with a key of their own, rights are one session each and only their own connection is let go of', async () => {
  const asked: string[] = [];
  const get = (async (url: string, init: RequestInit) => {
    const path = url.split('/api/v3.1')[1]!;
    asked.push(`${init.method} ${path}`);
    const body =
      path === '/tool_router/session' ? { session_id: `s${asked.length}` }
      : path.includes('/execute') ? { result_type: 'completed', data: { ok: 1 } }
      : path.startsWith('/connected_accounts?') ? { items: ACCOUNTS }
      : {};
    return { ok: true, status: 200, json: async () => body };
  }) as unknown as typeof fetch;
  const apps = composio({ key: 'k', user: 'me', fetch: get });
  await apps.run('look', 'GMAIL_FETCH_EMAILS', {});
  expect(await apps.run('look', 'GMAIL_FETCH_EMAILS', {})).toEqual({ ok: true, text: '{"ok":1}' });
  expect(asked).toEqual(['POST /tool_router/session', 'POST /tool_router/session/s1/execute', 'POST /tool_router/session/s1/execute']);
  await apps.disconnect('gmail');
  expect(asked.filter((a) => a.startsWith('DELETE'))).toEqual(['DELETE /connected_accounts/mine']);
});

test('through the account the same calls go to the service, and one without apps says what to do', async () => {
  const asked: unknown[] = [];
  const apps = throughAccount((async (...call: unknown[]) => {
    asked.push(call.slice(0, 3));
    return { ok: true, text: 't', url: 'https://x', apps: [] };
  }) as never);
  await apps.find('mail');
  await apps.run('act', 'A_B', { x: 1 });
  await apps.apps(' my mail ');
  await apps.disconnect('gmail');
  expect(asked).toEqual([
    ['POST', '/v1/apps/find', { want: 'mail' }],
    ['POST', '/v1/apps/run', { right: 'act', tool: 'A_B', args: { x: 1 } }],
    ['GET', '/v1/apps?search=my%20mail', undefined],
    ['DELETE', '/v1/apps/gmail', undefined],
  ]);
  const none = throughAccount((async () => Promise.reject(Object.assign(new Error('no'), { status: 503 }))) as never);
  await expect(none.apps('')).rejects.toThrow('Composio key of your own');
});
