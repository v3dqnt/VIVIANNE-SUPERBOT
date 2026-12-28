/**
 * A change it puts forward with its reason: kept as the exact call, on a card, and run only on the person's yes. Only a
 * call that changes something can be put forward; a reading one is made, not proposed.
 */
import { blind } from '../logic/cards/drafts';
import { lean } from '../logic/cards/lean';
import { isSlug, reads, ruled } from './apps';
import type { World } from './world';

export type Proposal = { slug: string; args: Record<string, unknown>; why: string };

/** `null`: there is nothing here that a card could run. */
export function proposal(met: World['tools'], input: Record<string, unknown> | null): Proposal | null {
  const { tool: slug, args, why } = input ?? {};
  if (!isSlug(slug) || typeof why !== 'string' || !why.trim() || blind(slug)) return null;
  if (!args || typeof args !== 'object' || Array.isArray(args)) return null;
  const tool = ruled(slug);
  if (!met.act.includes(tool) && (reads(slug) || met.read.includes(tool))) return null;
  return { slug, args: lean(slug, args as Record<string, unknown>), why: why.trim().slice(0, 300) };
}

/** Said when what was given cannot be put on a card. */
export const NOT_A_PROPOSAL = 'Error: it needs a tool that changes something, as find_app_tools gave it, all of its inputs, and why.';

/** What may run in a turn that only puts things forward: it looks, and whatever acts becomes a card. */
export const CARDS_ONLY = ['recall', 'find_app_tools', 'use_app', 'propose', 'start_work', 'find_work', 'work_status', 'web_search', 'what_watches_found', 'what_was_prepared', 'translate', 'find_places', 'directions'];
