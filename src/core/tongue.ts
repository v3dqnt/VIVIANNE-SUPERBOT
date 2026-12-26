import { full, languageOf, nameOf, needsTranslation, voiceFor, voiceOf } from '../logic/language';
import { inWords } from '../logic/reply';
import { type Sarvam, sayable } from './sarvam';

/** Whether what the model writes has to be put into the chosen language afterwards. */
export const translates = (language: string) => !!language && !full(language);

/** A reply in the chosen language. It was to be in English, and where the model wrote another it is put over from that. Without the translator it stays as it is, and says why. */
export async function written(sarvam: Sarvam, text: string, language: string): Promise<{ text: string; done: boolean }> {
  if (!translates(language)) return { text, done: !!language };
  const wrote = languageOf(text);
  if (wrote === language) return { text, done: true };
  try {
    return { text: await inWords(text, (words) => sarvam.translate(words, language, languageOf(words) === 'en-IN' ? 'en-IN' : wrote)), done: true };
  } catch {
    return { text: `${text}\n\n(I could not put this into ${nameOf(language)} just now.)`, done: false };
  }
}

/** What was put into another language lately: a greeting is said again and again, and so is a message listened to twice. */
const translated = new Map<string, string>();
const MOST_TRANSLATED = 30;

/**
 * The words to say and their language: the chosen one, or their own, where there is a voice for it, and the one that
 * stands in for it where there is none. Without a connection to the translator, as they are.
 */
export async function inLanguage(sarvam: Sarvam, text: string, wanted: string, known?: string): Promise<[text: string, language: string]> {
  const words = sayable(text);
  // Latin letters are not what a reply in another language was written in: it is English, or what stayed English.
  const is = languageOf(words) === 'en-IN' ? 'en-IN' : voiceFor(words, known);
  const voice = voiceOf(wanted || is);
  // Chosen or not, what is already in the voice's language is said as it is.
  if (!needsTranslation(words, voice, known)) return [words, voice];
  const key = `${voice} ${words}`;
  const had = translated.get(key) ?? (await sarvam.translate(words, voice, is).catch(() => null));
  if (!had) return [words, is];
  translated.set(key, had);
  if (translated.size > MOST_TRANSLATED) translated.delete(translated.keys().next().value!);
  return [had, voice];
}
