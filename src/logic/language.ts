/**
 * English and the 22 languages of the Constitution's Eighth Schedule, and what Sarvam does in each. From Sarvam's own list
 * (docs.sarvam.ai, api/getting-started/supported-languages and models): Saaras v4 hears all of them and Sarvam-Translate
 * writes all of them. The chat model, Mayura and Bulbul's voices cover the same eleven, marked `full`.
 */
export type Script = 'latin' | 'devanagari' | 'bengali' | 'gurmukhi' | 'gujarati' | 'odia' | 'tamil' | 'telugu' | 'kannada' | 'malayalam' | 'arabic' | 'olchiki' | 'meetei';
export type Language = { code: string; name: string; own: string; script: Script; full: boolean };

const one = (code: string, name: string, own: string, script: Script, full = false): Language => ({ code, name, own, script, full });
export const LANGUAGES: Language[] = [
  one('en-IN', 'English', 'English', 'latin', true), one('as-IN', 'Assamese', 'অসমীয়া', 'bengali'), one('bn-IN', 'Bengali', 'বাংলা', 'bengali', true), one('brx-IN', 'Bodo', 'बर’', 'devanagari'),
  one('doi-IN', 'Dogri', 'डोगरी', 'devanagari'), one('gu-IN', 'Gujarati', 'ગુજરાતી', 'gujarati', true), one('hi-IN', 'Hindi', 'हिन्दी', 'devanagari', true), one('kn-IN', 'Kannada', 'ಕನ್ನಡ', 'kannada', true),
  one('ks-IN', 'Kashmiri', 'کٲشُر', 'arabic'), one('kok-IN', 'Konkani', 'कोंकणी', 'devanagari'), one('mai-IN', 'Maithili', 'मैथिली', 'devanagari'), one('ml-IN', 'Malayalam', 'മലയാളം', 'malayalam', true),
  one('mni-IN', 'Manipuri', 'ꯃꯩꯇꯩꯂꯣꯟ', 'meetei'), one('mr-IN', 'Marathi', 'मराठी', 'devanagari', true), one('ne-IN', 'Nepali', 'नेपाली', 'devanagari'), one('od-IN', 'Odia', 'ଓଡ଼ିଆ', 'odia', true),
  one('pa-IN', 'Punjabi', 'ਪੰਜਾਬੀ', 'gurmukhi', true), one('sa-IN', 'Sanskrit', 'संस्कृतम्', 'devanagari'), one('sat-IN', 'Santali', 'ᱥᱟᱱᱛᱟᱲᱤ', 'olchiki'), one('sd-IN', 'Sindhi', 'سنڌي', 'arabic'),
  one('ta-IN', 'Tamil', 'தமிழ்', 'tamil', true), one('te-IN', 'Telugu', 'తెలుగు', 'telugu', true), one('ur-IN', 'Urdu', 'اردو', 'arabic'),
];
const of = (code: string) => LANGUAGES.find((l) => l.code === code);
export const nameOf = (code: string) => of(code)?.name ?? '';
/** A language as a person or the model names it: its code, its English name or its own name. Empty when none fits. */
export function codeOf(named: string): string {
  const wanted = named.trim().toLowerCase();
  if (!wanted) return '';
  const found = LANGUAGES.find((l) => l.code.toLowerCase() === wanted || l.code.split('-')[0] === wanted || l.name.toLowerCase() === wanted || l.own.toLowerCase() === wanted);
  return found?.code ?? '';
}
/** Whether the chat model and Mayura write it themselves. */
export const full = (code: string) => !!of(code)?.full;
/** The language it is said aloud in: itself where there is a voice, else Hindi for Urdu, which sounds the same, and English. */
export const voiceOf = (code: string) => (full(code) ? code : code === 'ur-IN' ? 'hi-IN' : 'en-IN');

/** Each script's letters, and the language taken for it when nothing tells more. */
const SCRIPTS: [Script, RegExp, string][] = [
  ['devanagari', /[\u0900-\u097f]/g, 'hi-IN'], ['bengali', /[\u0980-\u09ff]/g, 'bn-IN'], ['gurmukhi', /[\u0a00-\u0a7f]/g, 'pa-IN'], ['gujarati', /[\u0a80-\u0aff]/g, 'gu-IN'],
  ['odia', /[\u0b00-\u0b7f]/g, 'od-IN'], ['tamil', /[\u0b80-\u0bff]/g, 'ta-IN'], ['telugu', /[\u0c00-\u0c7f]/g, 'te-IN'], ['kannada', /[\u0c80-\u0cff]/g, 'kn-IN'], ['malayalam', /[\u0d00-\u0d7f]/g, 'ml-IN'],
  ['arabic', /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/g, 'ur-IN'], ['olchiki', /[\u1c50-\u1c7f]/g, 'sat-IN'], ['meetei', /[\uabc0-\uabff\uaae0-\uaaff]/g, 'mni-IN'],
];
/** Letters only one of the languages of a script uses. */
const LETTERS: [string, RegExp][] = [
  ['as-IN', /[\u09f0\u09f1]/], ['sd-IN', /[\u097b\u097c\u097e\u097f\u067b\u0680\u067a\u067d\u0684\u0683\u06b3\u06b1\u06fe\u06fd]/], ['ks-IN', /[\u0620\u0672\u0673\u06c4\u06ce\u065f]/],
];
/** Common words that tell apart the languages written in Devanagari. Hindi's are here so that it can win. */
const WORDS: [string, string[]][] = [
  ['hi-IN', ['है', 'हैं', 'और', 'नहीं', 'क्या']], ['mr-IN', ['आहे', 'आहेत', 'आणि', 'मला', 'तुम्ही']], ['ne-IN', ['छ', 'छन्', 'हुन्छ', 'तपाईं', 'गर्नुहोस्']], ['mai-IN', ['अछि', 'छथि', 'अहाँ', 'हमरा']],
  ['sa-IN', ['अस्ति', 'भवति', 'भवान्', 'अहम्', 'सन्ति']], ['kok-IN', ['आसा', 'आनी', 'म्हाका', 'तुमी']], ['doi-IN', ['तुसें', 'मिगी', 'कन्नै', 'तुसेंगी']], ['brx-IN', ['आरो', 'नोंथां', 'आंनि', 'गोनां']],
];

/** The language a text is in, as well as its letters and words tell. Where they do not, the commonest one of its script. */
export function languageOf(text: string): string {
  const counted = SCRIPTS.map(([script, letters, usual]) => ({ script, usual, n: text.match(letters)?.length ?? 0 })).sort((a, b) => b.n - a.n);
  const latin = text.match(/[a-z]/gi)?.length ?? 0;
  const top = counted[0]!;
  if (top.n <= latin / 2) return 'en-IN';
  const lettered = LETTERS.find(([code, letters]) => of(code)!.script === top.script && letters.test(text)) ?? (top.script === 'devanagari' ? LETTERS.find(([code, letters]) => code === 'sd-IN' && letters.test(text)) : undefined);
  if (lettered) return lettered[0];
  if (top.script !== 'devanagari') return top.usual;
  const said = text.split(/[^\p{L}\p{M}]+/u);
  const hits = WORDS.map(([code, words]) => ({ code, n: said.filter((w) => words.includes(w)).length })).sort((a, b) => b.n - a.n);
  return hits[0]!.n > hits[1]!.n ? hits[0]!.code : top.usual;
}

const sameScript = (a: string, b: string) => of(a)?.script === of(b)?.script || (a === 'sd-IN' && of(b)?.script === 'devanagari') || (b === 'sd-IN' && of(a)?.script === 'devanagari');

/**
 * Whether the language a text was written in still counts for its letters. For those without a voice it does whatever the
 * script: which one the translator writes them in is not promised.
 */
const holds = (letters: string, known: string) => sameScript(letters, known) || !full(known);

/** The language a text is in. `known` is the one it was written in, which counts wherever its letters allow it. */
export function voiceFor(text: string, known?: string): string {
  const letters = languageOf(text);
  return known && (letters === 'en-IN' || holds(letters, known)) ? known : letters;
}

/** Whether a text has to be put into `wanted`. Its letters alone do not tell every language from another: `known` does. */
export function needsTranslation(text: string, wanted: string, known?: string): boolean {
  if (!wanted || !/\p{L}/u.test(text)) return false;
  const letters = languageOf(text);
  // Latin letters may be Hindi or anything else: that is translated, as before.
  if (letters !== 'en-IN' && known && holds(letters, known)) return known !== wanted;
  return letters !== wanted;
}

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/g;
/** Whether most of its letters run from right to left. */
export function rightToLeft(text: string): boolean {
  const rtl = text.match(RTL)?.length ?? 0;
  return rtl > 0 && rtl > (text.match(/[a-z\u0900-\u0dff\u1c50-\u1c7f\uabc0-\uabff]/gi)?.length ?? 0) / 2;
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
