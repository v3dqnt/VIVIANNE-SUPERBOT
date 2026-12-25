import { argRows, destructive, OPEN_MS, press, type Step, timeLeft, toolTitle } from './approvals';

const at = { destructive: true, askedAt: 0, now: 1, mayApprove: true };

test('only clearly additive tools skip the second step', () => {
  expect(destructive('mcp__github__create_pull_request', {})).toBe(false);
  expect(destructive('mcp__github__add_issue_comment', {})).toBe(false);
  for (const tool of ['mcp__github__delete_branch', 'mcp__github__mergePullRequest', 'mcp__github__create_or_update_file', 'mcp__x__frobnicate', 'mcp__x__', '']) {
    expect([tool, destructive(tool, {})]).toEqual([tool, true]);
  }
  expect(destructive('mcp__github__create_branch', { options: { force: true } })).toBe(true);
  expect(destructive('mcp__github__create_branch', { force: false })).toBe(false);
  expect(destructive('mcp__x__create_file', { mode: 'overwrite' })).toBe(true);
  expect(destructive('mcp__x__add_item', { action: 'delete' })).toBe(true);
  expect(destructive('mcp__x__create_issue', { title: 'delete is broken' })).toBe(false);
});

test('a destructive call needs allow and then confirm', () => {
  expect(press('asking', 'confirm', at)).toBe('asking');
  expect(press('asking', 'allow', at)).toBe('confirming');
  expect(press('confirming', 'allow', at)).toBe('confirming');
  expect(press('confirming', 'cancel', at)).toBe('asking');
  expect(press('confirming', 'confirm', at)).toBe('allowed');
  expect(press('asking', 'allow', { ...at, destructive: false })).toBe('allowed');
});

test('refusing always works, allowing only when this phone may', () => {
  const off = { ...at, mayApprove: false };
  expect(press('asking', 'allow', off)).toBe('asking');
  expect(press('confirming', 'confirm', off)).toBe('confirming');
  expect(press('asking', 'refuse', off)).toBe('refused');
});

test('an answer counts once, and not after a day', () => {
  for (const done of ['allowed', 'refused', 'expired'] as Step[]) {
    expect(press(done, 'allow', at)).toBe(done);
    expect(press(done, 'confirm', at)).toBe(done);
  }
  const late = { ...at, now: OPEN_MS + 1 };
  expect(press('confirming', 'confirm', late)).toBe('expired');
  expect(press('asking', 'refuse', late)).toBe('expired');
});

test('arguments are shown whole, and none can pass for something else', () => {
  expect(argRows({ repo: 'you/demo', n: 3, on: true })).toEqual([['repo', 'you/demo'], ['n', '3'], ['on', 'true']]);
  expect(argRows({ a: '3', b: 'true', c: '', d: ' x', e: '["x"]', f: 'a\nforce: true' }).map(([, v]) => v)).toEqual([
    '"3"', '"true"', '""', '" x"', '"[\\"x\\"]"', '"a\\nforce: true"',
  ]);
  expect(argRows({ 'a\nrepo': 1 })).toEqual([['"a\\nrepo"', '1']]);
  expect(argRows({ branch: 'a\u202Eb' })).toEqual([['branch', 'a\\u202eb']]);
  expect(argRows({ o: { force: true } })[0]?.[1]).toContain('"force": true');
  expect(argRows({})).toEqual([]);
  expect(argRows(null)).toEqual([['arguments', 'null']]);
});

test('a tool has a plain title, and odd names are shown as they are', () => {
  expect(toolTitle('mcp__github__delete_branch')).toEqual({ what: 'Delete branch', where: 'github' });
  expect(toolTitle('odd\u202Ename')).toEqual({ what: 'odd\\u202ename', where: null });
});

test('time left is never rounded up past the end', () => {
  expect(timeLeft(0, OPEN_MS - 90 * 60_000)).toBe('1 h left');
  expect(timeLeft(0, OPEN_MS - 30_000)).toBe('1 min left');
  expect(timeLeft(0, OPEN_MS)).toBeNull();
});
