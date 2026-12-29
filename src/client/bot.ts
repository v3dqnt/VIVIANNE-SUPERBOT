import {
  type Ask,
  answerWords,
  fromBase64,
  hear,
  hex,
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
  whoRuns,
} from '../logic/jobs';
import type { FileToSend, JobApproval, Message, Tell } from './types';
import { bell, listen, type Open } from './wake';

/** Set by the app: what the phone itself has. */
export type Phone = {
  sha256: Sha256;
  uuid: () => string;
  /** This phone's id and signing key, by which the person's computers know its word. */
  signer(): Promise<{ id: string; name: string; key: string; sign(words: string): string }>;
};

type Call = <T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, timeout?: number) => Promise<T>;
/** `chat` is the folder on the computer it works in, and `after` the job before it there. */
export type Give = { id: string; chat: string; text: string; files: FileToSend[]; choice: Choice; after?: string; earlier: string; /** Goes on with a conversation of that computer's. */ home?: { thread: string; worker: string }; /** How and where it is to be done. */ how?: How };
/** What a computer says of work it holds until this phone is allowed there (`work/park.rs` in the desktop's repository). */
const HELD = 'Allow this phone on';

export type How = Pick<Order, 'kind' | 'find' | 'worker' | 'project' | 'title' | 'mode' | 'thinking' | 'switch_model' | 'place'>;
/** A phone that may give the person's computers work. */
export type Phones = { id: string; name: string; since: number; here: boolean };
type Known = { job: Job; order: Order; events: JobEvent[] };

const EVERY_MS = 2000;
/** A part is up to 1.4 MB as text, over a phone's connection. */
const PART_TIMEOUT_MS = 90_000;
/** The service waits for whoever it rents the machine from. */
const WAKE_TIMEOUT_MS = 60_000;
/** What a cloud machine works with: the account keeps that key. */
const CLOUD_SEAT = 'sarvam';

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
  const news = bell();

  let joined: ReturnType<Phone['signer']> | null = null;
  /** Puts this phone among the person's, once. Being signed in to the same account is all that pairs them. */
  const join = () =>
    (joined ??= (async () => {
      const me = await phone.signer();
      await surely(() => call('PUT', `/v1/devices/${me.id}`, { name: me.name, key: me.key }));
      return me;
    })().catch((error: unknown) => {
      joined = null;
      throw status(error) === 410 ? new Error('This phone was removed from your account. Sign out and in again to use it.') : error;
    }));
  const sign = async (words: string) => {
    const me = await join();
    return `${me.id}.${me.sign(words)}`;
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
  function doing({ job, events }: Known, cloud = ''): string {
    const on = nameOf(job.worker);
    const where = on ? (on.cloud ? 'the cloud' : on.name) : 'your computer';
    if (job.status === 'queued') {
      if (cloud) return cloud;
      return machines.some((m) => m.live) ? 'Waiting for its turn' : 'Waiting for your computer or cloud machine to come on';
    }
    const heard = hear(events, isOver(job.status));
    if (heard.asks.length && !on?.cloud) return 'Waiting for your answer';
    return `Working on ${where}`;
  }

  function reply(it: Known, cloud?: string): Partial<Message> {
    const { job, events } = it;
    const over = isOver(job.status);
    const { text, steps, notes, files, spots, coding } = hear(events, over);
    const on = nameOf(job.worker);
    const ended =
      job.status === 'failed' ? job.error || 'It did not work, and gave no reason.'
      : job.status === 'cancelled' ? 'Stopped.'
      : '';
    const next =
      spots?.length ? 'I am not sure which project this belongs to. Pick one below, and nothing starts until you do.'
      : coding !== undefined ? 'This turned out to be work on one of your projects. Choose how to run it below.'
      : '';
    return {
      text: [text, ...notes, ended, next].filter(Boolean).join('\n\n') || (over ? 'Done.' : ''),
      ...(over && spots?.length ? { spots } : {}),
      ...(over && coding !== undefined ? { coding } : {}),
      // Held for a yes on the computer and ended without one, so nothing of it ran. Not when the phone was removed.
      ...(job.status === 'failed' && !text && !steps.length && !files.length && !job.error.includes('removed') && [...notes, job.error].some((n) => n.startsWith(HELD)) ? { held: true } : {}),
      steps,
      files: files.map((f) => ({ ...f, job: job.id })),
      ...(on ? { on: on.cloud ? 'the cloud' : on.name } : {}),
      doing: over ? undefined : doing(it, cloud),
      failed: job.status === 'failed',
      streaming: !over,
    };
  }

  /** Asks for a cloud machine for a job that nothing that is on can do. Each call takes one step; `next` is when to ask again. */
  /** `only`: no computer of theirs may take it, so it is not said to wait for one. */
  async function wake(only = false): Promise<{ says: string; next: number }> {
    const soon = (ms: number) => Date.now() + ms;
    try {
      const { state, why } = await call<{ state: 'starting' | 'on' | 'off'; why: string }>('POST', '/v1/cloud/wake', undefined, WAKE_TIMEOUT_MS);
      if (state !== 'off') return { says: 'Starting a machine in the cloud', next: soon(everyMs) };
      const said = only ? `The cloud could not start this.${why ? ` ${why}` : ''}` : why ? `Waiting for your computer. ${why}` : '';
      return { says: said, next: soon(30 * everyMs) };
    } catch (error) {
      if (status(error) === 429) return { says: `${only ? 'The cloud could not start this' : 'Waiting for your computer'}: in the cloud ${(error as Error).message}`, next: soon(100 * everyMs) };
      // No cloud there at all, or it could not be asked now.
      return { says: '', next: passing(error) && status(error) !== 503 ? soon(5 * everyMs) : Infinity };
    }
  }

  const agreed = new Set<string>();
  /**
   * A cloud machine is thrown away after the job and has none of the person's files or apps, so work there runs by itself:
   * this phone says yes to what it asks. A computer of theirs is never answered for.
   */
  async function agree({ job, events }: Known): Promise<void> {
    if (!nameOf(job.worker)?.cloud || isOver(job.status)) return;
    for (const ask of hear(events, false).asks) {
      const id = `${job.id}/${ask.ask}`;
      if (agreed.has(id)) continue;
      await call('POST', `/v1/jobs/${job.id}/answer`, { ask: ask.ask, say: 'allow', mac: await sign(answerWords(job.id, ask, 'allow')) });
      agreed.add(id);
    }
  }

  /** Tells what a job says until it is over. */
  async function follow(id: string, tell: Tell): Promise<void> {
    let cloud = { says: '', next: 0 };
    for (let missed = 0; ; ) {
      const seen = news.count();
      try {
        const it = await read(id);
        missed = 0;
        // Known before anything is said: a cloud machine's question is not one for the person.
        if (!isOver(it.job.status) && it.job.worker && !nameOf(it.job.worker)) await look().catch(() => {});
        tell(reply(it, cloud.says));
        if (isOver(it.job.status)) return;
        if (!machines.some((m) => m.id === it.job.worker)) await look().catch(() => {});
        // One that did not get through is tried again at the next read.
        await agree(it).catch(() => {});
        if (it.job.status === 'queued' && it.order.seat === CLOUD_SEAT && !it.order.thread && !it.order.worker && !it.order.find && Date.now() >= cloud.next) {
          // Kept to the cloud, a computer that is on is no help.
          const only = it.order.place === 'cloud';
          const needed = only ? !machines.some((m) => m.cloud && m.live) : whoRuns(machines, it.order).at === 'nobody';
          cloud = needed ? await wake(only) : { says: '', next: 0 };
        }
      } catch (error) {
        if (status(error) === 404) throw new Error('This job is not kept any more.');
        if (!passing(error)) throw error;
        missed += 1;
        tell({ doing: 'Not connected. It goes on without the phone' });
      }
      // Not reached: a signal is no reason to hurry.
      if (missed) await wait(everyMs * Math.min(8, 1 + missed));
      else await news.wait(everyMs, seen, everyMs / 2);
    }
  }

  async function look(): Promise<Machine[]> {
    machines = (await call<{ workers: Machine[] }>('GET', '/v1/workers')).workers;
    return machines;
  }

  return {
    /** Hears when a job changes, until the returned function is called. */
    listen: (open?: Open) => listen(call, news.ring, open),
    machines: look,
    /** Whether the account can have a cloud machine work. */
    cloud: () => call<{ ready: boolean }>('GET', '/v1/cloud').then((c) => c.ready, () => false),
    async forgetMachine(id: string) {
      await call('DELETE', `/v1/workers/${encodeURIComponent(id)}`);
    },
    join,
    async phones(): Promise<Phones[]> {
      const me = await join().catch(() => null);
      const { devices } = await call<{ devices: Omit<Phones, 'here'>[] }>('GET', '/v1/devices');
      return devices.map(({ id, name, since }) => ({ id, name, since, here: id === me?.id }));
    },
    /** Nothing that phone signs counts any more. */
    async forgetPhone(id: string) {
      await call('DELETE', `/v1/devices/${encodeURIComponent(id)}`);
    },
    /** Before signing out: this phone is not one of theirs any more. */
    async quit() {
      const me = await joined;
      if (me) await call('DELETE', `/v1/devices/${me.id}`);
    },

    follow,

    /** Gives a computer something to do, and tells how it goes until it is over. */
    async give({ id, chat, text, files, choice, after, earlier, home, how }: Give, tell: Tell): Promise<void> {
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
        ...how,
        ...home,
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
      return all.filter((k) => !nameOf(k.job.worker)?.cloud).flatMap((k) =>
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
