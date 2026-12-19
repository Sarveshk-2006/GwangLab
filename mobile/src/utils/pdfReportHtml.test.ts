import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPdfReportHtml, escapeHtml } from './pdfReportHtml';

test('escapeHtml neutralizes HTML special characters and strips control chars', () => {
  const input = `<script>alert("xss" & 'x')</script>\u0000\u0007`;
  const escaped = escapeHtml(input);
  assert.ok(!escaped.includes('<script>'));
  assert.ok(!escaped.includes('</script>'));
  assert.ok(!escaped.includes('\u0000'));
  assert.ok(escaped.includes('&lt;script&gt;'));
  assert.ok(escaped.includes('&amp;'));
  assert.ok(escaped.includes('&quot;xss&quot;'));
  assert.ok(escaped.includes('&#39;x&#39;'));
});

test('buildPdfReportHtml escapes untrusted strings and renders full v2 report with finite SVG radar', () => {
  const html = buildPdfReportHtml({
    userName: 'Mina <script>alert(1)</script>',
    scanDate: '2026-04-15T10:00:00Z',
    algorithmVersion: 'kglow-mp478-lab-v2.0.0',
    overallScore: 83,
    strongestMetric: 'barrierRedness',
    weakestMetric: 'toneEvenness',
    confidence: {
      score: 79,
      level: 'medium',
      reasons: ['Mild head turn detected <img src=x>'],
    },
    metrics: {
      luminosity: 84,
      hydrationSebumBalance: 82,
      poreTexture: 88,
      toneEvenness: 65,
      barrierRedness: 95,
    },
    observations: ['T-zone shine slightly exceeds U-zone (Sok-Geonjo cue) & <b>check</b>'],
    zones: [
      {
        zone: 'tZone',
        luminosity: 85,
        hydrationSebumBalance: 78,
        poreTexture: 86,
        toneEvenness: 66,
        barrierRedness: 94,
        summary: 'Slightly shiny',
        levels: { oiliness: 'moderate', redness: 'low' },
      },
      {
        zone: 'uZone',
        luminosity: 83,
        hydrationSebumBalance: 86,
        poreTexture: 90,
        toneEvenness: 64,
        barrierRedness: 96,
        summary: 'Balanced & calm',
        levels: { dehydration: 'moderate' },
      },
      {
        zone: 'forehead',
        luminosity: 84,
        hydrationSebumBalance: 79,
        poreTexture: 85,
        toneEvenness: 66,
        barrierRedness: 94,
        summary: 'Even',
      },
    ],
    routines: [
      {
        period: 'AM',
        name: 'Morning Protect <svg>',
        steps: [
          {
            order: 1,
            title: 'Centella Cleanser',
            keyIngredients: ['Centella Asiatica'],
            instructions: 'Rinse gently.',
          },
        ],
      },
      {
        period: 'PM',
        name: 'Evening Repair',
        steps: [
          {
            order: 1,
            title: 'Ceramide Cream',
            keyIngredients: ['Ceramides'],
          },
        ],
      },
    ],
    ingredients: [
      {
        name: 'Centella Asiatica',
        koreanName: '병풀',
        category: 'Soothing',
        description: 'Calming extract <script>bad()</script>',
        benefits: ['Calms redness'],
        cautions: ['Patch test'],
      },
    ],
    sensitivities: ['Vitamin C'],
    photoIncluded: true,
    photoDataUrl: 'javascript:alert(1)', // must be rejected by SAFE_DATA_IMAGE_RE
  });

  // XSS payloads neutralized
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img src=x>'));
  assert.ok(!html.includes('javascript:alert(1)'));

  // Required Section 13 sections present
  assert.ok(html.includes('GwangLab'));
  assert.ok(html.includes('83 / 100'));
  assert.ok(html.includes('Capture Confidence: MEDIUM (79/100)'));
  assert.ok(html.includes('Five Skin Metrics'));
  assert.ok(html.includes('<polygon points="'));
  assert.ok(!html.includes('NaN'));
  assert.ok(html.includes('T-Zone (Forehead + Nose + Chin)'));
  assert.ok(html.includes('U-Zone (Left + Right Cheeks)'));
  assert.ok(html.includes('Morning Protect'));
  assert.ok(html.includes('Evening Repair'));
  assert.ok(html.includes('Centella Asiatica'));
  assert.ok(html.includes('not constitute a medical diagnosis'));
});

test('buildPdfReportHtml handles legacy scan and missing routines gracefully', () => {
  const html = buildPdfReportHtml({
    userName: 'Alex',
    scanDate: '2026-01-01T00:00:00Z',
    algorithmVersion: '1.0.0',
    overallScore: 76,
    strongestMetric: 'luminosity',
    weakestMetric: 'poreTexture',
    metrics: {
      luminosity: 80,
      hydrationSebumBalance: 76,
      poreTexture: 70,
      toneEvenness: 75,
      barrierRedness: 79,
    },
    observations: [],
    zones: [],
  });

  assert.ok(html.includes('No active routine generated yet — create one in the Routine tab.'));
  assert.ok(html.includes('No facial zone breakdown recorded for this scan.'));
  assert.ok(!html.includes('Capture Confidence:'));
  assert.ok(!html.includes('NaN'));
});

