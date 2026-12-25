const SCRIPTS: [RegExp, string][] = [
  [/[\u0900-\u097f]/g, 'hi-IN'], [/[\u0980-\u09ff]/g, 'bn-IN'], [/[\u0a00-\u0a7f]/g, 'pa-IN'], [/[\u0a80-\u0aff]/g, 'gu-IN'], [/[\u0b00-\u0b7f]/g, 'od-IN'],
  [/[\u0b80-\u0bff]/g, 'ta-IN'], [/[\u0c00-\u0c7f]/g, 'te-IN'], [/[\u0c80-\u0cff]/g, 'kn-IN'], [/[\u0d00-\u0d7f]/g, 'ml-IN'],
];

/** The language to say it in, by its letters. Marathi is written as Hindi is, so it is taken for that. */
export function languageOf(text: string): string {
  const counted = SCRIPTS.map(([letters, language]) => ({ language, n: text.match(letters)?.length ?? 0 })).sort((a, b) => b.n - a.n);
  const latin = text.match(/[a-z]/gi)?.length ?? 0;
  return counted[0]!.n > latin / 2 ? counted[0]!.language : 'en-IN';
}
