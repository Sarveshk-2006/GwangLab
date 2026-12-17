import mongoose, { Document, Schema } from 'mongoose';

export interface IIngredient extends Document {
  slug: string;
  name: string;
  koreanName?: string;
  category: string;
  benefits: string[];
  suitableFor: string[];
  cautions: string[];
  description: string;
  howToUse: string;
  pairWellWith: string[];
  avoidWith: string[];
  concentrationNote?: string;
}

const ingredientSchema = new Schema<IIngredient>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    koreanName: { type: String, trim: true },
    category: { type: String, required: true, trim: true },
    benefits: { type: [String], default: [] },
    suitableFor: { type: [String], default: [] },
    cautions: { type: [String], default: [] },
    description: { type: String, required: true },
    howToUse: { type: String, required: true },
    pairWellWith: { type: [String], default: [] },
    avoidWith: { type: [String], default: [] },
    concentrationNote: { type: String },
  },
  { timestamps: true, collection: 'ingredients' }
);

export const Ingredient = mongoose.model<IIngredient>('Ingredient', ingredientSchema);
