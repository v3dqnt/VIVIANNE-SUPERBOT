import { outside } from '../bot/prompt';
import type { FileToSend } from '../client/types';
import { toBase64 } from '../logic/jobs';
import { documentText, openDocument } from '../logic/documents/open';
import type { Sarvam } from './sarvam';

const PICTURES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
/** What Sarvam Vision reads. */
const PAGES: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const MOST_PICTURE = 8 * 1024 * 1024;
const MOST_DOCUMENT = 25 * 1024 * 1024;
export const MOST_READ = 24_000;

const ending = (name: string) => name.toLowerCase().split('.').pop() ?? '';
export const isPicture = (name: string) => ending(name) in PICTURES;

/**
 * What is in a file, as text the model gets as data. Office files, tables, books and text are read on the phone. Pictures are looked at by a Token Factory model; pages, and
 * pictures of pages, are read by Sarvam Vision.
 */
export async function readFile(sarvam: Sarvam, file: FileToSend, question: string): Promise<string> {
  const told = (text: string) => outside(file.name, text.length > MOST_READ ? `${text.slice(0, MOST_READ)}\n[The rest is left out.]` : text);
  const kind = ending(file.name);
  const bytes = await file.bytes();
  const page = async () => sarvam.read({ name: file.name, type: PAGES[kind]!, bytes });
  if (kind in PICTURES) {
    if (bytes.length > MOST_PICTURE) return `[${file.name} is too large to look at.]`;
    const seen = await sarvam.look(`data:${PICTURES[kind]};base64,${toBase64(bytes)}`, question);
    if (!/^\W*page\b/i.test(seen) || !(kind in PAGES)) return told(seen);
    // Reading it whole is better than a description of it. If that fails the description is still there.
    return told((await page().catch(() => '')) || seen);
  }
  if (kind in PAGES) return told(await page());
  let doc = null;
  try {
    doc = bytes.length > MOST_DOCUMENT ? null : openDocument(file.name, bytes);
  } catch {
    // Damaged: said below as what cannot be read.
  }
  const text = doc && documentText(doc);
  return text === null ? `[${file.name} cannot be read on the phone. start_work can hand it to the computer.]` : told(text);
}
