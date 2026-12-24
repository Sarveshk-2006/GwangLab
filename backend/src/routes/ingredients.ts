import { Router } from 'express';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { Ingredient } from '../models/Ingredient';
import { SkinCheckIn } from '../models/SkinCheckIn';
import { SkinMetrics } from '../models/SkinMetrics';
import { SkinProfile } from '../models/SkinProfile';
import { SkinScan } from '../models/SkinScan';
import { User } from '../models/User';
import { ZoneAnalysis } from '../models/ZoneAnalysis';
import {
  evaluateIngredientFit,
  type EvaluableScan,
} from '../services/ingredientFit';
import { escapeRegex, validateObjectIdParam } from '../utils/validation';

const router = Router();
router.use(requireAuth);

async function loadUserSkinContext(userId: string): Promise<{
  profile: Awaited<ReturnType<typeof SkinProfile.findOne>> | null;
  latestScan: EvaluableScan | null;
  recentIrritation: boolean;
}> {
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
    profile: profile as Awaited<ReturnType<typeof SkinProfile.findOne>> | null,
    latestScan,
    recentIrritation,
  };
}

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const concern = typeof req.query.concern === 'string' ? req.query.concern.trim() : '';
    const suitableFor =
      typeof req.query.suitableFor === 'string' ? req.query.suitableFor.trim() : '';

    const filter: Record<string, unknown> = {};
    if (search) {
      const safeSearch = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { inciName: { $regex: safeSearch, $options: 'i' } },
        { koreanName: { $regex: safeSearch, $options: 'i' } },
        { role: { $regex: safeSearch, $options: 'i' } },
        { benefits: { $regex: safeSearch, $options: 'i' } },
        { targetConcerns: { $regex: safeSearch, $options: 'i' } },
        { aliases: { $regex: safeSearch, $options: 'i' } },
      ];
    }
    if (category) {
      filter.category = { $regex: `^${escapeRegex(category)}$`, $options: 'i' };
    }
    if (concern) {
      filter.targetConcerns = { $regex: escapeRegex(concern), $options: 'i' };
    }
    if (suitableFor) {
      filter.suitableFor = { $regex: escapeRegex(suitableFor), $options: 'i' };
    }

    const [ingredients, user, skinCtx] = await Promise.all([
      Ingredient.find(filter).sort({ category: 1, name: 1 }).lean(),
      User.findById(req.userId).select('favoriteIngredients').lean(),
      loadUserSkinContext(req.userId!),
    ]);

    const favSet = new Set((user?.favoriteIngredients || []).map((id) => String(id)));

    const enriched = ingredients.map((ing) => ({
      ...ing,
      isFavorite: favSet.has(String(ing._id)),
      skinFit: evaluateIngredientFit(ing, skinCtx.profile, skinCtx.latestScan, {
        recentIrritation: skinCtx.recentIrritation,
      }),
    }));

    res.json({
      ingredients: enriched,
      contextSummary: {
        hasProfile: Boolean(skinCtx.profile),
        skinType: skinCtx.profile?.skinType || null,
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

router.get('/favorites', async (req: AuthRequest, res, next) => {
  try {
    const user = await User.findById(req.userId).populate('favoriteIngredients').lean();
    res.json({ favorites: user?.favoriteIngredients || [] });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/favorite', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const ingredient = await Ingredient.findById(req.params.id);
    if (!ingredient) {
      res.status(404).json({ error: 'Ingredient not found' });
      return;
    }

    const user = await User.findById(req.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const idx = user.favoriteIngredients.findIndex((id) => String(id) === String(ingredient._id));
    let isFavorite: boolean;
    if (idx >= 0) {
      user.favoriteIngredients.splice(idx, 1);
      isFavorite = false;
    } else {
      user.favoriteIngredients.push(ingredient._id as (typeof user.favoriteIngredients)[number]);
      isFavorite = true;
    }
    await user.save();

    res.json({ isFavorite, favoriteIngredients: user.favoriteIngredients });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/fit', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const [ingredient, skinCtx] = await Promise.all([
      Ingredient.findById(req.params.id).lean(),
      loadUserSkinContext(req.userId!),
    ]);
    if (!ingredient) {
      res.status(404).json({ error: 'Ingredient not found' });
      return;
    }
    const skinFit = evaluateIngredientFit(ingredient, skinCtx.profile, skinCtx.latestScan, {
      recentIrritation: skinCtx.recentIrritation,
    });
    res.json({
      ingredientId: ingredient._id,
      ingredientName: ingredient.name,
      skinFit,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const [ingredient, user, skinCtx] = await Promise.all([
      Ingredient.findById(req.params.id).lean(),
      User.findById(req.userId).select('favoriteIngredients').lean(),
      loadUserSkinContext(req.userId!),
    ]);
    if (!ingredient) {
      res.status(404).json({ error: 'Ingredient not found' });
      return;
    }
    const isFavorite = (user?.favoriteIngredients || []).some(
      (id) => String(id) === String(ingredient._id)
    );
    const skinFit = evaluateIngredientFit(ingredient, skinCtx.profile, skinCtx.latestScan, {
      recentIrritation: skinCtx.recentIrritation,
    });
    res.json({ ingredient: { ...ingredient, isFavorite, skinFit } });
  } catch (err) {
    next(err);
  }
});

export default router;
