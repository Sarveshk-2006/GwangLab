import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { SkinMetrics } from '../models/SkinMetrics';
import { SkinScan } from '../models/SkinScan';
import { ZoneAnalysis } from '../models/ZoneAnalysis';
import {
  ALLOWED_CV_MIME_TYPES,
  checkCvServiceHealth,
  validateAndExtractWithCv,
} from '../services/cvService';
import { AppError, validateObjectIdParam } from '../utils/validation';

const router = Router();
router.use(requireAuth);

const MAX_VALIDATE_RAW_BYTES = 3 * 1024 * 1024; // 3 MB decoded binary cap
const DATA_URL_RE = /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i;

const validateScanSchema = z.object({
  imageBase64: z.string().min(16).max(4_200_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
});

router.get('/cv-status', async (_req, res) => {
  const available = await checkCvServiceHealth();
  res.json({ available });
});

router.post('/validate', async (req: AuthRequest, res, next) => {
  try {
    const parsed = validateScanSchema.parse(req.body);
    let mimeType = parsed.mimeType || 'image/jpeg';
    let b64Body = parsed.imageBase64.trim();

    const dataUrlMatch = DATA_URL_RE.exec(b64Body);
    if (dataUrlMatch) {
      const detected = dataUrlMatch[1].toLowerCase() === 'image/jpg'
        ? 'image/jpeg'
        : dataUrlMatch[1].toLowerCase();
      if ((ALLOWED_CV_MIME_TYPES as readonly string[]).includes(detected)) {
        mimeType = detected as (typeof ALLOWED_CV_MIME_TYPES)[number];
      }
      b64Body = dataUrlMatch[2];
    }

    const cleanB64 = b64Body.replace(/\s+/g, '');
    // Reject oversized base64 strings before allocating the decoded buffer
    if (cleanB64.length === 0 || Math.ceil((cleanB64.length * 3) / 4) > MAX_VALIDATE_RAW_BYTES) {
      throw new AppError('Image exceeds maximum allowed size (3 MB).', 413, 'IMAGE_TOO_LARGE');
    }

    const imageBuffer = Buffer.from(cleanB64, 'base64');
    if (imageBuffer.length === 0) {
      throw new AppError('Image payload is empty.', 400, 'EMPTY_IMAGE');
    }
    if (imageBuffer.length > MAX_VALIDATE_RAW_BYTES) {
      throw new AppError('Image exceeds maximum allowed size (3 MB).', 413, 'IMAGE_TOO_LARGE');
    }

    const result = await validateAndExtractWithCv(imageBuffer, mimeType);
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
  observations: z.array(z.string()).default([]),
  metrics: z.object({
    luminosity: z.number().min(0).max(100),
    hydrationSebumBalance: z.number().min(0).max(100),
    poreTexture: z.number().min(0).max(100),
    toneEvenness: z.number().min(0).max(100),
    barrierRedness: z.number().min(0).max(100),
  }),
  zones: z.array(zoneDetailSchema).min(1),
  heatmapGrid: z
    .object({
      rows: z.number().int().min(4).max(32),
      cols: z.number().int().min(4).max(32),
      oiliness: z.array(z.number()),
      redness: z.array(z.number()),
      texture: z.array(z.number()),
      hydration: z.array(z.number()),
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
