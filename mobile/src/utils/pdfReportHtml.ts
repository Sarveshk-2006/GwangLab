export interface PdfZoneInput {
  zone: string;
  luminosity: number;
  hydrationSebumBalance: number;
  poreTexture: number;
  toneEvenness: number;
  barrierRedness: number;
  summary: string;
  levels?: {
    oiliness?: string;
    redness?: string;
    texture?: string;
    dehydration?: string;
  };
}

export interface PdfRoutineInput {
  period: 'AM' | 'PM';
  name: string;
  rationale?: string;
  steps: Array<{
    order: number;
    category?: string;
    title: string;
    keyIngredients: string[];
    instructions?: string;
  }>;
}

export interface PdfIngredientInput {
  name: string;
  koreanName?: string;
  category?: string;
  description?: string;
  benefits?: string[];
  cautions?: string[];
}

export interface PdfReportInput {
  userName: string;
  scanDate: string;
  algorithmVersion: string;
  overallScore: number;
  strongestMetric: string;
  weakestMetric: string;
  confidence?: {
    score: number;
    level: 'high' | 'medium' | 'low';
    reasons?: string[];
  };
  metrics: {
    luminosity: number;
    hydrationSebumBalance: number;
    poreTexture: number;
    toneEvenness: number;
    barrierRedness: number;
  };
  observations: string[];
  zones: PdfZoneInput[];
  routines?: PdfRoutineInput[];
  ingredients?: PdfIngredientInput[];
  sensitivities?: string[];
  disclaimer?: string;
  photoIncluded?: boolean;
  photoDataUrl?: string;
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const ZONE_LABELS: Record<string, string> = {
  tZone: 'T-Zone (Forehead + Nose + Chin)',
  uZone: 'U-Zone (Left + Right Cheeks)',
  forehead: 'Forehead',
  nose: 'Nose',
  leftCheek: 'Left Cheek',
  rightCheek: 'Right Cheek',
  chin: 'Chin',
  underEye: 'Under-Eye',
};

const ZONE_DISPLAY_ORDER = [
  'tZone',
  'uZone',
  'forehead',
  'nose',
  'leftCheek',
  'rightCheek',
  'chin',
  'underEye',
];

const METRIC_ROWS: Array<{ key: keyof PdfReportInput['metrics']; label: string; hint: string }> = [
  { key: 'luminosity', label: 'Luminosity', hint: 'Surface radiance & light bounce' },
  { key: 'hydrationSebumBalance', label: 'Hydration & Sebum Balance', hint: 'T-zone vs. U-zone shine balance' },
  { key: 'poreTexture', label: 'Pore Texture', hint: 'Visual smoothness & fine contrast' },
  { key: 'toneEvenness', label: 'Tone Evenness', hint: 'Color uniformity across zones' },
  { key: 'barrierRedness', label: 'Barrier Redness', hint: 'Calmness vs. baseline redness' },
];

export const DEFAULT_COSMETIC_DISCLAIMER =
  'GwangLab provides cosmetic image-based skincare indicators for wellness and educational purposes only. Results are influenced by lighting, camera quality, and angle, and do not constitute a medical diagnosis or clinical measurement. Consult a qualified dermatologist for persistent or concerning skin symptoms.';

export function escapeHtml(value: unknown): string {
  const raw = String(value ?? '').replace(CONTROL_CHARS_RE, '');
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clampScore(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function formatDisplayDate(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw || 'Unknown date';
  return d.toISOString().slice(0, 10);
}

function formatLevels(levels?: PdfZoneInput['levels']): string {
  if (!levels) return '';
  const parts: string[] = [];
  if (levels.oiliness) parts.push(`Oiliness: ${levels.oiliness}`);
  if (levels.redness) parts.push(`Redness: ${levels.redness}`);
  if (levels.texture) parts.push(`Texture: ${levels.texture}`);
  if (levels.dehydration) parts.push(`Dehydration: ${levels.dehydration}`);
  return parts.join(' • ');
}

function buildRadarSvg(m: PdfReportInput['metrics']): string {
  const vals = [
    clampScore(m.luminosity),
    clampScore(m.hydrationSebumBalance),
    clampScore(m.poreTexture),
    clampScore(m.toneEvenness),
    clampScore(m.barrierRedness),
  ];
  const labels = ['Luminosity', 'Hydration', 'Texture', 'Tone', 'Calmness'];
  const cx = 120;
  const cy = 120;
  const r = 72;

  const pts = vals
    .map((v, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const x = cx + Math.cos(ang) * r * (v / 100);
      const y = cy + Math.sin(ang) * r * (v / 100);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const grid = [0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const gPts = labels
        .map((_, i) => {
          const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
          return `${(cx + Math.cos(ang) * r * ratio).toFixed(1)},${(
            cy +
            Math.sin(ang) * r * ratio
          ).toFixed(1)}`;
        })
        .join(' ');
      return `<polygon points="${gPts}" fill="none" stroke="#EDE1D5" stroke-width="1"/>`;
    })
    .join('');

  const spokes = labels
    .map((_, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const x2 = cx + Math.cos(ang) * r;
      const y2 = cy + Math.sin(ang) * r;
      return `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#EDE1D5" stroke-width="1"/>`;
    })
    .join('');

  const labelTags = labels
    .map((lbl, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const lx = cx + Math.cos(ang) * (r + 24);
      const ly = cy + Math.sin(ang) * (r + 22);
      return `<text x="${lx.toFixed(1)}" y="${ly.toFixed(
        1
      )}" font-size="10" fill="#493B3D" font-weight="600" text-anchor="middle">${escapeHtml(lbl)}</text>`;
    })
    .join('');

  return `<svg width="240" height="240" viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg">${grid}${spokes}<polygon points="${pts}" fill="rgba(196,119,145,0.28)" stroke="#A85D79" stroke-width="2"/>${labelTags}</svg>`;
}

function buildMatchedIngredients(input: PdfReportInput): PdfIngredientInput[] {
  const catalog = input.ingredients || [];
  if (catalog.length === 0) return [];

  const activeNames = new Set<string>();
  for (const r of input.routines || []) {
    for (const s of r.steps) {
      for (const ing of s.keyIngredients || []) {
        activeNames.add(ing.trim().toLowerCase());
      }
    }
  }

  if (activeNames.size === 0) {
    return catalog.slice(0, 4);
  }

  const matched = catalog.filter((item) => {
    const low = item.name.trim().toLowerCase();
    return Array.from(activeNames).some((name) => low.includes(name) || name.includes(low));
  });
  return (matched.length > 0 ? matched : catalog).slice(0, 6);
}

function confidenceBadgeHtml(confidence?: PdfReportInput['confidence']): string {
  if (!confidence) return '';
  const score = clampScore(confidence.score);
  const bg =
    confidence.level === 'high'
      ? '#EFF5ED'
      : confidence.level === 'medium'
      ? '#FDF4EC'
      : '#FCEEF2';
  const border =
    confidence.level === 'high'
      ? '#A9B9A1'
      : confidence.level === 'medium'
      ? '#EDE1D5'
      : '#C47791';
  const text =
    confidence.level === 'high'
      ? '#3E5238'
      : confidence.level === 'medium'
      ? '#493B3D'
      : '#A85D79';

  const reasonsHtml =
    confidence.level !== 'high' && confidence.reasons && confidence.reasons.length > 0
      ? `<div class="conf-reasons">${confidence.reasons
          .map((r) => `• ${escapeHtml(r)}`)
          .join('<br/>')}</div>`
      : '';

  return `
    <div class="conf-box" style="background:${bg};border:1px solid ${border};color:${text};">
      <strong>Capture Confidence: ${escapeHtml(confidence.level.toUpperCase())} (${score}/100)</strong>
      ${reasonsHtml}
    </div>`;
}

export function buildPdfReportHtml(input: PdfReportInput): string {
  const safeScore = clampScore(input.overallScore);
  const safePhotoUrl =
    input.photoIncluded && input.photoDataUrl && SAFE_DATA_IMAGE_RE.test(input.photoDataUrl.trim())
      ? input.photoDataUrl.trim()
      : null;

  const metricBarsHtml = METRIC_ROWS.map((row) => {
    const val = clampScore(input.metrics[row.key]);
    return `
      <div class="metric-row">
        <div class="metric-head">
          <span><strong>${escapeHtml(row.label)}</strong> <span class="muted">— ${escapeHtml(row.hint)}</span></span>
          <span class="metric-val">${val}/100</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${val}%;"></div></div>
      </div>`;
  }).join('');

  const sortedZones = [...input.zones]
    .filter((z) => ZONE_DISPLAY_ORDER.includes(z.zone))
    .sort((a, b) => ZONE_DISPLAY_ORDER.indexOf(a.zone) - ZONE_DISPLAY_ORDER.indexOf(b.zone));

  const zoneRowsHtml = sortedZones
    .map((z) => {
      const label = ZONE_LABELS[z.zone] || z.zone;
      const levelText = formatLevels(z.levels);
      const isGroup = z.zone === 'tZone' || z.zone === 'uZone';
      return `
      <tr class="${isGroup ? 'group-row' : ''}">
        <td><strong>${escapeHtml(label)}</strong></td>
        <td>${clampScore(z.luminosity)}</td>
        <td>${clampScore(z.hydrationSebumBalance)}</td>
        <td>${clampScore(z.poreTexture)}</td>
        <td>${clampScore(z.toneEvenness)}</td>
        <td>${clampScore(z.barrierRedness)}</td>
        <td>
          ${escapeHtml(z.summary)}
          ${levelText ? `<div class="muted small">${escapeHtml(levelText)}</div>` : ''}
        </td>
      </tr>`;
    })
    .join('');

  const observationsHtml =
    input.observations && input.observations.length > 0
      ? `<ul>${input.observations.map((o) => `<li>${escapeHtml(o)}</li>`).join('')}</ul>`
      : `<p class="muted">No additional observations recorded for this scan.</p>`;

  const amRoutine = (input.routines || []).find((r) => r.period === 'AM');
  const pmRoutine = (input.routines || []).find((r) => r.period === 'PM');

  const renderRoutine = (label: string, routine?: PdfRoutineInput) => {
    if (!routine || routine.steps.length === 0) {
      return `<div class="box"><h3>${escapeHtml(label)}</h3><p class="muted">No active routine generated yet — create one in the Routine tab.</p></div>`;
    }
    return `
      <div class="box">
        <h3>${escapeHtml(label)} — ${escapeHtml(routine.name)}</h3>
        ${routine.rationale ? `<p class="muted">${escapeHtml(routine.rationale)}</p>` : ''}
        <ol>
          ${routine.steps
            .map((s) => {
              const ingList = (s.keyIngredients || []).map((i) => escapeHtml(i)).join(', ');
              return `<li><strong>${escapeHtml(s.title)}</strong>${
                ingList ? ` <span class="muted">(${ingList})</span>` : ''
              }${s.instructions ? `<div class="small muted">${escapeHtml(s.instructions)}</div>` : ''}</li>`;
            })
            .join('')}
        </ol>
      </div>`;
  };

  const matchedIngredients = buildMatchedIngredients(input);
  const ingredientsHtml =
    matchedIngredients.length > 0
      ? `<div class="box">
          <h3>Key Ingredient Guide</h3>
          ${matchedIngredients
            .map(
              (ing) => `
            <div class="ing-item">
              <div><strong>${escapeHtml(ing.name)}</strong>${
                ing.koreanName ? ` <span class="muted">(${escapeHtml(ing.koreanName)})</span>` : ''
              }${ing.category ? ` <span class="pill">${escapeHtml(ing.category)}</span>` : ''}</div>
              ${ing.description ? `<div class="small">${escapeHtml(ing.description)}</div>` : ''}
              ${
                ing.benefits && ing.benefits.length > 0
                  ? `<div class="small muted">Benefits: ${ing.benefits.slice(0, 3).map(escapeHtml).join(', ')}</div>`
                  : ''
              }
              ${
                ing.cautions && ing.cautions.length > 0
                  ? `<div class="small caution">Caution: ${escapeHtml(ing.cautions[0])}</div>`
                  : ''
              }
            </div>`
            )
            .join('')}
        </div>`
      : '';

  const sensitivitiesList =
    input.sensitivities && input.sensitivities.length > 0
      ? input.sensitivities.map(escapeHtml).join(', ')
      : 'None listed';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>GwangLab Skin Analysis Report</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; color: #493B3D; background: #FFF9F5; padding: 26px; margin: 0; line-height: 1.45; }
    .brand-bar { border-bottom: 2px solid #F5DCE3; padding-bottom: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: baseline; }
    .brand-name { font-size: 24px; font-weight: 700; color: #A85D79; letter-spacing: 0.3px; }
    .brand-tag { font-size: 11px; color: #75676A; text-transform: uppercase; letter-spacing: 1px; }
    .sub { color: #75676A; font-size: 12px; margin-bottom: 16px; }
    .hero { display: flex; justify-content: space-between; align-items: center; gap: 16px; background: #F5DCE3; border: 1px solid #E8C5CF; padding: 18px; border-radius: 14px; margin-bottom: 14px; }
    .score { font-size: 40px; font-weight: 700; color: #A85D79; line-height: 1.1; margin: 4px 0; }
    .conf-box { margin-top: 8px; padding: 6px 10px; border-radius: 8px; font-size: 11px; }
    .conf-reasons { margin-top: 3px; font-size: 10px; opacity: 0.9; }
    .box { background: #FFFFFF; border: 1px solid #EDE1D5; border-radius: 12px; padding: 14px; margin-bottom: 12px; }
    h3 { margin: 0 0 8px 0; font-size: 15px; color: #493B3D; }
    .metric-row { margin-bottom: 9px; }
    .metric-head { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 3px; }
    .metric-val { font-weight: 700; color: #A85D79; }
    .bar-track { height: 7px; border-radius: 4px; background: #EDE1D5; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 4px; background: #C47791; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 6px; }
    th, td { border: 1px solid #EDE1D5; padding: 6px 7px; text-align: left; vertical-align: top; }
    th { background: #EDE1D5; color: #493B3D; font-weight: 600; }
    tr.group-row td { background: #FCEEF2; }
    .muted { color: #75676A; }
    .small { font-size: 10.5px; }
    .caution { color: #A85D79; }
    .pill { display: inline-block; background: #DDD4E8; color: #4B3E5E; border-radius: 999px; padding: 1px 7px; font-size: 9.5px; margin-left: 4px; }
    .ing-item { border-top: 1px solid #EDE1D5; padding-top: 7px; margin-top: 7px; }
    .ing-item:first-of-type { border-top: none; padding-top: 0; margin-top: 0; }
    ul, ol { margin: 4px 0 0 18px; padding: 0; font-size: 12px; }
    li { margin-bottom: 4px; }
    img.face { max-width: 150px; border-radius: 10px; border: 2px solid #C47791; }
    .disclaimer { font-size: 10.5px; color: #75676A; margin-top: 16px; border-top: 1px solid #EDE1D5; padding-top: 10px; }
  </style>
</head>
<body>
  <div class="brand-bar">
    <span class="brand-name">GwangLab</span>
    <span class="brand-tag">Korean Glass Skin Analysis Report</span>
  </div>
  <div class="sub">
    Prepared for <strong>${escapeHtml(input.userName)}</strong> • Scan Date: ${escapeHtml(formatDisplayDate(input.scanDate))} • Algorithm: ${escapeHtml(input.algorithmVersion)}
  </div>

  <div class="hero">
    <div style="flex:1;">
      <div class="small muted">Glass Skin Overall Score</div>
      <div class="score">${safeScore} / 100</div>
      <div class="small">Strongest: <strong>${escapeHtml(input.strongestMetric)}</strong> • Focus: <strong>${escapeHtml(input.weakestMetric)}</strong></div>
      ${confidenceBadgeHtml(input.confidence)}
    </div>
    ${buildRadarSvg(input.metrics)}
  </div>

  ${
    safePhotoUrl
      ? `<div class="box"><h3>Captured Photo (Retained with Consent)</h3><img class="face" src="${safePhotoUrl}" alt="Retained scan photo" /></div>`
      : ''
  }

  <div class="box">
    <h3>Five Skin Metrics</h3>
    ${metricBarsHtml}
  </div>

  <div class="box">
    <h3>Key Observations</h3>
    ${observationsHtml}
  </div>

  <div class="box">
    <h3>Facial Zone Analysis</h3>
    ${
      sortedZones.length > 0
        ? `<table>
            <thead><tr><th>Zone</th><th>Lum</th><th>Hyd/Seb</th><th>Texture</th><th>Tone</th><th>Calm</th><th>Summary</th></tr></thead>
            <tbody>${zoneRowsHtml}</tbody>
          </table>`
        : `<p class="muted">No facial zone breakdown recorded for this scan.</p>`
    }
  </div>

  ${renderRoutine('Morning (Protect) Routine', amRoutine)}
  ${renderRoutine('Evening (Repair) Routine', pmRoutine)}
  ${ingredientsHtml}

  <div class="box">
    <h3>Precautions &amp; Sensitivities</h3>
    <p class="small">Listed sensitivities avoided: <strong>${sensitivitiesList}</strong>.</p>
    <p class="small muted">Always patch-test new skincare formulas before full-face application.</p>
  </div>

  <div class="disclaimer">
    <strong>Important Disclaimer:</strong> ${escapeHtml(input.disclaimer || DEFAULT_COSMETIC_DISCLAIMER)}
  </div>
</body>
</html>`;
}

