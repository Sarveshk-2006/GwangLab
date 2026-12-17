import { Router } from 'express';
import { z } from 'zod';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { aiLimiter } from '../middleware/rateLimiter';
import { ChatHistory } from '../models/ChatHistory';
import { buildUserSkincareContext } from '../services/contextService';
import {
  generateIngredientExplanation,
  generateSkincareChatReply,
  generateStructuredRoutines,
} from '../services/geminiService';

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

    const reply = await generateSkincareChatReply(message, orderedHistory, ctx);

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
        content: reply,
        contextUsed,
      }),
    ]);

    res.json({
      userMessage: userDoc,
      assistantMessage: assistantDoc,
      contextUsed,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/generate-routine', aiLimiter, async (req: AuthRequest, res, next) => {
  try {
    const ctx = await buildUserSkincareContext(req.userId!);
    const generated = await generateStructuredRoutines(ctx);
    res.json({ generated });
  } catch (err) {
    next(err);
  }
});

router.post('/ingredient-explanation', aiLimiter, async (req: AuthRequest, res, next) => {
  try {
    const { ingredientName } = z
      .object({ ingredientName: z.string().trim().min(1).max(100) })
      .parse(req.body);
    const ctx = await buildUserSkincareContext(req.userId!);
    const explanation = await generateIngredientExplanation(ingredientName, ctx);
    res.json({ ingredientName, explanation });
  } catch (err) {
    next(err);
  }
});

export default router;
