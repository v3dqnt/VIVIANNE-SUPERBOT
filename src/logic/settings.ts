import { LANGUAGES } from './language';

/** What the person lets this phone and the bot do. It acts by itself unless they say otherwise. */
export const SWITCHES = { auto: true, microphone: true, notifications: true, botCalls: true, approve: true, review: true };
export type Switch = keyof typeof SWITCHES;

/** `language` is the one it writes and speaks, whatever it hears. Empty: the one it is written or spoken to in. */
export type Settings = typeof SWITCHES & { language: string };
export const DEFAULTS: Settings = { ...SWITCHES, language: '' };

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
  const read = (key: Switch) => (key in stored ? stored[key] === true : SWITCHES[key]);
  const language = LANGUAGES.find((l) => l.code === stored.language)?.code ?? '';
  return { language, auto: read('auto'), microphone: read('microphone'), notifications: read('notifications'), botCalls: read('botCalls'), approve: read('approve'), review: read('review') };
}
