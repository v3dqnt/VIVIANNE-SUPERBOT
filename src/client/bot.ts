import {
  type Ask,
  answerWords,
  fromBase64,
  hear,
  hex,
  hmac,
  isOver,
  type Job,
  type JobEvent,
  type Machine,
  type Choice,
  type Order,
  orderWords,
  partsOf,
  PART_BYTES,
  type Say,
  type Sent,
  type Sha256,
  toBase64,
  tooMuch,
} from '../logic/jobs';
import type { FileToSend, JobApproval, Message, Tell } from './types';

/** Set by the app: what the phone itself has. */
export type Phone = {
  sha256: Sha256;
  uuid: () => string;
  /** The code that proves a message or an answer came from this phone. Kept in its secure store. */
  code: { load(): Promise<string | null>; save(code: string): Promise<void>; forget(): Promise<void> };
};

type Call = <T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, timeout?: number) => Promise<T>;
/** `chat` is the folder on the computer it works in, and `after` the job before it there. */
export type Give = { id: string; chat: string; text: string; files: FileToSend[]; choice: Choice; after?: string; earlier: string };
type Known = { job: Job; order: Order; events: JobEvent[] };

const EVERY_MS = 2000;
/** A part is up to 1.4 MB as text, over a phone's connection. */
const PART_TIMEOUT_MS = 90_000;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const status = (error: unknown) => (error as { status?: number })?.status;
/** Not reached, too busy, or broken for now: worth another try. */
const passing = (error: unknown) => {
  const code = status(error);
  return code === 0 || code === 429 || (code !== undefined && code >= 500);
};

/** The superbot: jobs for the person's own computer, or their cloud machine when that is off. */
export function botClient(call: Call, phone: Phone, everyMs = EVERY_MS) {
  const known = new Map<string, Known>();
  let machines: Machine[] = [];

  const sign = async (words: string) => {
    const code = await phone.code.load();
    if (!code) throw new Error('This phone is not paired with your computer yet. Do that in Settings.');
    return hmac(phone.sha256, code, words);
  };

  /** Tries again while the connection is what fails. Everything it is used for may arrive twice. */
  async function surely<T>(run: () => Promise<T>): Promise<T> {
    for (let left = 3; ; left--) {
      try {
        return await run();
      } catch (error) {
        if (!passing(error) || left === 0) throw error;
        await wait(everyMs * (4 - left));
      }
    }
  }

  async function list(): Promise<Job[]> {
    const { jobs } = await call<{ jobs: Job[] }>('GET', '/v1/jobs');
    return jobs.filter((j) => j.status !== 'uploading').sort((a, b) => a.created_at - b.created_at);
  }

  async function read(id: string): Promise<Known> {
    const had = known.get(id);
    if (had && isOver(had.job.status)) return had;
    const after = had?.events.at(-1)?.seq ?? 0;
    const { order, events, ...job } = await call<Job & { order: string; events: JobEvent[] }>('GET', `/v1/jobs/${id}?after=${after}`);
    // Two reads can cross; an event counts once.
    const now = known.get(id)?.events ?? [];
    const last = now.at(-1)?.seq ?? 0;
    const next = { job, order: JSON.parse(order) as Order, events: [...now, ...events.filter((e) => e.seq > last)] };
    known.set(id, next);
    return next;
  }

  const nameOf = (id: string) => machines.find((m) => m.id === id);

  /** Where a job is, in a few words. */
  function doing({ job, events }: Known): string {
    const on = nameOf(job.worker);
    const where = on ? (on.cloud ? 'the cloud' : on.name) : 'your computer';
    if (job.status === 'queued') {
      return machines.some((m) => m.live) ? 'Waiting for its turn' : 'Waiting for your computer or cloud machine to come on';
    }
    const heard = hear(events, isOver(job.status));
    if (heard.asks.length) return 'Waiting for your answer';
    return `Working on ${where}`;
  }

  function reply(it: Known): Partial<Message> {
    const { job, events } = it;
    const over = isOver(job.status);
    const { text, steps, notes, files } = hear(events, over);
    const on = nameOf(job.worker);
    const ended =
      job.status === 'failed' ? job.error || 'It did not work, and gave no reason.'
      : job.status === 'cancelled' ? 'Stopped.'
      : '';
    return {
      text: [text, ...notes, ended].filter(Boolean).join('\n\n') || (over ? 'Done.' : ''),
      steps,
      files: files.map((f) => ({ ...f, job: job.id })),
      ...(on ? { on: on.cloud ? 'the cloud' : on.name } : {}),
      doing: over ? undefined : doing(it),
      failed: job.status === 'failed',
      streaming: !over,
    };
  }

  /** Tells what a job says until it is over. */
  async function follow(id: string, tell: Tell): Promise<void> {
    for (let missed = 0; ; ) {
      try {
        const it = await read(id);
        missed = 0;
        tell(reply(it));
        if (isOver(it.job.status)) return;
        if (!machines.some((m) => m.id === it.job.worker)) await look().catch(() => {});
      } catch (error) {
        if (status(error) === 404) throw new Error('This job is not kept any more.');
        if (!passing(error)) throw error;
        missed += 1;
        tell({ doing: 'Not connected. It goes on without the phone' });
      }
      await wait(everyMs * Math.min(8, 1 + missed));
    }
  }

  async function look(): Promise<Machine[]> {
    machines = (await call<{ workers: Machine[] }>('GET', '/v1/workers')).workers;
    return machines;
  }

  return {
    machines: look,
    async forgetMachine(id: string) {
      await call('DELETE', `/v1/workers/${encodeURIComponent(id)}`);
    },
    paired: async () => !!(await phone.code.load()),
    pair: (code: string) => phone.code.save(code),
    unpair: () => phone.code.forget(),

    follow,

    /** Gives a computer something to do, and tells how it goes until it is over. */
    async give({ id, chat, text, files, choice, after, earlier }: Give, tell: Tell): Promise<void> {
      const problem = tooMuch(files);
      if (problem) throw new Error(problem);
      tell({ doing: files.length ? 'Reading your files' : 'Sending' });
      const bodies = [];
      for (const f of files) bodies.push({ name: f.name, bytes: await f.bytes() });
      const order: Order = {
        id,
        chat,
        text,
        seat: choice.seat,
        model: choice.model,
        ...(choice.sub ? { sub: choice.sub } : {}),
        ...(after ? { after } : {}),
        earlier,
        files: await Promise.all(
          bodies.map(async ({ name, bytes }) => ({ name, size: bytes.length, sha256: hex(await phone.sha256(bytes)) })),
        ),
        at: Date.now(),
      };
      const again = tooMuch(order.files);
      if (again) throw new Error(again);
      // Signed as this exact text, which is also what the computer checks.
      const written = JSON.stringify(order);
      const mac = await sign(orderWords(written));
      await surely(() => call('POST', '/v1/jobs', { order: written, mac }));
      const total = order.files.reduce((sum, f) => sum + partsOf(f.size), 0);
      let sent = 0;
      for (const [file, { bytes }] of bodies.entries()) {
        for (let part = 0; part < partsOf(bytes.length); part++) {
          tell({ doing: `Sending your files, ${Math.round((sent / total) * 100)}%` });
          const body = toBase64(bytes.subarray(part * PART_BYTES, (part + 1) * PART_BYTES));
          await surely(() => call('PUT', `/v1/jobs/${id}/parts/in/${file}/${part}`, { body }, PART_TIMEOUT_MS));
          sent += 1;
        }
      }
      await surely(() => call('POST', `/v1/jobs/${id}/submit`));
      tell({ job: id });
      await follow(id, tell);
    },
    async stop(job: string) {
      await surely(() => call('POST', `/v1/jobs/${job}/cancel`));
    },

    /** A finished file, whole and as the computer made it. */
    async fetchFile(job: string, file: Sent): Promise<Uint8Array<ArrayBuffer>> {
      const bytes = new Uint8Array(file.size);
      let at = 0;
      for (let part = 0; part < partsOf(file.size); part++) {
        const path = `/v1/jobs/${job}/parts/out/${file.index}/${part}`;
        const piece = fromBase64((await surely(() => call<{ body: string }>('GET', path, undefined, PART_TIMEOUT_MS))).body);
        if (at + piece.length > file.size) break;
        bytes.set(piece, at);
        at += piece.length;
      }
      if (at !== file.size || hex(await phone.sha256(bytes)) !== file.sha256) throw new Error('This file did not arrive whole. Try again.');
      return bytes;
    },

    async approvals(): Promise<JobApproval[]> {
      const open = (await list()).filter((j) => j.status === 'running');
      const all = await Promise.all(open.map((j) => read(j.id)));
      return all.flatMap((k) =>
        hear(k.events, false).asks.map((ask): JobApproval => ({ kind: 'job', id: `${k.job.id}/${ask.ask}`, ask, for: k.order.text, where: nameOf(k.job.worker)?.name ?? 'your computer' })),
      );
    },
    /** The answer covers the very words that were on the screen. */
    async decide(id: string, say: Say) {
      const [job = '', name] = id.split('/');
      const ask: Ask | undefined = hear(known.get(job)?.events ?? [], false).asks.find((a) => a.ask === name);
      if (!ask) throw new Error('That question is no longer open.');
      await call('POST', `/v1/jobs/${job}/answer`, { ask: ask.ask, say, mac: await sign(answerWords(job, ask, say)) });
    },
  };
}

export type Bot = ReturnType<typeof botClient>;
