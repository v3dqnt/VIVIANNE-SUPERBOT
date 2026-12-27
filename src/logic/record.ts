import type { Entry, Work } from '../core/world';

/** How the bot has done lately by itself: what it did, and the work it gave to a computer, that ended. */
export type TrackRecord = { done: number; failed: number; works: number; worksFailed: number };

const WEEK_MS = 7 * 24 * 60 * 60_000;

/** The last seven days of its log and of the work it handed on. Work still running is not counted. */
export function record(log: Pick<Entry, 'at' | 'state'>[], works: Pick<Work, 'at' | 'state'>[], now: number): TrackRecord {
  const recent = <T extends { at: number }>(list: T[]) => list.filter((x) => x.at <= now && now - x.at < WEEK_MS);
  const did = recent(log);
  const ended = recent(works).filter((w) => w.state !== 'running');
  return {
    done: did.filter((e) => e.state === 'done').length,
    failed: did.filter((e) => e.state === 'failed').length,
    works: ended.length,
    worksFailed: ended.filter((w) => w.state === 'failed').length,
  };
}

/** The share that worked, as a whole percent, or `null` when nothing ended. */
export function worked(r: TrackRecord): number | null {
  const all = r.done + r.failed + r.works;
  return all ? Math.round((100 * (r.done + r.works - r.worksFailed)) / all) : null;
}

/** One line for the Activity page. */
export function spokenRecord(r: TrackRecord): string {
  const share = worked(r);
  if (share === null) return 'Nothing done in the last 7 days yet.';
  const things = `${r.done + r.failed} ${r.done + r.failed === 1 ? 'thing' : 'things'} done`;
  const work = r.works ? `, ${r.works} ${r.works === 1 ? 'job' : 'jobs'} on a computer` : '';
  return `Last 7 days: ${things}${work}. ${share}% worked.`;
}
