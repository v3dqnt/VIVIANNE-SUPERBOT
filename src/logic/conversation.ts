import { Gunzip, strFromU8 } from 'fflate';

/** One conversation from the computer, as the list shows it. */
export type Conversation = { id: string; rev: number; title: string; at: number };

/** One thing said in it. `tools` counts what the agent ran on the way to this reply. */
export type Said = { id: string; from: 'you' | 'agent'; text: string; at: number | null; tools: number };

/** The most one may unpack to here. The desktop allows more; a phone has less memory. */
export const MOST_UNPACKED = 16 * 1024 * 1024;

class TooLong extends Error {}

/** The service keeps a conversation as the desktop packed it: JSON, gzip, base64. */
export function unpack(body: string, most = MOST_UNPACKED): string {
  const text = atob(body);
  const packed = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) packed[i] = text.charCodeAt(i);
  const pieces: Uint8Array[] = [];
  let size = 0;
  let ended = false;
  const gunzip = new Gunzip((piece, last) => {
    size += piece.length;
    if (size > most) throw new TooLong('This conversation is too long to open on a phone.');
    pieces.push(piece);
    ended = last;
  });
  // In small steps, so one that unpacks to far more than its size is stopped early.
  const step = 16 * 1024;
  for (let at = 0; at < packed.length; at += step) gunzip.push(packed.subarray(at, at + step), at + step >= packed.length);
  // Gzip ends with the length of what it holds. The library does not look, and can take one that was cut short.
  const told = packed.length < 18 ? -1 : new DataView(packed.buffer).getUint32(packed.length - 4, true);
  if (!ended || told !== size) throw new Error('This conversation did not arrive whole.');
  const whole = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return strFromU8(whole);
}

/** What was said in a conversation as the service keeps it. What is thrown can be shown to the person. */
export function read(body: string): Said[] {
  let json;
  try {
    json = unpack(body);
  } catch (error) {
    if (error instanceof TooLong) throw error;
    throw new Error('This conversation is damaged and cannot be opened here.');
  }
  try {
    return transcript(json);
  } catch {
    throw new Error('This conversation is damaged and cannot be opened here.');
  }
}

type Raw = { role?: unknown; text?: unknown; at?: unknown; context?: unknown; tool_calls?: unknown };

/** What people said, without what the app put in for the model and without what tools printed. */
export function transcript(json: string): Said[] {
  const thread = JSON.parse(json) as { history?: unknown };
  if (!thread || !Array.isArray(thread.history)) throw new Error('This is not a conversation.');
  const said: Said[] = [];
  let tools = 0;
  (thread.history as Raw[]).forEach((message, i) => {
    if (!message || typeof message !== 'object') return;
    const text = typeof message.text === 'string' ? message.text.trim() : '';
    const at = typeof message.at === 'number' ? message.at : null;
    if (message.role === 'user' && !message.context && text) {
      tools = 0;
      said.push({ id: String(i), from: 'you', text, at, tools: 0 });
    } else if (message.role === 'assistant') {
      if (text) {
        said.push({ id: String(i), from: 'agent', text, at, tools });
        tools = 0;
      }
      if (Array.isArray(message.tool_calls)) tools += message.tool_calls.length;
    }
  });
  return said;
}
