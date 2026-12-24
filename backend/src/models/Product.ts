import mongoose, { Document, Schema } from 'mongoose';

export type ProductVisualGroup =
  | 'cleansers'
  | 'toners-essences'
  | 'serums-treatments'
  | 'moisturizers'
  | 'sunscreens';

export type ProductRoutineSlot = 'AM' | 'PM' | 'both';
export type CompatibilityRating = 'recommended' | 'caution' | 'avoid';
export type ZoneAffinityTag = 'tZone' | 'uZone' | 'underEye' | 'fullFace';

export interface ISkinTypeFitMap {
  oily: CompatibilityRating;
  dry: CompatibilityRating;
  combination: CompatibilityRating;
  sensitive: CompatibilityRating;
  normal: CompatibilityRating;
  sensitivityFlags?: string[];
}

export interface IProduct extends Document {
  slug: string;
  name: string;
  brand: string;
  category: string;
  routineSlot: ProductRoutineSlot;
  visualGroup: ProductVisualGroup;
  imageUrl?: string;
  imageAlt: string;
  visualCaption: string;
  keyIngredients: string[];
  keyIngredientSlugs: string[];
  benefits: string[];
  targetConcerns: string[];
  zoneAffinity: ZoneAffinityTag[];
  skinTypes: string[];
  skinTypeFit: ISkinTypeFitMap;
  concerns: string[];
  conflictsWith: string[];
  activeGroups: string[];
  synergies: string[];
  pacingNotes: string;
  spfRequired?: boolean;
  description: string;
  howToUse: string;
  size?: string;
  price?: number;
  currency?: string;
  priceVerified: boolean;
  source: string;
  verificationDate: string;
}

const skinTypeFitSchema = new Schema<ISkinTypeFitMap>(
  {
    oily: { type: String, enum: ['recommended', 'caution', 'avoid'], default: 'recommended' },
    dry: { type: String, enum: ['recommended', 'caution', 'avoid'], default: 'recommended' },
    combination: {
      type: String,
      enum: ['recommended', 'caution', 'avoid'],
      default: 'recommended',
    },
    sensitive: { type: String, enum: ['recommended', 'caution', 'avoid'], default: 'caution' },
    normal: { type: String, enum: ['recommended', 'caution', 'avoid'], default: 'recommended' },
    sensitivityFlags: { type: [String], default: [] },
  },
  { _id: false }
);

const productSchema = new Schema<IProduct>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    brand: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    routineSlot: { type: String, enum: ['AM', 'PM', 'both'], default: 'both' },
    visualGroup: {
      type: String,
      enum: ['cleansers', 'toners-essences', 'serums-treatments', 'moisturizers', 'sunscreens'],
      default: 'serums-treatments',
    },
    imageUrl: { type: String, trim: true },
    imageAlt: { type: String, default: '' },
    visualCaption: { type: String, default: '' },
    keyIngredients: { type: [String], default: [] },
    keyIngredientSlugs: { type: [String], default: [] },
    benefits: { type: [String], default: [] },
    targetConcerns: { type: [String], default: [] },
    zoneAffinity: {
      type: [String],
      enum: ['tZone', 'uZone', 'underEye', 'fullFace'],
      default: ['fullFace'],
    },
    skinTypes: { type: [String], default: [] },
    skinTypeFit: {
      type: skinTypeFitSchema,
      default: () => ({
        oily: 'recommended',
        dry: 'recommended',
        combination: 'recommended',
        sensitive: 'caution',
        normal: 'recommended',
        sensitivityFlags: [],
      }),
    },
    concerns: { type: [String], default: [] },
    conflictsWith: { type: [String], default: [] },
    activeGroups: { type: [String], default: [] },
    synergies: { type: [String], default: [] },
    pacingNotes: { type: String, default: 'Patch-test first before daily use.' },
    spfRequired: { type: Boolean, default: false },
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
