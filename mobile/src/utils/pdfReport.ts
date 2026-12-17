import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export interface PdfReportInput {
  userName: string;
  scanDate: string;
  algorithmVersion: string;
  overallScore: number;
  strongestMetric: string;
  weakestMetric: string;
  metrics: {
    luminosity: number;
    hydrationSebumBalance: number;
    poreTexture: number;
    toneEvenness: number;
    barrierRedness: number;
  };
  observations: string[];
  zones: Array<{
    zone: string;
    luminosity: number;
    hydrationSebumBalance: number;
    poreTexture: number;
    toneEvenness: number;
    barrierRedness: number;
    summary: string;
  }>;
  routines?: Array<{
    period: 'AM' | 'PM';
    name: string;
    steps: Array<{ order: number; title: string; keyIngredients: string[] }>;
  }>;
  sensitivities?: string[];
  photoIncluded?: boolean;
  photoDataUrl?: string;
}

function buildRadarSvg(m: PdfReportInput['metrics']): string {
  const vals = [
    m.luminosity,
    m.hydrationSebumBalance,
    m.poreTexture,
    m.toneEvenness,
    m.barrierRedness,
  ];
  const labels = ['Luminosity', 'Hydration', 'Texture', 'Tone', 'Calmness'];
  const cx = 120;
  const cy = 120;
  const r = 75;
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
      return `<polygon points="${gPts}" fill="none" stroke="#E9DDD3" stroke-width="1"/>`;
    })
    .join('');

  const labelTags = labels
    .map((lbl, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const lx = cx + Math.cos(ang) * (r + 22);
      const ly = cy + Math.sin(ang) * (r + 22);
      return `<text x="${lx.toFixed(1)}" y="${ly.toFixed(
        1
      )}" font-size="10" fill="#493B3D" text-anchor="middle">${lbl}</text>`;
    })
    .join('');

  return `<svg width="240" height="240" viewBox="0 0 240 240">${grid}<polygon points="${pts}" fill="rgba(196,119,145,0.28)" stroke="#A85D79" stroke-width="2"/>${labelTags}</svg>`;
}

export async function generateAndSharePdfReport(input: PdfReportInput): Promise<void> {
  const zoneRows = input.zones
    .filter((z) => ['tZone', 'uZone', 'underEye', 'forehead', 'nose', 'chin'].includes(z.zone))
    .map(
      (z) => `
      <tr>
        <td><strong>${z.zone}</strong></td>
        <td>${z.luminosity}</td>
        <td>${z.hydrationSebumBalance}</td>
        <td>${z.poreTexture}</td>
        <td>${z.toneEvenness}</td>
        <td>${z.barrierRedness}</td>
        <td>${z.summary}</td>
      </tr>`
    )
    .join('');

  const routineHtml = (input.routines || [])
    .map(
      (r) => `
      <div class="box">
        <h3>${r.period} — ${r.name}</h3>
        <ol>
          ${r.steps
            .map(
              (s) =>
                `<li><strong>${s.title}</strong> (${s.keyIngredients.join(', ') || 'Gentle care'})</li>`
            )
            .join('')}
        </ol>
      </div>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Arial, sans-serif; color: #493B3D; background: #FFF9F5; padding: 28px; }
    h1 { color: #A85D79; margin-bottom: 4px; }
    .sub { color: #75676A; font-size: 13px; margin-bottom: 20px; }
    .hero { display: flex; justify-content: space-between; align-items: center; background: #F5DCE3; padding: 18px; border-radius: 14px; margin-bottom: 18px; }
    .score { font-size: 40px; font-weight: bold; color: #A85D79; }
    .box { background: #FFFFFF; border: 1px solid #E9DDD3; border-radius: 12px; padding: 14px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    th, td { border: 1px solid #E9DDD3; padding: 6px 8px; text-align: left; }
    th { background: #EDE1D5; }
    .disclaimer { font-size: 11px; color: #75676A; margin-top: 20px; border-top: 1px solid #E9DDD3; padding-top: 10px; }
    img.face { max-width: 160px; border-radius: 12px; border: 2px solid #C47791; }
  </style>
</head>
<body>
  <h1>GwangLab — Skin Analysis Report</h1>
  <div class="sub">Prepared for ${input.userName} • Scan Date: ${new Date(
    input.scanDate
  ).toLocaleDateString()} • Algorithm v${input.algorithmVersion}</div>

  <div class="hero">
    <div>
      <div>Glass Skin Overall Score</div>
      <div class="score">${input.overallScore} / 100</div>
      <div>Strongest: <strong>${input.strongestMetric}</strong> • Focus: <strong>${
    input.weakestMetric
  }</strong></div>
    </div>
    ${buildRadarSvg(input.metrics)}
  </div>

  ${
    input.photoIncluded && input.photoDataUrl
      ? `<div class="box"><h3>Captured Photo (Retained with Consent)</h3><img class="face" src="${input.photoDataUrl}" /></div>`
      : ''
  }

  <div class="box">
    <h3>Key Observations</h3>
    <ul>${input.observations.map((o) => `<li>${o}</li>`).join('')}</ul>
  </div>

  <div class="box">
    <h3>Zone-by-Zone Breakdown</h3>
    <table>
      <thead><tr><th>Zone</th><th>Lum</th><th>Hyd/Seb</th><th>Texture</th><th>Tone</th><th>Calm</th><th>Summary</th></tr></thead>
      <tbody>${zoneRows}</tbody>
    </table>
  </div>

  ${routineHtml}

  <div class="box">
    <h3>Precautions & Sensitivities</h3>
    <p>Listed sensitivities avoided: ${
      input.sensitivities && input.sensitivities.length > 0
        ? input.sensitivities.join(', ')
        : 'None listed'
    }.</p>
    <p>Patch test new K-beauty formulas before full-face application.</p>
  </div>

  <div class="disclaimer">
    <strong>Disclaimer:</strong> GwangLab provides cosmetic image-based skincare estimates for wellness and educational purposes only. Results are influenced by lighting and camera conditions and do not constitute a medical diagnosis or clinical measurement. Consult a qualified dermatologist for persistent or concerning skin symptoms.
  </div>
</body>
</html>`;

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: 'Share GwangLab Skin Report',
    });
  }
}
