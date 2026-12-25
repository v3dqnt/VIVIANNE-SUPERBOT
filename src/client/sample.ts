import { OPEN_MS } from '../logic/approvals';
import type { ActivityItem, CallApproval, Client, Message } from './types';

/** Made-up data, in memory. It follows the bot's rules: connector tools only, nothing unasked at night. */
export function sampleClient(now: () => number = Date.now, pieceMs = 60): Client {
  const yesterday = (hour: number) => {
    const d = new Date(now());
    d.setDate(d.getDate() - 1);
    d.setHours(hour, 0, 0, 0);
    return d.getTime();
  };
  const messages: Message[] = [
    { id: 's1', from: 'you', text: 'Keep an eye on the failing tests in you/demo.', at: yesterday(10) },
    { id: 's2', from: 'bot', text: 'I will. I ask before I change anything.', at: yesterday(10) },
    { id: 's3', from: 'bot', text: 'One test fails on main: the date test. I have a fix on a branch.', at: yesterday(15) },
  ];
  const items: ActivityItem[] = [
    { id: 'a1', at: now(), title: 'Watching you/demo', detail: 'Checks run without the model until something changes.', state: 'running' },
    { id: 'a2', at: yesterday(15), title: 'Fix for the date test', detail: 'Waiting for you to allow a pull request.', state: 'waiting' },
    { id: 'a3', at: yesterday(11), title: 'Read 4 open issues', detail: 'Nothing needed you.', state: 'done' },
  ];
  let open: CallApproval[] = [
    {
      kind: 'call',
      id: '1',
      tool: 'mcp__github__create_pull_request',
      args: { repo: 'you/demo', title: 'Fix flaky date test', head: 'bot/fix-date-test', base: 'main' },
      why: 'The date test fails on main. This opens the fix for review.',
      askedAt: now() - 60 * 60 * 1000,
    },
    {
      kind: 'call',
      id: '2',
      tool: 'mcp__github__delete_branch',
      args: { repo: 'you/demo', branch: 'bot/old-experiment' },
      why: 'This branch has had no commits for a long time.',
      askedAt: now() - 2 * 60 * 60 * 1000,
    },
  ];

  return {
    live: new Set(),
    account: async () => null,
    signOut: async () => {},
    conversations: async () => [],
    conversation: async () => {
      throw new Error('Sign in to read your conversations.');
    },
    health: async () => null,
    history: async () => messages,
    follow: async () => {},
    stop: async () => {},
    newChat: () => {},
    fetchFile: async () => {
      throw new Error('Sign in to get files.');
    },
    machines: async () => [],
    forgetMachine: async () => {},
    paired: async () => false,
    pair: async () => {
      throw new Error('Sign in first.');
    },
    unpair: async () => {},
    async send(what, tell) {
      const reply =
        'voice' in what
          ? 'I have your voice note. This is sample data, so it stays on your phone and nothing listens to it.'
          : 'This is a sample reply. The app cannot reach your bot yet, so nothing was run.';
      let text = '';
      for (const piece of reply.match(/\S+\s*/g) ?? []) {
        if (pieceMs) await new Promise((done) => setTimeout(done, pieceMs));
        tell({ text: (text += piece) });
      }
    },
    activity: async () => ({ status: { name: 'Superbot', paused: false, steps: { used: 12, cap: 40 } }, items: items.map((i) => ({ ...i })) }),
    approvals: async () => open.filter((a) => now() - a.askedAt <= OPEN_MS),
    async decide(id, say) {
      const found = open.find((a) => a.id === id);
      if (!found || now() - found.askedAt > OPEN_MS) throw new Error('That question is no longer open.');
      open = open.filter((a) => a.id !== id);
      const asked = items.find((i) => i.state === 'waiting');
      if (id !== '1' || !asked) return;
      asked.state = 'done';
      asked.at = now();
      asked.detail = say !== 'refuse' ? 'You allowed the pull request.' : 'You refused the pull request.';
    },
  };
}
