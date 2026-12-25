/** A call as states. No audio is connected yet. */
export type Call =
  | { at: 'idle' }
  | { at: 'incoming' | 'outgoing' | 'connecting' | 'active' }
  | { at: 'ended'; why: 'hung up' | 'declined' | 'missed' | 'no answer' };

export type CallEvent = 'ring' | 'dial' | 'answer' | 'decline' | 'connected' | 'hangup' | 'timeout';

export const idle: Call = { at: 'idle' };

/** How long each unanswered state waits before `timeout`. */
export const WAIT_MS = 30_000;

/** An event that makes no sense in a state changes nothing. */
export function next(call: Call, event: CallEvent): Call {
  switch (call.at) {
    case 'idle':
    case 'ended':
      if (event === 'ring') return { at: 'incoming' };
      if (event === 'dial') return { at: 'outgoing' };
      return call;
    case 'incoming':
      if (event === 'answer') return { at: 'connecting' };
      if (event === 'decline') return { at: 'ended', why: 'declined' };
      if (event === 'timeout' || event === 'hangup') return { at: 'ended', why: 'missed' };
      return call;
    case 'outgoing':
      if (event === 'answer') return { at: 'connecting' };
      if (event === 'decline') return { at: 'ended', why: 'declined' };
      if (event === 'timeout') return { at: 'ended', why: 'no answer' };
      if (event === 'hangup') return { at: 'ended', why: 'hung up' };
      return call;
    case 'connecting':
      if (event === 'connected') return { at: 'active' };
      if (event === 'timeout') return { at: 'ended', why: 'no answer' };
      if (event === 'hangup') return { at: 'ended', why: 'hung up' };
      return call;
    case 'active':
      return event === 'hangup' ? { at: 'ended', why: 'hung up' } : call;
  }
}

/** The bot's quiet hours (`crates/bots` `pacing.rs`): calling unasked is speaking unasked. */
export const QUIET_FROM = 22 * 60;
export const QUIET_TO = 8 * 60;

export function mayRing(allowed: boolean, paused: boolean, date: Date): boolean {
  const minute = date.getHours() * 60 + date.getMinutes();
  return allowed && !paused && minute >= QUIET_TO && minute < QUIET_FROM;
}
