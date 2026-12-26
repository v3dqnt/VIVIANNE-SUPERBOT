import { FlashList } from '@shopify/flash-list';
import { useEffect, useState } from 'react';
import { Image, PixelRatio, Pressable, useWindowDimensions, View } from 'react-native';

import { pdfPages } from '../../../modules/pdf-pages';
import { drawnInto } from '../files';
import { T, usePalette } from '../kit';
import { Closer } from './Zoom';

/** A page, drawn when it comes into view. */
function Page({ uri, page, width, height, sharp = 1 }: { uri: string; page: number; width: number; height: number; sharp?: number }) {
  const [drawn, setDrawn] = useState<{ of: number; uri: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const pixels = Math.round(width * PixelRatio.get() * sharp);
  useEffect(() => {
    let here = true;
    // Its address changes with the document, so no page of another one is shown.
    const into = drawnInto(`${hash(uri)}-${page}-${pixels}.png`);
    pdfPages!.draw(uri, page, pixels, into).then(() => here && setDrawn({ of: page, uri: `${into}?${Date.now()}` }), () => here && setFailed(true));
    return () => {
      here = false;
    };
  }, [uri, page, pixels]);
  return (
    <View style={{ width, height, backgroundColor: '#ffffff' }}>
      {drawn?.of === page && <Image source={{ uri: drawn.uri }} fadeDuration={0} style={{ width, height }} />}
      {failed && <T style={{ padding: 20, color: '#16181b' }}>This page could not be drawn.</T>}
    </View>
  );
}
const hash = (text: string) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(36);

export function Pdf({ uri, onProblem }: { uri: string; onProblem: (what: string) => void }) {
  const palette = usePalette();
  const width = Math.min(useWindowDimensions().width, 680) - 24;
  const [shapes, setShapes] = useState<number[] | null>(null);
  const [near, setNear] = useState<number | null>(null);
  useEffect(() => {
    if (!pdfPages) return onProblem('PDFs open in another app here.');
    pdfPages.shapes(uri).then(setShapes, () => onProblem('This PDF is damaged or has a password.'));
  }, [uri, onProblem]);
  if (!shapes) return null;
  return (
    <>
      <FlashList
        data={shapes}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 32 }}
        renderItem={({ item, index }) => (
          <View style={{ paddingBottom: 12, gap: 6 }}>
            <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Page ${index + 1} of ${shapes.length}`} accessibilityHint="Shows it larger" onPress={() => setNear(index)} style={{ borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: palette.surface3 }}>
              <Page uri={uri} page={index} width={width - 2} height={(width - 2) * item} />
            </Pressable>
            <T type="label" tone="subtle" style={{ textAlign: 'center' }}>
              {index + 1} of {shapes.length}
            </T>
          </View>
        )}
      />
      {near !== null && (
        <Closer onClose={() => setNear(null)}>
          {(room) => {
            const wide = Math.min(room.width, room.height / shapes[near]!);
            return <Page uri={uri} page={near} width={wide} height={wide * shapes[near]!} sharp={2.2} />;
          }}
        </Closer>
      )}
    </>
  );
}
