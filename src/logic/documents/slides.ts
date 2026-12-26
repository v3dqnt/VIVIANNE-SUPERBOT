import type { Block, Span } from '../markdown';
import type { Archive } from './archive';
import { gathered, type Listed } from './word';
import { all, child, children, type Node, nodes, within, words } from './xml';

/** Sizes and places are in points of the slide, `size` too. */
export type Words = { text: string; size: number; color?: string; strong?: true; em?: true; under?: true; link?: string };
export type Line = { words: Words[]; align: 'left' | 'center' | 'right'; bullet?: string; level: number };
export type Shape = { x: number; y: number; w: number; h: number; turn?: number } & (
  | { kind: 'text'; lines: Line[]; fill?: string; edge?: string; round?: number; anchor: 'flex-start' | 'center' | 'flex-end'; inset: number }
  | { kind: 'picture'; data: string }
  | { kind: 'table'; rows: string[][]; size: number }
  | { kind: 'chart'; chart: Chart; colors: string[] }
);
/** `rows` holds the numbers as a table: names on top and in front. */
export type Chart = { as: 'columns' | 'bars' | 'line' | 'pie'; rows: string[][] };
export type Slide = { background: string; picture?: string; shapes: Shape[]; blocks: Block[]; notes: string };
export type Deck = { width: number; height: number; slides: Slide[] };

const PT = 12700;
const MOST_SLIDES = 300;
type Place = (box: { x: number; y: number; w: number; h: number }) => { x: number; y: number; w: number; h: number };

export function slides(from: Archive): Deck {
  const main = 'ppt/presentation.xml';
  const show = child(from.xml(main), 'presentation');
  const links = from.links(main);
  const size = child(show, 'sldSz');
  const [width, height] = [Number(size?.at.cx ?? 12192000) / PT, Number(size?.at.cy ?? 6858000) / PT];
  const pages = new Map<string, { root: Node | undefined; links: Record<string, string> }>();
  const page = (name: string | undefined) => {
    if (!name) return undefined;
    const had = pages.get(name) ?? { root: nodes(from.xml(name))[0], links: from.links(name) };
    pages.set(name, had);
    return had;
  };
  const linked = (of: Record<string, string> | undefined, folder: string) => Object.values(of ?? {}).find((t) => t.includes(`/${folder}/`));

  const made = children(child(show, 'sldIdLst'), 'sldId')
    .slice(0, MOST_SLIDES)
    .map((id) => links[id.at['r:id'] ?? ''])
    .filter((name) => !!name)
    .map((name) => one(name!))
    .filter((s) => s !== null);
  return { width, height, slides: made };

  function one(name: string): Slide | null {
    const slide = page(name);
    if (!slide?.root || slide.root.at.show === '0') return null;
    const layout = page(linked(slide.links, 'slideLayouts'));
    const master = page(linked(layout?.links, 'slideMasters'));
    const theme = within(nodes(from.xml(linked(master?.links, 'theme') ?? ''))[0], 'themeElements', 'clrScheme');
    const map = child(master?.root, 'clrMap')?.at ?? {};
    const styles = child(master?.root, 'txStyles');

    function color(fill: Node | undefined): string | undefined {
      const c = nodes(fill)[0];
      if (!c) return undefined;
      let hex = c.tag === 'srgbClr' ? c.at.val : c.tag === 'sysClr' ? c.at.lastClr : undefined;
      if (c.tag === 'schemeClr') {
        const known = nodes(child(theme, map[c.at.val ?? ''] ?? c.at.val ?? ''))[0];
        hex = known?.at.lastClr ?? known?.at.val;
      }
      if (!hex || !/^[\da-f]{6}$/i.test(hex)) return undefined;
      const part = (tag: string) => (child(c, tag) ? Number(child(c, tag)!.at.val) / 100_000 : undefined);
      const [mod, off, tint, shade, alpha] = [part('lumMod') ?? 1, part('lumOff') ?? 0, part('tint'), part('shade'), part('alpha')];
      const rgb = [0, 2, 4].map((i) => {
        let v = parseInt(hex!.slice(i, i + 2), 16) * mod + 255 * off;
        if (tint !== undefined) v = v * tint + 255 * (1 - tint);
        if (shade !== undefined) v *= shade;
        return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
      });
      return `#${rgb.join('')}${alpha === undefined ? '' : Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
    }
    const scheme = (val: string) => color({ tag: '', at: {}, kids: [{ tag: 'schemeClr', at: { val }, kids: [] }] });
    /** One colour for a fill. A run of colours is shown as its first. */
    function filled(parent: Node | undefined): string | undefined {
      const solid = child(parent, 'solidFill');
      return color(solid) ?? color(nodes(within(parent, 'gradFill', 'gsLst'))[0]);
    }

    type Ph = { type: string; idx?: string };
    const holder = (sp: Node): Ph | undefined => {
      const ph = nodes(sp).map((n) => within(n, 'nvPr', 'ph')).find((x) => x);
      return ph && { type: ph.at.type ?? 'body', idx: ph.at.idx };
    };
    const shapesOf = (root: Node | undefined) => all(within(root, 'cSld', 'spTree'), 'sp');
    function alike(root: Node | undefined, ph: Ph | undefined): Node | undefined {
      if (!ph) return undefined;
      const same = (a: string) => (a === 'ctrTitle' ? 'title' : a === 'subTitle' ? 'body' : a);
      const each = shapesOf(root).map((sp) => ({ sp, own: holder(sp) }));
      return (each.find((e) => e.own && ph.idx !== undefined && e.own.idx === ph.idx) ?? each.find((e) => e.own && same(e.own.type) === same(ph.type)))?.sp;
    }

    function box(xfrm: Node | undefined) {
      const [off, ext] = [child(xfrm, 'off'), child(xfrm, 'ext')];
      return off && ext ? { x: Number(off.at.x) / PT, y: Number(off.at.y) / PT, w: Number(ext.at.cx) / PT, h: Number(ext.at.cy) / PT } : undefined;
    }

    const blocks: { y: number; x: number; blocks: Block[] }[] = [];
    const out: Shape[] = [];

    function text(sp: Node, of: typeof slide): { lines: Line[]; blocks: (Block | Listed)[]; anchor: 'flex-start' | 'center' | 'flex-end'; inset: number } {
      const ph = holder(sp);
      const parents = [alike(layout?.root, ph), alike(master?.root, ph)];
      const title = ph && /title/i.test(ph.type);
      const base = child(styles, title ? 'titleStyle' : ph ? 'bodyStyle' : 'otherStyle');
      const body = child(sp, 'txBody');
      const frames = [body, ...parents.map((p) => child(p, 'txBody'))].map((b) => child(b, 'bodyPr'));
      const anchor = frames.map((f) => f?.at.anchor).find((a) => a);
      const scale = Number(within(frames[0], 'normAutofit')?.at.fontScale ?? 100_000) / 100_000;
      const lines: Line[] = [];
      const said: (Block | Listed)[] = [];
      const counted: number[] = [];
      for (const p of children(body, 'p')) {
        const own = child(p, 'pPr');
        const level = Number(own?.at.lvl ?? 0);
        const name = `lvl${level + 1}pPr`;
        const looks = [own, ...[body, ...parents.map((x) => child(x, 'txBody'))].map((b) => within(b, 'lstStyle', name)), child(base, name)];
        const first = <R,>(get: (n: Node) => R | undefined): R | undefined => {
          for (const l of looks) {
            const found = l && get(l);
            if (found !== undefined) return found;
          }
          return undefined;
        };
        const def = <R,>(get: (n: Node) => R | undefined) => first((l) => (child(l, 'defRPr') ? get(child(l, 'defRPr')!) : undefined));
        const run = (r: Node): Words[] => {
          if (r.tag === 'br') return [{ text: '\n', size: 1 }];
          if (r.tag !== 'r' && r.tag !== 'fld') return [];
          const look = child(r, 'rPr');
          const link = of?.links[child(look, 'hlinkClick')?.at['r:id'] ?? ''];
          const is = (a: string) => (look?.at[a] ?? def((d) => d.at[a])) === '1';
          return [{
            text: words(child(r, 't')),
            size: (Number(look?.at.sz ?? def((d) => d.at.sz) ?? 1800) / 100) * scale,
            color: filled(look) ?? def(filled) ?? scheme('tx1'),
            ...(is('b') ? { strong: true as const } : {}),
            ...(is('i') ? { em: true as const } : {}),
            ...((look?.at.u ?? 'none') !== 'none' ? { under: true as const } : {}),
            ...(/^https?:\/\//i.test(link ?? '') ? { link } : {}),
          }];
        };
        const all = nodes(p).flatMap(run);
        const has = all.some((w) => w.text.trim());
        const align = own?.at.algn ?? first((l) => l.at.algn);
        const mark = first((l) => nodes(l).find((n) => ['buNone', 'buChar', 'buAutoNum'].includes(n.tag)));
        const numbered = mark?.tag === 'buAutoNum';
        counted.length = level + 1;
        if (has && numbered) counted[level] = (counted[level] ?? 0) + 1;
        const bullet = has && mark && mark.tag !== 'buNone' ? (numbered ? `${counted[level]}.` : /^[\w\uf000-\uf0ff]$/.test(mark.at.char ?? '') ? '•' : (mark.at.char ?? '•')) : undefined;
        lines.push({ words: all.length ? all : [{ text: ' ', size: (Number(child(p, 'endParaRPr')?.at.sz ?? def((d) => d.at.sz) ?? 1800) / 100) * scale }], align: align === 'ctr' ? 'center' : align === 'r' ? 'right' : 'left', level, ...(bullet ? { bullet } : {}) });
        if (!has) continue;
        const spans = all.map((w): Span => ({ text: w.text, ...(w.strong && !title ? { strong: true } : {}), ...(w.em ? { em: true } : {}), ...(w.link ? { link: w.link } : {}) }));
        said.push(bullet ? { level, ordered: numbered, blocks: [{ kind: 'text', spans }] } : { kind: 'text', ...(title ? { level: 2 } : {}), spans });
      }
      return { lines: said.length ? lines : [], blocks: said, anchor: anchor === 'ctr' ? 'center' : anchor === 'b' ? 'flex-end' : 'flex-start', inset: Number(frames[0]?.at.lIns ?? 91440) / PT };
    }

    function draw(parent: Node | undefined, place: Place, of: typeof slide, behind = false) {
      for (const n of nodes(parent)) {
        if (n.tag === 'grpSp') {
          const xfrm = within(n, 'grpSpPr', 'xfrm');
          const outer = box(xfrm);
          const [off, ext] = [child(xfrm, 'chOff'), child(xfrm, 'chExt')];
          if (!outer || !off || !ext) draw(n, place, of, behind);
          else {
            const [ox, oy] = [Number(off.at.x) / PT, Number(off.at.y) / PT];
            const [sx, sy] = [outer.w / (Number(ext.at.cx) / PT || 1), outer.h / (Number(ext.at.cy) / PT || 1)];
            draw(n, (b) => place({ x: outer.x + (b.x - ox) * sx, y: outer.y + (b.y - oy) * sy, w: b.w * sx, h: b.h * sy }), of, behind);
          }
          continue;
        }
        if (n.tag === 'AlternateContent') {
          draw(child(n, 'Choice') ?? child(n, 'Fallback'), place, of, behind);
          continue;
        }
        if (n.tag === 'graphicFrame') {
          const own = box(child(n, 'xfrm'));
          const data = within(n, 'graphic', 'graphicData');
          const table = child(data, 'tbl');
          const chart = child(data, 'chart');
          const drawn = chart && from.xml(of?.links[chart.at['r:id'] ?? ''] ?? '');
          const numbers = drawn && charted(drawn);
          const rows = table
            ? children(table, 'tr').map((r) => children(r, 'tc').map((c) => all(c, 'p').map((p) => all(p, 't').map(words).join('')).join('\n')))
            : numbers ? numbers.rows : [];
          if (!own || !rows.length) continue;
          const at = place(own);
          const sz = Number(all(table, 'rPr').find((r) => r.at.sz)?.at.sz ?? 1800) / 100;
          if (numbers?.as) out.push({ ...at, kind: 'chart', chart: { as: numbers.as, rows }, colors: [1, 2, 3, 4, 5, 6].map((i) => scheme(`accent${i}`) ?? '#6b7280') });
          else out.push({ ...at, kind: 'table', rows, size: Math.min(sz, (at.h / rows.length) * 0.62) });
          const [head = [], ...rest] = rows.map((r) => r.map((c): Span[] => [{ text: c }]));
          blocks.push({ x: at.x, y: at.y, blocks: [{ kind: 'table', head, rows: rest }] });
          continue;
        }
        if (!['sp', 'pic', 'cxnSp'].includes(n.tag)) continue;
        const ph = holder(n);
        // What a layout holds open for a slide to fill in is not part of the slide.
        if (behind && ph) continue;
        const look = child(n, 'spPr');
        const xfrm = child(look, 'xfrm');
        const own = box(xfrm) ?? box(within(alike(layout?.root, ph), 'spPr', 'xfrm')) ?? box(within(alike(master?.root, ph), 'spPr', 'xfrm'));
        if (!own) continue;
        const at = { ...place(own), ...(Number(xfrm?.at.rot) ? { turn: Number(xfrm!.at.rot) / 60_000 } : {}) };
        const blip = n.tag === 'pic' ? within(n, 'blipFill', 'blip') : within(look, 'blipFill', 'blip');
        const picture = from.picture(of?.links[blip?.at['r:embed'] ?? '']);
        if (picture) out.push({ ...at, kind: 'picture', data: picture });
        if (picture && !behind) blocks.push({ x: at.x, y: at.y, blocks: [{ kind: 'picture', alt: nodes(nodes(n)[0]).find((c) => c.tag === 'cNvPr')?.at.descr ?? '', data: picture }] });
        if (n.tag === 'pic') continue;
        const said = text(n, of);
        const shape = child(look, 'prstGeom')?.at.prst;
        const none = !!child(look, 'noFill');
        const fill = none ? undefined : (filled(look) ?? (picture || ph ? undefined : color(within(n, 'style', 'fillRef')?.at.idx === '0' ? undefined : within(n, 'style', 'fillRef'))));
        const ln = child(look, 'ln');
        const edge = child(ln, 'noFill') ? undefined : (filled(ln) ?? (ph ? undefined : color(within(n, 'style', 'lnRef')?.at.idx === '0' ? undefined : within(n, 'style', 'lnRef'))));
        const flat = n.tag === 'cxnSp' || shape === 'line';
        if (!said.lines.length && !fill && !edge) continue;
        out.push({
          ...at, ...(flat ? { w: Math.max(1, at.w), h: Math.max(1, at.h) } : {}),
          kind: 'text', lines: said.lines, anchor: shape && !ph && !frameAnchor(n) ? 'center' : said.anchor, inset: said.inset,
          ...(flat ? (Math.min(at.w, at.h) < 2 ? { fill: edge } : {}) : { ...(fill ? { fill } : {}), ...(edge ? { edge } : {}) }),
          ...(shape === 'ellipse' ? { round: Math.min(at.w, at.h) / 2 } : shape && /^round/.test(shape) ? { round: Math.min(at.w, at.h) * 0.14 } : {}),
        });
        if (said.blocks.length && !behind) blocks.push({ x: at.x, y: at.y - (ph && /title/i.test(ph.type) ? 10_000 : 0), blocks: gathered(said.blocks) });
      }
    }

    const back = [slide, layout, master].map((p) => ({ p, bg: within(p?.root, 'cSld', 'bg') })).find((b) => b.bg);
    const paint = child(back?.bg, 'bgPr');
    const same: Place = (b) => b;
    if (slide.root.at.showMasterSp !== '0') {
      if (layout?.root?.at.showMasterSp !== '0') draw(within(master?.root, 'cSld', 'spTree'), same, master, true);
      draw(within(layout?.root, 'cSld', 'spTree'), same, layout, true);
    }
    draw(within(slide.root, 'cSld', 'spTree'), same, slide);
    const notes = page(linked(slide.links, 'notesSlides'));
    const spoken = shapesOf(notes?.root).filter((sp) => holder(sp)?.type === 'body').flatMap((sp) => all(sp, 'p').map((p) => all(p, 't').map(words).join('')));
    return {
      background: filled(paint) ?? color(child(back?.bg, 'bgRef')) ?? '#ffffff',
      picture: from.picture(back?.p?.links[within(paint, 'blipFill', 'blip')?.at['r:embed'] ?? '']),
      shapes: out,
      blocks: blocks.sort((a, b) => Math.round(a.y / 20) - Math.round(b.y / 20) || a.x - b.x).flatMap((b) => b.blocks),
      notes: spoken.join('\n').trim(),
    };
  }
}

const frameAnchor = (sp: Node) => within(sp, 'txBody', 'bodyPr')?.at.anchor;

/** The numbers behind a chart, and how they are drawn, when that is one of the common ways. */
function charted(root: Node | undefined): { as?: Chart['as']; rows: string[][] } {
  const has = (tag: string) => all(root, tag)[0];
  const bars = has('barChart') ?? has('bar3DChart');
  const as = bars ? (child(bars, 'barDir')?.at.val === 'bar' ? 'bars' : 'columns') : (has('lineChart') ?? has('areaChart')) ? 'line' : (has('pieChart') ?? has('doughnutChart')) ? 'pie' : undefined;
  const series = all(root, 'ser');
  const values = (n: Node | undefined) => all(n, 'pt').map((p) => words(child(p, 'v')));
  const names = values(child(series[0], 'cat'));
  if (!series.length) return { rows: [] };
  const rows = [
    ['', ...series.map((s) => values(child(s, 'tx'))[0] ?? '')],
    ...Array.from({ length: Math.max(names.length, ...series.map((s) => values(child(s, 'val')).length)) }, (_, i) => [names[i] ?? '', ...series.map((s) => values(child(s, 'val'))[i] ?? '')]),
  ];
  return { as, rows };
}
