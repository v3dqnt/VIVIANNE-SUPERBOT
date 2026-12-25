/** A call as states. The other side is the bot on this phone, so nobody has to pick up when the person dials. */
export type Call =
  | { at: 'idle' }
  | { at: 'incoming' | 'connecting' | 'active' }
  | { at: 'ended'; why: 'hung up' | 'declined' | 'missed' | 'it could not start' };

export type CallEvent = 'ring' | 'dial' | 'answer' | 'decline' | 'connected' | 'hangup' | 'timeout' | 'broken';

export const idle: Call = { at: 'idle' };

/** How long it rings. */
export const WAIT_MS = 30_000;

/** An event that makes no sense in a state changes nothing. */
export function next(call: Call, event: CallEvent): Call {
  switch (call.at) {
    case 'idle':
    case 'ended':
      if (event === 'ring') return { at: 'incoming' };
      if (event === 'dial') return { at: 'connecting' };
      return call;
    case 'incoming':
      if (event === 'answer') return { at: 'connecting' };
      if (event === 'decline') return { at: 'ended', why: 'declined' };
      if (event === 'timeout' || event === 'hangup') return { at: 'ended', why: 'missed' };
      return call;
    case 'connecting':
      if (event === 'connected') return { at: 'active' };
      if (event === 'broken' || event === 'timeout') return { at: 'ended', why: 'it could not start' };
      if (event === 'hangup') return { at: 'ended', why: 'hung up' };
      return call;
    case 'active':
      return event === 'hangup' ? { at: 'ended', why: 'hung up' } : call;
  }
}

/** The bot's quiet hours (`src/bot/pacing.ts`): calling unasked is speaking unasked. */
export const QUIET_FROM = 22 * 60;
export const QUIET_TO = 8 * 60;

export function mayRing(allowed: boolean, paused: boolean, date: Date): boolean {
  const minute = date.getHours() * 60 + date.getMinutes();
  return allowed && !paused && minute >= QUIET_TO && minute < QUIET_FROM;
}
