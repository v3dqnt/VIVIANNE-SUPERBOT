/** Stand-ins for tests: a model that says what it is told to, apps, and a disk in memory. Nothing in the app uses them. */
import type { Composio, Ran } from './composio';
import type { Deps, Note } from './desk';
import type { Disk } from './disk';
import type { Call as ToolCall, Sarvam, Thought, Tool, Turn } from './sarvam';
import { places } from './places';
import { chatStore } from '../logic/chatStore';

export function fakeDisk(files = new Map<string, string>()): Disk & { files: Map<string, string> } {
  return {
    files,
    read: async (name) => files.get(name) ?? null,
    write: async (name, text) => void files.set(name, text),
    remove: async (name) => void files.delete(name),
  };
}

export type Step = string | { text?: string; calls: [name: string, args: Record<string, unknown> | null][] } | Error;
export type Asked = { model: string; talk: Turn[]; tools: string[] };

export function fakeSarvam(script: Step[]) {
  const asked: Asked[] = [];
  let n = 0;
  const think = async (model: string, talk: Turn[], tools: Tool[] = []): Promise<Thought> => {
    // Facts are drawn in the background, and are not part of a script.
    if (typeof talk[0]?.content === 'string' && talk[0].content.startsWith('You read what a user said')) return { text: '[]', calls: [], turn: { role: 'assistant', content: '[]' } };
    asked.push({ model, talk: [...talk], tools: tools.map((t) => t.name) });
    const step = script.shift();
    if (step === undefined) throw new Error('The script is over.');
    if (step instanceof Error) throw step;
    if (typeof step === 'string') return { text: step, calls: [], turn: { role: 'assistant', content: step } };
    const calls = step.calls.map(([name, args]): ToolCall => ({ id: `c${++n}`, name, args }));
    return { text: step.text ?? '', calls, turn: { role: 'assistant', content: step.text ?? null, tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) } };
  };
  return { asked, sarvam: { think } as unknown as Sarvam };
}

export function fakeApps(answer: (right: string, tool: string, args: unknown) => Ran) {
  const ran: [right: string, tool: string, args: unknown][] = [];
  const apps = {
    find: async () => '{"tools":[]}',
    run: async (right: string, tool: string, args: unknown) => {
      ran.push([right, tool, args]);
      return answer(right, tool, args);
    },
    link: async () => 'https://connect.test/x',
    apps: async () => [{ slug: 'gmail', name: 'Gmail', connected: true, own: true }],
  } as unknown as Composio;
  return { apps, ran };
}

/** Noon, so nothing is held for the night. */
export const NOON = new Date(2026, 11, 25, 12).getTime();

export function fakeDeps(script: Step[], more: Partial<Deps> = {}) {
  const notes: Note[] = [];
  const clock = { now: NOON };
  const { asked, sarvam } = fakeSarvam(script);
  let n = 0;
  const deps: Deps = {
    user: () => 'u1', disk: fakeDisk(), uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, now: () => clock.now, chat: chatStore([], (run) => run()),
    sarvam: () => sarvam, brain: () => 'sarvam-105b', apps: () => null, web: () => null, places: places(async () => new Response('{"features":[]}')), where: async () => null, computers: () => null, worker: () => null, memory: () => null, account: () => null,
    auto: () => true, review: () => true, language: () => '', steps: () => 40, sound: async () => new Uint8Array(0), file: (kept) => ({ ...kept, bytes: async () => new Uint8Array([1]) }), notify: (note) => void notes.push(note), schedule: () => {}, looking: () => null, ...more,
  };
  return { deps, asked, notes, clock };
}
