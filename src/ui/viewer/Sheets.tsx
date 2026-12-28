import { FlashList } from '@shopify/flash-list';
import { memo, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { type Cell, letters, type Sheet } from '../../logic/documents/sheets';
import { T, usePalette } from '../kit';

const NUMBER = 44;
const CELL = { least: 64, most: 260, letter: 8.4, room: 27 };

const Line = memo(function Line({ row, at, widths }: { row: Cell[]; at: number; widths: number[] }) {
  const palette = usePalette();
  return (
    <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: palette.surface3 }}>
      <T type="label" tone="subtle" style={{ width: NUMBER, textAlign: 'center', paddingVertical: 10, backgroundColor: palette.surface1 }}>
        {at + 1}
      </T>
      {widths.map((width, c) => {
        const cell = row[c];
        return (
          <T key={c} selectable type="small" numberOfLines={4} style={{ width, paddingHorizontal: 12, paddingVertical: 8, borderLeftWidth: 1, borderColor: palette.surface3, ...(cell?.right ? { textAlign: 'right', fontVariant: ['tabular-nums'] } : {}), ...(cell?.strong ? { fontFamily: 'GeneralSans-Regular' } : {}) }}>
            {cell?.text ?? ''}
          </T>
        );
      })}
    </View>
  );
});

function Grid({ sheet }: { sheet: Sheet }) {
  const palette = usePalette();
  const [height, setHeight] = useState(0);
  const widths = useMemo(() => {
    const wide = sheet.rows[0]?.length ?? 0;
    const looked = sheet.rows.slice(0, 200);
    return Array.from({ length: wide }, (_, c) => Math.min(CELL.most, Math.max(CELL.least, CELL.room + CELL.letter * Math.max(0, ...looked.map((r) => Math.max(...(r[c]?.text ?? '').split('\n').map((l) => l.length)))))));
  }, [sheet]);
  if (!widths.length) return <T tone="muted" style={{ padding: 20 }}>This sheet is empty.</T>;
  const across = NUMBER + widths.reduce((a, b) => a + b, 0);
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <ScrollView horizontal>
        <View style={{ width: across, height }}>
          <View style={{ flexDirection: 'row', backgroundColor: palette.surface1, borderBottomWidth: 1, borderColor: palette.surface3 }}>
            <View style={{ width: NUMBER }} />
            {widths.map((width, c) => (
              <T key={c} type="label" tone="subtle" style={{ width, textAlign: 'center', paddingVertical: 8 }}>
                {letters(c)}
              </T>
            ))}
          </View>
          <FlashList
            data={sheet.rows}
            keyExtractor={(_, i) => String(i)}
            renderItem={({ item, index }) => <Line row={item} at={index} widths={widths} />}
            ListFooterComponent={
              sheet.more ? (
                <T type="small" tone="muted" style={{ padding: 16 }}>
                  More rows are available. Open the file in another app to see them.
                </T>
              ) : null
            }
          />
        </View>
      </ScrollView>
    </View>
  );
}

export function Sheets({ sheets }: { sheets: Sheet[] }) {
  const palette = usePalette();
  const [at, setAt] = useState(0);
  const sheet = sheets[at];
  if (!sheet) return <T tone="muted" style={{ padding: 20 }}>There is no sheet in it.</T>;
  return (
    <View style={{ flex: 1 }}>
      <Grid key={at} sheet={sheet} />
      {sheets.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
          {sheets.map((s, i) => (
            <Pressable key={i} accessibilityRole="tab" accessibilityState={{ selected: i === at }} onPress={() => setAt(i)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 24, backgroundColor: i === at ? palette.surface3 : 'transparent' }}>
              <T type="small" tone={i === at ? 'ink' : 'muted'}>
                {s.name}
              </T>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
