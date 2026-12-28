/**
 * Other apps, through the person's Vivianne account (`/v1/apps`). The service talks to Composio with a key of its own,
 * so there is none on the phone. It keeps three rights apart: `look` only reads, `act` does all but delete, `all` runs
 * only what the person said yes to.
 */
export type Right = 'look' | 'act' | 'all';
export type Ran = { ok: true; text: string } | { ok: false; refused: boolean; text: string };
/** `own`: there is a connection of the person's to let go of. */
export type App = { slug: string; name: string; connected: boolean; own: boolean };

type Call = <T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, timeout?: number) => Promise<T>;

export function composio(call: Call) {
  const ask: Call = async (method, path, body) => {
    try {
      return await call(method, `/v1/apps${path}`, body, 60_000);
    } catch (error) {
      const code = (error as { status?: number }).status;
      if (code === 404 || code === 503) throw new Error('Apps are not available right now. Try again later.');
      throw error;
    }
  };
  return {
    /** Tools for a need, with their inputs, and whether their apps are connected. */
    find: async (want: string) => (await ask<{ text: string }>('POST', '/find', { want })).text,
    run: (right: Right, tool: string, args: Record<string, unknown>) => ask<Ran>('POST', '/run', { right, tool, args }),
    /** The page where the person connects an app. */
    async link(app: string): Promise<string> {
      const { url } = await ask<{ url?: unknown }>('POST', '/link', { app });
      if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('This app could not be connected. Try again.');
      return url;
    },
    apps: async (search: string) => (await ask<{ apps: App[] }>('GET', search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '')).apps,
    /** Lets go of the person's connections to an app. */
    disconnect: async (app: string) => void (await ask('DELETE', `/${encodeURIComponent(app)}`)),
  };
}
export type Composio = ReturnType<typeof composio>;

/** What most people connect first, when they have not searched yet. Composio signs people in to each of these itself. */
export const COMMON: [slug: string, name: string][] = [
  ['gmail', 'Gmail'], ['googlecalendar', 'Google Calendar'], ['googledrive', 'Google Drive'], ['googledocs', 'Google Docs'],
  ['googlesheets', 'Google Sheets'], ['outlook', 'Outlook'], ['slack', 'Slack'], ['whatsapp', 'WhatsApp Business'], ['discord', 'Discord'],
  ['notion', 'Notion'], ['github', 'GitHub'], ['linear', 'Linear'], ['jira', 'Jira'], ['todoist', 'Todoist'], ['trello', 'Trello'],
  ['clickup', 'ClickUp'], ['bitbucket', 'Bitbucket'], ['gitlab', 'GitLab'], ['one_drive', 'OneDrive'],
  ['asana', 'Asana'], ['calendly', 'Calendly'], ['figma', 'Figma'], ['dropbox', 'Dropbox'], ['airtable', 'Airtable'],
  ['freshdesk', 'Freshdesk'], ['zendesk', 'Zendesk'], ['intercom', 'Intercom'], ['confluence', 'Confluence'],
  ['salesforce', 'Salesforce'], ['basecamp', 'Basecamp'],
  ['hubspot', 'HubSpot'], ['youtube', 'YouTube'], ['reddit', 'Reddit'],
];

/** The list before a search: what is connected, then the common ones that are not. */
export function shelf(known: App[]): { connected: App[]; common: App[] } {
  return {
    connected: known.filter((a) => a.own),
    common: COMMON.filter(([slug]) => !known.some((a) => a.slug === slug && a.connected)).map(([slug, name]) => ({ slug, name, connected: false, own: false })),
  };
}
