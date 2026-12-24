import { Router } from 'express';
import { AuthRequest, optionalAuth, requireAuth } from '../middleware/auth';
import { Product } from '../models/Product';
import { SkinCheckIn } from '../models/SkinCheckIn';
import { SkinMetrics } from '../models/SkinMetrics';
import { SkinProfile } from '../models/SkinProfile';
import { SkinScan } from '../models/SkinScan';
import { Wishlist } from '../models/Wishlist';
import { ZoneAnalysis } from '../models/ZoneAnalysis';
import type { EvaluableProfile, EvaluableScan } from '../services/ingredientFit';
import { evaluateProductFit, type EvaluableProduct } from '../services/productFit';
import { escapeRegex, validateObjectIdParam } from '../utils/validation';

const router = Router();

function sanitizeProduct(p: Record<string, unknown>, isWishlisted: boolean) {
  const priceVerified = Boolean(p.priceVerified);
  return {
    ...p,
    // Unverified prices stay hidden
    price: priceVerified ? p.price : undefined,
    currency: priceVerified ? p.currency : undefined,
    isWishlisted,
  };
}

async function loadUserSkinContext(userId?: string): Promise<{
  profile: EvaluableProfile | null;
  latestScan: EvaluableScan | null;
  recentIrritation: boolean;
}> {
  if (!userId) {
    return { profile: null, latestScan: null, recentIrritation: false };
  }
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [profile, scanDoc, latestCheckIn] = await Promise.all([
    SkinProfile.findOne({ userId }).lean(),
    SkinScan.findOne({ userId, analysisStatus: { $ne: 'rejected_quality' } })
      .sort({ createdAt: -1 })
      .select('_id overallScore weakestMetric strongestMetric createdAt')
      .lean(),
    SkinCheckIn.findOne({ userId, createdAt: { $gte: sevenDaysAgo } })
      .sort({ createdAt: -1 })
      .select('skinFeel reactions')
      .lean(),
  ]);

  let latestScan: EvaluableScan | null = null;
  if (scanDoc) {
    const [metrics, zoneDoc] = await Promise.all([
      SkinMetrics.findOne({ scanId: scanDoc._id })
        .select('luminosity hydrationSebumBalance poreTexture toneEvenness barrierRedness')
        .lean(),
      ZoneAnalysis.findOne({ scanId: scanDoc._id }).select('zones').lean(),
    ]);
    latestScan = {
      overallScore: scanDoc.overallScore,
      weakestMetric: scanDoc.weakestMetric,
      strongestMetric: scanDoc.strongestMetric,
      createdAt: scanDoc.createdAt,
      metrics: metrics || null,
      zones: zoneDoc?.zones || null,
    };
  }

  const feelingLow = (latestCheckIn?.skinFeel || '').toLowerCase();
  const reactions = Array.isArray(latestCheckIn?.reactions)
    ? latestCheckIn.reactions.map((s) => String(s).toLowerCase())
    : [];
  const recentIrritation =
    feelingLow === 'sensitive' ||
    reactions.some((s) =>
      ['stinging', 'burning', 'redness', 'flaking', 'irritation', 'sensitivity'].some((k) =>
        s.includes(k)
      )
    );

  return {
    profile: (profile as unknown as EvaluableProfile) || null,
    latestScan,
    recentIrritation,
  };
}

router.get('/', optionalAuth, async (req: AuthRequest, res, next) => {
  try {
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const concern = typeof req.query.concern === 'string' ? req.query.concern.trim() : '';
    const slot = typeof req.query.slot === 'string' ? req.query.slot.trim().toUpperCase() : '';

    const filter: Record<string, unknown> = {};
    if (search) {
      const safeSearch = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { brand: { $regex: safeSearch, $options: 'i' } },
        { keyIngredients: { $regex: safeSearch, $options: 'i' } },
        { targetConcerns: { $regex: safeSearch, $options: 'i' } },
        { description: { $regex: safeSearch, $options: 'i' } },
      ];
    }
    if (category) filter.category = { $regex: `^${escapeRegex(category)}$`, $options: 'i' };
    if (concern) {
      const safeConcern = escapeRegex(concern);
      filter.$and = [
        {
          $or: [
            { targetConcerns: { $regex: safeConcern, $options: 'i' } },
            { concerns: { $regex: safeConcern, $options: 'i' } },
          ],
        },
      ];
    }
    if (slot === 'AM') filter.routineSlot = { $in: ['AM', 'both'] };
    if (slot === 'PM') filter.routineSlot = { $in: ['PM', 'both'] };

    const [products, wishlist, skinCtx] = await Promise.all([
      Product.find(filter).sort({ category: 1, brand: 1, name: 1 }).lean(),
      req.userId ? Wishlist.find({ userId: req.userId }).lean() : Promise.resolve([]),
      loadUserSkinContext(req.userId),
    ]);

    const wishSet = new Set(wishlist.map((w) => String(w.productId)));

    res.json({
      products: products.map((p) => {
        const sanitized = sanitizeProduct(
          p as unknown as Record<string, unknown>,
          wishSet.has(String(p._id))
        );
        return {
          ...sanitized,
          skinFit: evaluateProductFit(
            p as unknown as EvaluableProduct,
            skinCtx.profile,
            skinCtx.latestScan,
            { recentIrritation: skinCtx.recentIrritation }
          ),
        };
      }),
      contextSummary: {
        hasProfile: Boolean(skinCtx.profile),
        skinType: skinCtx.profile?.skinType || null,
        pacing: skinCtx.profile?.planManagement?.pacing || null,
        hasCurrentRoutine: Boolean(skinCtx.profile?.currentRoutine?.trim()),
        hasScan: Boolean(skinCtx.latestScan),
        weakestMetric: skinCtx.latestScan?.weakestMetric || null,
        recentIrritation: skinCtx.recentIrritation,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/wishlist', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const items = await Wishlist.find({ userId: req.userId }).populate('productId').lean();
    const products = items
      .filter((i) => i.productId)
      .map((i) => sanitizeProduct(i.productId as unknown as Record<string, unknown>, true));
    res.json({ wishlist: products });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/wishlist/:productId',
  requireAuth,
  validateObjectIdParam('productId'),
  async (req: AuthRequest, res, next) => {
    try {
      const product = await Product.findById(req.params.productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }

      await Wishlist.updateOne(
        { userId: req.userId, productId: product._id },
        { $setOnInsert: { userId: req.userId, productId: product._id } },
        { upsert: true }
      );
      res.status(201).json({ isWishlisted: true, productId: product._id });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/wishlist/:productId',
  requireAuth,
  validateObjectIdParam('productId'),
  async (req: AuthRequest, res, next) => {
    try {
      await Wishlist.deleteOne({ userId: req.userId, productId: req.params.productId });
      res.json({ isWishlisted: false, productId: req.params.productId });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/fit',
  requireAuth,
  validateObjectIdParam('id'),
  async (req: AuthRequest, res, next) => {
    try {
      const [product, skinCtx] = await Promise.all([
        Product.findById(req.params.id).lean(),
        loadUserSkinContext(req.userId),
      ]);
      if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const skinFit = evaluateProductFit(
        product as unknown as EvaluableProduct,
        skinCtx.profile,
        skinCtx.latestScan,
        { recentIrritation: skinCtx.recentIrritation }
      );
      res.json({ productId: product._id, productName: product.name, skinFit });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id', optionalAuth, validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const [product, wish, skinCtx] = await Promise.all([
      Product.findById(req.params.id).lean(),
      req.userId
        ? Wishlist.exists({ userId: req.userId, productId: req.params.id })
        : Promise.resolve(null),
      loadUserSkinContext(req.userId),
    ]);
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    const sanitized = sanitizeProduct(product as unknown as Record<string, unknown>, Boolean(wish));
    res.json({
      product: {
        ...sanitized,
        skinFit: evaluateProductFit(
          product as unknown as EvaluableProduct,
          skinCtx.profile,
          skinCtx.latestScan,
          { recentIrritation: skinCtx.recentIrritation }
        ),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
