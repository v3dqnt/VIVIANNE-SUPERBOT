import { card, cards, type Item, settle, shown } from './card';
import { after, deedsOf, filled } from './deeds';
import { blind, draftOf, letterCard, replaces, tells } from './drafts';
import { kindOf, toCard } from './kinds';
import { lean } from './lean';
import { dayOf, moment, span } from './moments';
import { parse, when, wordsOf } from './read';

const give = (slug: string, data: unknown, args: Record<string, unknown> = {}) => toCard(slug, args, JSON.stringify(data));
const keys = (app: string, one: ReturnType<typeof give>, n = 0) => deedsOf(app, one!.kind, one!.items[n]!).map((d) => d.key);

describe('reading what an app gave', () => {
  test('a result that was cut keeps what was whole', () => {
    expect(parse('{"a":[{"id":1,"t":"x, y"},{"id":2,"t":"cu')).toEqual({ a: [{ id: 1, t: 'x, y' }, { id: 2 }] });
    expect(parse('{"a":"he said \\"no, }\\"","b":[1,2')).toEqual({ a: 'he said "no, }"', b: [1] });
    expect(parse('not json')).toBeNull();
  });
  test('moments in each way they are written', () => {
    expect(when('1766700000.000100')?.at).toBeCloseTo(1766700000000.1, 0);
    expect(when('2026-12-26')).toEqual({ at: new Date(2026, 11, 26).getTime(), day: true });
    expect(when('2026-12-26T09:30:00.0000000Z')?.at).toBe(Date.UTC(2026, 11, 26, 9, 30));
    expect(when('soon')).toBeNull();
  });
  test('a mail written as a page becomes its words', () => {
    expect(wordsOf('<style>p{}</style><p>Hi&nbsp;Asha,</p><p>5 &lt; 6 &#128522;<br>Bye</p><img src="https://x.test/t.gif">')).toBe('Hi Asha,\n5 < 6 😊\nBye');
  });
});

describe('cards from apps', () => {
  test('mail from Gmail, and what can be done with it', () => {
    const one = give('GMAIL_FETCH_EMAILS', { messages: [{ messageId: 'm1', threadId: 't1', sender: 'Asha Rao <asha@x.test>', subject: 'Lease', messageText: '<b>Please sign</b>', messageTimestamp: '2026-12-26T04:00:00Z', labelIds: ['INBOX', 'UNREAD'], attachmentList: [{}] }] });
    expect(one).toMatchObject({ kind: 'mail', app: 'gmail', items: [{ title: 'Lease', from: 'Asha Rao <asha@x.test>', text: 'Please sign', fresh: true, facts: ['1 file'], url: 'https://mail.google.com/mail/u/0/#all/t1', ids: { message: 'm1', thread: 't1', address: 'asha@x.test' } }] });
    expect(keys('gmail', one)).toEqual(['reply', 'archive', 'more']);
  });
  test('mail from Outlook', () => {
    const one = give('OUTLOOK_LIST_MESSAGES', { value: [{ id: 'A1', subject: 'Hi', from: { emailAddress: { name: 'Ben', address: 'ben@x.test' } }, bodyPreview: 'Hello', receivedDateTime: '2026-12-26T04:00:00Z', isRead: false }] });
    expect(one?.items[0]).toMatchObject({ title: 'Hi', from: 'Ben', fresh: true, ids: { address: 'ben@x.test' } });
  });
  test('a pull request is one thing, whatever lists it holds', () => {
    const pr = { number: 12, title: 'Fix login', state: 'open', labels: [{ id: 1, name: 'bug', title: 'x', number: 3 }], html_url: 'https://github.com/a/b/pull/12', user: { login: 'asha' }, additions: 10, deletions: 2, changed_files: 3, head: { ref: 'fix', sha: 'abc123' }, base: { ref: 'main' } };
    const one = give('GITHUB_GET_A_PULL_REQUEST', pr);
    expect(one?.items).toHaveLength(1);
    expect(one?.items[0]).toMatchObject({ title: 'Fix login', from: 'asha', state: 'Open', facts: ['+10 −2', '3 files', 'fix → main'], ids: { owner: 'a', repo: 'b', number: '12', sha: 'abc123' } });
    expect(keys('github', one)).toEqual(['approve', 'merge', 'comment', 'changes']);
    const merge = deedsOf('github', 'pull', one!.items[0]!)[1]!;
    expect([merge.how, merge.args]).toEqual(['hold', { owner: 'a', repo: 'b', pull_number: 12, sha: 'abc123' }]);
    // What was not looked at closely can only be looked at, and what is over cannot be merged.
    expect(keys('github', give('GITHUB_LIST_PULL_REQUESTS', [{ ...pr, head: undefined }]))).toEqual(['more']);
    expect(keys('github', give('GITHUB_GET_A_PULL_REQUEST', { ...pr, merged: true }))).toEqual([]);
    expect(keys('github', give('GITHUB_GET_A_PULL_REQUEST', { ...pr, draft: true }))).not.toContain('merge');
  });
  test('a search that found only pull requests shows them as such', () => {
    const found = { number: 3, title: 'T', html_url: 'https://github.com/a/b/pull/3', pull_request: { url: 'x' }, state: 'open' };
    expect(give('GITHUB_SEARCH_ISSUES_AND_PULL_REQUESTS', { items: [found] })?.kind).toBe('pull');
    expect(give('GITHUB_SEARCH_ISSUES_AND_PULL_REQUESTS', { items: [found, { number: 4, title: 'I', html_url: 'https://github.com/a/b/issues/4', state: 'open' }] })?.kind).toBe('issue');
  });
  test('commits', () => {
    expect(give('GITHUB_LIST_COMMITS', [{ sha: '0123456789', commit: { message: 'Fix it\n\nBecause.', author: { name: 'Asha', date: '2026-12-01T00:00:00Z' } }, parents: [{ sha: 'x' }] }], { owner: 'a', repo: 'b' })?.items).toMatchObject([{ title: 'Fix it', text: 'Because.', from: 'Asha', facts: ['0123456'], ids: { owner: 'a' } }]);
  });
  test('events, with an all-day one ending on its last day', () => {
    const one = give('GOOGLECALENDAR_EVENTS_LIST', { summary: 'My calendar', items: [{ id: 'e1', summary: 'Trip', start: { date: '2026-12-28' }, end: { date: '2026-12-30' }, location: 'Hampi', attendees: [{}, {}] }, { id: 'e2', summary: 'Call', start: { dateTime: '2026-12-28T10:00:00+05:30' }, hangoutLink: 'https://meet.google.com/abc' }] });
    expect(one?.items).toMatchObject([{ title: 'Trip', day: true, until: new Date(2026, 11, 29).getTime(), place: 'Hampi', facts: ['2 people'] }, { title: 'Call', ids: { join: 'https://meet.google.com/abc' } }]);
  });
  test.each([
    ['SLACK_FETCH_CONVERSATION_HISTORY', { messages: [{ ts: '1766700000.0001', user: 'U1', text: 'Hello', reply_count: 2 }] }, { channel: 'C1' }, { title: 'U1', text: 'Hello', facts: ['2 replies'], ids: { channel: 'C1', thread: '1766700000.0001' } }],
    ['SLACK_SEARCH_MESSAGES', { messages: { total: 1, matches: [{ ts: '1766700000.0001', username: 'ben', text: 'Hi', channel: { id: 'C2', name: 'team' }, permalink: 'https://x.slack.com/1' }] } }, {}, { title: 'ben', from: '#team', url: 'https://x.slack.com/1' }],
    ['NOTION_SEARCH_NOTION_PAGE', { results: [{ object: 'page', id: 'p1', url: 'https://notion.so/p1', properties: { Status: { type: 'status', status: { name: 'Doing' } }, Name: { type: 'title', title: [{ plain_text: 'Plan ' }, { plain_text: 'B' }] } } }] }, {}, { title: 'Plan B', facts: ['Status: Doing'], ids: { page: 'p1' } }],
    ['GOOGLEDRIVE_FIND_FILE', { files: [{ id: 'f1', name: 'Budget', mimeType: 'application/vnd.google-apps.spreadsheet', owners: [{ displayName: 'Asha' }] }] }, {}, { title: 'Budget', from: 'Asha', facts: ['Google Sheet'], url: 'https://drive.google.com/open?id=f1' }],
    ['GOOGLETASKS_LIST_TASKS', { items: [{ id: 't1', title: 'Milk', status: 'needsAction', due: '2026-12-27T00:00:00.000Z' }] }, { tasklist_id: 'L' }, { title: 'Milk', ids: { task: 't1', list: 'L' } }],
    ['TODOIST_GET_ALL_TASKS', { results: [{ id: '9', content: 'Milk', due: { date: '2026-12-27' } }] }, {}, { title: 'Milk', day: true }],
    ['LINEAR_LIST_LINEAR_ISSUES', { issues: { nodes: [{ id: 'u', identifier: 'ENG-1', title: 'Bug', state: { name: 'In Progress' }, assignee: { name: 'Ben' } }] } }, {}, { title: 'Bug', state: 'In Progress', from: 'Ben', ids: { number: 'ENG-1', issue: 'u' } }],
    ['JIRA_SEARCH_ISSUES', { issues: [{ key: 'P-1', id: '1', fields: { summary: 'Bug', status: { name: 'Done' } } }] }, {}, { title: 'Bug', state: 'Done', done: true }],
    ['TRELLO_GET_BOARDS_CARDS_BY_ID_BOARD', [{ id: 'c', name: 'Card', shortUrl: 'https://trello.com/c/1', due: null }], {}, { title: 'Card', ids: { task: 'c' } }],
    ['ASANA_GET_TASKS_FROM_A_PROJECT', { data: [{ gid: '5', name: 'Write', completed: false }] }, {}, { title: 'Write' }],
    ['YOUTUBE_SEARCH_YOU_TUBE', { items: [{ id: { videoId: 'v' }, snippet: { title: 'How &amp; why', channelTitle: 'C', thumbnails: { medium: { url: 'https://i.ytimg.com/vi/v/m.jpg' } } } }] }, {}, { title: 'How & why', from: 'C', url: 'https://www.youtube.com/watch?v=v', picture: 'https://i.ytimg.com/vi/v/m.jpg' }],
    ['SPOTIFY_SEARCH_FOR_ITEM', { tracks: { items: [{ name: 'Song', uri: 'spotify:track:1', artists: [{ name: 'A' }, { name: 'B' }], external_urls: { spotify: 'https://open.spotify.com/track/1' } }] } }, {}, { title: 'Song', from: 'A, B' }],
    ['GOOGLECONTACTS_SEARCH_CONTACTS', { results: [{ person: { names: [{ displayName: 'Asha' }], phoneNumbers: [{ value: '+91 1' }] } }] }, {}, { title: 'Asha', facts: ['+91 1'] }],
    ['HUBSPOT_SEARCH_CONTACTS_BY_CRITERIA', { results: [{ id: '1', properties: { firstname: 'Asha', lastname: 'Rao', email: 'a@x.test' } }] }, {}, { title: 'Asha Rao', facts: ['a@x.test'] }],
    ['OUTLOOK_LIST_EVENTS', { value: [{ id: 'e', subject: 'Call', start: { dateTime: '2026-12-28T10:00:00', timeZone: 'UTC' }, location: { displayName: 'Room 2' } }] }, {}, { title: 'Call', place: 'Room 2' }],
    ['CALENDLY_LIST_SCHEDULED_EVENTS', { collection: [{ uri: 'u', name: 'Intro', start_time: '2026-12-28T10:00:00Z', status: 'active' }] }, {}, { title: 'Intro' }],
    ['REDDIT_SEARCH_ACROSS_SUBREDDITS', { posts: [{ data: { id: 'z', title: 'Ask', selftext: 'Q', permalink: '/r/a/1', subreddit_name_prefixed: 'r/a' } }] }, {}, { title: 'Ask', from: 'r/a', url: 'https://www.reddit.com/r/a/1' }],
    ['GOOGLE_MAPS_TEXT_SEARCH', { places: [{ displayName: { text: 'Cafe' }, formattedAddress: '1 Road', location: { latitude: 1, longitude: 2 } }] }, {}, { title: 'Cafe', facts: ['1 Road'] }],
    ['STRIPE_LIST_INVOICES', { data: [{ id: 'in_1', description: 'December', status: 'paid' }] }, {}, { title: 'December', state: 'Paid' }],
  ])('%s', (slug, data, args, wanted) => {
    expect(give(slug, data, args)?.items[0]).toMatchObject(wanted);
  });
  test('Google’s places are never put on another map', () => {
    const one = give('GOOGLE_MAPS_TEXT_SEARCH', { places: [{ displayName: { text: 'Cafe' }, formattedAddress: '1 Road', location: { latitude: 1, longitude: 2 } }] });
    expect(one?.kind).toBe('record');
    expect(one?.items[0]?.lat).toBeUndefined();
    expect(one?.items[0]?.url).toContain('google.com/maps');
  });
  test('sheets and bases as tables', () => {
    expect(give('GOOGLESHEETS_VALUES_GET', { range: 'A1:B2', values: [['Name', 'Sum'], ['Tea', 20]] })?.rows).toEqual([['Name', 'Sum'], ['Tea', '20']]);
    expect(give('AIRTABLE_LIST_RECORDS', { records: [{ id: 'r', fields: { Name: 'Tea', Bought: true } }] })?.rows).toEqual([['Name', 'Bought'], ['Tea', 'Yes']]);
  });
  test('what is only a step on the way is a plain list', () => {
    expect([kindOf('GMAIL_LIST_LABELS'), kindOf('SLACK_LIST_ALL_CHANNELS'), kindOf('GOOGLETASKS_LIST_TASK_LISTS')]).toEqual(['record', 'record', 'record']);
  });
  test('nothing found makes no card', () => {
    expect(give('GMAIL_FETCH_EMAILS', { messages: [], nextPageToken: '' })).toBeNull();
  });
});

describe('what a card may hold', () => {
  test('only safe links, only known pictures, and no letters that turn text around', () => {
    const one = card({ kind: 'mail', app: 'gmail', items: [{ title: 'a\u202eb', url: 'javascript:alert(1)', picture: 'https://tracker.test/x.gif', lat: 999, ids: { a: 1, b: 'x' } }] });
    expect(one?.items).toEqual([{ title: 'ab', ids: { b: 'x' } }]);
  });
  test('what does not belong there is not read back', () => {
    expect(cards([{ kind: 'nope', app: 'x', items: [{ title: 'x' }] }, null, { kind: 'mail', app: '../x', items: [{ title: 'x' }] }, { kind: 'mail', app: 'gmail', items: [] }])).toEqual([]);
    expect(card({ kind: 'task', app: 'todoist', items: Array.from({ length: 90 }, () => ({ title: 'x' })) })?.items).toHaveLength(20);
  });
  const mail = (title: string, from = 'someone else'): Item => ({ title, from, ids: {} });
  test('what the reply speaks of comes first, and is all that is open', () => {
    const [one] = settle([{ kind: 'mail', app: 'gmail', items: [mail('Sale today'), mail('Your lease'), mail('Hello')] }], 'The one that matters is “Your lease”.');
    expect(one?.items.map((i) => i.title)).toEqual(['Your lease', 'Sale today', 'Hello']);
    expect([shown(one!, 'The one that matters is “Your lease”.'), shown(one!, 'Three new mails.')]).toEqual([1, 3]);
  });
  test('of two looks at one thing the last counts, and a list nobody speaks of is left out', () => {
    const list = { kind: 'record' as const, app: 'slack', items: [mail('general')] };
    expect(settle([{ kind: 'mail', app: 'gmail', items: [mail('Old')] }, list, { kind: 'mail', app: 'gmail', items: [mail('New')] }], 'Done.').map((c) => c.items[0]?.title)).toEqual(['New']);
    expect(settle([list], 'It is in general.')).toHaveLength(1);
  });
});

describe('drafts', () => {
  test('what speaks to people is a draft, and nothing else is', () => {
    for (const slug of ['GMAIL_SEND_EMAIL', 'GMAIL_REPLY_TO_THREAD', 'SLACK_CHAT_POST_MESSAGE', 'GITHUB_CREATE_AN_ISSUE_COMMENT', 'LINKEDIN_CREATE_LINKED_IN_POST', 'TWITTER_CREATION_OF_A_POST', 'GITHUB_CREATE_A_REVIEW_FOR_A_PULL_REQUEST']) expect([slug, tells(slug)]).toEqual([slug, true]);
    for (const slug of ['GMAIL_CREATE_EMAIL_DRAFT', 'GMAIL_FETCH_MESSAGE_BY_THREAD_ID', 'GMAIL_MOVE_TO_TRASH', 'GOOGLECALENDAR_CREATE_EVENT', 'TODOIST_CREATE_TASK', 'SLACK_DELETE_A_MESSAGE']) expect([slug, tells(slug)]).toEqual([slug, false]);
    expect([blind('GMAIL_SEND_DRAFT'), blind('OUTLOOK_SEND_DRAFT'), blind('GMAIL_SEND_EMAIL')]).toEqual([true, true, false]);
  });
  test('everything that goes out is on it, a hidden copy too', () => {
    expect(draftOf('GMAIL_SEND_EMAIL', { recipient_email: 'a@x.test', extra_recipients: ['b@x.test'], bcc: ['spy@x.test'], subject: 'Hi', body: '<p>Hello</p>', is_html: true, attachment: { name: 'x.pdf' }, user_id: 'me' })).toEqual({
      app: 'gmail', to: ['a@x.test', 'b@x.test'], cc: [], bcc: ['spy@x.test'], subject: 'Hi', body: 'Hello', rest: [['is_html', true], ['attachment', { name: 'x.pdf' }]],
    });
  });
  test('an answer shows what it answers, or says that it is not known', () => {
    const seen = [{ kind: 'mail' as const, app: 'gmail', items: [{ title: 'Lease', ids: { thread: 't1' } }] }];
    const args = { thread_id: 't1', recipient_email: 'a@x.test', message_body: 'Yes' };
    expect(draftOf('GMAIL_REPLY_TO_THREAD', args, seen)).toMatchObject({ about: { title: 'Lease' }, rest: [] });
    expect(draftOf('GMAIL_REPLY_TO_THREAD', args)).toMatchObject({ about: 'unknown', rest: [['thread_id', 't1']] });
  });
  test('one written again takes the place of the first, one to somebody else does not', () => {
    const first = { recipient_email: 'a@x.test', body: 'Hi' };
    expect(replaces('GMAIL_SEND_EMAIL', { ...first, body: 'Hello' }, first)).toBe(true);
    expect(replaces('GMAIL_SEND_EMAIL', { ...first, recipient_email: 'b@x.test' }, first)).toBe(false);
  });
  test('sent, it can be looked at and nothing more', () => {
    const one = letterCard('SLACK_SEND_MESSAGE', { channel: 'team', markdown_text: 'Hi' }, 5)!;
    expect(one.items[0]).toMatchObject({ title: 'To team', text: 'Hi', state: 'Sent' });
    expect(deedsOf('slack', 'chat', one.items[0]!)).toEqual([]);
    expect(letterCard('GMAIL_CREATE_EMAIL_DRAFT', { recipient_email: 'a', body: 'x' }, 5)?.items[0]?.state).toBe('Draft');
  });
});

test('what a button does afterwards, and where typed words go', () => {
  const item: Item = { title: 'Bug', ids: { owner: 'a', repo: 'b', number: '4' } };
  const [comment, close] = deedsOf('github', 'issue', item);
  expect(filled(comment!, 'Hi')).toEqual({ owner: 'a', repo: 'b', issue_number: 4, body: 'Hi' });
  expect(after(close!, item)).toMatchObject({ done: true, state: 'Closed', did: 'Closed' });
  expect(filled(deedsOf('notion', 'page', { title: 'P', ids: { page: 'p' } })[0]!, 'Hi')).toEqual({ parent_page_id: 'p', comment: { content: 'Hi' } });
});

test('only what was left out is filled in', () => {
  expect(lean('GMAIL_FETCH_EMAILS', { max_results: 1 })).toEqual({ max_results: 1, include_payload: false });
  expect(lean('GMAIL_SEND_EMAIL', { a: 1 })).toEqual({ a: 1 });
});

describe('what goes out is seen as it is', () => {
  const body = (args: Record<string, unknown>) => draftOf('SLACK_SEND_MESSAGE', { channel: 'C1', ...args })!;
  test('angle brackets in plain text are text', () => {
    const said = '<!channel> see <https://x.test|here> and <b>';
    expect(body({ markdown_text: said })).toMatchObject({ body: said, rest: [] });
    expect(body({ text: said, is_html: false }).body).toBe(said);
  });
  test('a page shows its words, and all of it too when it holds more than looks', () => {
    const mail = (args: Record<string, unknown>) => draftOf('GMAIL_SEND_EMAIL', { to: 'a@x.test', ...args })!;
    expect(mail({ body: '<p>Hi <b>Asha</b></p>', is_html: true })).toMatchObject({ body: 'Hi Asha', rest: [['is_html', true]] });
    for (const extra of ['<a href="https://x.test/pay">here</a>', '<img src="https://x.test/t.gif">', '<!-- hidden -->', '<style>p{}</style>', '<script>x()</script>', '<p style="color:red">x</p>']) {
      const page = `<p>Hi</p>${extra}`;
      expect(mail({ body: page, is_html: true }).rest).toContainEqual(['body', page]);
    }
    const page = '<a href="https://x.test">here</a>';
    expect(mail({ body: page, body_type: 'HTML' }).rest).toContainEqual(['body', page]);
    const nested = { contentType: 'html', content: page };
    expect(mail({ body: nested })).toMatchObject({ body: 'here', rest: [['body', nested]] });
  });
  test('Slack marks in what was received become words, in Slack only', () => {
    const text = '<!channel> <!here> <@U1> <#C2|general> <https://x.test|the doc> <https://y.test> <mailto:a@x.test|a@x.test> &lt;literal&gt;';
    const read = (slug: string) => give(slug, { messages: [{ ts: '1766700000.000100', text, user: 'U9' }] })?.items[0]?.text;
    expect(read('SLACK_FETCH_CONVERSATION_HISTORY')).toBe('@channel @here @U1 #general the doc (https://x.test) https://y.test a@x.test <literal>');
    expect(read('DISCORDBOT_LIST_MESSAGES')).not.toContain('@channel');
  });
});

test('days before and after now', () => {
  const at = (d: number, h = 12, min = 0) => new Date(2026, 11, d, h, min).getTime();
  const now = at(26);
  expect([25, 26, 27, 29, 20].map((d) => dayOf(at(d), now))).toEqual(['Yesterday', 'Today', 'Tomorrow', 'Tue', '20 Dec']);
  expect(dayOf(new Date(2027, 1, 3).getTime(), now)).toBe('3 Feb 2027');
  expect([moment(at(26, 9, 5), now), moment(at(26, 0), now, true)]).toEqual(['09:05', 'Today']);
  expect(span({ at: at(27, 10), until: at(27, 10, 30) }, now)).toBe('Tomorrow, 10:00 to 10:30');
  expect(span({ at: at(27, 23), until: at(28, 1) }, now)).toBe('Tomorrow, 23:00 to Mon, 01:00');
  expect(span({ at: at(27, 0), until: at(27, 0), day: true }, now)).toBe('Tomorrow, all day');
});

test('ClickUp keeps its nested status and opens the exact task', () => {
  const card = give('CLICKUP_GET_TASKS', { tasks: [{ id: 'ab', name: 'Release', status: { status: 'review' } }] })!;
  expect(card.items[0]).toMatchObject({ title: 'Release', state: 'Review' });
  expect(deedsOf(card.app, card.kind, card.items[0]!)[0]).toMatchObject({ slug: 'CLICKUP_GET_TASK', args: { task_id: 'ab' } });
});

test('Bitbucket pull requests use the web link and provider id', () => {
  const card = give('BITBUCKET_LIST_PULL_REQUESTS', { values: [{ id: 7, title: 'Ship', links: { html: { href: 'https://bitbucket.org/a/b/pull-requests/7' } } }] })!;
  expect(card.items[0]).toMatchObject({ title: 'Ship', ids: { number: '7' }, url: 'https://bitbucket.org/a/b/pull-requests/7' });
});

test.each([
  ['FRESHDESK_GET_TICKETS', { id: 42, subject: 'Print issue', status: 4, priority: 3 }, 'issue', 'Print issue'],
  ['ZENDESK_LIST_TICKETS', { id: 5, subject: 'Offline', status: 'open' }, 'issue', 'Offline'],
  ['INTERCOM_GET_TICKET', { ticket_id: '12', ticket_attributes: { _default_title_: 'Delivery' } }, 'issue', 'Delivery'],
  ['INTERCOM_LIST_CONTACTS', { name: 'Lee', email: 'l@example.com' }, 'person', 'Lee'],
  ['SALESFORCE_GET_CONTACT', { FirstName: 'Ada', LastName: 'S', Phone: '12345' }, 'person', 'Ada S'],
  ['BASECAMP_GET_TODO', { id: 2, content: 'Send brief', completed: false }, 'task', 'Send brief'],
  ['CONFLUENCE_GET_PAGES', { id: '123', title: 'Release notes', version: { number: 4 } }, 'page', 'Release notes'],
] as const)('renders %s from an API envelope', (slug, row, kind, title) => {
  const result = give(slug, { data: { results: [row] } });
  expect(result?.kind).toBe(kind);
  expect(result?.items[0]?.title).toBe(title);
});

test('a resolved Freshdesk ticket shows priority and has no GitHub actions', () => {
  const result = give('FRESHDESK_GET_TICKETS', [{ id: 42, subject: 'Print issue', status: 4, priority: 3 }])!;
  expect(result.items[0]).toMatchObject({ done: true, state: 'Resolved', facts: ['#42', 'High'] });
  expect(keys('freshdesk', result)).toEqual([]);
});
