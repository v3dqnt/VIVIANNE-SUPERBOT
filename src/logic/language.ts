const SCRIPTS: [RegExp, string][] = [
  [/[\u0900-\u097f]/g, 'hi-IN'], [/[\u0980-\u09ff]/g, 'bn-IN'], [/[\u0a00-\u0a7f]/g, 'pa-IN'], [/[\u0a80-\u0aff]/g, 'gu-IN'], [/[\u0b00-\u0b7f]/g, 'od-IN'],
  [/[\u0b80-\u0bff]/g, 'ta-IN'], [/[\u0c00-\u0c7f]/g, 'te-IN'], [/[\u0c80-\u0cff]/g, 'kn-IN'], [/[\u0d00-\u0d7f]/g, 'ml-IN'],
];

/** What the bot's voice can speak, each by the name its speakers give it. */
export const SPOKEN: { code: string; name: string; own: string }[] = [
  { code: 'en-IN', name: 'English', own: 'English' }, { code: 'hi-IN', name: 'Hindi', own: 'हिन्दी' }, { code: 'bn-IN', name: 'Bengali', own: 'বাংলা' }, { code: 'te-IN', name: 'Telugu', own: 'తెలుగు' },
  { code: 'mr-IN', name: 'Marathi', own: 'मराठी' }, { code: 'ta-IN', name: 'Tamil', own: 'தமிழ்' }, { code: 'gu-IN', name: 'Gujarati', own: 'ગુજરાતી' }, { code: 'kn-IN', name: 'Kannada', own: 'ಕನ್ನಡ' },
  { code: 'ml-IN', name: 'Malayalam', own: 'മലയാളം' }, { code: 'pa-IN', name: 'Punjabi', own: 'ਪੰਜਾਬੀ' }, { code: 'od-IN', name: 'Odia', own: 'ଓଡ଼ିଆ' },
];
export const nameOf = (code: string) => SPOKEN.find((l) => l.code === code)?.name ?? '';

/** The language to say it in, by its letters. Marathi is written as Hindi is, so it is taken for that. */
export function languageOf(text: string): string {
  const counted = SCRIPTS.map(([letters, language]) => ({ language, n: text.match(letters)?.length ?? 0 })).sort((a, b) => b.n - a.n);
  const latin = text.match(/[a-z]/gi)?.length ?? 0;
  return counted[0]!.n > latin / 2 ? counted[0]!.language : 'en-IN';
}

/** The language to say a text in as it stands. Hindi in Latin letters is said as Hindi when that is `known`. */
export function voiceFor(text: string, known?: string): string {
  const letters = languageOf(text);
  return known && (letters === 'en-IN' || (letters === 'hi-IN' && known === 'mr-IN')) ? known : letters;
}

/**
 * Whether a text has to be put into `wanted` before it is said. `known` is the language it was written in, when that is
 * known: its letters alone do not tell Marathi from Hindi.
 */
export function needsTranslation(text: string, wanted: string, known?: string): boolean {
  if (!wanted || !/\p{L}/u.test(text)) return false;
  const letters = languageOf(text);
  if (letters === 'hi-IN' && (known === 'mr-IN' || known === 'hi-IN')) return known !== wanted;
  return letters !== wanted;
}

/** Pieces of at most `most` characters, cut where a sentence ends, or else between words. */
export function portions(text: string, most: number): string[] {
  const out: string[] = [];
  let left = text.trim();
  while (left.length > most) {
    const part = left.slice(0, most);
    const end = Math.max(...['. ', '? ', '! ', '। ', '\n'].map((m) => part.lastIndexOf(m)));
    const at = end > most / 3 ? end + 1 : Math.max(part.lastIndexOf(' '), 0) || most;
    out.push(left.slice(0, at).trim());
    left = left.slice(at).trim();
  }
  return left ? [...out, left] : out;
}
