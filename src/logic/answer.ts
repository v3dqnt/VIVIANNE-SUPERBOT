import type { JobApproval } from '../client/types';
import type { Say } from './jobs';

type Asks = { decide(id: string, say: Say): Promise<void>; approvals(): Promise<JobApproval[]> };

/** `failed`: it did not arrive, and can be tried again. `unknown`: nobody could be asked whether it did. */
export type Outcome = 'counted' | 'closed' | 'failed' | 'unknown';

/** Answers a question, then finds out what is still open. An answer counts once, so trying again is safe. */
export async function answer(client: Asks, id: string, say: Say): Promise<{ outcome: Outcome; open: JobApproval[] | null }> {
  const arrived = await client.decide(id, say).then(() => true, () => false);
  const open = await client.approvals().catch(() => null);
  if (arrived) return { outcome: 'counted', open };
  if (!open) return { outcome: 'unknown', open };
  return { outcome: open.some((a) => a.id === id) ? 'failed' : 'closed', open };
}
