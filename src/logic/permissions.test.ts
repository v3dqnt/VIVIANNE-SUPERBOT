import { grouped } from './permissions';

test('tools are listed by app, with what each may do, and one taken away says so', () => {
  const tools = { read: ['mcp__gmail__GMAIL_FETCH_EMAILS', 'mcp__slack__SLACK_LIST_CHANNELS'], act: ['mcp__gmail__GMAIL_DELETE_MESSAGE', 'mcp__todoist__TODOIST_CREATE_TASK'] };
  expect(grouped(tools, ['mcp__slack__SLACK_SEND_MESSAGE'], true)).toEqual([
    { app: 'Gmail', tools: [{ tool: 'mcp__gmail__GMAIL_DELETE_MESSAGE', name: 'Delete message', may: 'asks' }, { tool: 'mcp__gmail__GMAIL_FETCH_EMAILS', name: 'Fetch emails', may: 'reads' }] },
    { app: 'Slack', tools: [{ tool: 'mcp__slack__SLACK_LIST_CHANNELS', name: 'List channels', may: 'reads' }, { tool: 'mcp__slack__SLACK_SEND_MESSAGE', name: 'Send message', may: 'off' }] },
    { app: 'Todoist', tools: [{ tool: 'mcp__todoist__TODOIST_CREATE_TASK', name: 'Create task', may: 'acts' }] },
  ]);
});

test('without Act by itself, everything that changes something asks first', () => {
  expect(grouped({ read: [], act: ['mcp__todoist__TODOIST_CREATE_TASK'] }, [], false)[0]!.tools[0]!.may).toBe('asks');
});

test('one taken away is shown once, as taken away', () => {
  expect(grouped({ read: ['mcp__gmail__GMAIL_FETCH_EMAILS'], act: [] }, ['mcp__gmail__GMAIL_FETCH_EMAILS'], true)).toEqual([{ app: 'Gmail', tools: [{ tool: 'mcp__gmail__GMAIL_FETCH_EMAILS', name: 'Fetch emails', may: 'off' }] }]);
});
