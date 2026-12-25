/**
 * Other apps, through Composio's sessions (REST v3.1). Three sessions with different rights, so Composio itself refuses
 * what a turn may not do: `look` only reads, `act` does all but delete, `all` runs only what the person said yes to.
 */
export type Right = 'look' | 'act' | 'all';
export type Ran = { ok: true; text: string } | { ok: false; refused: boolean; text: string };
export type App = { slug: string; name: string; connected: boolean };

/** `ToolTagNotAllowed`: the session's rights leave this tool out. */
const NOT_ALLOWED = 4328;
const MOST_TEXT = 12_000;

const TAGS: Record<Right, object | undefined> = { look: { enable: ['readOnlyHint'] }, act: { disable: ['destructiveHint'] }, all: undefined };

type Options = { key: string; user: string; zone?: string; fetch?: typeof fetch; base?: string };
type Failed = { error?: { message?: string; code?: number } };

export function composio({ key, user, zone, fetch: get = fetch, base = 'https://backend.composio.dev' }: Options) {
  const open = new Map<Right, Promise<string>>();

  async function ask(method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ ok: boolean; status: number; said: Record<string, unknown> }> {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 60_000);
    try {
      const reply = await get(`${base}/api/v3.1/tool_router/session${path}`, {
        method, headers: { 'x-api-key': key, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: stop.signal,
      });
      return { ok: reply.ok, status: reply.status, said: ((await reply.json().catch(() => null)) as Record<string, unknown> | null) ?? {} };
    } catch {
      throw new Error('Composio could not be reached.');
    } finally {
      clearTimeout(timer);
    }
  }

  async function need(method: 'GET' | 'POST', path: string, body?: unknown) {
    const { ok, status, said } = await ask(method, path, body);
    if (ok) return said;
    if (status === 401 || status === 403) throw new Error('Composio did not accept the key. Check it in Settings.');
    throw new Error((said as Failed).error?.message ?? `Composio answered ${status}.`);
  }

  function session(right: Right): Promise<string> {
    const had = open.get(right);
    if (had) return had;
    const made = need('POST', '', {
      user_id: user,
      ...(TAGS[right] ? { tags: TAGS[right] } : {}),
      // Nothing that runs code or raw requests past those rights, and nothing that costs money.
      workbench: { enable: false }, proxy_execute: { enable: false }, instant: false,
      ...(zone ? { experimental: { assistive_prompt_config: { user_timezone: zone } } } : {}),
    }).then((said) => {
      if (typeof said.session_id !== 'string') throw new Error('Composio opened no session.');
      return said.session_id;
    });
    open.set(right, made);
    made.catch(() => open.delete(right));
    return made;
  }

  return {
    /** Tools for a need, with their inputs, and whether their apps are connected. */
    async find(want: string): Promise<string> {
      const said = await need('POST', `/${await session('all')}/search`, { queries: [{ use_case: want }] });
      type Found = { primary_tool_slugs?: string[]; related_tool_slugs?: string[]; known_pitfalls?: string[] };
      const found = ((said.results as Found[] | undefined) ?? [])[0] ?? {};
      const schemas = (said.tool_schemas ?? {}) as Record<string, unknown>;
      const tools = [...(found.primary_tool_slugs ?? []), ...(found.related_tool_slugs ?? [])].slice(0, 6);
      type Status = { toolkit: string; has_active_connection: boolean };
      return JSON.stringify({
        tools: tools.map((slug) => ({ slug, schema: schemas[slug] })),
        apps: ((said.toolkit_connection_statuses as Status[] | undefined) ?? []).map((s) => ({ app: s.toolkit, connected: s.has_active_connection })),
        pitfalls: found.known_pitfalls?.slice(0, 4),
      }).slice(0, 20_000);
    },
    async run(right: Right, tool: string, args: Record<string, unknown>): Promise<Ran> {
      const { ok, status, said } = await ask('POST', `/${await session(right)}/execute`, { tool_slug: tool, arguments: args });
      if (!ok) {
        const { error } = said as Failed;
        return { ok: false, refused: error?.code === NOT_ALLOWED, text: error?.message ?? `Composio answered ${status}.` };
      }
      if (said.result_type === 'completed' && !said.error) return { ok: true, text: JSON.stringify(said.data ?? {}).slice(0, MOST_TEXT) };
      return { ok: false, refused: false, text: String(said.error ?? said.message ?? 'The app did not do it.') };
    },
    /** The page where the person connects an app. */
    async link(app: string): Promise<string> {
      const { redirect_url: url } = await need('POST', `/${await session('all')}/link`, { toolkit: app });
      if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('Composio sent no page to connect it.');
      return url;
    },
    async apps(search: string): Promise<App[]> {
      const query = search.trim() ? `&search=${encodeURIComponent(search.trim())}` : '';
      const { items } = await need('GET', `/${await session('all')}/toolkits?limit=50${query}`);
      type Kit = { slug: string; name: string; is_no_auth?: boolean; connected_account?: object | null };
      return ((items as Kit[] | undefined) ?? [])
        .map((k) => ({ slug: k.slug, name: k.name, connected: !!k.is_no_auth || !!k.connected_account }))
        .sort((a, b) => Number(b.connected) - Number(a.connected));
    },
  };
}
export type Composio = ReturnType<typeof composio>;
