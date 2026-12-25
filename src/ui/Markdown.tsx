import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import { memo, useMemo, useState } from 'react';
import { Alert, ScrollView, type TextStyle, View } from 'react-native';

import { type Block, markdown, type Span } from '../logic/markdown';
import { feel } from './feel';
import { Icon } from './Icon';
import { Round, T, TYPE, usePalette } from './kit';

/** The words of a link can say anything, so the address itself is shown before it is opened. */
function openLink(link: string) {
  Alert.alert('Open this link?', link, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Open', onPress: () => void WebBrowser.openBrowserAsync(link).catch(() => Alert.alert('This link could not be opened.')) },
  ]);
}

function Spans({ spans }: { spans: Span[] }) {
  const palette = usePalette();
  return spans.map(({ text, strong, em, strike, code, link }, i) => {
    if (!strong && !em && !strike && !code && !link) return text;
    const style: TextStyle = {
      ...(code ? { ...TYPE.code, fontSize: 14, backgroundColor: palette.surface1 } : strong ? { fontFamily: TYPE.strong.fontFamily } : {}),
      ...(em ? { fontStyle: 'italic' } : {}),
      ...(strike || link ? { textDecorationLine: strike ? 'line-through' : 'underline' } : {}),
    };
    return (
      <T key={i} type="inherit" style={style} {...(link ? { accessibilityRole: 'link', onPress: () => openLink(link) } : {})}>
        {text}
      </T>
    );
  });
}

function Code({ language, text }: { language: string; text: string }) {
  const palette = usePalette();
  const [copied, setCopied] = useState(false);
  return (
    <View style={{ borderRadius: 14, backgroundColor: palette.surface1, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 14 }}>
        <T type="label" tone="subtle" style={{ flex: 1 }}>
          {language}
        </T>
        <Round
          label={copied ? 'Copied' : 'Copy code'}
          icon={copied ? 'check' : 'copy'}
          fill="transparent"
          color={palette.muted}
          onPress={() => {
            feel('tap');
            void Clipboard.setStringAsync(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 14 }}>
        <T type="code" selectable>
          {text}
        </T>
      </ScrollView>
    </View>
  );
}

const CELL = { least: 72, most: 220, letter: 8.5, room: 24 };

function Table({ head, rows }: { head: Span[][]; rows: Span[][][] }) {
  const palette = usePalette();
  const all = [head, ...rows];
  const widths = head.map((_, c) => Math.min(CELL.most, Math.max(CELL.least, CELL.room + CELL.letter * Math.max(...all.map((r) => (r[c] ?? []).reduce((sum, s) => sum + s.text.length, 0))))));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View>
        {all.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', borderBottomWidth: r < all.length - 1 ? 1 : 0, borderColor: palette.surface3 }}>
            {widths.map((width, c) => (
              <T key={c} selectable type="small" tone={r ? 'ink' : 'muted'} style={{ width, paddingVertical: 8, paddingRight: 16 }}>
                <Spans spans={row[c] ?? []} />
              </T>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Shown({ block }: { block: Block }) {
  const palette = usePalette();
  switch (block.kind) {
    case 'text': {
      const type = !block.level ? 'body' : block.level <= 2 ? 'heading' : 'strong';
      return (
        <T selectable type={type} accessibilityRole={block.level ? 'header' : undefined} style={block.level ? { paddingTop: 6 } : undefined}>
          <Spans spans={block.spans} />
        </T>
      );
    }
    case 'code':
      return <Code language={block.language} text={block.text} />;
    case 'rule':
      return <View style={{ height: 1, marginVertical: 6, backgroundColor: palette.surface3 }} />;
    case 'quote':
      return (
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ width: 2, borderRadius: 1, backgroundColor: palette.surface3 }} />
          <View style={{ flex: 1, gap: 8 }}>
            <Blocks blocks={block.blocks} />
          </View>
        </View>
      );
    case 'table':
      return <Table head={block.head} rows={block.rows} />;
    case 'list':
      return (
        <View style={{ gap: 6 }}>
          {block.items.map((item, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
              {item.checked === undefined ? (
                <T tone="muted" style={{ minWidth: 16, fontVariant: ['tabular-nums'] }}>
                  {block.start === null ? '•' : `${block.start + i}.`}
                </T>
              ) : (
                <View accessible accessibilityLabel={item.checked ? 'Done' : 'Open'} style={{ width: 18, height: 18, marginTop: 3, borderRadius: 5, borderWidth: 1.5, borderColor: palette.subtle, alignItems: 'center', justifyContent: 'center' }}>
                  {item.checked && <Icon name="check" size={13} color={palette.ink} />}
                </View>
              )}
              <View style={{ flex: 1, gap: 6 }}>
                <Blocks blocks={item.blocks} />
              </View>
            </View>
          ))}
        </View>
      );
  }
}

const Blocks = ({ blocks }: { blocks: Block[] }) => blocks.map((block, i) => <Shown key={i} block={block} />);

/** What the bot says. It is read again only when its words change. */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => markdown(text), [text]);
  return (
    <View style={{ gap: 10 }}>
      <Blocks blocks={blocks} />
    </View>
  );
});
