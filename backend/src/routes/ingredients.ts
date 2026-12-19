import { Router } from 'express';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { Ingredient } from '../models/Ingredient';
import { User } from '../models/User';
import { escapeRegex, validateObjectIdParam } from '../utils/validation';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const suitableFor =
      typeof req.query.suitableFor === 'string' ? req.query.suitableFor.trim() : '';

    const filter: Record<string, unknown> = {};
    if (search) {
      const safeSearch = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { koreanName: { $regex: safeSearch, $options: 'i' } },
        { benefits: { $regex: safeSearch, $options: 'i' } },
      ];
    }
    if (category) {
      filter.category = { $regex: escapeRegex(category), $options: 'i' };
    }
    if (suitableFor) {
      filter.suitableFor = { $regex: escapeRegex(suitableFor), $options: 'i' };
    }

    const [ingredients, user] = await Promise.all([
      Ingredient.find(filter).sort({ name: 1 }).lean(),
      User.findById(req.userId).select('favoriteIngredients').lean(),
    ]);

    const favSet = new Set((user?.favoriteIngredients || []).map((id) => String(id)));

    res.json({
      ingredients: ingredients.map((ing) => ({
        ...ing,
        isFavorite: favSet.has(String(ing._id)),
      })),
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
      user.favoriteIngredients.push(ingredient._id as typeof user.favoriteIngredients[number]);
      isFavorite = true;
    }
    await user.save();

    res.json({ isFavorite, favoriteIngredients: user.favoriteIngredients });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const [ingredient, user] = await Promise.all([
      Ingredient.findById(req.params.id).lean(),
      User.findById(req.userId).select('favoriteIngredients').lean(),
    ]);
    if (!ingredient) {
      res.status(404).json({ error: 'Ingredient not found' });
      return;
    }
    const isFavorite = (user?.favoriteIngredients || []).some(
      (id) => String(id) === String(ingredient._id)
    );
    res.json({ ingredient: { ...ingredient, isFavorite } });
  } catch (err) {
    next(err);
  }
});

export default router;
