import { Text } from 'react-native';
import { mentions } from '../logic/mentions';
import { usePalette } from './kit';
import { useWorld } from './state';

export function Mentions({ text }: { text: string }) {
  const palette = usePalette();
  const team = useWorld((w) => w.keptBots);
  const prime = useWorld((w) => w.primeStyle?.hue);
  const hits = mentions(text, team);
  const parts = [];
  let offset = 0;
  for (const { name, start, end } of hits) {
    const hue = name === 'Prime' ? prime : team.find((b) => b.name === name)?.hue;
    parts.push(text.slice(offset, start), <Text key={start} style={{ color: palette[hue ?? 'work'], textDecorationLine: 'underline' }}>{text.slice(start, end)}</Text>);
    offset = end;
  }
  return <Text>{parts}{text.slice(offset)}</Text>;
}
