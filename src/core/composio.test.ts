import { COMMON, composio, shelf } from './composio';

test('every call goes to the account, and none carries a key', async () => {
  const asked: unknown[] = [];
  const apps = composio((async (...call: unknown[]) => {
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
  const none = composio((async () => Promise.reject(Object.assign(new Error('no'), { status: 503 }))) as never);
  await expect(none.apps('')).rejects.toThrow('not available right now');
  const odd = composio((async () => ({ url: 'http://x' })) as never);
  await expect(odd.link('gmail')).rejects.toThrow('could not be connected');
});

test('common apps are offered until they are connected, and each app is there once', () => {
  const { connected, common } = shelf([
    { slug: 'gmail', name: 'Gmail', connected: true, own: true },
    { slug: 'rare', name: 'Rare', connected: true, own: true },
    { slug: 'slack', name: 'Slack', connected: false, own: false },
    { slug: 'weather', name: 'Weather', connected: true, own: false },
  ]);
  expect(connected.map((a) => a.slug)).toEqual(['gmail', 'rare']);
  expect(common.map((a) => a.slug)).toEqual(COMMON.map(([slug]) => slug).filter((s) => s !== 'gmail'));
});
