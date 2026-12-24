import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { scanLimiter } from '../middleware/rateLimiter';
import { ConsentRecord } from '../models/ConsentRecord';
import { SkinMetrics } from '../models/SkinMetrics';
import { SkinProfile } from '../models/SkinProfile';
import { SkinScan } from '../models/SkinScan';
import { ZoneAnalysis } from '../models/ZoneAnalysis';
import {
  ALLOWED_CV_MIME_TYPES,
  analyzeImageWithCv,
  checkCvServiceHealth,
  validateAndExtractWithCv,
} from '../services/cvService';
import { buildProfileSnapshot } from '../services/profileRules';
import { AppError, validateObjectIdParam } from '../utils/validation';

const router = Router();
router.use(requireAuth);

const MAX_VALIDATE_RAW_BYTES = 3 * 1024 * 1024; // 3 MB decoded binary cap
const DATA_URL_RE = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i;

const validateScanSchema = z.object({
  imageBase64: z.string().min(16).max(4_200_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
});

const analyzeScanSchema = z.object({
  imageBase64: z.string().min(16).max(4_200_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  captureSource: z.enum(['camera', 'upload']).default('camera'),
  lightingNote: z.string().max(120).optional(),
  retainPhoto: z.boolean().default(false),
  photoDataUrl: z
    .string()
    .max(2_500_000)
    .regex(DATA_URL_RE, 'photoDataUrl must be a valid base64 image data URL')
    .optional(),
  thumbnailDataUrl: z
    .string()
    .max(350_000)
    .regex(DATA_URL_RE, 'thumbnailDataUrl must be a valid base64 image data URL')
    .optional(),
});

function decodeScanBase64(
  imageBase64: string,
  explicitMime?: (typeof ALLOWED_CV_MIME_TYPES)[number]
): { buffer: Buffer; mimeType: (typeof ALLOWED_CV_MIME_TYPES)[number] } {
  let mimeType: (typeof ALLOWED_CV_MIME_TYPES)[number] = explicitMime || 'image/jpeg';
  let b64Body = imageBase64.trim();

  const dataUrlMatch = DATA_URL_RE.exec(b64Body);
  if (dataUrlMatch) {
    const detected =
      dataUrlMatch[1].toLowerCase() === 'image/jpg'
        ? 'image/jpeg'
        : dataUrlMatch[1].toLowerCase();
    if ((ALLOWED_CV_MIME_TYPES as readonly string[]).includes(detected)) {
      mimeType = detected as (typeof ALLOWED_CV_MIME_TYPES)[number];
    }
    b64Body = dataUrlMatch[2];
  }

  const cleanB64 = b64Body.replace(/\s+/g, '');
  if (cleanB64.length === 0 || Math.ceil((cleanB64.length * 3) / 4) > MAX_VALIDATE_RAW_BYTES) {
    throw new AppError('Image exceeds maximum allowed size (3 MB).', 413, 'IMAGE_TOO_LARGE');
  }

  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length === 0) {
    throw new AppError('Image payload is empty.', 400, 'EMPTY_IMAGE');
  }
  if (buffer.length > MAX_VALIDATE_RAW_BYTES) {
    throw new AppError('Image exceeds maximum allowed size (3 MB).', 413, 'IMAGE_TOO_LARGE');
  }

  return { buffer, mimeType };
}

router.get('/cv-status', async (_req, res) => {
  const available = await checkCvServiceHealth();
  res.json({ available });
});

router.post('/validate', scanLimiter, async (req: AuthRequest, res, next) => {
  try {
    const parsed = validateScanSchema.parse(req.body);
    const { buffer, mimeType } = decodeScanBase64(parsed.imageBase64, parsed.mimeType);

    const result = await validateAndExtractWithCv(buffer, mimeType);
    // Transient pre-capture quality gate: does NOT persist images or create a SkinScan record
    res.json({
      quality: result.quality,
      confidence: result.confidence,
      landmarkCount: result.landmarkCount,
      zones: result.zones,
      tZone: result.tZone,
      uZone: result.uZone,
      processingMs: result.processingMs,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/analyze', scanLimiter, async (req: AuthRequest, res, next) => {
  try {
    const parsed = analyzeScanSchema.parse(req.body);
    const { buffer, mimeType } = decodeScanBase64(parsed.imageBase64, parsed.mimeType);

    const result = await analyzeImageWithCv(buffer, mimeType);
    if (result.analysisStatus === 'rejected_quality') {
      const firstErr = result.quality.issues.find((i) => i.severity === 'error');
      res.status(422).json({
        error: firstErr?.message || 'Image did not pass quality validation. Please retake.',
        code: 'QUALITY_CHECK_FAILED',
        quality: result.quality,
        confidence: result.confidence,
        landmarkCount: result.landmarkCount,
      });
      return;
    }

    const retainPhoto = parsed.retainPhoto === true;
    const zonesArray = Object.values(result.zones);
    const userProfile = await SkinProfile.findOne({ userId: req.userId })
      .select('skinType concerns sensitivities goals budget routineComplexity currentRoutine planManagement')
      .lean();
    const profileSnapshot = buildProfileSnapshot(userProfile);

    const scan = await SkinScan.create({
      userId: req.userId,
      algorithmVersion: result.algorithmVersion,
      analysisStatus: 'completed',
      captureSource: parsed.captureSource,
      lightingNote:
        parsed.lightingNote || `Brightness ${result.quality.metrics.brightness}`,
      imageQuality: {
        passed: result.quality.passed,
        issues: result.quality.issues,
        brightness: result.quality.metrics.brightness,
        overexposedRatio: result.quality.metrics.overexposedRatio,
        laplacianVariance: result.quality.metrics.laplacianVariance,
        faceCount: result.quality.metrics.faceCount,
        yawDeg: result.quality.metrics.yawDeg,
        pitchDeg: result.quality.metrics.pitchDeg,
        rollDeg: result.quality.metrics.rollDeg,
      },
      confidence: {
        score: result.confidence.score,
        level: result.confidence.level,
        reasons: result.confidence.reasons,
      },
      photoRetained: retainPhoto,
      photoDataUrl: retainPhoto ? parsed.photoDataUrl : undefined,
      thumbnailDataUrl: retainPhoto ? parsed.thumbnailDataUrl : undefined,
      overallScore: result.overallScore,
      strongestMetric: result.strongestMetric,
      weakestMetric: result.weakestMetric,
      observations: result.observations,
      heatmapGrid: result.heatmapGrid,
      heatmapFaceMask: result.heatmapFaceMask,
      faceOvalPolygon: result.faceOvalPolygon,
      zonePolygons: result.zonePolygons,
      scoringWeights: result.scoringWeights,
      profileSnapshot,
      disclaimer: result.disclaimer,
      landmarksSummary: {
        foreheadCenter: result.landmarksSummary.foreheadCenter,
        noseCenter: result.landmarksSummary.noseCenter,
        leftCheekCenter: result.landmarksSummary.leftCheekCenter,
        rightCheekCenter: result.landmarksSummary.rightCheekCenter,
        chinCenter: result.landmarksSummary.chinCenter,
        leftUnderEye: result.landmarksSummary.leftUnderEye,
        rightUnderEye: result.landmarksSummary.rightUnderEye,
      },
    });

    const createOps: Promise<unknown>[] = [
      SkinMetrics.create({
        scanId: scan._id,
        userId: req.userId,
        ...result.metrics,
        overallScore: result.overallScore,
      }),
      ZoneAnalysis.create({
        scanId: scan._id,
        userId: req.userId,
        zones: zonesArray.map((z) => ({
          zone: z.zone,
          pixelCount: z.pixelCount,
          meanL: z.meanL,
          meanA: z.meanA,
          meanB: z.meanB,
          luminosity: z.luminosity,
          hydrationSebumBalance: z.hydrationSebumBalance,
          poreTexture: z.poreTexture,
          toneEvenness: z.toneEvenness,
          barrierRedness: z.barrierRedness,
          oilinessLevel: z.oilinessLevel,
          rednessLevel: z.rednessLevel,
          textureLevel: z.textureLevel,
          hydrationLevel: z.hydrationLevel,
          levels: z.levels,
          summary: z.summary,
        })),
      }),
    ];

    if (retainPhoto) {
      createOps.push(
        ConsentRecord.create({
          userId: req.userId,
          consentType: 'photo_retention',
          granted: true,
          version: '1.0',
        })
      );
    }

    const [metricsDoc, zoneDoc] = (await Promise.all(createOps)) as [
      Awaited<ReturnType<typeof SkinMetrics.create>>,
      Awaited<ReturnType<typeof ZoneAnalysis.create>>,
    ];

    res.status(201).json({
      scan,
      metrics: metricsDoc,
      zoneAnalysis: zoneDoc,
      analysisStatus: 'completed',
      confidence: result.confidence,
      imageQuality: scan.imageQuality,
      scoringWeights: result.scoringWeights,
      profileSnapshot,
      heatmapFaceMask: result.heatmapFaceMask,
      faceOvalPolygon: result.faceOvalPolygon,
      zonePolygons: result.zonePolygons,
      disclaimer: result.disclaimer,
    });
  } catch (err) {
    next(err);
  }
});

const zoneDetailSchema = z.object({
  zone: z.enum([
    'tZone',
    'uZone',
    'underEye',
    'forehead',
    'nose',
    'leftCheek',
    'rightCheek',
    'chin',
  ]),
  meanL: z.number(),
  meanA: z.number(),
  meanB: z.number(),
  luminosity: z.number().min(0).max(100),
  hydrationSebumBalance: z.number().min(0).max(100),
  poreTexture: z.number().min(0).max(100),
  toneEvenness: z.number().min(0).max(100),
  barrierRedness: z.number().min(0).max(100),
  oilinessLevel: z.number().min(0).max(100),
  rednessLevel: z.number().min(0).max(100),
  textureLevel: z.number().min(0).max(100),
  hydrationLevel: z.number().min(0).max(100),
  summary: z.string(),
});

const createScanSchema = z.object({
  algorithmVersion: z.string().default('1.0.0'),
  captureSource: z.enum(['camera', 'upload']),
  lightingNote: z.string().max(120).optional(),
  photoRetained: z.boolean().default(false),
  photoDataUrl: z.string().max(2_500_000).optional(),
  thumbnailDataUrl: z.string().max(350_000).optional(),
  overallScore: z.number().min(0).max(100),
  strongestMetric: z.string(),
  weakestMetric: z.string(),
  observations: z.array(z.string().max(400)).max(20).default([]),
  metrics: z.object({
    luminosity: z.number().min(0).max(100),
    hydrationSebumBalance: z.number().min(0).max(100),
    poreTexture: z.number().min(0).max(100),
    toneEvenness: z.number().min(0).max(100),
    barrierRedness: z.number().min(0).max(100),
  }),
  zones: z.array(zoneDetailSchema).min(1).max(12),
  heatmapGrid: z
    .object({
      rows: z.number().int().min(4).max(32),
      cols: z.number().int().min(4).max(32),
      oiliness: z.array(z.number()).max(1024),
      redness: z.array(z.number()).max(1024),
      texture: z.array(z.number()).max(1024),
      hydration: z.array(z.number()).max(1024),
    })
    .optional(),
  landmarksSummary: z
    .object({
      foreheadCenter: z.object({ x: z.number(), y: z.number() }),
      noseCenter: z.object({ x: z.number(), y: z.number() }),
      leftCheekCenter: z.object({ x: z.number(), y: z.number() }),
      rightCheekCenter: z.object({ x: z.number(), y: z.number() }),
      chinCenter: z.object({ x: z.number(), y: z.number() }),
      leftUnderEye: z.object({ x: z.number(), y: z.number() }),
      rightUnderEye: z.object({ x: z.number(), y: z.number() }),
    })
    .optional(),
});

/**
 * @deprecated Legacy client-scored scan ingestion endpoint.
 * Retained for backward compatibility until Phase 8 migrates mobile to `POST /api/scans/analyze`.
 */
router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const data = createScanSchema.parse(req.body);

    // Privacy rule: only persist photo/thumbnail if photoRetained is explicitly true
    const scan = await SkinScan.create({
      userId: req.userId,
      algorithmVersion: data.algorithmVersion,
      captureSource: data.captureSource,
      lightingNote: data.lightingNote,
      photoRetained: data.photoRetained,
      photoDataUrl: data.photoRetained ? data.photoDataUrl : undefined,
      thumbnailDataUrl: data.photoRetained ? data.thumbnailDataUrl : undefined,
      overallScore: data.overallScore,
      strongestMetric: data.strongestMetric,
      weakestMetric: data.weakestMetric,
      observations: data.observations,
      heatmapGrid: data.heatmapGrid,
      landmarksSummary: data.landmarksSummary,
    });

    const [metricsDoc, zoneDoc] = await Promise.all([
      SkinMetrics.create({
        scanId: scan._id,
        userId: req.userId,
        ...data.metrics,
      }),
      ZoneAnalysis.create({
        scanId: scan._id,
        userId: req.userId,
        zones: data.zones,
      }),
    ]);

    res.status(201).json({
      scan,
      metrics: metricsDoc,
      zoneAnalysis: zoneDoc,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const sortBy = req.query.sort === 'score' ? 'overallScore' : 'createdAt';
    const order = req.query.order === 'asc' ? 1 : -1;

    const [scans, total] = await Promise.all([
      SkinScan.find({ userId: req.userId })
        .select('-photoDataUrl')
        .sort({ [sortBy]: order })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      SkinScan.countDocuments({ userId: req.userId }),
    ]);

    const scanIds = scans.map((s) => s._id);
    const [metricsList, zonesList] = await Promise.all([
      SkinMetrics.find({ scanId: { $in: scanIds } }).lean(),
      ZoneAnalysis.find({ scanId: { $in: scanIds } }).lean(),
    ]);

    const metricsMap = new Map(metricsList.map((m) => [String(m.scanId), m]));
    const zonesMap = new Map(zonesList.map((z) => [String(z.scanId), z]));

    const enriched = scans.map((s) => ({
      ...s,
      thumbnailDataUrl: s.photoRetained ? s.thumbnailDataUrl : undefined,
      metrics: metricsMap.get(String(s._id)) || null,
      zoneAnalysis: zonesMap.get(String(s._id)) || null,
    }));

    res.json({
      scans: enriched,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const scan = await SkinScan.findOne({ _id: req.params.id, userId: req.userId }).lean();
    if (!scan) {
      res.status(404).json({ error: 'Scan not found' });
      return;
    }

    const [metrics, zoneAnalysis] = await Promise.all([
      SkinMetrics.findOne({ scanId: scan._id }).lean(),
      ZoneAnalysis.findOne({ scanId: scan._id }).lean(),
    ]);

    res.json({
      scan: {
        ...scan,
        photoDataUrl: scan.photoRetained ? scan.photoDataUrl : undefined,
        thumbnailDataUrl: scan.photoRetained ? scan.thumbnailDataUrl : undefined,
      },
      metrics,
      zoneAnalysis,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/report', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const scan = await SkinScan.findOne({ _id: req.params.id, userId: req.userId }).lean();
    if (!scan) {
      res.status(404).json({ error: 'Scan not found' });
      return;
    }

    const [metrics, zoneAnalysis] = await Promise.all([
      SkinMetrics.findOne({ scanId: scan._id }).lean(),
      ZoneAnalysis.findOne({ scanId: scan._id }).lean(),
    ]);

    res.json({
      report: {
        generatedAt: new Date().toISOString(),
        scanId: scan._id,
        scanDate: scan.createdAt,
        algorithmVersion: scan.algorithmVersion,
        overallScore: scan.overallScore,
        strongestMetric: scan.strongestMetric,
        weakestMetric: scan.weakestMetric,
        observations: scan.observations,
        metrics,
        zones: zoneAnalysis?.zones || [],
        photoIncluded: scan.photoRetained,
        photoDataUrl: scan.photoRetained ? scan.photoDataUrl : undefined,
        heatmapGrid: scan.photoRetained ? scan.heatmapGrid : undefined,
        disclaimer:
          'GwangLab provides cosmetic skincare analysis for wellness and educational purposes only. It is not a medical diagnosis.',
      },
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id/photo', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const scan = await SkinScan.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: { photoRetained: false }, $unset: { photoDataUrl: 1, thumbnailDataUrl: 1 } },
      { new: true }
    );
    if (!scan) {
      res.status(404).json({ error: 'Scan not found' });
      return;
    }
    res.json({ message: 'Retained photo removed from scan', scan });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const scan = await SkinScan.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!scan) {
      res.status(404).json({ error: 'Scan not found' });
      return;
    }
    await Promise.all([
      SkinMetrics.deleteOne({ scanId: scan._id }),
      ZoneAnalysis.deleteOne({ scanId: scan._id }),
    ]);
    res.json({ message: 'Scan deleted successfully' });
  } catch (err) {
    next(err);
  }
});

router.delete('/', async (req: AuthRequest, res, next) => {
  try {
    await Promise.all([
      SkinScan.deleteMany({ userId: req.userId }),
      SkinMetrics.deleteMany({ userId: req.userId }),
      ZoneAnalysis.deleteMany({ userId: req.userId }),
    ]);
    res.json({ message: 'All scan history and retained photos deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
