import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { type Card, shown } from '../../logic/cards/card';
import { appName } from '../../logic/cards/names';
import type { Span } from '../../logic/markdown';
import { Icon } from '../Icon';
import { T, usePalette } from '../kit';
import { AppMark } from '../Mark';
import { Blocks } from '../Markdown';
import { useWorld } from '../state';
import { viewMap } from '../viewing';
import { Chip } from './Chip';
import { MapPicture } from './MapPicture';
import { Thing } from './Thing';

const NAMES: Record<Card['kind'], [one: string, more: string]> = {
  mail: ['message', 'messages'], chat: ['message', 'messages'], event: ['event', 'events'], pull: ['pull request', 'pull requests'], commit: ['commit', 'commits'], issue: ['issue', 'issues'], task: ['task', 'tasks'],
  file: ['file', 'files'], page: ['page', 'pages'], media: ['result', 'results'], person: ['person', 'people'], place: ['place', 'places'], record: ['result', 'results'], table: ['table', 'tables'],
};

function Table({ rows }: { rows: string[][] }) {
  const block = useMemo(() => {
    const cells = (row: string[]): Span[][] => row.map((text) => [{ text }]);
    return { kind: 'table' as const, head: cells(rows[0] ?? []), rows: rows.slice(1).map(cells) };
  }, [rows]);
  return (
    <View style={{ paddingHorizontal: 8, paddingBottom: 8 }}>
      <Blocks blocks={[block]} />
    </View>
  );
}

function One({ card, reply, message, at }: { card: Card; reply: string; message: string; at: number }) {
  const palette = usePalette();
  const thread = useWorld((w) => w.current) ?? '';
  const { items } = card;
  const first = shown(card, reply);
  const [all, setAll] = useState(false);
  // One thing is there to be read, several to be chosen from.
  const [open, setOpen] = useState(first === 1 && items.length ? 0 : -1);
  const [one, more] = NAMES[card.kind];
  const spot = (item: number) => ({ thread, message, card: at, item });
  return (
    <View style={{ borderRadius: 24, backgroundColor: palette.surface1, padding: 8, gap: 2 }}>
      <View accessible accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 6, minHeight: 40 }}>
        {card.app === 'map' ? (
          <View style={{ width: 28, alignItems: 'center' }}>
            <Icon name="place" size={22} color={palette.ink} />
          </View>
        ) : (
          <AppMark slug={card.app} name={appName(card.app)} />
        )}
        <T type="small" style={{ fontFamily: 'GeneralSans-Regular' }}>
          {appName(card.app)}
        </T>
        {!card.rows && (
          <T type="small" tone="muted" style={{ flex: 1, textAlign: 'right', paddingRight: 4 }}>
            {items.length} {items.length === 1 ? one : more}
          </T>
        )}
      </View>
      {card.kind === 'place' && <MapPicture card={card} onOpen={() => viewMap(spot(0))} />}
      {card.rows && <Table rows={card.rows} />}
      {(all ? items : items.slice(0, first)).map((item, n) => (
        <Thing key={n} card={card} item={item} spot={spot(n)} open={open === n} onOpen={() => setOpen(open === n ? -1 : n)} onFirst={() => setOpen(0)} />
      ))}
      {!all && items.length > first && (
        <View style={{ padding: 6 }}>
          <Chip label={`Show all ${items.length}`} onPress={() => setAll(true)} />
        </View>
      )}
    </View>
  );
}

/** What it found or did in apps, under its reply. */
export const Cards = ({ cards, reply, message }: { cards: Card[]; reply: string; message: string }) => (
  <View style={{ gap: 10, paddingTop: 12, paddingBottom: 4 }}>
    {cards.map((card, at) => (
      <One key={`${card.app} ${card.kind}`} card={card} reply={reply} message={message} at={at} />
    ))}
  </View>
);
