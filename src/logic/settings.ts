/** What the person lets this phone and bot do. Everything starts off. */
export const OFF = { microphone: false, notifications: false, botCalls: false, approve: false };

export type Settings = typeof OFF;

/** Missing or damaged data reads as off: only a stored `true` turns something on. */
export function readSettings(text: string | null): Settings {
  let stored: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(text ?? '');
    if (value && typeof value === 'object') stored = value as Record<string, unknown>;
  } catch {
    // Nothing readable: all off.
  }
  return {
    microphone: stored.microphone === true,
    notifications: stored.notifications === true,
    botCalls: stored.botCalls === true,
    approve: stored.approve === true,
  };
}
