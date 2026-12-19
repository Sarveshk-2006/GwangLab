import { Router } from 'express';
import { AuthRequest, optionalAuth, requireAuth } from '../middleware/auth';
import { Product } from '../models/Product';
import { Wishlist } from '../models/Wishlist';
import { escapeRegex, validateObjectIdParam } from '../utils/validation';

const router = Router();

function sanitizeProduct(p: Record<string, unknown>, isWishlisted: boolean) {
  const priceVerified = Boolean(p.priceVerified);
  return {
    ...p,
    // PRD-1: unverified prices are hidden
    price: priceVerified ? p.price : undefined,
    currency: priceVerified ? p.currency : undefined,
    isWishlisted,
  };
}

router.get('/', optionalAuth, async (req: AuthRequest, res, next) => {
  try {
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const concern = typeof req.query.concern === 'string' ? req.query.concern.trim() : '';

    const filter: Record<string, unknown> = {};
    if (search) {
      const safeSearch = escapeRegex(search);
      filter.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { brand: { $regex: safeSearch, $options: 'i' } },
        { keyIngredients: { $regex: safeSearch, $options: 'i' } },
      ];
    }
    if (category) filter.category = { $regex: escapeRegex(category), $options: 'i' };
    if (concern) filter.concerns = { $regex: escapeRegex(concern), $options: 'i' };

    const [products, wishlist] = await Promise.all([
      Product.find(filter).sort({ brand: 1, name: 1 }).lean(),
      req.userId ? Wishlist.find({ userId: req.userId }).lean() : Promise.resolve([]),
    ]);

    const wishSet = new Set(wishlist.map((w) => String(w.productId)));

    res.json({
      products: products.map((p) =>
        sanitizeProduct(p as unknown as Record<string, unknown>, wishSet.has(String(p._id)))
      ),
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

router.post('/wishlist/:productId', requireAuth, validateObjectIdParam('productId'), async (req: AuthRequest, res, next) => {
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
});

router.delete('/wishlist/:productId', requireAuth, validateObjectIdParam('productId'), async (req: AuthRequest, res, next) => {
  try {
    await Wishlist.deleteOne({ userId: req.userId, productId: req.params.productId });
    res.json({ isWishlisted: false, productId: req.params.productId });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', optionalAuth, validateObjectIdParam('id'), async (req: AuthRequest, res, next) => {
  try {
    const [product, wish] = await Promise.all([
      Product.findById(req.params.id).lean(),
      req.userId
        ? Wishlist.exists({ userId: req.userId, productId: req.params.id })
        : Promise.resolve(null),
    ]);
    if (!product) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json({
      product: sanitizeProduct(product as unknown as Record<string, unknown>, Boolean(wish)),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
