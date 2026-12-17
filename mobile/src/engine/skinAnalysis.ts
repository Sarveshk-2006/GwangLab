import jpeg from 'jpeg-js';

export const ALGORITHM_VERSION = '1.0.0';

export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface QualityCheckResult {
  passed: boolean;
  issues: Array<{
    code: 'NO_FACE' | 'TOO_DARK' | 'TOO_BRIGHT' | 'BLURRY' | 'WRONG_ORIENTATION' | 'LOW_RESOLUTION';
    message: string;
  }>;
  metrics: {
    meanLightness: number;
    sharpnessScore: number;
    skinCoverageRatio: number;
  };
}

export type ZoneKey =
  | 'tZone'
  | 'uZone'
  | 'underEye'
  | 'forehead'
  | 'nose'
  | 'leftCheek'
  | 'rightCheek'
  | 'chin';

export interface ZoneAnalysisResult {
  zone: ZoneKey;
  meanL: number;
  meanA: number;
  meanB: number;
  luminosity: number;
  hydrationSebumBalance: number;
  poreTexture: number;
  toneEvenness: number;
  barrierRedness: number;
  oilinessLevel: number;
  rednessLevel: number;
  textureLevel: number;
  hydrationLevel: number;
  summary: string;
}

export interface SkinAnalysisOutput {
  algorithmVersion: string;
  quality: QualityCheckResult;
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
  zones: ZoneAnalysisResult[];
  observations: string[];
  heatmapGrid: {
    rows: number;
    cols: number;
    oiliness: number[];
    redness: number[];
    texture: number[];
    hydration: number[];
  };
  landmarksSummary: {
    foreheadCenter: Point2D;
    noseCenter: Point2D;
    leftCheekCenter: Point2D;
    rightCheekCenter: Point2D;
    chinCenter: Point2D;
    leftUnderEye: Point2D;
    rightUnderEye: Point2D;
  };
}

interface LabPixel {
  L: number;
  a: number;
  b: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Convert sRGB (0..255) to CIE L*a*b* (D65 illuminant)
 */
export function rgbToLab(r: number, g: number, b: number): LabPixel {
  const sr = r / 255;
  const sg = g / 255;
  const sb = b / 255;

  const linR = sr <= 0.04045 ? sr / 12.92 : Math.pow((sr + 0.055) / 1.055, 2.4);
  const linG = sg <= 0.04045 ? sg / 12.92 : Math.pow((sg + 0.055) / 1.055, 2.4);
  const linB = sb <= 0.04045 ? sb / 12.92 : Math.pow((sb + 0.055) / 1.055, 2.4);

  const x = (linR * 0.4124564 + linG * 0.3575761 + linB * 0.1804375) / 0.95047;
  const y = (linR * 0.2126729 + linG * 0.7151522 + linB * 0.072175) / 1.0;
  const z = (linR * 0.0193339 + linG * 0.119192 + linB * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

function isLikelySkinPixel(r: number, g: number, b: number, lab: LabPixel): boolean {
  // Broad multi-tone skin chrominance heuristic in RGB + CIE LAB
  return (
    lab.L > 15 &&
    lab.L < 96 &&
    lab.a > 2 &&
    lab.a < 38 &&
    lab.b > 2 &&
    lab.b < 42 &&
    r >= g * 0.85 &&
    r >= b * 0.95
  );
}

interface BoxRegion {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

const DEFAULT_REGIONS: Record<Exclude<ZoneKey, 'tZone' | 'uZone' | 'underEye'>, BoxRegion> = {
  forehead: { xMin: 0.34, xMax: 0.66, yMin: 0.18, yMax: 0.32 },
  nose: { xMin: 0.43, xMax: 0.57, yMin: 0.38, yMax: 0.58 },
  leftCheek: { xMin: 0.24, xMax: 0.41, yMin: 0.44, yMax: 0.64 },
  rightCheek: { xMin: 0.59, xMax: 0.76, yMin: 0.44, yMax: 0.64 },
  chin: { xMin: 0.38, xMax: 0.62, yMin: 0.68, yMax: 0.82 },
};

const UNDER_EYE_REGIONS: BoxRegion[] = [
  { xMin: 0.3, xMax: 0.44, yMin: 0.36, yMax: 0.43 },
  { xMin: 0.56, xMax: 0.7, yMin: 0.36, yMax: 0.43 },
];

export function decodeBase64Jpeg(base64Data: string): {
  width: number;
  height: number;
  data: Uint8Array;
} {
  const clean = base64Data.replace(/^data:image\/\w+;base64,/, '');
  const binaryString = atob(clean);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  const decoded = jpeg.decode(bytes, { useTArray: true });
  return { width: decoded.width, height: decoded.height, data: decoded.data };
}

function sampleRegionStats(
  width: number,
  height: number,
  rgba: Uint8Array,
  boxes: BoxRegion[],
  faceBaselineA: number
) {
  let count = 0;
  let sumL = 0;
  let sumA = 0;
  let sumB = 0;
  let sumL2 = 0;
  let sumA2 = 0;
  let sumB2 = 0;
  let specularCount = 0;
  let highFreqSum = 0;

  for (const box of boxes) {
    const xStart = Math.max(1, Math.floor(box.xMin * width));
    const xEnd = Math.min(width - 2, Math.floor(box.xMax * width));
    const yStart = Math.max(1, Math.floor(box.yMin * height));
    const yEnd = Math.min(height - 2, Math.floor(box.yMax * height));

    for (let y = yStart; y <= yEnd; y++) {
      for (let x = xStart; x <= xEnd; x++) {
        const idx = (y * width + x) * 4;
        const r = rgba[idx];
        const g = rgba[idx + 1];
        const b = rgba[idx + 2];
        const lab = rgbToLab(r, g, b);

        count++;
        sumL += lab.L;
        sumA += lab.a;
        sumB += lab.b;
        sumL2 += lab.L * lab.L;
        sumA2 += lab.a * lab.a;
        sumB2 += lab.b * lab.b;

        const chroma = Math.hypot(lab.a, lab.b);
        if (lab.L > 76 && chroma < 22) {
          specularCount++;
        }

        // Local high-frequency L* contrast with right & bottom neighbors
        const rightIdx = (y * width + (x + 1)) * 4;
        const downIdx = ((y + 1) * width + x) * 4;
        const lRight = rgbToLab(rgba[rightIdx], rgba[rightIdx + 1], rgba[rightIdx + 2]).L;
        const lDown = rgbToLab(rgba[downIdx], rgba[downIdx + 1], rgba[downIdx + 2]).L;
        highFreqSum += Math.abs(lab.L - lRight) + Math.abs(lab.L - lDown);
      }
    }
  }

  if (count === 0) {
    return {
      meanL: 50,
      meanA: 12,
      meanB: 15,
      stdL: 10,
      stdA: 4,
      stdB: 4,
      specularRatio: 0.1,
      localContrast: 3,
      elevatedA: 0,
    };
  }

  const meanL = sumL / count;
  const meanA = sumA / count;
  const meanB = sumB / count;
  const stdL = Math.sqrt(Math.max(0, sumL2 / count - meanL * meanL));
  const stdA = Math.sqrt(Math.max(0, sumA2 / count - meanA * meanA));
  const stdB = Math.sqrt(Math.max(0, sumB2 / count - meanB * meanB));
  const specularRatio = specularCount / count;
  const localContrast = highFreqSum / (count * 2);
  const elevatedA = Math.max(0, meanA - faceBaselineA);

  return { meanL, meanA, meanB, stdL, stdA, stdB, specularRatio, localContrast, elevatedA };
}

function scoreFromStats(
  stats: ReturnType<typeof sampleRegionStats>,
  tZoneSpecular?: number,
  uZoneSpecular?: number
) {
  // 1. Luminosity: balanced healthy L* (ideal ~55-75) & low stdL
  const lTarget = 100 - Math.abs(stats.meanL - 64) * 1.4;
  const lUniform = 100 - stats.stdL * 2.2;
  const luminosity = Math.round(clamp(lTarget * 0.6 + lUniform * 0.4, 25, 98));

  // 2. Hydration-sebum balance: moderate specular shine + T/U balance
  const shinePenalty = Math.abs(stats.specularRatio - 0.08) * 180;
  const tuDiffPenalty =
    tZoneSpecular !== undefined && uZoneSpecular !== undefined
      ? Math.abs(tZoneSpecular - uZoneSpecular) * 110
      : 0;
  const hydrationSebumBalance = Math.round(clamp(94 - shinePenalty - tuDiffPenalty, 25, 98));

  // 3. Pore texture: lower high-frequency local contrast = smoother visual appearance
  const poreTexture = Math.round(clamp(98 - stats.localContrast * 7.5, 25, 98));

  // 4. Tone evenness: lower variation in L*, a*, b*
  const variation = stats.stdL * 0.5 + stats.stdA * 1.4 + stats.stdB * 1.1;
  const toneEvenness = Math.round(clamp(98 - variation * 2.1, 25, 98));

  // 5. Barrier redness: lower elevated a* relative to face baseline
  const barrierRedness = Math.round(clamp(95 - stats.elevatedA * 5.2 - Math.max(0, stats.meanA - 16) * 1.6, 25, 98));

  const oilinessLevel = Math.round(clamp(stats.specularRatio * 240, 5, 95));
  const rednessLevel = Math.round(clamp(100 - barrierRedness, 5, 95));
  const textureLevel = Math.round(clamp(100 - poreTexture, 5, 95));
  const hydrationLevel = Math.round(clamp(hydrationSebumBalance * 0.85 + luminosity * 0.15, 10, 95));

  return {
    luminosity,
    hydrationSebumBalance,
    poreTexture,
    toneEvenness,
    barrierRedness,
    oilinessLevel,
    rednessLevel,
    textureLevel,
    hydrationLevel,
  };
}

export function analyzeRgbaImage(
  width: number,
  height: number,
  rgba: Uint8Array,
  options?: { bypassQualityGate?: boolean }
): SkinAnalysisOutput {
  // Step 1: Quality check on central face oval
  const issues: QualityCheckResult['issues'] = [];
  if (width < 120 || height < 120) {
    issues.push({
      code: 'LOW_RESOLUTION',
      message: 'Image resolution is too low. Please use a clearer photo.',
    });
  }

  let totalL = 0;
  let totalA = 0;
  let facePixels = 0;
  let skinPixels = 0;
  let laplacianSum = 0;
  let laplacianCount = 0;

  const cxMin = Math.floor(width * 0.25);
  const cxMax = Math.floor(width * 0.75);
  const cyMin = Math.floor(height * 0.18);
  const cyMax = Math.floor(height * 0.82);

  for (let y = cyMin; y < cyMax; y += 2) {
    for (let x = cxMin; x < cxMax; x += 2) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const lab = rgbToLab(r, g, b);

      facePixels++;
      totalL += lab.L;
      totalA += lab.a;

      if (isLikelySkinPixel(r, g, b, lab)) {
        skinPixels++;
      }

      if (x + 2 < cxMax && y + 2 < cyMax) {
        const idxR = (y * width + (x + 2)) * 4;
        const idxD = ((y + 2) * width + x) * 4;
        const lR = 0.299 * rgba[idxR] + 0.587 * rgba[idxR + 1] + 0.114 * rgba[idxR + 2];
        const lD = 0.299 * rgba[idxD] + 0.587 * rgba[idxD + 1] + 0.114 * rgba[idxD + 2];
        const lC = 0.299 * r + 0.587 * g + 0.114 * b;
        laplacianSum += Math.abs(2 * lC - lR - lD);
        laplacianCount++;
      }
    }
  }

  const meanLightness = facePixels > 0 ? totalL / facePixels : 0;
  const faceBaselineA = facePixels > 0 ? totalA / facePixels : 12;
  const skinCoverageRatio = facePixels > 0 ? skinPixels / facePixels : 0;
  const sharpnessScore = laplacianCount > 0 ? laplacianSum / laplacianCount : 0;

  if (skinCoverageRatio < 0.22) {
    issues.push({
      code: 'NO_FACE',
      message: 'No clear face detected in the guide. Center your bare face and try again.',
    });
  }
  if (meanLightness < 22) {
    issues.push({
      code: 'TOO_DARK',
      message: 'Lighting is too dark. Move to even, bright natural light.',
    });
  } else if (meanLightness > 91) {
    issues.push({
      code: 'TOO_BRIGHT',
      message: 'Image is overexposed. Avoid harsh direct glare.',
    });
  }
  if (sharpnessScore < 1.8) {
    issues.push({
      code: 'BLURRY',
      message: 'Image appears blurry. Hold steady and tap to focus.',
    });
  }

  const quality: QualityCheckResult = {
    passed: options?.bypassQualityGate ? true : issues.length === 0,
    issues,
    metrics: {
      meanLightness: round1(meanLightness),
      sharpnessScore: round1(sharpnessScore),
      skinCoverageRatio: round1(skinCoverageRatio * 100),
    },
  };

  // Step 2 & 3: Zone masks & CIE LAB feature extraction
  const foreheadStats = sampleRegionStats(width, height, rgba, [DEFAULT_REGIONS.forehead], faceBaselineA);
  const noseStats = sampleRegionStats(width, height, rgba, [DEFAULT_REGIONS.nose], faceBaselineA);
  const leftCheekStats = sampleRegionStats(width, height, rgba, [DEFAULT_REGIONS.leftCheek], faceBaselineA);
  const rightCheekStats = sampleRegionStats(width, height, rgba, [DEFAULT_REGIONS.rightCheek], faceBaselineA);
  const chinStats = sampleRegionStats(width, height, rgba, [DEFAULT_REGIONS.chin], faceBaselineA);
  const tZoneStats = sampleRegionStats(
    width,
    height,
    rgba,
    [DEFAULT_REGIONS.forehead, DEFAULT_REGIONS.nose],
    faceBaselineA
  );
  const uZoneStats = sampleRegionStats(
    width,
    height,
    rgba,
    [DEFAULT_REGIONS.leftCheek, DEFAULT_REGIONS.rightCheek, DEFAULT_REGIONS.chin],
    faceBaselineA
  );
  const underEyeStats = sampleRegionStats(width, height, rgba, UNDER_EYE_REGIONS, faceBaselineA);

  const zonePairs: Array<{ key: ZoneKey; label: string; stats: typeof foreheadStats }> = [
    { key: 'tZone', label: 'T-Zone', stats: tZoneStats },
    { key: 'uZone', label: 'U-Zone', stats: uZoneStats },
    { key: 'underEye', label: 'Under-Eye', stats: underEyeStats },
    { key: 'forehead', label: 'Forehead', stats: foreheadStats },
    { key: 'nose', label: 'Nose', stats: noseStats },
    { key: 'leftCheek', label: 'Left Cheek', stats: leftCheekStats },
    { key: 'rightCheek', label: 'Right Cheek', stats: rightCheekStats },
    { key: 'chin', label: 'Chin', stats: chinStats },
  ];

  const zones: ZoneAnalysisResult[] = zonePairs.map(({ key, label, stats }) => {
    const scored = scoreFromStats(stats, tZoneStats.specularRatio, uZoneStats.specularRatio);
    const summary =
      scored.barrierRedness < 68
        ? `${label} shows slightly elevated warmth/redness; soothing care recommended.`
        : scored.hydrationSebumBalance < 70
        ? `${label} shows oil-hydration imbalance; lightweight balancing layers can help.`
        : `${label} appears visually balanced and calm.`;

    return {
      zone: key,
      meanL: round1(stats.meanL),
      meanA: round1(stats.meanA),
      meanB: round1(stats.meanB),
      ...scored,
      summary,
    };
  });

  // Aggregate overall 5 metrics across T-zone and U-zone
  const tZone = zones.find((z) => z.zone === 'tZone')!;
  const uZone = zones.find((z) => z.zone === 'uZone')!;

  const metrics = {
    luminosity: Math.round((tZone.luminosity + uZone.luminosity) / 2),
    hydrationSebumBalance: Math.round((tZone.hydrationSebumBalance + uZone.hydrationSebumBalance) / 2),
    poreTexture: Math.round((tZone.poreTexture + uZone.poreTexture) / 2),
    toneEvenness: Math.round((tZone.toneEvenness + uZone.toneEvenness) / 2),
    barrierRedness: Math.round((tZone.barrierRedness + uZone.barrierRedness) / 2),
  };

  // PRD Section 7: equal-weighted mean of the five metrics, rounded to a whole number
  const overallScore = Math.round(
    (metrics.luminosity +
      metrics.hydrationSebumBalance +
      metrics.poreTexture +
      metrics.toneEvenness +
      metrics.barrierRedness) /
      5
  );

  const metricEntries: Array<[string, number]> = [
    ['Luminosity', metrics.luminosity],
    ['Hydration & Sebum Balance', metrics.hydrationSebumBalance],
    ['Pore Texture', metrics.poreTexture],
    ['Tone Evenness', metrics.toneEvenness],
    ['Barrier Redness', metrics.barrierRedness],
  ];
  metricEntries.sort((a, b) => b[1] - a[1]);

  const strongestMetric = metricEntries[0][0];
  const weakestMetric = metricEntries[metricEntries.length - 1][0];

  const observations: string[] = [
    `Strongest visual area: ${strongestMetric} (${metricEntries[0][1]}/100).`,
    `Primary focus area: ${weakestMetric} (${metricEntries[metricEntries.length - 1][1]}/100).`,
    tZone.oilinessLevel > uZone.oilinessLevel + 10
      ? 'T-zone shows higher surface shine than your U-zone.'
      : 'T-zone and U-zone surface balance looks fairly consistent.',
  ];

  // Step 4: 12x12 Heatmap Grid from actual pixels
  const rows = 12;
  const cols = 12;
  const oiliness: number[] = [];
  const redness: number[] = [];
  const texture: number[] = [];
  const hydration: number[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const box: BoxRegion = {
        xMin: c / cols,
        xMax: (c + 1) / cols,
        yMin: r / rows,
        yMax: (r + 1) / rows,
      };
      const cellStats = sampleRegionStats(width, height, rgba, [box], faceBaselineA);
      const cellScored = scoreFromStats(cellStats);
      oiliness.push(cellScored.oilinessLevel);
      redness.push(cellScored.rednessLevel);
      texture.push(cellScored.textureLevel);
      hydration.push(cellScored.hydrationLevel);
    }
  }

  return {
    algorithmVersion: ALGORITHM_VERSION,
    quality,
    overallScore,
    strongestMetric,
    weakestMetric,
    metrics,
    zones,
    observations,
    heatmapGrid: { rows, cols, oiliness, redness, texture, hydration },
    landmarksSummary: {
      foreheadCenter: { x: 0.5, y: 0.25 },
      noseCenter: { x: 0.5, y: 0.48 },
      leftCheekCenter: { x: 0.33, y: 0.54 },
      rightCheekCenter: { x: 0.67, y: 0.54 },
      chinCenter: { x: 0.5, y: 0.75 },
      leftUnderEye: { x: 0.37, y: 0.39 },
      rightUnderEye: { x: 0.63, y: 0.39 },
    },
  };
}

export function analyzeJpegBase64(
  base64Data: string,
  options?: { bypassQualityGate?: boolean }
): SkinAnalysisOutput {
  const { width, height, data } = decodeBase64Jpeg(base64Data);
  return analyzeRgbaImage(width, height, data, options);
}
