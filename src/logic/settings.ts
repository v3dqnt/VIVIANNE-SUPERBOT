/** What the person lets this phone and the bot do. It acts by itself unless they say otherwise. */
export const DEFAULTS = { auto: true, microphone: true, notifications: true, botCalls: true, approve: true };

export type Settings = typeof DEFAULTS;

const parse = (text: string | null): Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(text ?? '');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/** What was turned off stays off. Something stored that is neither yes nor no counts as off. */
export function readSettings(text: string | null): Settings {
  const stored = parse(text);
  const read = (key: keyof Settings) => (key in stored ? stored[key] === true : DEFAULTS[key]);
  return { auto: read('auto'), microphone: read('microphone'), notifications: read('notifications'), botCalls: read('botCalls'), approve: read('approve') };
}
