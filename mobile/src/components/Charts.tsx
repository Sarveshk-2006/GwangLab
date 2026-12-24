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
  data: Array<{ dateKey: string; completionRate: number; amDone?: boolean; pmDone?: boolean }>;
}) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const lastIdx = data.length - 1;
  return (
    <View style={styles.weekWrap}>
      <View style={styles.weekRow}>
        {data.map((item, idx) => {
          const d = new Date(item.dateKey + 'T00:00:00');
          const label = idx === lastIdx ? 'Today' : days[d.getDay()] || item.dateKey.slice(8);
          const isToday = idx === lastIdx;
          const pct = Math.max(0, Math.min(100, Math.round(item.completionRate || 0)));
          const barH = pct > 0 ? Math.max(8, Math.round((pct / 100) * 60)) : 0;
          return (
            <View key={item.dateKey} style={styles.weekCol}>
              <Text style={[styles.weekPct, pct === 0 && { opacity: 0 }]}>{pct}%</Text>
              <View style={[styles.barTrack, isToday && styles.barTrackToday]}>
                {barH > 0 ? (
                  <View
                    style={[
                      styles.barFill,
                      {
                        height: barH,
                        backgroundColor:
                          pct >= 100
                            ? COLORS.success
                            : pct >= 50
                            ? COLORS.accent
                            : '#DFB1C1',
                      },
                    ]}
                  />
                ) : null}
              </View>
              <Text style={[styles.weekLabel, isToday && styles.weekLabelToday]}>{label}</Text>
            </View>
          );
        })}
      </View>
      <View style={styles.weekLegend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.success }]} />
          <Text style={styles.legendText}>100%</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.accent }]} />
          <Text style={styles.legendText}>In progress</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: COLORS.beige, borderWidth: 1, borderColor: COLORS.deepAccent }]} />
          <Text style={styles.legendText}>Today</Text>
        </View>
      </View>
    </View>
  );
}

export function TrendLineChart({
  points,
  height = 152,
}: {
  points: Array<{ label: string; value: number }>;
  height?: number;
}) {
  if (points.length === 0) return null;
  const width = 304;
  const padLeft = 28;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 18;
  const usableW = width - padLeft - padRight;
  const usableH = height - padTop - padBottom;

  const coords = points.map((pt, i) => {
    const x = points.length === 1 ? padLeft + usableW / 2 : padLeft + (i / (points.length - 1)) * usableW;
    const y = padTop + (1 - Math.max(0, Math.min(100, pt.value)) / 100) * usableH;
    return { x, y, ...pt };
  });

  const yTicks = [
    { val: 100, y: padTop },
    { val: 50, y: padTop + usableH / 2 },
    { val: 0, y: height - padBottom },
  ];

  return (
    <View style={{ alignItems: 'center' }}>
      <Svg width={width} height={height}>
        {yTicks.map((t) => (
          <React.Fragment key={t.val}>
            <Line
              x1={padLeft}
              y1={t.y}
              x2={width - padRight}
              y2={t.y}
              stroke={COLORS.border}
              strokeDasharray={t.val === 0 ? undefined : '3 3'}
            />
            <SvgText
              x={padLeft - 6}
              y={t.y + 3}
              fontSize={9.5}
              fill={COLORS.textSecondary}
              textAnchor="end"
            >
              {t.val}
            </SvgText>
          </React.Fragment>
        ))}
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
              y={Math.max(11, c.y - 8)}
              fontSize={10}
              fontWeight="600"
              fill={COLORS.textPrimary}
              textAnchor="middle"
            >
              {c.value}
            </SvgText>
          </React.Fragment>
        ))}
      </Svg>
      <View style={[styles.trendLabels, { width: usableW, marginLeft: padLeft - padRight }]}>
        {points.map((p, idx) => (
          <Text key={idx} style={styles.trendLabelText} numberOfLines={1}>
            {p.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

type PolygonPoint = [number, number] | { x: number; y: number };

function normalizePoint(pt: PolygonPoint): { x: number; y: number } {
  return Array.isArray(pt) ? { x: pt[0], y: pt[1] } : pt;
}

export function HeatmapOverlayGrid({
  rows,
  cols,
  values,
  mode,
  size = 220,
  height,
  heatmapFaceMask,
  faceOvalPolygon,
  cropToFace = true,
}: {
  rows: number;
  cols: number;
  values: number[];
  mode: 'oiliness' | 'redness' | 'texture' | 'hydration';
  size?: number;
  height?: number;
  heatmapFaceMask?: number[];
  faceOvalPolygon?: PolygonPoint[];
  cropToFace?: boolean;
}) {
  const renderHeight = height ?? size;
  const isV2Masked = Boolean(heatmapFaceMask && heatmapFaceMask.length === values.length && heatmapFaceMask.length > 0);
  const normalizedPoly = (faceOvalPolygon || []).map(normalizePoint);
  const hasPoly = normalizedPoly.length >= 3;

  const getColor = (val: number) => {
    const ratio = isV2Masked
      ? Math.max(0, Math.min(1, val))
      : Math.max(0, Math.min(1, val / 100));
    const alpha = Math.max(0.1, Math.min(0.72, 0.1 + ratio * 0.62));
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

  if (isV2Masked) {
    let vx = 0;
    let vy = 0;
    let side = 1;

    if (cropToFace && hasPoly) {
      let minX = 1;
      let minY = 1;
      let maxX = 0;
      let maxY = 0;
      for (const p of normalizedPoly) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const bw = Math.max(0.1, maxX - minX);
      const bh = Math.max(0.1, maxY - minY);
      const pad = Math.max(bw, bh) * 0.08;
      side = Math.min(1, Math.max(bw, bh) + pad * 2);
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      vx = Math.max(0, Math.min(1 - side, cx - side / 2));
      vy = Math.max(0, Math.min(1 - side, cy - side / 2));
    }

    const cellW = 1 / cols;
    const cellH = 1 / rows;
    const polyPoints = hasPoly ? normalizedPoly.map((p) => `${p.x},${p.y}`).join(' ') : '';

    return (
      <Svg
        width={size}
        height={renderHeight}
        viewBox={`${vx} ${vy} ${side} ${side}`}
        preserveAspectRatio={cropToFace ? 'xMidYMid meet' : 'none'}
        style={StyleSheet.absoluteFillObject}
      >
        {values.map((val, idx) => {
          if (heatmapFaceMask![idx] !== 1) return null;
          const r = Math.floor(idx / cols);
          const c = idx % cols;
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
        {hasPoly ? (
          <Polygon
            points={polyPoints}
            fill="none"
            stroke={COLORS.deepAccent}
            strokeWidth={side * 0.008}
            strokeOpacity={0.55}
          />
        ) : null}
      </Svg>
    );
  }

  // Legacy pre-v2 fallback (unmasked 0..100 values inside static oval)
  const cellW = size / cols;
  const cellH = renderHeight / rows;
  return (
    <Svg width={size} height={renderHeight} style={StyleSheet.absoluteFillObject}>
      {values.map((val, idx) => {
        const r = Math.floor(idx / cols);
        const c = idx % cols;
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
  weekWrap: {
    gap: 10,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingTop: 6,
  },
  weekCol: {
    alignItems: 'center',
    flex: 1,
    gap: 4,
  },
  weekPct: {
    fontSize: 9.5,
    fontFamily: FONTS.bodySemi,
    color: COLORS.textSecondary,
  },
  barTrack: {
    height: 60,
    width: 16,
    borderRadius: 8,
    backgroundColor: COLORS.beige,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barTrackToday: {
    borderWidth: 1.5,
    borderColor: COLORS.deepAccent,
  },
  barFill: {
    width: '100%',
    borderRadius: 8,
  },
  weekLabel: {
    fontSize: 10.5,
    fontFamily: FONTS.bodyMedium,
    color: COLORS.textSecondary,
  },
  weekLabelToday: {
    fontFamily: FONTS.bodySemi,
    color: COLORS.deepAccent,
  },
  weekLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 14,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 10,
    fontFamily: FONTS.body,
    color: COLORS.textSecondary,
  },
  trendLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  trendLabelText: {
    fontSize: 9.5,
    fontFamily: FONTS.body,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
