import type { Item, Kind } from './card';

/** Something the person can do to what a card shows. The call is made here, from the names in the card and what they type. */
export type Deed = {
  key: string;
  label: string;
  /** `hold`: it cannot be taken back. `write`: they type something first. `look`: it only reads, and fills the card in. */
  how: 'tap' | 'hold' | 'write' | 'look';
  slug: string;
  args: Record<string, unknown>;
  /** Where what they type goes, and what the box asks for. */
  into?: string;
  ask?: string;
  /** What the card says afterwards. */
  did: string;
};

const has = (item: Item, ...keys: string[]) => keys.every((k) => item.ids[k]);

/** What can be done, the most likely first. Only what the app can really do, and only with every name it needs. */
export function deedsOf(app: string, kind: Kind, item: Item): Deed[] {
  const { ids } = item;
  const out: Deed[] = [];
  const add = (key: string, how: Deed['how'], label: string, did: string, slug: string, args: Deed['args'], more: Partial<Deed> = {}) => out.push({ key, how, label, did, slug, args, ...more });
  const write = (key: string, label: string, did: string, slug: string, args: Deed['args'], into: string, ask: string) => add(key, 'write', label, did, slug, args, { into, ask });
  if (item.state === 'Sent' || item.state === 'Cancelled') return out;

  if (kind === 'mail' && item.state !== 'Draft') {
    if (app === 'gmail' && has(item, 'message')) {
      if (has(item, 'thread', 'address')) write('reply', 'Reply', 'Reply sent', 'GMAIL_REPLY_TO_THREAD', { thread_id: ids.thread, recipient_email: ids.address, user_id: 'me' }, 'message_body', `To ${ids.address}`);
      add('archive', 'tap', 'Archive', 'Archived', 'GMAIL_ADD_LABEL_TO_EMAIL', { message_id: ids.message, remove_label_ids: ['INBOX'], user_id: 'me' });
      if (!ids.whole) add('more', 'look', 'Read all', '', 'GMAIL_FETCH_MESSAGE_BY_MESSAGE_ID', { message_id: ids.message, user_id: 'me' });
    }
    if (app === 'outlook' && has(item, 'message')) {
      if (has(item, 'address')) write('reply', 'Reply', 'Reply sent', 'OUTLOOK_REPLY_EMAIL', { message_id: ids.message }, 'comment', `To ${ids.address}`);
      add('archive', 'tap', 'Archive', 'Archived', 'OUTLOOK_MOVE_MESSAGE', { message_id: ids.message, destination_id: 'archive' });
      if (!ids.whole) add('more', 'look', 'Read all', '', 'OUTLOOK_GET_MESSAGE', { message_id: ids.message });
    }
  }
  if (kind === 'chat') {
    if (app === 'slack' && has(item, 'channel', 'thread')) write('reply', 'Reply', 'Reply sent', 'SLACK_SEND_MESSAGE', { channel: ids.channel, thread_ts: ids.thread }, 'markdown_text', 'In this thread');
    if (app === 'microsoft_teams' && has(item, 'channel')) write('reply', 'Reply', 'Reply sent', 'MICROSOFT_TEAMS_TEAMS_POST_CHAT_MESSAGE', { chat_id: ids.channel }, 'content', 'In this chat');
    if (app === 'telegram' && has(item, 'channel', 'message')) write('reply', 'Reply', 'Reply sent', 'TELEGRAM_SEND_MESSAGE', { chat_id: ids.channel, reply_to_message_id: Number(ids.message) }, 'text', 'In this chat');
  }
  if (kind === 'pull' && app === 'github' && has(item, 'owner', 'repo', 'number')) {
    const it = { owner: ids.owner, repo: ids.repo, pull_number: Number(ids.number) };
    // What is approved or merged is what was looked at, and nothing that was pushed since. Without that name it is fetched first.
    if (!has(item, 'sha')) add('more', 'look', 'Review it', '', 'GITHUB_GET_A_PULL_REQUEST', it);
    else if (!item.done) {
      const review = { ...it, commit_id: ids.sha };
      add('approve', 'tap', 'Approve', 'Approved', 'GITHUB_CREATE_A_REVIEW_FOR_A_PULL_REQUEST', { ...review, event: 'APPROVE' });
      if (item.state !== 'Draft') add('merge', 'hold', 'merge', 'Merged', 'GITHUB_MERGE_A_PULL_REQUEST', { ...it, sha: ids.sha });
      write('comment', 'Write a review', 'Review sent', 'GITHUB_CREATE_A_REVIEW_FOR_A_PULL_REQUEST', { ...review, event: 'COMMENT' }, 'body', 'Your review');
      write('changes', 'Ask for changes', 'Asked for changes', 'GITHUB_CREATE_A_REVIEW_FOR_A_PULL_REQUEST', { ...review, event: 'REQUEST_CHANGES' }, 'body', 'What should change');
    }
  }
  if (kind === 'pull' && app === 'gitlab' && has(item, 'project', 'number', 'sha') && !item.done) {
    add('approve', 'tap', 'Approve', 'Approved', 'GITLAB_APPROVE_MERGE_REQUEST', { id: ids.project, merge_request_iid: Number(ids.number), sha: ids.sha });
    if (item.state !== 'Draft') add('merge', 'hold', 'merge', 'Merged', 'GITLAB_MERGE_MERGE_REQUEST', { project_id: ids.project, merge_request_iid: Number(ids.number), sha: ids.sha });
  }
  if (kind === 'issue') {
    if (app === 'github' && has(item, 'owner', 'repo', 'number')) {
      const it = { owner: ids.owner, repo: ids.repo, issue_number: Number(ids.number) };
      write('comment', 'Comment', 'Comment sent', 'GITHUB_CREATE_AN_ISSUE_COMMENT', it, 'body', 'Your comment');
      if (!item.done) add('close', 'hold', 'close it', 'Closed', 'GITHUB_UPDATE_AN_ISSUE', { ...it, state: 'closed' });
    }
    if (app === 'linear' && has(item, 'issue')) write('comment', 'Comment', 'Comment sent', 'LINEAR_CREATE_LINEAR_COMMENT', { issueId: ids.issue }, 'body', 'Your comment');
    if (app === 'jira' && has(item, 'number')) write('comment', 'Comment', 'Comment sent', 'JIRA_ADD_COMMENT', { issue_id_or_key: ids.number }, 'comment', 'Your comment');
  }
  if (kind === 'task' && has(item, 'task') && !item.done) {
    if (app === 'googletasks' && has(item, 'list')) add('done', 'tap', 'Mark done', 'Done', 'GOOGLETASKS_PATCH_TASK', { tasklist_id: ids.list, task_id: ids.task, status: 'completed' });
    if (app === 'clickup') add('more', 'look', 'View task', '', 'CLICKUP_GET_TASK', { task_id: ids.task });
    if (app === 'todoist') add('done', 'tap', 'Mark done', 'Done', 'TODOIST_CLOSE_TASK', { task_id: ids.task });
    if (app === 'asana') add('done', 'tap', 'Mark done', 'Done', 'ASANA_UPDATE_A_TASK', { task_gid: ids.task, data: { completed: true } });
    if (app === 'asana') write('comment', 'Comment', 'Comment sent', 'ASANA_CREATE_TASK_COMMENT', { task_id: ids.task }, 'text', 'Your comment');
    if (app === 'trello') write('comment', 'Comment', 'Comment sent', 'TRELLO_ADD_CARDS_ACTIONS_COMMENTS_BY_ID_CARD', { idCard: ids.task }, 'text', 'Your comment');
  }
  if (kind === 'event' && app === 'googlecalendar' && has(item, 'event')) add('delete', 'hold', 'delete it', 'Deleted', 'GOOGLECALENDAR_DELETE_EVENT', { calendar_id: ids.calendar, event_id: ids.event });
  if (kind === 'page' && app === 'notion' && has(item, 'page')) write('comment', 'Comment', 'Comment sent', 'NOTION_CREATE_COMMENT', { parent_page_id: ids.page }, 'comment', 'Your comment');
  if (kind === 'media' && app === 'spotify' && /^spotify:track:/.test(ids.uri ?? '')) add('play', 'tap', 'Play', 'Playing', 'SPOTIFY_START_RESUME_PLAYBACK', { uris: [ids.uri] });
  if (kind === 'media' && app === 'reddit' && has(item, 'post')) write('comment', 'Comment', 'Comment sent', 'REDDIT_POST_REDDIT_COMMENT', { thing_id: ids.post }, 'text', 'Your comment');
  return out;
}

/** The inputs of a call, with what the person typed in its place. */
export const filled = (deed: Deed, typed: string): Record<string, unknown> =>
  deed.into ? { ...deed.args, [deed.into]: deed.slug === 'NOTION_CREATE_COMMENT' ? { content: typed } : typed } : deed.args;

/** What the card says of it afterwards, besides what was done. */
export function after(deed: Deed, item: Item): Item {
  const over = ['merge', 'close', 'done'].includes(deed.key);
  return { ...item, did: deed.did, ...(over ? { done: true } : {}), ...(deed.key === 'merge' ? { state: 'Merged' } : deed.key === 'close' ? { state: 'Closed' } : deed.key === 'delete' ? { state: 'Cancelled' } : {}) };
}
