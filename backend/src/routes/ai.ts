import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { aiLimiter } from '../middleware/rateLimiter';
import { ChatHistory } from '../models/ChatHistory';
import { Ingredient } from '../models/Ingredient';
import { SkinScan } from '../models/SkinScan';
import { buildUserSkincareContext } from '../services/contextService';
import {
  generateIngredientExplanationWithMeta,
  generateSkincareChatReplyWithMeta,
  generateStructuredRoutinesWithMeta,
} from '../services/geminiService';
import { assertValidObjectId, escapeRegex } from '../utils/validation';

const router = Router();
router.use(requireAuth);

router.get('/chat/history', async (req: AuthRequest, res, next) => {
  try {
    const messages = await ChatHistory.find({ userId: req.userId })
      .sort({ createdAt: 1 })
      .limit(100)
      .lean();
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

router.delete('/chat/history', async (req: AuthRequest, res, next) => {
  try {
    await ChatHistory.deleteMany({ userId: req.userId });
    res.json({ message: 'Chat history cleared' });
  } catch (err) {
    next(err);
  }
});

router.post('/chat', aiLimiter, async (req: AuthRequest, res, next) => {
  try {
    const { message } = z.object({ message: z.string().trim().min(1).max(1500) }).parse(req.body);
    const [ctx, history] = await Promise.all([
      buildUserSkincareContext(req.userId!),
      ChatHistory.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const orderedHistory = history
      .reverse()
      .map((h) => ({ role: h.role, content: h.content }));

    const result = await generateSkincareChatReplyWithMeta(message, orderedHistory, ctx);

    const contextUsed = {
      hasProfile: Boolean(ctx.profile),
      hasLatestScan: Boolean(ctx.latestScan),
      hasRoutines: Boolean(ctx.routines && ctx.routines.length > 0),
    };

    const [userDoc, assistantDoc] = await Promise.all([
      ChatHistory.create({
        userId: req.userId,
        role: 'user',
        content: message,
        contextUsed,
      }),
      ChatHistory.create({
        userId: req.userId,
        role: 'assistant',
        content: result.reply,
        contextUsed,
      }),
    ]);

    // Preserve userMessage/assistantMessage keys required by mobile/app/chat.tsx
    res.json({
      userMessage: userDoc,
      assistantMessage: assistantDoc,
      reply: result.reply,
      contextUsed,
      aiSource: result.aiSource,
      fallbackUsed: result.fallbackUsed,
      disclaimer: result.disclaimer,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/generate-routine', aiLimiter, async (req: AuthRequest, res, next) => {
  try {
    const { scanId } = z.object({ scanId: z.string().optional() }).parse(req.body || {});
    if (scanId !== undefined) {
      assertValidObjectId(scanId, 'scanId');
      const ownsScan = await SkinScan.exists({ _id: scanId, userId: req.userId });
      if (!ownsScan) {
        res.status(404).json({ error: 'Scan not found' });
        return;
      }
    }

    const ctx = await buildUserSkincareContext(req.userId!, { scanId });
    const result = await generateStructuredRoutinesWithMeta(ctx);
    res.json({
      generated: result.routines,
      aiSource: result.aiSource,
      fallbackUsed: result.fallbackUsed,
      disclaimer: result.disclaimer,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/ingredient-explanation', aiLimiter, async (req: AuthRequest, res, next) => {
  try {
    const parsed = z
      .object({
        ingredientId: z.string().optional(),
        ingredientName: z.string().trim().min(1).max(100).optional(),
      })
      .refine((v) => Boolean(v.ingredientId || v.ingredientName), {
        message: 'Either ingredientId or ingredientName is required',
      })
      .parse(req.body);

    let ingredientDoc = null;
    if (parsed.ingredientId) {
      assertValidObjectId(parsed.ingredientId, 'ingredientId');
      ingredientDoc = await Ingredient.findById(parsed.ingredientId).lean();
      if (!ingredientDoc) {
        res.status(404).json({ error: 'Ingredient not found' });
        return;
      }
    } else if (parsed.ingredientName) {
      ingredientDoc = await Ingredient.findOne({
        name: { $regex: `^${escapeRegex(parsed.ingredientName)}$`, $options: 'i' },
      }).lean();
    }

    const ctx = await buildUserSkincareContext(req.userId!);
    const record = ingredientDoc
      ? {
          name: ingredientDoc.name,
          koreanName: ingredientDoc.koreanName,
          category: ingredientDoc.category,
          benefits: ingredientDoc.benefits,
          suitableFor: ingredientDoc.suitableFor,
          cautions: ingredientDoc.cautions,
          description: ingredientDoc.description,
          howToUse: ingredientDoc.howToUse,
          pairWellWith: ingredientDoc.pairWellWith,
          avoidWith: ingredientDoc.avoidWith,
        }
      : { name: parsed.ingredientName! };

    const result = await generateIngredientExplanationWithMeta(record, ctx);
    // Preserve ingredientName & explanation keys required by mobile/app/ingredients.tsx
    res.json({
      ingredientName: record.name,
      explanation: result.explanation,
      aiSource: result.aiSource,
      fallbackUsed: result.fallbackUsed,
      disclaimer: result.disclaimer,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
