/** Code in pieces, so that it can be read at a glance. It knows no grammar: only what looks alike in most languages. */
export type Piece = { text: string; as?: 'word' | 'quote' | 'note' | 'number' | 'more' | 'less' };

const WORDS = new Set(
  ('abstract and as async await begin bool boolean break case catch char class const continue def default defer del delete do double elif else end enum except export extends extern false final finally float fn for foreach from func function go if ' +
    'impl implements import in include init instanceof int interface internal is lambda let long loop match mod module move mut namespace native new nil not null None object of operator or override package pass private protected protocol pub public raise ref ' +
    'repeat require return self Self sealed short signed sizeof static string struct super switch synchronized template then this throw throws trait transient true True False try type typedef typeof union unless unsafe unsigned until use using val var virtual void volatile when where while with yield ' +
    'select insert update into values join left right inner outer on group by order having limit create table drop alter primary echo done fi esac local').split(' '),
);
const HASH = ['python', 'ruby', 'bash', 'sh', 'shell', 'zsh', 'yaml', 'toml', 'perl', 'r', 'powershell', 'ps1', 'dockerfile', 'makefile', 'ini', 'elixir', 'julia', 'nix', 'conf', 'env', 'console'];
const DASHES = ['sql', 'lua', 'haskell', 'ada', 'elm'];
const PLAIN = ['', 'text', 'txt', 'plaintext', 'output', 'log', 'markdown', 'md', 'csv', 'tsv'];
/** Longer than this it is shown in one colour. */
const MOST = 60_000;

const quotes = String.raw`"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'|` + '`(?:\\\\.|[^`\\\\])*`?';

export function pieces(code: string, language: string): Piece[] {
  const lang = language.toLowerCase();
  if (PLAIN.includes(lang) || code.length > MOST) return [{ text: code }];
  if (lang === 'diff') {
    return code.split(/(?<=\n)/).map((l): Piece => ({ text: l, ...(/^(\+\+\+|---|@@|diff |index )/.test(l) ? { as: 'note' } : l[0] === '+' ? { as: 'more' } : l[0] === '-' ? { as: 'less' } : {}) }));
  }
  const markup = ['html', 'xml', 'svg', 'vue'].includes(lang);
  const notes = markup ? String.raw`<!--[\s\S]*?(?:-->|$)` : HASH.includes(lang) ? String.raw`(?<![\w$&])#[^\n]*` : DASHES.includes(lang) ? String.raw`--[^\n]*|/\*[\s\S]*?(?:\*/|$)` : String.raw`(?<!:)//[^\n]*|/\*[\s\S]*?(?:\*/|$)`;
  const pattern = new RegExp(`(${notes})|(${quotes})|(${markup ? String.raw`</?[\w:-]+|/?>` : String.raw`[A-Za-z_$][\w$]*`})|((?<![\\w.])\\d[\\w.]*)`, 'g');
  const out: Piece[] = [];
  let at = 0;
  const add = (text: string, as?: Piece['as']) => {
    const last = out.at(-1);
    if (last && last.as === as) last.text += text;
    else if (text) out.push(as ? { text, as } : { text });
  };
  for (const m of code.matchAll(pattern)) {
    if (m.index > at) add(code.slice(at, m.index));
    at = m.index + m[0].length;
    const word = !!m[3] && (markup || WORDS.has(m[3]) || (lang === 'sql' && WORDS.has(m[3].toLowerCase())));
    // The name of a field in JSON is what one looks for.
    const field = !!m[2] && ['json', 'jsonc', 'json5'].includes(lang) && /^\s*:/.test(code.slice(at, at + 4));
    add(m[0], m[1] ? 'note' : field || word ? 'word' : m[2] ? 'quote' : m[4] ? 'number' : undefined);
  }
  if (at < code.length) add(code.slice(at));
  return out;
}
