import { type Card, card, clean, fields, type Item, type Kind } from './card';
import { at, first, parse, say, when, wordsOf } from './read';

type Fields = Record<string, unknown>;
type Make = (row: Fields, args: Fields, app: string) => Item | null;

const TWO = ['ONE_DRIVE', 'GOOGLE_MAPS', 'MICROSOFT_TEAMS', 'MICROSOFT_TODO'];
/** `GMAIL_SEND_EMAIL` belongs to `gmail`. */
export const appOf = (slug: string) => (TWO.find((t) => slug.startsWith(`${t}_`)) ?? slug.split('_')[0]!).toLowerCase();

/** The first that fits says what a tool gives. */
const LOOKS: [RegExp, Kind][] = [
  [/_(LABELS?|CHANNELS?|USERS?|STATES?|TEAMS?|PROJECTS?|PERMISSIONS?|SETTINGS|FILTERS|REACTIONS?|MEMBERS?|COUNT|COUNTS|CALENDARS|TASKLISTS|TASK_LISTS|ATTACHMENTS?|WATCHES|SCOPES)$/, 'record'],
  [/^GMAIL_.*(EMAILS?|MESSAGE|MESSAGES|THREAD|THREADS|DRAFTS?|MESSAGE_ID|THREAD_ID)$|^OUTLOOK_.*(EMAILS?|MESSAGES?|DRAFTS?)$/, 'mail'],
  [/^GOOGLECALENDAR_.*(EVENTS?|EVENTS_LIST.*|QUICK_ADD|INSTANCES)$|^OUTLOOK_.*(EVENTS?|CALENDAR_VIEW)$|^CALENDLY_.*EVENTS?$|^ZOOM_.*MEETINGS?$|^GOOGLEMEET_\w+_MEET$/, 'event'],
  [/^(FRESHDESK|ZENDESK|INTERCOM)_.*TICKETS?$/, 'issue'],
  [/^(FRESHDESK|SALESFORCE|INTERCOM)_.*CONTACTS?$/, 'person'],
  [/^CONFLUENCE_.*PAGES?(_BY_ID)?$/, 'page'],
  [/^BASECAMP_.*TODOS?(_BY_ID)?$/, 'task'],
  [/^BITBUCKET_(GET_PULL_REQUEST|LIST_PULL_REQUESTS(_FOR_COMMIT)?)$/, 'pull'],
  [/^GITHUB_(?!SEARCH_ISSUES).*(PULL_REQUESTS?|PULL_REQUESTS_ASSOCIATED\w*)$|^GITLAB_.*MERGE_REQUESTS?$/, 'pull'],
  [/^GITHUB_(LIST_COMMITS\w*|GET_A_COMMIT|SEARCH_COMMITS)$|^GITLAB_.*COMMITS?$/, 'commit'],
  [/^(GITHUB|GITLAB|LINEAR|JIRA)_.*ISSUES?(_\w+)?$/, 'issue'],
  [/^(GOOGLETASKS|TODOIST|ASANA|CLICKUP|MICROSOFT_TODO)_.*TASKS?(_\w+)?$|^TRELLO_.*CARDS?(_BY\w+)?$|^MONDAY_.*ITEMS?(_\w+)?$/, 'task'],
  [/^(SLACK|DISCORD|DISCORDBOT|MICROSOFT_TEAMS|TELEGRAM|WHATSAPP|INSTAGRAM)_.*(MESSAGES?|HISTORY|REPLIES|THREAD|CONVERSATION)(_\w+)?$/, 'chat'],
  [/^GOOGLESHEETS_(BATCH_GET|VALUES_GET|GET_SPREADSHEET_VALUES|LOOKUP\w+)$|^GOOGLEDOCS_GET_DOCS_SPREADSHEET_VALUES$|^AIRTABLE_.*RECORDS?$/, 'table'],
  [/^(GOOGLEDRIVE|GOOGLEDOCS|GOOGLESHEETS|GOOGLESLIDES|GOOGLEFORMS|DROPBOX|FIGMA|ONE_DRIVE|BOX)_/, 'file'],
  [/^NOTION_/, 'page'],
  [/^(YOUTUBE|SPOTIFY|GOOGLEPHOTOS)_|^(REDDIT|TWITTER|LINKEDIN|INSTAGRAM)_/, 'media'],
  [/^GOOGLECONTACTS_|^OUTLOOK_.*CONTACTS?$|^HUBSPOT_.*(CONTACTS?|CONTACTS_BY_CRITERIA)$/, 'person'],
  // Google's places may not be drawn on somebody else's map, so they are a list that leads to Google's own.
  [/./, 'record'],
];
export const kindOf = (slug: string): Kind => LOOKS.find(([looks]) => looks.test(slug))![1];

const text = (row: Fields, ...paths: string[]) => first(row, paths);
const ids = (all: Record<string, unknown>) => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, say(v)]).filter(([, v]) => v)) as Record<string, string>;
const moment = (row: Fields, ...paths: string[]) => when(text(row, ...paths));
const short = (all: (string | false | undefined)[]) => all.filter((x): x is string => !!x);
const count = (value: unknown, one: string, many = `${one}s`) => (typeof value === 'number' && value > 0 ? `${value} ${value === 1 ? one : many}` : undefined);
const title = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ');

/** One of a mail's own headers. */
function header(row: Fields, name: string): string {
  const all = at(row, 'payload.headers') ?? row.headers;
  return Array.isArray(all) ? say(all.find((h) => say(fields(h)?.name).toLowerCase() === name.toLowerCase())?.value) : '';
}

const repo = (row: Fields, args: Fields) => {
  const [, owner, name] = /github\.com\/([\w.-]+)\/([\w.-]+)/.exec(text(row, 'html_url', 'url', 'repository_url').replace('api.github.com/repos', 'github.com')) ?? [];
  return { owner: owner ?? say(args.owner), repo: name ?? say(args.repo) };
};

const mail: Make = (row, _, app) => {
  const id = text(row, 'messageId', 'message_id', 'id');
  const labels = Array.isArray(row.labelIds) ? row.labelIds : [];
  const from = text(row, 'sender', 'from.emailAddress') || header(row, 'From');
  const subject = text(row, 'subject', 'preview.subject') || header(row, 'Subject');
  if (!id || !(subject || from)) return null;
  const address = text(row, 'from.emailAddress.address', 'sender.emailAddress.address') || /<([^<>\s]+@[^<>\s]+)>/.exec(from)?.[1] || /^\S+@\S+$/.exec(from)?.[0] || '';
  const thread = text(row, 'threadId', 'thread_id');
  const files = Array.isArray(row.attachmentList) ? row.attachmentList.length : 0;
  return {
    title: subject || 'No subject', from, text: wordsOf(text(row, 'messageText', 'body.content', 'preview.body', 'snippet', 'bodyPreview')), ...moment(row, 'messageTimestamp', 'receivedDateTime', 'internalDate', 'date', 'sentDateTime'),
    url: text(row, 'webLink') || (app === 'gmail' ? `https://mail.google.com/mail/u/0/#all/${thread || id}` : ''), fresh: labels.includes('UNREAD') || row.isRead === false,
    state: labels.includes('DRAFT') || row.isDraft === true ? 'Draft' : '', facts: short([count(files, 'file'), !files && row.hasAttachments === true && 'Has files']), ids: ids({ message: id, thread, address }),
  };
};

/** Slack writes links, names and calls between angle brackets, and escapes only the letters that would be one. */
function slackWords(words: string): string {
  const read = words.replace(/<([^<>]*)>/g, (_, inner: string) => {
    const [to = '', ...more] = inner.split('|');
    const label = more.join('|');
    if (to.startsWith('!')) return label || (to.startsWith('!date') ? '' : `@${to.slice(1).split('^')[0]}`);
    if (to.startsWith('@') || to.startsWith('#')) return label ? `${to[0]}${label.replace(/^[@#]/, '')}` : to;
    const where = to.replace(/^mailto:/, '');
    return label && label !== where ? `${label} (${where})` : where;
  });
  return clean(read.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')).trim();
}

const chat: Make = (row, args, app) => {
  const words = text(row, 'text.body', 'text', 'body.content', 'content', 'message');
  const id = text(row, 'ts', 'message_id', 'id');
  if (!words || !id) return null;
  const channel = text(row, 'channel.id', 'chatId', 'chat.id') || say(args.channel ?? args.channel_id ?? args.chat_id);
  const first = text(row, 'from.first_name');
  return {
    title: text(row, 'user_profile.real_name', 'user_profile.display_name', 'from.user.displayName', 'username', 'author.global_name', 'author.username', 'user_name') || first || text(row, 'user', 'from') || 'Someone',
    text: app === 'slack' ? slackWords(words) : wordsOf(words), ...moment(row, 'ts', 'createdDateTime', 'timestamp', 'date', 'created_time'), from: text(row, 'channel.name') && `#${text(row, 'channel.name')}`, url: text(row, 'permalink', 'webUrl'),
    facts: short([count(row.reply_count, 'reply', 'replies')]), ids: ids({ channel, message: id, thread: app === 'slack' ? text(row, 'thread_ts', 'ts') : '' }),
  };
};

const event: Make = (row, args, app) => {
  const start = moment(row, 'start.dateTime', 'start.date', 'start_time', 'start', 'startTime', 'scheduled_time');
  const name = text(row, 'summary', 'subject', 'topic', 'name');
  const join = text(row, 'hangoutLink', 'onlineMeeting.joinUrl', 'conferenceData.entryPoints.0.uri', 'join_url', 'meetingUri', 'location.join_url');
  if (app === 'googlemeet') return join ? { title: 'Google Meet', url: join, facts: short([text(row, 'meetingCode')]), ids: ids({ join }) } : null;
  if (!start || !name) return null;
  const end = moment(row, 'end.dateTime', 'end.date', 'end_time', 'end');
  const who = Array.isArray(row.attendees) ? row.attendees.length : 0;
  const place = text(row, 'location.displayName', 'location.location', 'location');
  return {
    // The day an all-day event ends on is the one after it.
    title: name, ...start, until: end ? end.at - (end.day ? 86_400_000 : 0) : undefined, text: wordsOf(text(row, 'description', 'bodyPreview', 'agenda')), place: /^https?:/.test(place) ? '' : place,
    url: text(row, 'htmlLink', 'webLink') || join, state: row.status === 'cancelled' || row.status === 'canceled' || row.isCancelled === true ? 'Cancelled' : row.status === 'tentative' ? 'Not certain' : '',
    facts: short([count(who, 'person', 'people')]), ids: ids({ event: text(row, 'id', 'uri'), calendar: say(args.calendar_id ?? args.calendarId) || 'primary', join: /^https:/.test(join) ? join : '' }),
  };
};

const pull: Make = (row, args, app) => {
  const number = text(row, app === 'bitbucket' ? 'id' : app === 'gitlab' ? 'iid' : 'number');
  const name = text(row, 'title');
  if (!number || !name) return null;
  const merged = row.merged === true || !!row.merged_at || !!at(row, 'pull_request.merged_at') || row.state === 'merged' || row.state === 'MERGED';
  const lines = typeof row.additions === 'number' ? `+${row.additions} −${Number(row.deletions) || 0}` : undefined;
  const [into, of] = [text(row, 'base.ref', 'destination.branch.name', 'target_branch'), text(row, 'head.ref', 'source.branch.name', 'source_branch')];
  return {
    title: name, from: text(row, 'user.login', 'author.display_name', 'author.username', 'author.login', 'user', 'author'), text: wordsOf(text(row, 'body', 'description')), ...moment(row, 'updated_at', 'created_at'), url: text(row, 'html_url', 'web_url', 'links.html.href', 'url'),
    state: merged ? 'Merged' : row.draft === true ? 'Draft' : title(text(row, 'state').replace('opened', 'open')), done: merged || row.state === 'closed',
    facts: short([lines, count(row.changed_files, 'file'), count(row.commits, 'commit'), row.mergeable_state === 'dirty' && 'Has conflicts', !!into && !!of && `${of} → ${into}`]),
    ids: ids({ number, sha: text(row, 'head.sha', 'head_sha', 'sha'), project: text(row, 'project_id') || (app === 'gitlab' ? say(args.id) : ''), ...(app === 'github' ? repo(row, args) : {}) }),
  };
};

const commit: Make = (row, args, app) => {
  const sha = text(row, 'sha', 'id');
  const message = text(row, 'commit.message', 'message', 'title');
  if (!sha || !message) return null;
  const [head = '', ...rest] = message.split('\n');
  return {
    title: head, text: rest.join('\n').trim(), from: text(row, 'author.login', 'commit.author.name', 'author_name', 'author.name', 'author'), ...moment(row, 'commit.author.date', 'commit.committer.date', 'created_at', 'date', 'timestamp'), url: text(row, 'html_url', 'web_url'),
    facts: short([sha.slice(0, 7), typeof at(row, 'stats.additions') === 'number' && `+${say(at(row, 'stats.additions'))} −${say(at(row, 'stats.deletions')) || 0}`, Array.isArray(row.files) && count(row.files.length, 'file')]), ids: ids({ sha, ...(app === 'github' ? repo(row, args) : {}) }),
  };
};

const issue: Make = (row, args, app) => {
  if (row.pull_request && app === 'github') return pull(row, args, app);
  if (['freshdesk', 'zendesk', 'intercom'].includes(app)) {
    const id = text(row, 'ticket_id', 'id');
    const name = text(row, 'subject', 'ticket_attributes._default_title_', 'title');
    if (!id || !name) return null;
    const raw = text(row, 'ticket_state.name', 'status');
    const state = app === 'freshdesk' ? ({ 2: 'Open', 3: 'Pending', 4: 'Resolved', 5: 'Closed' } as Record<string, string>)[raw] ?? raw : title(raw);
    const priority = text(row, 'priority');
    return {
      title: name, state, done: /^(closed|resolved|solved)$/i.test(state),
      text: wordsOf(text(row, 'description_text', 'ticket_attributes._default_description_', 'description')),
      from: text(row, 'requester.name', 'requester.email', 'email'), ...moment(row, 'updated_at', 'created_at'),
      facts: short(['#' + id, app === 'freshdesk' ? ['', 'Low', 'Medium', 'High', 'Urgent'][Number(priority)] : title(priority)]),
      url: text(row, 'html_url', 'web_url'), ids: ids({ issue: id, number: id }),
    };
  }
  const number = text(row, 'identifier', 'key', 'iid', 'number');
  const name = text(row, 'title', 'fields.summary', 'summary');
  if (!number || !name) return null;
  const state = text(row, 'state', 'fields.status', 'status');
  const due = when(text(row, 'dueDate', 'fields.duedate', 'due_date'));
  return {
    title: name, from: text(row, 'assignee', 'fields.assignee', 'user.login', 'author'), text: wordsOf(text(row, 'description', 'body', 'fields.description')), ...moment(row, 'updatedAt', 'updated_at', 'fields.updated', 'createdAt', 'created_at'), url: text(row, 'html_url', 'web_url', 'links.html.href', 'url').replace(/^https:\/\/api\..*/, '') ,
    state: title(state.replace('opened', 'open')), done: /^(closed|done|completed|canceled|cancelled)$/i.test(state),
    facts: short([text(row, 'priorityLabel', 'fields.priority'), due ? `Due ${new Date(due.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : '', typeof row.comments === 'number' && count(row.comments, 'comment')]),
    ids: ids({ number, issue: text(row, 'id'), ...(app === 'github' ? repo(row, args) : {}) }),
  };
};

const task: Make = (row, args) => {
  const name = text(row, 'title', 'content', 'name');
  const id = text(row, 'gid', 'id', 'task_id', 'taskId');
  if (!name || !id) return null;
  const status = text(row, 'status.status', 'status');
  const list = /\/lists\/([^/]+)\/tasks/.exec(text(row, 'selfLink'))?.[1] ?? (text(row, 'tasklist_id', 'tasklistId') || say(args.tasklist_id));
  return {
    title: name, text: wordsOf(text(row, 'notes', 'description', 'desc', 'body.content')), ...moment(row, 'due.datetime', 'due.date', 'due_on', 'due_at', 'due_date', 'dueDateTime.dateTime', 'due'), url: text(row, 'url', 'permalink_url', 'shortUrl', 'webViewLink', 'app_url'),
    from: text(row, 'assignees.0.username', 'assignees.0.name', 'assignee', 'project.name', 'tasklist_title'), state: /^(needsAction|completed)$/.test(status) ? '' : title(status), done: at(row, 'status.type') === 'closed' || status === 'completed' || row.completed === true || row.checked === true || row.is_completed === true || row.closed === true || row.dueComplete === true, ids: ids({ task: id, list }),
  };
};

const DRIVE: Record<string, string> = { document: 'Google Doc', spreadsheet: 'Google Sheet', presentation: 'Google Slides', form: 'Google Form', folder: 'Folder' };
const HOME: Record<string, string> = { googledocs: 'document', googlesheets: 'spreadsheets', googleslides: 'presentation', googleforms: 'forms' };
const file: Make = (row, args, app) => {
  const id = text(row, 'documentId', 'document_id', 'spreadsheetId', 'spreadsheet_id', 'presentationId', 'presentation_id', 'formId', 'id', 'key', 'metadata.metadata.id');
  const name = text(row, 'name', 'title', 'properties.title', 'info.title', 'metadata.metadata.name') || (say(args.title) && id && /_CREATE_/.test(say(args.slug)) ? say(args.title) : '');
  if (!id || !name) return null;
  const kind = /google-apps\.(\w+)/.exec(text(row, 'mimeType'))?.[1] ?? '';
  const made = HOME[app] ? `https://docs.google.com/${HOME[app]}/d/${id}/edit` : app === 'figma' ? `https://www.figma.com/design/${id}` : app === 'googledrive' ? `https://drive.google.com/open?id=${id}` : '';
  return {
    title: name, from: text(row, 'owners.0', 'lastModifyingUser', 'owner'), ...moment(row, 'modifiedTime', 'modified_time', 'last_modified', 'server_modified', 'createdTime'), url: text(row, 'webViewLink', 'webUrl', 'documentUri', 'spreadsheetUrl', 'display_url', 'url', 'responderUri') || made,
    facts: short([DRIVE[kind] ?? /\.(\w{2,5})$/.exec(name)?.[1]?.toUpperCase(), row.starred === true && 'Starred']), text: app === 'googledocs' ? wordsOf(text(row, 'plain_text', 'text', 'content')) : '', ids: ids({ file: id }),
  };
};

/** A page's name is whichever of its properties is its title. */
function notionName(row: Fields): string {
  const named = Object.values(fields(row.properties) ?? {}).find((p) => fields(p)?.type === 'title' || Array.isArray(fields(p)?.title));
  return say(fields(named)?.title) || text(row, 'title', 'name');
}
const page: Make = (row, args, app) => {
  if (app === 'confluence') {
    const name = text(row, 'title');
    const id = text(row, 'id', 'pageId');
    if (!name || !id) return null;
    const link = text(row, '_links.webui', 'webUrl');
    const base = text(row, '_links.base', 'baseUrl').replace(/\/$/, '');
    const url = /^https:\/\//.test(link) ? link : /^https:\/\//.test(base) && link.startsWith('/') ? base + link : '';
    return { title: name, url, state: title(text(row, 'status')), from: text(row, 'space.name', 'space.key'),
      text: wordsOf(text(row, 'body.view.value', 'body.storage.value')), ...moment(row, 'version.createdAt', 'version.when', 'createdAt'),
      facts: short([text(row, 'version.number') && 'Version ' + text(row, 'version.number')]), ids: ids({ page: id }) };
  }
  const id = text(row, 'id', 'page_id');
  const name = notionName(row);
  if (!id || !name || (row.object !== undefined && row.object !== 'page' && row.object !== 'database' && row.object !== 'data_source')) return null;
  const facts = Object.entries(fields(row.properties) ?? {}).map(([key, p]) => {
    const v = say(fields(p)?.status ?? fields(p)?.select ?? fields(p)?.date);
    return v && `${key}: ${v}`;
  });
  return { title: name, ...moment(row, 'last_edited_time', 'created_time'), url: text(row, 'url'), facts: short([row.object !== undefined && row.object !== 'page' && 'Database', ...facts]).slice(0, 4), ids: ids({ page: row.object === undefined || row.object === 'page' ? id : '' }) };
};

const media: Make = (row, _, app) => {
  const name = wordsOf(text(row, 'snippet.title', 'title', 'name', 'item.name', 'track.name', 'filename', 'caption', 'text', 'commentary'));
  const video = text(row, 'id.videoId', 'videoId') || (app === 'youtube' && row.snippet && typeof row.id === 'string' ? row.id : '');
  const url = text(row, 'external_urls.spotify', 'item.external_urls.spotify', 'track.external_urls.spotify', 'productUrl', 'permalink_url') || text(row, 'permalink').replace(/^\//, 'https://www.reddit.com/') || (video ? `https://www.youtube.com/watch?v=${video}` : '') || (app === 'twitter' && row.id ? `https://x.com/i/status/${say(row.id)}` : '') || text(row, 'url');
  if (!name || !url) return null;
  return {
    title: name, from: text(row, 'snippet.channelTitle', 'artists', 'item.artists', 'track.artists', 'owner', 'subreddit_name_prefixed', 'author', 'username'), ...moment(row, 'snippet.publishedAt', 'created_at', 'created_utc', 'mediaMetadata.creationTime', 'timestamp'), url,
    text: wordsOf(text(row, 'snippet.description', 'selftext')), picture: text(row, 'snippet.thumbnails.medium.url', 'snippet.thumbnails.high.url', 'snippet.thumbnails.default.url', 'album.images.1.url', 'item.album.images.1.url', 'images.0.url'),
    facts: short([app === 'reddit' && count(row.num_comments, 'comment'), text(row, 'album.name', 'item.album.name')]), ids: ids({ uri: text(row, 'uri', 'item.uri', 'track.uri'), post: app === 'reddit' ? text(row, 'name').replace(/^(?!t3_).*/, '') || (row.selftext !== undefined && row.id ? `t3_${say(row.id)}` : '') : '' }),
  };
};

const person: Make = (row) => {
  const name = text(row, 'names.0.displayName', 'displayName', 'name', 'Name') || [text(row, 'properties.firstname', 'FirstName'), text(row, 'properties.lastname', 'LastName')].filter(Boolean).join(' ');
  const [email, phone] = [text(row, 'emailAddresses.0.value', 'emailAddresses.0.address', 'email', 'Email', 'properties.email'), text(row, 'phoneNumbers.0.value', 'mobilePhone', 'businessPhones.0', 'phone', 'Phone', 'MobilePhone', 'mobile', 'properties.phone')];
  if (!(name || email) || !(email || phone)) return null;
  return { title: name || email, from: text(row, 'organizations.0.title', 'organizations.0.name', 'jobTitle', 'properties.company', 'companyName', 'Account.Name', 'Title', 'job_title'), facts: short([email, phone]), ids: ids({ email, phone }) };
};

/** Anything else that has a name. */
const record: Make = (row) => {
  const name = text(row, 'title', 'name', 'displayName', 'subject', 'summary', 'properties.dealname', 'properties.name', 'label', 'description');
  const id = text(row, 'id', 'key', 'gid', 'uri', 'place_id', 'number', 'formattedAddress', 'formatted_address');
  if (!name || !id) return null;
  const map = text(row, 'googleMapsUri') || (row.formattedAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${say(row.formattedAddress)}`)}` : '');
  return {
    title: name, text: wordsOf(name === text(row, 'description') ? '' : text(row, 'description', 'body')), url: map || text(row, 'html_url', 'web_url', 'permalink', 'url', 'link', 'hosted_invoice_url').replace(/^https:\/\/api\..*/, ''), state: title(text(row, 'state', 'status', 'properties.dealstage')).slice(0, 30),
    ...moment(row, 'updated_at', 'updatedAt', 'created_at', 'createdAt', 'created'), facts: short([text(row, 'formattedAddress', 'formatted_address', 'properties.amount', 'number') || undefined]), ids: {},
  };
};

const MAKE: Partial<Record<Kind, Make>> = { mail, chat, event, pull, commit, issue, task, file, page, media, person, record };
const DEEP = 7;
const WIDE = 4_000;

/** The things in a result: all that are found at the first depth where there are any. What holds them is no thing itself. */
function things(root: unknown, make: (row: Fields) => Item | null): Item[] {
  let level: unknown[] = [root];
  for (let depth = 0; depth < DEEP && level.length; depth++) {
    const found = level.map((v) => (fields(v) ? make(v as Fields) : null)).filter((i) => i !== null);
    if (found.length) return found;
    level = level.flatMap((v) => (Array.isArray(v) ? v : fields(v) ? Object.values(v as Fields) : [])).filter((v) => v && typeof v === 'object').slice(0, WIDE);
  }
  return [];
}

function table(root: unknown): string[][] {
  const cell = (v: unknown) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : say(v));
  let level: unknown[] = [root];
  for (let depth = 0; depth < DEEP && level.length; depth++) {
    const grid = level.find((v) => Array.isArray(v) && v.length && v.every(Array.isArray)) as unknown[][] | undefined;
    if (grid) return grid.map((r) => r.map(cell));
    const records = level.map((v) => fields(fields(v)?.fields)).filter((f) => f !== null);
    if (records.length) {
      const names = [...new Set(records.slice(0, 30).flatMap(Object.keys))];
      return [names, ...records.map((r) => names.map((n) => cell(r[n])))];
    }
    level = level.flatMap((v) => (Array.isArray(v) ? v : fields(v) ? Object.values(v as Fields) : [])).slice(0, WIDE);
  }
  return [];
}

/** What a tool gave, to look at. `null` when there is nothing in it to show. */
export function toCard(slug: string, args: Fields, result: string): Card | null {
  const [app, kind] = [appOf(slug), kindOf(slug)];
  const root = parse(result);
  if (!root) return null;
  if (kind === 'table') return card({ kind, app, items: [], rows: table(root) });
  const items = things(root, (row) => MAKE[kind]!(row, { ...args, slug }, app));
  // A search for issues gives pull requests as well. When it gave nothing else, they are looked at as such.
  const pulls = kind === 'issue' && items.length > 0 && items.every((i) => i.url?.includes('/pull/'));
  return card({ kind: pulls ? 'pull' : kind, app, items });
}
