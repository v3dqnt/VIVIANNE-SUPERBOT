import { type ReactNode, useState } from 'react';
import { Image, Pressable, View } from 'react-native';

import type { Spot } from '../../core/acts';
import type { Card, Item, Kind } from '../../logic/cards/card';
import { moment, span } from '../../logic/cards/moments';
import { Icon, type IconName } from '../Icon';
import { T, usePalette } from '../kit';
import { Deeds } from './Deeds';

const ICONS: Partial<Record<Kind, IconName>> = { pull: 'pull', commit: 'commit', issue: 'issue', file: 'file', page: 'file', media: 'play' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Tile({ children, round }: { children: ReactNode; round?: boolean }) {
  const palette = usePalette();
  return <View style={{ width: 40, height: 40, borderRadius: round ? 20 : 12, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surface3 }}>{children}</View>;
}

/** What stands before a thing: who it is from, the day it is on, its number on the map. */
function Lead({ kind, item, index }: { kind: Kind; item: Item; index: number }) {
  const palette = usePalette();
  if (item.picture) return <Image source={{ uri: item.picture }} style={{ width: 72, height: 44, borderRadius: 10, backgroundColor: palette.surface3 }} />;
  if (kind === 'event' && item.at !== undefined) {
    const on = new Date(item.at);
    return (
      <Tile>
        <T type="label" tone="muted" allowFontScaling={false} style={{ fontSize: 10, lineHeight: 12 }}>
          {MONTHS[on.getMonth()]}
        </T>
        <T type="strong" allowFontScaling={false} style={{ lineHeight: 20 }}>
          {on.getDate()}
        </T>
      </Tile>
    );
  }
  if (kind === 'place') {
    return (
      <Tile round>
        <T type="strong" allowFontScaling={false}>
          {index + 1}
        </T>
      </Tile>
    );
  }
  if (kind === 'task') return <Tile round>{item.done ? <Icon name="check" size={20} color={palette.success} /> : <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.6, borderColor: palette.muted }} />}</Tile>;
  const icon = ICONS[kind];
  if (icon) {
    return (
      <Tile>
        <Icon name={icon} size={20} color={item.done && item.state === 'Merged' ? palette.success : palette.ink} />
      </Tile>
    );
  }
  if (kind === 'record') return null;
  return (
    <Tile round>
      <T type="strong" allowFontScaling={false}>
        {(/[\p{L}\p{N}]/u.exec(item.from ?? item.title)?.[0] ?? '?').toUpperCase()}
      </T>
    </Tile>
  );
}

/** One thing on a card: a glance, and when it is pressed all of it, with what can be done. */
export function Thing({ card, item, spot, open, onOpen, onFirst }: { card: Card; item: Item; spot: Spot; open: boolean; onOpen: () => void; onFirst: () => void }) {
  const palette = usePalette();
  const [now] = useState(Date.now);
  const { kind } = card;
  const who = item.from?.replace(/\s*<[^>]*>/, '').replace(/^"|"$/g, '');
  const event = kind === 'event';
  const facts = [item.state, event && item.at !== undefined ? span(item, now) : null, ...(item.facts ?? []), item.place].filter(Boolean).join(' · ');
  const time = !event && item.at !== undefined ? moment(item.at, now, item.day) : '';
  // Somebody's words are led by their name, a thing by its own.
  const spoken = kind === 'mail' || kind === 'chat';
  const top = spoken ? (who ?? item.title) : item.title;
  const next = spoken ? (who && item.title !== who ? item.title : undefined) : who;
  return (
    <View style={{ borderRadius: 18, backgroundColor: open ? palette.surface2 : 'transparent' }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={[item.fresh && 'New', top, next, facts, time, item.did].filter(Boolean).join(', ')}
        onPress={onOpen}
        style={({ pressed }) => ({ flexDirection: 'row', gap: 12, minHeight: 60, padding: 10, borderRadius: 18, backgroundColor: pressed && !open ? palette.surface2 : 'transparent' })}
      >
        <Lead kind={kind} item={item} index={spot.item} />
        <View style={{ flex: 1, minWidth: 0, justifyContent: 'center', gap: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <T type="row" numberOfLines={open ? undefined : spoken ? 1 : 2} style={{ flex: 1, ...(item.fresh ? { fontFamily: 'GeneralSans-Regular' } : {}), ...(item.done && kind === 'task' ? { textDecorationLine: 'line-through', color: palette.muted } : {}) }}>
              {top}
            </T>
            {!!time && (
              <T type="label" tone="subtle">
                {time}
              </T>
            )}
            {item.fresh && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: palette.ink }} />}
          </View>
          {!!next && (
            <T type="small" tone={spoken ? 'ink' : 'muted'} numberOfLines={open ? undefined : 1}>
              {next}
            </T>
          )}
          {open && kind === 'mail' && !!item.from && item.from !== who && (
            <T type="small" tone="muted" selectable>
              {item.from.slice(item.from.lastIndexOf('<')).replace(/[<>]/g, '')}
            </T>
          )}
          {!!facts && (
            <T type="small" tone="muted" numberOfLines={open ? undefined : 2}>
              {facts}
            </T>
          )}
          {!open && !!item.text && !item.did && (
            <T type="small" tone="muted" numberOfLines={spoken ? 2 : 1}>
              {item.text.replace(/\s+/g, ' ')}
            </T>
          )}
          {!!item.did && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 }}>
              <Icon name="check" size={16} color={palette.success} />
              <T type="small" tone="success" accessibilityLiveRegion="polite">
                {item.did}
              </T>
            </View>
          )}
        </View>
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 12 }}>
          {!!item.text && (
            <T type="small" selectable>
              {item.text}
            </T>
          )}
          <Deeds card={card} item={item} spot={spot} onFirst={onFirst} />
        </View>
      )}
    </View>
  );
}
