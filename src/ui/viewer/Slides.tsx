import { FlashList } from '@shopify/flash-list';
import { memo, useState } from 'react';
import { Image, Pressable, Text, useWindowDimensions, View } from 'react-native';

import type { Deck, Shape, Slide } from '../../logic/documents/slides';
import { T, usePalette } from '../kit';
import { ChartView } from './Chart';
import { Closer } from './Zoom';

/** The phone's own letters run a little wider than those most slides are made with. */
const NARROWER = 0.93;

function Drawn({ shape, by }: { shape: Shape; by: number }) {
  const place = { position: 'absolute', left: shape.x * by, top: shape.y * by, width: shape.w * by, ...(shape.turn ? { transform: [{ rotate: `${shape.turn}deg` }] } : {}) } as const;
  const height = shape.h * by;
  if (shape.kind === 'picture') return <Image source={{ uri: shape.data }} resizeMode="stretch" style={{ ...place, height }} />;
  if (shape.kind === 'chart') {
    return (
      <View style={place}>
        <ChartView chart={shape.chart} colors={shape.colors} width={shape.w * by} height={height} />
      </View>
    );
  }
  if (shape.kind === 'table') {
    return (
      <View style={{ ...place, minHeight: height, borderWidth: 0.5, borderColor: '#8a8d93', backgroundColor: '#ffffff' }}>
        {shape.rows.map((row, r) => (
          <View key={r} style={{ flex: 1, flexDirection: 'row', backgroundColor: r ? undefined : '#dfe2e7' }}>
            {row.map((cell, c) => (
              <Text key={c} allowFontScaling={false} style={{ flex: 1, padding: 4 * by, borderWidth: 0.25, borderColor: '#8a8d93', color: '#16181b', fontSize: shape.size * by * NARROWER, fontWeight: r ? '400' : '700' }}>
                {cell}
              </Text>
            ))}
          </View>
        ))}
      </View>
    );
  }
  const edge = shape.edge ? { borderWidth: Math.max(0.5, by), borderColor: shape.edge } : {};
  return (
    <View style={{ ...place, height, justifyContent: shape.anchor, paddingHorizontal: shape.inset * by, paddingVertical: shape.lines.length ? 3.6 * by : 0, backgroundColor: shape.fill, borderRadius: (shape.round ?? 0) * by, ...edge }}>
      {shape.lines.map((line, i) => (
        <View key={i} style={{ flexDirection: 'row', paddingLeft: line.level * 20 * by, paddingBottom: 3 * by }}>
          {!!line.bullet && (
            <Text allowFontScaling={false} style={{ width: 20 * by, fontSize: (line.words[0]?.size ?? 18) * by * NARROWER, color: line.words[0]?.color ?? '#16181b' }}>
              {line.bullet}
            </Text>
          )}
          <Text allowFontScaling={false} style={{ flex: 1, textAlign: line.align }}>
            {line.words.map((w, j) => (
              <Text key={j} style={{ fontSize: w.size * by * NARROWER, color: w.color ?? '#16181b', fontWeight: w.strong ? '700' : '400', fontStyle: w.em ? 'italic' : 'normal', textDecorationLine: w.under || w.link ? 'underline' : 'none' }}>
                {w.text}
              </Text>
            ))}
          </Text>
        </View>
      ))}
    </View>
  );
}

const Page = memo(function Page({ deck, slide, width }: { deck: Deck; slide: Slide; width: number }) {
  const by = width / deck.width;
  return (
    <View style={{ width, height: deck.height * by, overflow: 'hidden', backgroundColor: slide.background }}>
      {slide.picture && <Image source={{ uri: slide.picture }} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} />}
      {slide.shapes.map((shape, i) => (
        <Drawn key={i} shape={shape} by={by} />
      ))}
    </View>
  );
});

const read = (slide: Slide) => slide.shapes.flatMap((s) => (s.kind === 'text' ? s.lines.map((l) => l.words.map((w) => w.text).join('')) : s.kind === 'table' || s.kind === 'chart' ? (s.kind === 'chart' ? s.chart.rows : s.rows).map((r) => r.join(', ')) : [])).filter((t) => t.trim()).join('. ');

export function Slides({ deck }: { deck: Deck }) {
  const palette = usePalette();
  const width = Math.min(useWindowDimensions().width, 680) - 24;
  const [near, setNear] = useState<Slide | null>(null);
  return (
    <>
      <FlashList
        data={deck.slides}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32 }}
        ListEmptyComponent={<T tone="muted">There is no slide in it.</T>}
        renderItem={({ item, index }) => (
          <View style={{ paddingBottom: 20, gap: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Slide ${index + 1} of ${deck.slides.length}. ${read(item)}`} accessibilityHint="Shows it larger" onPress={() => setNear(item)} style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: palette.surface3 }}>
              <Page deck={deck} slide={item} width={width - 2} />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 8 }}>
              <T type="label" tone="subtle">
                {index + 1}
              </T>
              {!!item.notes && (
                <T type="small" tone="muted" selectable style={{ flex: 1 }}>
                  {item.notes}
                </T>
              )}
            </View>
          </View>
        )}
      />
      {near && <Closer onClose={() => setNear(null)}>{(room) => <Page deck={deck} slide={near} width={Math.min(room.width, (room.height * deck.width) / deck.height)} />}</Closer>}
    </>
  );
}
