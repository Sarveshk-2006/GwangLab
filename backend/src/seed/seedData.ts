import { Ingredient } from '../models/Ingredient';
import { Product } from '../models/Product';
import { INGREDIENT_CATALOG } from './ingredientCatalog';
import { PRODUCT_CATALOG } from './productCatalog';

export const SEED_INGREDIENTS = INGREDIENT_CATALOG;
export const SEED_PRODUCTS = PRODUCT_CATALOG;

export async function ensureSeeded(): Promise<void> {
  for (const ing of SEED_INGREDIENTS) {
    await Ingredient.updateOne({ slug: ing.slug }, { $set: ing }, { upsert: true });
  }
  for (const prod of SEED_PRODUCTS) {
    await Product.updateOne({ slug: prod.slug }, { $set: prod }, { upsert: true });
  }
}

if (require.main === module) {
  import('../config/db')
    .then(({ connectDatabase }) => connectDatabase())
    .then(() => ensureSeeded())
    .then(() => {
      console.log('Seeded ingredients and products successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}
