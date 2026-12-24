import mongoose, { Document, Schema } from 'mongoose';

export type IngredientVisualGroup =
  | 'hydrators'
  | 'barrier-soothing'
  | 'brightening-antioxidant'
  | 'exfoliating-acids'
  | 'sebum-pore'
  | 'repair-actives';

export type CompatibilityRating = 'recommended' | 'caution' | 'avoid';
export type ZoneAffinityTag = 'tZone' | 'uZone' | 'underEye' | 'fullFace';

export interface ISkinTypeCompatibility {
  oily: CompatibilityRating;
  dry: CompatibilityRating;
  combination: CompatibilityRating;
  sensitive: CompatibilityRating;
  normal: CompatibilityRating;
  sensitivityFlags?: string[];
}

export interface ISuggestedTiming {
  period: 'AM' | 'PM' | 'both';
  frequency: string;
  pacingNote: string;
  spfRequired?: boolean;
}

export interface IIngredient extends Document {
  slug: string;
  name: string;
  inciName: string;
  koreanName?: string;
  category: string;
  role: string;
  visualGroup: IngredientVisualGroup;
  imageUrl?: string;
  imageAlt: string;
  visualCaption: string;
  aliases: string[];
  benefits: string[];
  targetConcerns: string[];
  zoneAffinity: ZoneAffinityTag[];
  suitableFor: string[];
  cautions: string[];
  description: string;
  howToUse: string;
  pairWellWith: string[];
  avoidWith: string[];
  synergies: string[];
  routineConflicts: string[];
  activeGroups: string[];
  skinTypeCompatibility: ISkinTypeCompatibility;
  suggestedTiming: ISuggestedTiming;
  concentrationNote?: string;
}

const skinTypeCompatibilitySchema = new Schema<ISkinTypeCompatibility>(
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

const suggestedTimingSchema = new Schema<ISuggestedTiming>(
  {
    period: { type: String, enum: ['AM', 'PM', 'both'], default: 'both' },
    frequency: { type: String, default: 'Daily' },
    pacingNote: { type: String, default: 'Patch-test first before daily layering.' },
    spfRequired: { type: Boolean, default: false },
  },
  { _id: false }
);

const ingredientSchema = new Schema<IIngredient>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    inciName: { type: String, required: true, trim: true },
    koreanName: { type: String, trim: true },
    category: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    visualGroup: {
      type: String,
      enum: [
        'hydrators',
        'barrier-soothing',
        'brightening-antioxidant',
        'exfoliating-acids',
        'sebum-pore',
        'repair-actives',
      ],
      default: 'barrier-soothing',
    },
    imageUrl: { type: String, trim: true },
    imageAlt: { type: String, default: '' },
    visualCaption: { type: String, default: '' },
    aliases: { type: [String], default: [] },
    benefits: { type: [String], default: [] },
    targetConcerns: { type: [String], default: [] },
    zoneAffinity: {
      type: [String],
      enum: ['tZone', 'uZone', 'underEye', 'fullFace'],
      default: ['fullFace'],
    },
    suitableFor: { type: [String], default: [] },
    cautions: { type: [String], default: [] },
    description: { type: String, required: true },
    howToUse: { type: String, required: true },
    pairWellWith: { type: [String], default: [] },
    avoidWith: { type: [String], default: [] },
    synergies: { type: [String], default: [] },
    routineConflicts: { type: [String], default: [] },
    activeGroups: { type: [String], default: [] },
    skinTypeCompatibility: {
      type: skinTypeCompatibilitySchema,
      default: () => ({
        oily: 'recommended',
        dry: 'recommended',
        combination: 'recommended',
        sensitive: 'caution',
        normal: 'recommended',
        sensitivityFlags: [],
      }),
    },
    suggestedTiming: {
      type: suggestedTimingSchema,
      default: () => ({
        period: 'both',
        frequency: 'Daily',
        pacingNote: 'Patch-test first before daily layering.',
        spfRequired: false,
      }),
    },
    concentrationNote: { type: String },
  },
  { timestamps: true, collection: 'ingredients' }
);

export const Ingredient = mongoose.model<IIngredient>('Ingredient', ingredientSchema);
