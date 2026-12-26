import { FlashList } from '@shopify/flash-list';
import { Redirect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import type { ChatFile } from '../client/types';
import { ownDrawing } from '../logic/documents/drawing';
import { called, type Doc, kindOf, openDocument, plain } from '../logic/documents/open';
import type { Block } from '../logic/markdown';
import { fileHere, type Here, openElsewhere, saveFile } from '../ui/files';
import { Back, Button, Round, Row, Screen, T } from '../ui/kit';
import { Blocks, CodeText } from '../ui/Markdown';
import { useApp } from '../ui/state';
import { viewed } from '../ui/viewing';
import { Sound, Video } from '../ui/viewer/Media';
import { Pdf } from '../ui/viewer/Pdf';
import { Picture } from '../ui/viewer/Picture';
import { Sheets } from '../ui/viewer/Sheets';
import { Slides } from '../ui/viewer/Slides';
import { Zoom } from '../ui/viewer/Zoom';

/** Larger than this takes the phone too long to read. */
const MOST = 25 * 1024 * 1024;
/** Lines drawn as one piece. */
const LINES = 60;

type Inside = Doc | { kind: 'svg'; xml: string } | { kind: 'uri' };

/** A name with its long middle left out, so that its ending stays. */
const short = (name: string) => (name.length > 34 ? `${name.slice(0, 20)}…${name.slice(-11)}` : name);

async function inside(file: ChatFile, here: Here): Promise<Inside | string> {
  const kind = kindOf(file.name);
  if (kind === 'other') return 'This kind of file opens in another app.';
  if (kind !== 'document' && kind !== 'drawing') return { kind: 'uri' };
  if (file.size > MOST) return 'This file is too large to show here.';
  const bytes = await here.bytes();
  // What stands on the screen is drawn first: reading a large file holds it up.
  await new Promise((done) => setTimeout(done, 30));
  if (kind === 'drawing') {
    const text = plain(bytes) ?? '';
    const xml = ownDrawing(text);
    return xml ? { kind: 'svg', xml } : { kind: 'code', language: 'svg', text };
  }
  try {
    return openDocument(file.name, bytes) ?? 'This file has a password or is of a kind that opens in another app.';
  } catch {
    return 'This file is damaged and could not be read.';
  }
}

function Words({ blocks }: { blocks: Block[] }) {
  return (
    <FlashList
      data={blocks}
      keyExtractor={(_, i) => String(i)}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      ListEmptyComponent={<T tone="muted">There are no words in it.</T>}
      renderItem={({ item, index }) => (
        <View style={{ paddingBottom: 12 }}>
          <Blocks blocks={[item]} goesOn={index > 0} />
        </View>
      )}
    />
  );
}

function Text({ text, language }: { text: string; language: string }) {
  const [parts] = useState(() => {
    const lines = text.split(/\r?\n/);
    return Array.from({ length: Math.ceil(lines.length / LINES) }, (_, i) => lines.slice(i * LINES, (i + 1) * LINES).join('\n'));
  });
  return <FlashList data={parts} keyExtractor={(_, i) => String(i)} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }} renderItem={({ item }) => <CodeText text={item} language={language} />} />;
}

function Shown({ file, here, what, onProblem }: { file: ChatFile; here: Here; what: Inside; onProblem: (what: string) => void }) {
  switch (what.kind) {
    case 'blocks':
      return <Words blocks={what.blocks} />;
    case 'sheets':
      return <Sheets sheets={what.sheets} />;
    case 'slides':
      return <Slides deck={what.deck} />;
    case 'code':
      return <Text text={what.text} language={what.language} />;
    case 'names':
      return (
        <ScrollView>
          {what.names.map((name) => (
            <Row key={name} icon={name.endsWith('/') ? 'folder' : 'file'} title={name} />
          ))}
        </ScrollView>
      );
    case 'svg':
      return <Zoom>{({ width, height }) => <SvgXml xml={what.xml} width={width - 40} height={height - 80} onError={() => onProblem('This drawing could not be shown.')} />}</Zoom>;
    case 'uri':
      switch (kindOf(file.name)) {
        case 'pdf':
          return <Pdf uri={here.uri} onProblem={onProblem} />;
        case 'sound':
          return <Sound uri={here.uri} />;
        case 'video':
          return <Video uri={here.uri} />;
        default:
          return <Zoom>{(room) => <Picture uri={here.uri} alt={file.name} most={room} round={0} />}</Zoom>;
      }
  }
}

function Viewer({ file }: { file: ChatFile }) {
  const { service } = useApp();
  const [here, setHere] = useState<Here | null>(null);
  const [what, setWhat] = useState<Inside | null>(null);
  const [problem, setProblem] = useState('');
  const [again, setAgain] = useState(0);
  const [said, setSaid] = useState('');

  useEffect(() => {
    let open = true;
    void (async () => {
      try {
        const found = await fileHere(file, service?.computers.fetchFile);
        if (!open) return;
        if (!found) return setProblem('The copy on this phone is gone by now.');
        setHere(found);
        const read = await inside(file, found);
        if (!open) return;
        if (typeof read === 'string') setProblem(read);
        else setWhat(read);
      } catch (error) {
        if (open) setProblem(error instanceof Error ? error.message : 'This file could not be opened.');
      }
    })();
    return () => {
      open = false;
    };
  }, [file, service, again]);
  const onProblem = useCallback((text: string) => {
    setWhat(null);
    setProblem(text);
  }, []);

  async function run(does: (on: Here) => Promise<unknown>, otherwise: string) {
    if (!here) return;
    setSaid('');
    const done = await does(here).catch(() => false);
    if (done === false) setSaid(otherwise);
  }
  const elsewhere = () => void run((on) => openElsewhere(file.name, on), 'No app on this phone opens it. You can save it.');
  const save = () => void run(async (on) => void (await saveFile(file.name, await on.bytes())), 'It could not be saved.');

  return (
    <Screen>
      <Back title={short(file.name)}>
        {here && !problem && (
          <View style={{ flexDirection: 'row' }}>
            <Round label="Open in another app" icon="external" fill="transparent" onPress={elsewhere} />
            <Round label="Save" icon="save" fill="transparent" onPress={save} />
          </View>
        )}
      </Back>
      {!!said && (
        <T type="small" tone="warning" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
          {said}
        </T>
      )}
      {problem ? (
        <View style={{ paddingHorizontal: 20, gap: 16 }} accessibilityLiveRegion="polite">
          <T tone="muted">{problem}</T>
          {here ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Save" style={{ flex: 1 }} onPress={save} />
              <Button label="Open" kind="primary" style={{ flex: 1 }} onPress={elsewhere} />
            </View>
          ) : (
            file.job && (
              <Button
                label="Try again"
                onPress={() => {
                  setProblem('');
                  setAgain(again + 1);
                }}
              />
            )
          )}
        </View>
      ) : here && what ? (
        <View style={{ flex: 1 }}>
          <Shown file={file} here={here} what={what} onProblem={onProblem} />
        </View>
      ) : (
        <T tone="muted" style={{ paddingHorizontal: 20 }} accessibilityLiveRegion="polite">
          {here ? `Opening ${called(file.name).toLowerCase()}…` : 'Fetching…'}
        </T>
      )}
    </Screen>
  );
}

/** One file, shown here whatever it is made of. */
export default function FileScreen() {
  const [file] = useState(viewed);
  return file ? <Viewer file={file} /> : <Redirect href="/" />;
}
