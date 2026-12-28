import * as Clipboard from 'expo-clipboard';
import { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, type TextStyle, useWindowDimensions, View } from 'react-native';

import { type Piece, pieces } from '../logic/code';
import { type Block, markdown, type Span } from '../logic/markdown';
import { directed } from './direction';
import { feel } from './feel';
import { Icon, type IconName } from './Icon';
import { Round, T, type Tone, TYPE, usePalette } from './kit';
import { openLink } from './links';
import { Picture } from './viewer/Picture';

type Of<K extends Block['kind']> = Extract<Block, { kind: K }>;

const plain = (spans: Span[]) => spans.map((s) => s.text).join('');
/** The words of blocks, without their code: code always runs from left to right. */
const wordsIn = (blocks: Block[]): string => blocks.map((b) => (b.kind === 'text' ? plain(b.spans) : b.kind === 'quote' ? wordsIn(b.blocks) : b.kind === 'list' ? b.items.map((i) => wordsIn(i.blocks)).join(' ') : '')).join(' ');

function Spans({ spans }: { spans: Span[] }) {
  const palette = usePalette();
  return spans.map(({ text, strong, em, strike, under, mark, code, link }, i) => {
    if (!strong && !em && !strike && !under && !mark && !code && !link) return text;
    const lines = [strike && 'line-through', (under || link) && 'underline'].filter(Boolean).join(' ');
    const style: TextStyle = {
      ...(code ? { ...TYPE.code, fontSize: 14, backgroundColor: palette.surface2 } : strong ? { fontFamily: TYPE.strong.fontFamily } : {}),
      ...(em ? { fontStyle: 'italic' } : {}),
      ...(mark ? { backgroundColor: palette.surface3 } : {}),
      ...(lines ? { textDecorationLine: lines as TextStyle['textDecorationLine'] } : {}),
    };
    return (
      <T key={i} type="inherit" style={style} {...(link ? { accessibilityRole: 'link', onPress: () => openLink(link) } : {})}>
        {code ? `\u2009${text}\u2009` : text}
      </T>
    );
  });
}

/** Copies, and says so on itself for a moment. */
export function Copy({ text, label, size }: { text: string; label: string; size?: number }) {
  const palette = usePalette();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const back = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(back);
  }, [copied]);
  return (
    <Round
      label={copied ? 'Copied' : label}
      icon={copied ? 'check' : 'copy'}
      size={size}
      fill="transparent"
      color={palette.subtle}
      onPress={() => {
        feel('tap');
        void Clipboard.setStringAsync(text).then(() => setCopied(true));
      }}
    />
  );
}

/** Code in shades of the words' own colour. Green and red are only for what was added and taken away. */
export function CodeText({ text, language }: { text: string; language: string }) {
  const palette = usePalette();
  const made = useMemo(() => pieces(text, language), [text, language]);
  const looks: Record<NonNullable<Piece['as']>, TextStyle> = {
    word: { fontFamily: 'JetBrainsMono-Regular' }, quote: { color: palette.muted }, number: { color: palette.muted }, note: { color: palette.subtle, fontStyle: 'italic' }, more: { color: palette.success }, less: { color: palette.danger },
  };
  return (
    <T type="code" selectable>
      {made.map((p, i) => (p.as ? <T key={i} type="inherit" style={looks[p.as]}>{p.text}</T> : p.text))}
    </T>
  );
}

function Code({ block: { language, text } }: { block: Of<'code'> }) {
  const palette = usePalette();
  return (
    <View style={{ borderRadius: 16, backgroundColor: palette.surface1, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 16 }}>
        <T type="label" tone="subtle" style={{ flex: 1 }}>
          {language}
        </T>
        <Copy text={text} label="Copy code" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <CodeText text={text} language={language} />
      </ScrollView>
    </View>
  );
}

const CELL = { least: 72, most: 220, letter: 8.5, room: 29 };

function Table({ block: { head, rows, sides } }: { block: Of<'table'> }) {
  const palette = usePalette();
  const [room, setRoom] = useState(0);
  const all = [head, ...rows];
  const wanted = head.map((_, c) => Math.min(CELL.most, Math.max(CELL.least, CELL.room + CELL.letter * Math.max(...all.map((r) => Math.max(...(r[c] ?? []).map((s) => s.text).join('').split('\n').map((l) => l.length)))))));
  // A narrow table takes the whole width, so its edge is the edge of the words around it.
  const by = Math.max(1, room / wanted.reduce((a, b) => a + b, 0));
  const widths = wanted.map((w) => w * by);
  // The first column of a right-to-left table is the one on the right.
  const way = directed(all.flat().map(plain).join(' '));
  return (
    <View style={{ borderRadius: 16, backgroundColor: palette.surface1, overflow: 'hidden' }} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          {all.map((row, r) => (
            <View key={r} style={{ flexDirection: way.row, borderTopWidth: r ? 1 : 0, borderColor: palette.surface3, backgroundColor: r ? undefined : palette.surface2 }}>
              {widths.map((width, c) => {
                const cell = directed(plain(row[c] ?? []));
                return (
                  <T key={c} selectable type="small" style={{ width, paddingVertical: 10, paddingHorizontal: 14, textAlign: sides?.[c] ?? (cell.rtl ? 'right' : 'left'), ...(r ? {} : { fontFamily: TYPE.strong.fontFamily }), ...(sides?.[c] === 'right' ? { fontVariant: ['tabular-nums'] } : {}) }}>
                    {cell.mark}
                    <Spans spans={row[c] ?? []} />
                  </T>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const NOTICE: Record<NonNullable<Of<'quote'>['note']>, { name: string; icon: IconName; tone: Tone }> = {
  note: { name: 'Note', icon: 'info', tone: 'muted' },
  tip: { name: 'Tip', icon: 'done', tone: 'success' },
  important: { name: 'Important', icon: 'alert', tone: 'ink' },
  warning: { name: 'Warning', icon: 'alert', tone: 'warning' },
  caution: { name: 'Careful', icon: 'failed', tone: 'danger' },
};

function Quote({ block }: { block: Of<'quote'> }) {
  const palette = usePalette();
  if (!block.note) {
    return (
      <View style={{ flexDirection: directed(wordsIn(block.blocks)).row, gap: 14 }}>
        <View style={{ width: 2, backgroundColor: palette.surface3 }} />
        <View style={{ flex: 1, gap: 8 }}>
          <Blocks blocks={block.blocks} />
        </View>
      </View>
    );
  }
  const { name, icon, tone } = NOTICE[block.note];
  return (
    <View style={{ borderRadius: 16, backgroundColor: palette.surface1, padding: 16, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name={icon} size={18} color={palette[tone]} />
        <T type="small" tone={tone} style={{ fontFamily: TYPE.strong.fontFamily }}>
          {name}
        </T>
      </View>
      <Blocks blocks={block.blocks} />
    </View>
  );
}

function Fold({ block }: { block: Of<'fold'> }) {
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderRadius: 16, backgroundColor: palette.surface1, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? palette.surface2 : 'transparent' })}>
        <T type="row" style={[{ flex: 1 }, directed(plain(block.title)).text]}>
          {directed(plain(block.title)).mark}
          <Spans spans={block.title} />
        </T>
        <Icon name="down" size={18} color={palette.subtle} turn={open ? 180 : 0} />
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 10 }}>
          <Blocks blocks={block.blocks} />
        </View>
      )}
    </View>
  );
}

/** One that came with its document is shown. One that is only an address is asked for first: whoever has it would learn who looked. */
function Pictured({ block: { data, link, alt } }: { block: Of<'picture'> }) {
  const palette = usePalette();
  const width = Math.min(useWindowDimensions().width, 680) - 40;
  if (data) return <Picture uri={data} alt={alt} most={{ width, height: 460 }} />;
  return (
    <Pressable
      accessibilityRole="link"
      disabled={!link}
      onPress={() => link && openLink(link)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 10, minHeight: 48, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? palette.surface2 : palette.surface1 })}
    >
      <Icon name="image" size={20} color={palette.muted} />
      <T type="small" numberOfLines={2} style={{ flexShrink: 1 }}>
        {alt || 'Picture'}
      </T>
    </Pressable>
  );
}

/** Lists in lists are told apart by the shape in front. */
function Dot({ depth }: { depth: number }) {
  const { subtle } = usePalette();
  const shape = [{ borderRadius: 3, backgroundColor: subtle }, { borderRadius: 3, borderWidth: 1.4, borderColor: subtle }, { borderRadius: 1, backgroundColor: subtle }][Math.min(depth, 2)];
  return <View style={{ width: 6, height: 6, marginTop: 10, marginHorizontal: 5, ...shape }} />;
}

function List({ block, depth }: { block: Of<'list'>; depth: number }) {
  const palette = usePalette();
  const digits = block.start === null ? 0 : String(block.start + block.items.length - 1).length;
  return (
    <View style={{ gap: 6 }}>
      {block.items.map((item, i) => (
        <View key={i} style={{ flexDirection: directed(wordsIn(item.blocks)).row, gap: 8 }}>
          {item.checked !== undefined ? (
            <View accessible accessibilityLabel={item.checked ? 'Done' : 'Open'} style={{ width: 20, height: 20, marginTop: 2, borderRadius: 6, borderWidth: item.checked ? 0 : 1.5, borderColor: palette.subtle, backgroundColor: item.checked ? palette.track : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {item.checked && <Icon name="check" size={14} color={palette.knob} />}
            </View>
          ) : block.start === null ? (
            <Dot depth={depth} />
          ) : (
            <T tone="subtle" style={{ minWidth: 10 + digits * 10, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
              {block.start + i}.
            </T>
          )}
          <View style={{ flex: 1, gap: 6 }}>
            <Blocks blocks={item.blocks} depth={depth + 1} />
          </View>
        </View>
      ))}
    </View>
  );
}

const HEADINGS = ['large', 'heading', 'minor', 'strong', 'strong', 'strong'] as const;

/** A growing reply is read again and again, but only its last part has changed: the others are not drawn again. */
const Shown = memo(
  function Shown({ block, depth, first }: { block: Block; depth: number; first: boolean }) {
    const palette = usePalette();
    switch (block.kind) {
      case 'text': {
        const { level } = block;
        const way = directed(plain(block.spans));
        return (
          <T selectable type={level ? HEADINGS[level - 1] : 'body'} tone={level && level > 4 ? 'muted' : 'ink'} accessibilityRole={level ? 'header' : undefined} style={[level && !first ? { paddingTop: level < 3 ? 14 : 8 } : undefined, way.text]}>
            {way.mark}
            <Spans spans={block.spans} />
          </T>
        );
      }
      case 'math':
        return (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 6 }}>
            <T selectable type="minor" style={{ fontFamily: TYPE.body.fontFamily, lineHeight: 30, textAlign: 'center' }}>
              {block.text}
            </T>
          </ScrollView>
        );
      case 'rule':
        return <View style={{ height: 1, marginVertical: 10, backgroundColor: palette.surface3 }} />;
      case 'code':
        return <Code block={block} />;
      case 'quote':
        return <Quote block={block} />;
      case 'table':
        return <Table block={block} />;
      case 'picture':
        return <Pictured block={block} />;
      case 'fold':
        return <Fold block={block} />;
      case 'list':
        return <List block={block} depth={depth} />;
    }
  },
  (a, b) => a.depth === b.depth && a.first === b.first && (a.block === b.block || JSON.stringify(a.block) === JSON.stringify(b.block)),
);

/** `goesOn`: others stand before these, so a heading keeps its distance. */
export const Blocks = ({ blocks, depth = 0, goesOn = false }: { blocks: Block[]; depth?: number; goesOn?: boolean }) => blocks.map((block, i) => <Shown key={i} block={block} depth={depth} first={!i && !goesOn} />);

/** What the bot says. It is read again only when its words change. */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => markdown(text), [text]);
  return (
    <View style={{ gap: 12 }}>
      <Blocks blocks={blocks} />
    </View>
  );
});
