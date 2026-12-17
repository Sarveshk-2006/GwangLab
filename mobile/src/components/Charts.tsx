import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { COLORS, FONTS } from '../theme/tokens';

export interface FiveMetrics {
  luminosity: number;
  hydrationSebumBalance: number;
  poreTexture: number;
  toneEvenness: number;
  barrierRedness: number;
}

const AXES: Array<{ key: keyof FiveMetrics; label: string }> = [
  { key: 'luminosity', label: 'Luminosity' },
  { key: 'hydrationSebumBalance', label: 'Hydration' },
  { key: 'poreTexture', label: 'Texture' },
  { key: 'toneEvenness', label: 'Tone' },
  { key: 'barrierRedness', label: 'Calmness' },
];

export function ScoreRadarChart({ metrics, size = 240 }: { metrics: FiveMetrics; size?: number }) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.34;
  const angleStep = (Math.PI * 2) / AXES.length;

  const getPoint = (index: number, valueRatio: number) => {
    const angle = -Math.PI / 2 + index * angleStep;
    return {
      x: cx + Math.cos(angle) * radius * valueRatio,
      y: cy + Math.sin(angle) * radius * valueRatio,
    };
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const dataPoints = AXES.map((axis, i) => {
    const p = getPoint(i, Math.max(0, Math.min(100, metrics[axis.key])) / 100);
    return `${p.x},${p.y}`;
  }).join(' ');

  return (
    <View style={styles.radarWrap}>
      <Svg width={size} height={size}>
        {rings.map((r) => {
          const pts = AXES.map((_, i) => {
            const p = getPoint(i, r);
            return `${p.x},${p.y}`;
          }).join(' ');
          return (
            <Polygon
              key={r}
              points={pts}
              fill="none"
              stroke={COLORS.border}
              strokeWidth={1}
            />
          );
        })}
        {AXES.map((axis, i) => {
          const outer = getPoint(i, 1);
          const labelPos = getPoint(i, 1.24);
          return (
            <React.Fragment key={axis.key}>
              <Line
                x1={cx}
                y1={cy}
                x2={outer.x}
                y2={outer.y}
                stroke={COLORS.border}
                strokeWidth={1}
              />
              <SvgText
                x={labelPos.x}
                y={labelPos.y + 4}
                fontSize={11}
                fill={COLORS.textPrimary}
                fontWeight="600"
                textAnchor="middle"
              >
                {axis.label}
              </SvgText>
            </React.Fragment>
          );
        })}
        <Polygon
          points={dataPoints}
          fill="rgba(196, 119, 145, 0.28)"
          stroke={COLORS.deepAccent}
          strokeWidth={2.2}
        />
        {AXES.map((axis, i) => {
          const p = getPoint(i, Math.max(0, Math.min(100, metrics[axis.key])) / 100);
          return <Circle key={axis.key} cx={p.x} cy={p.y} r={4} fill={COLORS.deepAccent} />;
        })}
      </Svg>
    </View>
  );
}

export function WeeklyBarChart({
  data,
}: {
  data: Array<{ dateKey: string; completionRate: number }>;
}) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return (
    <View style={styles.weekRow}>
      {data.map((item) => {
        const d = new Date(item.dateKey + 'T00:00:00');
        const label = days[d.getDay()] || item.dateKey.slice(8);
        const barH = Math.max(6, Math.round((item.completionRate / 100) * 56));
        return (
          <View key={item.dateKey} style={styles.weekCol}>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    height: barH,
                    backgroundColor:
                      item.completionRate >= 80
                        ? COLORS.success
                        : item.completionRate > 0
                        ? COLORS.accent
                        : COLORS.border,
                  },
                ]}
              />
            </View>
            <Text style={styles.weekLabel}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function TrendLineChart({
  points,
  height = 140,
}: {
  points: Array<{ label: string; value: number }>;
  height?: number;
}) {
  if (points.length === 0) return null;
  const width = 300;
  const padX = 20;
  const padY = 18;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const coords = points.map((pt, i) => {
    const x = points.length === 1 ? width / 2 : padX + (i / (points.length - 1)) * usableW;
    const y = padY + (1 - Math.max(0, Math.min(100, pt.value)) / 100) * usableH;
    return { x, y, ...pt };
  });

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={width} height={height}>
        <Line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke={COLORS.border} strokeDasharray="3 3" />
        <Line
          x1={padX}
          y1={padY + usableH / 2}
          x2={width - padX}
          y2={padY + usableH / 2}
          stroke={COLORS.border}
          strokeDasharray="3 3"
        />
        <Line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke={COLORS.border}
        />
        {coords.length > 1 && (
          <Polyline
            points={coords.map((c) => `${c.x},${c.y}`).join(' ')}
            fill="none"
            stroke={COLORS.deepAccent}
            strokeWidth={2.5}
          />
        )}
        {coords.map((c, idx) => (
          <React.Fragment key={idx}>
            <Circle cx={c.x} cy={c.y} r={4.5} fill={COLORS.deepAccent} />
            <SvgText
              x={c.x}
              y={c.y - 8}
              fontSize={10}
              fill={COLORS.textPrimary}
              textAnchor="middle"
            >
              {c.value}
            </SvgText>
          </React.Fragment>
        ))}
      </Svg>
      <View style={styles.trendLabels}>
        {points.map((p, idx) => (
          <Text key={idx} style={styles.trendLabelText}>
            {p.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function HeatmapOverlayGrid({
  rows,
  cols,
  values,
  mode,
  size = 220,
}: {
  rows: number;
  cols: number;
  values: number[];
  mode: 'oiliness' | 'redness' | 'texture' | 'hydration';
  size?: number;
}) {
  const cellW = size / cols;
  const cellH = size / rows;

  const getColor = (val: number) => {
    const alpha = Math.max(0.08, Math.min(0.68, val / 120));
    switch (mode) {
      case 'oiliness':
        return `rgba(218, 165, 32, ${alpha})`;
      case 'redness':
        return `rgba(196, 77, 88, ${alpha})`;
      case 'texture':
        return `rgba(128, 90, 150, ${alpha})`;
      case 'hydration':
        return `rgba(92, 158, 146, ${alpha})`;
    }
  };

  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFillObject}>
      {values.map((val, idx) => {
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        // Mask outside oval face silhouette
        const nx = (c + 0.5) / cols - 0.5;
        const ny = (r + 0.5) / rows - 0.5;
        const inOval = (nx * nx) / (0.36 * 0.36) + (ny * ny) / (0.44 * 0.44) <= 1;
        if (!inOval) return null;
        return (
          <Rect
            key={idx}
            x={c * cellW}
            y={r * cellH}
            width={cellW}
            height={cellH}
            fill={getColor(val)}
          />
        );
      })}
    </Svg>
  );
}

const styles = StyleSheet.create({
  radarWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingTop: 10,
  },
  weekCol: {
    alignItems: 'center',
    flex: 1,
  },
  barTrack: {
    height: 60,
    width: 14,
    borderRadius: 7,
    backgroundColor: COLORS.beige,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 7,
  },
  weekLabel: {
    marginTop: 6,
    fontSize: 11,
    fontFamily: FONTS.bodyMedium,
    color: COLORS.textSecondary,
  },
  trendLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: 280,
    marginTop: 2,
  },
  trendLabelText: {
    fontSize: 10,
    fontFamily: FONTS.body,
    color: COLORS.textSecondary,
  },
});
