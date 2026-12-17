import mongoose, { Document, Schema } from 'mongoose';

export interface IProduct extends Document {
  slug: string;
  name: string;
  brand: string;
  category: string;
  keyIngredients: string[];
  skinTypes: string[];
  concerns: string[];
  description: string;
  howToUse: string;
  size?: string;
  price?: number;
  currency?: string;
  priceVerified: boolean;
  source: string;
  verificationDate: string;
}

const productSchema = new Schema<IProduct>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    brand: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    keyIngredients: { type: [String], default: [] },
    skinTypes: { type: [String], default: [] },
    concerns: { type: [String], default: [] },
    description: { type: String, required: true },
    howToUse: { type: String, required: true },
    size: { type: String },
    price: { type: Number },
    currency: { type: String, default: 'USD' },
    priceVerified: { type: Boolean, default: false },
    source: { type: String, required: true },
    verificationDate: { type: String, required: true },
  },
  { timestamps: true, collection: 'products' }
);

export const Product = mongoose.model<IProduct>('Product', productSchema);
