import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { APPS } from './appMarks';
import { AGENTS, PROVIDERS, toneOf } from './brands';
import { T, usePalette } from './kit';

/** A provider's or coding agent's logo, as the desktop's picker draws it; without one, its first letter. */
export function Mark({ seat, id, name, size = 32 }: { seat: string; id: string; name: string; size?: number }) {
  const palette = usePalette();
  const brand = seat === 'harness' ? undefined : PROVIDERS[id];
  const agent = seat === 'harness' ? AGENTS[id.toLowerCase()] : undefined;
  const path = brand?.path ?? agent;
  return (
    <View
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.24,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: brand?.ground ?? (agent || id === 'sarvam' ? palette.surface3 : toneOf(name)),
      }}
    >
      {path ? (
        <Svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24">
          <Path d={path} fill={brand?.ink ?? palette.ink} fillRule="evenodd" />
        </Svg>
      ) : (
        <T type="strong" allowFontScaling={false} style={{ color: id === 'sarvam' ? palette.ink : '#ffffff', fontSize: size * 0.46, lineHeight: size * 0.62 }}>
          {(name[0] ?? '?').toUpperCase()}
        </T>
      )}
    </View>
  );
}

/** The colours of those whose own colour shows on both canvases; the rest (GitHub, Notion) take the words' colour. */
const OWN: Record<string, string> = {
  gmail: '#ea4335', googlecalendar: '#4285f4', googledrive: '#1ea362', googledocs: '#4285f4', googlesheets: '#1ea362',
  slack: '#c2407a', discord: '#5865f2', telegram: '#229ed9', whatsapp: '#1faf54', outlook: '#1a7fd4', figma: '#f24e1e',
  linear: '#7480e0', jira: '#2684ff', trello: '#2684ff', asana: '#f06a6a', airtable: '#2d9fe0', dropbox: '#2b7cff',
  youtube: '#ff3b30', reddit: '#ff5a1f', spotify: '#1db954', hubspot: '#ff7a59', zoom: '#2d8cff',
};

/** An app's logo, in its own colour where that reads; without one, its first letter. */
export function AppMark({ slug, name }: { slug: string; name: string }) {
  const palette = usePalette();
  const path = APPS[slug];
  return (
    <View aria-hidden style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
      {path ? (
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <Path d={path} fill={OWN[slug] ?? palette.ink} fillRule="evenodd" />
        </Svg>
      ) : (
        <T type="strong" allowFontScaling={false} tone="muted">
          {(name[0] ?? '?').toUpperCase()}
        </T>
      )}
    </View>
  );
}
