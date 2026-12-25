/** Searching the web, through the person's Vivianne account (`/v1/search`). The service has the key, so there is none here. */
type Call = <T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, timeout?: number) => Promise<T>;
type Found = { title?: string | null; url: string; text: string; date?: string | null };

/** The service takes no more. */
const MOST = 400;

/** What was found, for the model to read. */
export type Web = (want: string, news: boolean) => Promise<string>;

export function web(call: Call): Web {
  return async (want, news) => {
    try {
      const { results } = await call<{ results: Found[] }>('POST', '/v1/search', { want: want.slice(0, MOST), news }, 15_000);
      return results.map((r) => `${r.title ?? ''} (${r.url}${r.date ? `, ${r.date}` : ''})\n${r.text}`).join('\n\n') || 'Nothing was found.';
    } catch (error) {
      const code = (error as { status?: number }).status;
      if (code === 404 || code === 503) throw new Error('The web cannot be searched yet. Say so, and do not guess.');
      if (code === 429) throw new Error('Web searches are used up for now. Say so, and do not guess.');
      throw error;
    }
  };
}
