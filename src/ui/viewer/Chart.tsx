import Svg, { Circle, G, Line, Path, Polyline, Rect, Text } from 'react-native-svg';

import type { Chart } from '../../logic/documents/slides';

const INK = '#4b4f56';

/** A chart of a slide, from its numbers: columns, bars, lines or a pie. */
export function ChartView({ chart: { as, rows }, colors, width, height }: { chart: Chart; colors: string[]; width: number; height: number }) {
  const [head = [], ...lines] = rows;
  const names = lines.map((l) => l[0] ?? '');
  const series = head.slice(1).map((name, s) => ({ name, values: lines.map((l) => Number(l[s + 1]) || 0) }));
  const color = (i: number) => colors[i % colors.length] ?? INK;
  const size = Math.max(4, Math.min(width, height) * 0.045);
  const legend = as === 'pie' ? names : series.map((s) => s.name);
  const foot = size * 2.2;
  const words = legend.map((name, i) => (
    <G key={`name-${i}`} x={(width / legend.length) * i + size} y={height - size}>
      <Rect width={size * 0.7} height={size * 0.7} y={-size * 0.65} fill={color(i)} />
      <Text x={size} fontSize={size} fill={INK}>
        {name.slice(0, 18)}
      </Text>
    </G>
  ));
  if (as === 'pie') {
    const values = (series[0]?.values ?? []).map((v) => Math.max(0, v));
    const total = values.reduce((a, b) => a + b, 0) || 1;
    const r = Math.min(width, height - foot) * 0.44;
    const [x, y] = [width / 2, (height - foot) / 2];
    const point = (part: number) => `${x + r * Math.sin(part * 2 * Math.PI)} ${y - r * Math.cos(part * 2 * Math.PI)}`;
    return (
      <Svg width={width} height={height}>
        {values.map((v, i) => {
          const from = values.slice(0, i).reduce((a, b) => a + b, 0) / total;
          const part = v / total;
          if (part > 0.999) return <Circle key={i} cx={x} cy={y} r={r} fill={color(i)} />;
          return <Path key={i} d={`M${x} ${y} L${point(from)} A${r} ${r} 0 ${part > 0.5 ? 1 : 0} 1 ${point(from + part)} Z`} fill={color(i)} />;
        })}
        {words}
      </Svg>
    );
  }
  const all = series.flatMap((s) => s.values);
  const low = Math.min(0, ...all);
  const span = Math.max(0, ...all) - low || 1;
  const flat = as === 'bars';
  const left = flat ? size * 6 : size * 0.5;
  const room = { w: width - left - size * 2, h: height - foot - size * 3 };
  const long = flat ? room.w : room.h;
  const each = (flat ? room.h : room.w) / Math.max(1, names.length);
  const at = (v: number) => ((v - low) / span) * long;
  const bar = (each * 0.7) / Math.max(1, series.length);
  const few = all.length <= 12;
  return (
    <Svg width={width} height={height}>
      <G x={left} y={size * 1.5}>
        {flat ? <Line x1={at(0)} x2={at(0)} y1={0} y2={room.h} stroke={INK} strokeWidth={0.6} /> : <Line x1={0} x2={room.w} y1={long - at(0)} y2={long - at(0)} stroke={INK} strokeWidth={0.6} />}
        {series.map((s, i) =>
          as === 'line' ? (
            <Polyline key={i} points={s.values.map((v, n) => `${each * (n + 0.5)},${long - at(v)}`).join(' ')} stroke={color(i)} strokeWidth={size * 0.25} fill="none" />
          ) : (
            s.values.map((v, n) => {
              const [start, end] = [Math.min(at(0), at(v)), Math.max(at(0), at(v))];
              const side = each * n + each * 0.15 + bar * i;
              return (
                <G key={`${i}-${n}`}>
                  <Rect x={flat ? start : side} y={flat ? side : long - end} width={flat ? end - start : bar} height={flat ? bar : end - start} fill={color(i)} />
                  {few && (
                    <Text x={flat ? end + size * 0.3 : side + bar / 2} y={flat ? side + bar / 2 + size * 0.35 : long - end - size * 0.3} fontSize={size} fill={INK} textAnchor={flat ? 'start' : 'middle'}>
                      {String(v)}
                    </Text>
                  )}
                </G>
              );
            })
          ),
        )}
        {names.map((name, n) => (
          <Text key={n} fontSize={size} fill={INK} textAnchor={flat ? 'end' : 'middle'} x={flat ? -size * 0.4 : each * (n + 0.5)} y={flat ? each * (n + 0.5) + size * 0.35 : room.h + size * 1.2}>
            {name.slice(0, flat ? 11 : 14)}
          </Text>
        ))}
      </G>
      {words}
    </Svg>
  );
}
