import { strFromU8, unzipSync } from 'fflate';

import { full, languageOf, portions } from '../logic/language';

export type Bytes = Uint8Array<ArrayBuffer>;
export type Tool = { name: string; description: string; parameters: Record<string, unknown> };
export type Call = { id: string; name: string; args: Record<string, unknown> | null };
type Raw = { id: string; type: 'function'; function: { name: string; arguments: string } };
export type Turn =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: Raw[] }
  | { role: 'tool'; content: string; tool_call_id: string };
export type Thought = { text: string; calls: Call[]; turn: Turn };
export type Brain = { id: string; name: string; note: string };

export const BRAIN = 'sarvam-105b';
/** Token Factory's small model that also sees pictures. */
const EYES = 'gemma4';
export const MOST_SPOKEN = 2400;

/** Bulbul v4 voices are made for one language each. Where the guide names none, its v3 voice speaks all of them. */
const VOICES: Record<string, string> = {
  'en-IN': 'aparna_en_companion', 'hi-IN': 'aparna_hi_customer', 'ml-IN': 'sreejith_ml_customer', 'gu-IN': 'pooja_gu_customer',
  'te-IN': 'kavitha_te_narration', 'mr-IN': 'soham_mr_narration', 'od-IN': 'ipsita_or_customer',
};
const V3_ONLY = ['bn-IN', 'kn-IN', 'ta-IN', 'pa-IN'];
export type VoiceChoice = 'default' | 'male' | 'female';
/** Sarvam's v3 speaker IDs are shared across languages; these are its language-specific recommendations. */
const CHOSEN_VOICES: Record<string, { male: string; female: string }> = {
  'en-IN': { male: 'ratan', female: 'ishita' }, 'hi-IN': { male: 'shubh', female: 'priya' },
  'te-IN': { male: 'shubh', female: 'priya' }, 'kn-IN': { male: 'shubh', female: 'ishita' },
  'bn-IN': { male: 'rehan', female: 'roopa' }, 'ta-IN': { male: 'ratan', female: 'ishita' },
  'od-IN': { male: 'shubh', female: 'pooja' }, 'ml-IN': { male: 'shubh', female: 'pooja' },
  'mr-IN': { male: 'ratan', female: 'priya' }, 'pa-IN': { male: 'mani', female: 'roopa' },
  'gu-IN': { male: 'ratan', female: 'priya' },
};
/** What Mayura takes at once, and what Sarvam-Translate does. */
const MOST_TRANSLATED = 950;
const MOST_TRANSLATED_WIDE = 1900;
export const speaks = (language: string) => language in VOICES || V3_ONLY.includes(language);

export class SarvamError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function why(status: number, code: string): string {
  if (status === 401 || status === 403) return 'Sarvam did not accept the key. Check it in Settings.';
  if (status === 402 || code.includes('budget') || code.includes('quota')) return 'Your Sarvam account has no credits left.';
  if (status === 429) return 'Sarvam is busy. Try again in a minute.';
  if (status >= 500) return 'Sarvam has a problem right now. Try again in a minute.';
  return `Sarvam could not do this (${status}${code ? `, ${code}` : ''}).`;
}

/** One file in a form, written by hand: the phone's own forms and a browser's take different things. */
export function form(fields: Record<string, string>, file: { name: string; type: string; bytes: Bytes }, boundary: string): Bytes {
  const text = (s: string) => new TextEncoder().encode(s);
  const parts = [
    ...Object.entries(fields).map(([k, v]) => text(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`)),
    text(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name.replace(/[^\w.-]/g, '_')}"\r\nContent-Type: ${file.type}\r\n\r\n`),
    file.bytes,
    text(`\r\n--${boundary}--\r\n`),
  ];
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

/** Text only, without what cannot be said aloud, cut at the end of a sentence. */
export function sayable(text: string): string {
  const clean = text.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/[*_#`>|]/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= MOST_SPOKEN) return clean;
  const cut = clean.slice(0, MOST_SPOKEN);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '), cut.lastIndexOf('। '));
  return end > MOST_SPOKEN / 2 ? cut.slice(0, end + 1) : cut;
}

type Options = { key: string; fetch?: typeof fetch; base?: string; wait?: (ms: number) => Promise<void> };

export function sarvam({ key, fetch: get = fetch, base = 'https://api.sarvam.ai', wait = (ms) => new Promise((done) => setTimeout(done, ms)) }: Options) {
  async function ask(path: string, init: RequestInit & { ms?: number; /** Once more when the connection broke, not when it took too long. */ again?: boolean } = {}): Promise<Record<string, unknown>> {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), init.ms ?? 60_000);
    try {
      const reply = await get(base + path, { ...init, headers: { 'api-subscription-key': key, ...init.headers }, signal: stop.signal });
      const said = (await reply.json().catch(() => null)) as Record<string, unknown> | null;
      if (!reply.ok) throw new SarvamError(why(reply.status, String((said?.error as { code?: string } | undefined)?.code ?? '')), reply.status);
      if (!said) throw new SarvamError('Sarvam sent an unreadable reply.', 502);
      return said;
    } catch (error) {
      if (error instanceof SarvamError) throw error;
      if (init.again && !stop.signal.aborted) return await ask(path, { ...init, again: false });
      throw new SarvamError('Sarvam could not be reached. Check your connection.', 0);
    } finally {
      clearTimeout(timer);
    }
  }
  const post = (path: string, body: unknown, ms?: number, again = false) => ask(path, { again, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), ms });
  const upload = (path: string, fields: Record<string, string>, file: { name: string; type: string; bytes: Bytes }) => {
    const boundary = `superbot${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    return ask(path, { method: 'POST', headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}` }, body: form(fields, file, boundary), ms: 90_000 });
  };
  type Choice = { message?: { content?: string | null; tool_calls?: Raw[] } };
  const first = (said: Record<string, unknown>) => (said.choices as Choice[] | undefined)?.[0]?.message;

  return {
    async think(model: string, messages: Turn[], tools: Tool[] = [], /** They wait on the line: without thinking it over first. */ quick = false): Promise<Thought> {
      const said = first(
        await post('/v2/chat/completions', {
          model, messages, max_tokens: 4096, temperature: 0.4,
          // 0.25 s instead of 1.8. Other models may not know the word.
          ...(quick && model === BRAIN ? { reasoning_effort: 'none' } : {}),
          ...(tools.length ? { tools: tools.map((t) => ({ type: 'function', function: t })) } : {}),
        }, 120_000, true),
      );
      if (!said) throw new SarvamError('The model sent an empty reply.', 502);
      const raw = said.tool_calls ?? [];
      return {
        text: (said.content ?? '').trim(),
        calls: raw.map((c) => {
          let args: Call['args'] = null;
          try {
            const value: unknown = JSON.parse(c.function.arguments || '{}');
            if (value && typeof value === 'object' && !Array.isArray(value)) args = value as Record<string, unknown>;
          } catch {
            // Told back to the model as an unreadable call.
          }
          return { id: c.id, name: c.function.name, args };
        }),
        turn: { role: 'assistant', content: said.content ?? null, ...(raw.length ? { tool_calls: raw } : {}) },
      };
    },
    /** Saaras: what was said, and in which language. At most 30 seconds. */
    async hear(audio: { name: string; type: string; bytes: Bytes }): Promise<{ text: string; language: string }> {
      const said = await upload('/speech-to-text', { model: 'saaras:v4', mode: 'transcribe', language_code: 'unknown' }, audio);
      return { text: String(said.transcript ?? '').trim(), language: String(said.language_code ?? 'en-IN') };
    },
    /**
     * The same in another language. Mayura where it covers both, which finds the source by itself; else Sarvam-Translate,
     * which covers all 23 and has to be told it. `formal` is the mode that stays in the language: the colloquial ones leave
     * half in English, or add to it.
     */
    async translate(text: string, to: string, from?: string): Promise<string> {
      const source = from ?? languageOf(text);
      // Only what the caller knows: one read off the letters may be wrong.
      if (from === to) return text;
      const mayura = full(to) && full(source);
      const parts = await Promise.all(portions(text, mayura ? MOST_TRANSLATED : MOST_TRANSLATED_WIDE).map((input) =>
        post('/translate', { input, source_language_code: mayura ? 'auto' : source, target_language_code: to, model: mayura ? 'mayura:v1' : 'sarvam-translate:v1', mode: 'formal' }, 30_000)));
      const said = parts.map((p) => String(p.translated_text ?? '').trim()).filter(Boolean).join(' ');
      if (!said) throw new SarvamError('The translation came back empty.', 502);
      return said;
    },
    /** Bulbul: the text as an MP3 in base64, or `null` when there is nothing to say or no voice for the language. */
    async speak(text: string, language: string, voice: VoiceChoice = 'default'): Promise<string | null> {
      const words = sayable(text);
      if (!words || !speaks(language)) return null;
      const speaker = voice === 'default' ? VOICES[language] : undefined;
      const chosen = voice === 'default' ? undefined : CHOSEN_VOICES[language]?.[voice];
      const said = await post('/text-to-speech', {
        text: words, language_code: language, output_audio_codec: 'mp3', speech_sample_rate: 24000,
        ...(speaker ? { model: 'bulbul:v4-flash', speaker } : { model: 'bulbul:v3', speaker: chosen ?? 'shubh' }),
      });
      const audio = (said.audios as unknown[] | undefined)?.[0];
      return typeof audio === 'string' && audio ? audio : null;
    },
    /** What a picture shows, from a Token Factory model with eyes. */
    async look(dataUrl: string, question: string): Promise<string> {
      const said = first(
        await post('/v2/chat/completions', {
          model: EYES, max_tokens: 1200,
          messages: [{ role: 'user', content: [
            { type: 'text', text: `Describe this picture for someone who cannot see it, with every detail that matters for: ${question || 'understanding it'}. Copy any text exactly. If it is mostly a page of text, such as a letter, a bill or a form, begin with the word PAGE.` },
            { type: 'image_url', image_url: { url: dataUrl } },
          ] }],
        }, 90_000),
      );
      return (said?.content ?? '').trim();
    },
    /** Sarvam Vision: the text of a document or a photographed page, as Markdown. */
    async read(file: { name: string; type: string; bytes: Bytes }, language = 'en-IN'): Promise<string> {
      const { job_id: job } = await upload('/doc-ai/v1/job/parse', { language, output_format: 'md' }, file);
      if (typeof job !== 'string') throw new SarvamError('Sarvam Vision did not take this file.', 502);
      const at = `/doc-ai/v1/job/${encodeURIComponent(job)}`;
      for (let tries = 0; ; tries++) {
        const { status } = await ask(`${at}/status`);
        if (status === 'completed' || status === 'partially_completed') break;
        if (status === 'failed' || status === 'rejected') throw new SarvamError('Sarvam Vision could not read this file.', 422);
        if (tries >= 40) throw new SarvamError('Sarvam Vision is taking too long. Try again later.', 504);
        await wait(3000);
      }
      const { url, headers } = await ask(`${at}/download-url`);
      if (typeof url !== 'string' || !url.startsWith('https://')) throw new SarvamError('Sarvam Vision sent no result.', 502);
      // The link may need headers of its own to be fetched.
      const needs = headers && typeof headers === 'object' ? Object.fromEntries(Object.entries(headers as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string')) : {};
      const reply = await get(url, Object.keys(needs).length ? { headers: needs } : undefined);
      if (!reply.ok) throw new SarvamError('The text could not be fetched.', reply.status);
      const files = unzipSync(new Uint8Array(await reply.arrayBuffer()), { filter: (f) => f.name.endsWith('.md') && f.originalSize < 4 * 1024 * 1024 });
      return Object.keys(files).sort().map((name) => strFromU8(files[name]!)).join('\n\n').trim();
    },
    /** The chat models this account can use as the assistant's mind. */
    async brains(): Promise<Brain[]> {
      const { data } = await ask('/v2/models');
      type Listed = { id: string; type?: string; display_name?: string; description?: string; supports_tools?: boolean; access?: string; supports_image_input?: boolean };
      return ((data as Listed[] | undefined) ?? [])
        .filter((m) => m.type === 'chat' && m.supports_tools && (m.access ?? 'standard') === 'standard')
        .map((m) => ({ id: m.id, name: m.display_name ?? m.id, note: m.description ?? '' }))
        .sort((a, b) => Number(b.id === BRAIN) - Number(a.id === BRAIN) || a.name.localeCompare(b.name));
    },
  };
}
export type Sarvam = ReturnType<typeof sarvam>;
