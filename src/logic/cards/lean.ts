type Fields = Record<string, unknown>;

/** What is asked for when the model left it out: enough to answer from, and no more than is read. */
const LEAN: Record<string, Fields> = {
  GMAIL_FETCH_EMAILS: { max_results: 5, include_payload: false },
  OUTLOOK_LIST_MESSAGES: { top: 5 },
  OUTLOOK_QUERY_EMAILS: { top: 5 },
  GOOGLECALENDAR_EVENTS_LIST: { maxResults: 10, singleEvents: true },
  GOOGLECALENDAR_FIND_EVENT: { max_results: 10, single_events: true },
  GITHUB_LIST_PULL_REQUESTS: { per_page: 5 },
  GITHUB_FIND_PULL_REQUESTS: { per_page: 5 },
  GITHUB_LIST_COMMITS: { per_page: 5 },
  GITHUB_LIST_REPOSITORY_ISSUES: { per_page: 5 },
  GITHUB_SEARCH_ISSUES_AND_PULL_REQUESTS: { per_page: 5 },
  GOOGLEDRIVE_FIND_FILE: { pageSize: 10, fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink,owners(displayName),starred)' },
  GOOGLEDRIVE_LIST_FILES: { pageSize: 10, fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink,owners(displayName),starred)' },
  YOUTUBE_SEARCH_YOU_TUBE: { maxResults: 5 },
  SLACK_FETCH_CONVERSATION_HISTORY: { limit: 15 },
};
export const lean = (slug: string, args: Fields): Fields => (LEAN[slug] ? { ...LEAN[slug], ...args } : args);
