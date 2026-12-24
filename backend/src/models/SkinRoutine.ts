import mongoose, { Document, Schema } from 'mongoose';
import type { ProfileSnapshot } from '../services/profileRules';

export interface IRoutineStep {
  order: number;
  category: string;
  title: string;
  productSuggestion?: string;
  keyIngredients: string[];
  instructions: string;
  explanation?: string;
  status?: 'active' | 'paused' | 'completed' | 'swapped';
  introductionDay?: number;
}

export interface ISkinRoutine extends Document {
  userId: mongoose.Types.ObjectId;
  scanId?: mongoose.Types.ObjectId;
  period: 'AM' | 'PM';
  name: string;
  steps: IRoutineStep[];
  rationale?: string;
  generatedBy: 'ai' | 'custom';
  aiSource?: 'gemini' | 'fallback' | 'custom';
  fallbackUsed?: boolean;
  profileSnapshot?: ProfileSnapshot;
  safetyNotes?: string[];
  planSummary?: {
    pacing: 'gentle' | 'balanced' | 'progressive';
    checkInCadence: 'daily' | 'every_other_day' | 'weekly';
    maxAmSteps: number;
    maxPmSteps: number;
    introductionCadence: string;
    checkInLabel: string;
  };
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const routineStepSchema = new Schema<IRoutineStep>(
  {
    order: { type: Number, required: true },
    category: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    productSuggestion: { type: String, trim: true },
    keyIngredients: { type: [String], default: [] },
    instructions: { type: String, required: true, trim: true },
    explanation: { type: String, trim: true },
    status: {
      type: String,
      enum: ['active', 'paused', 'completed', 'swapped'],
      default: 'active',
    },
    introductionDay: { type: Number, min: 1, max: 60 },
  },
  { _id: false }
);

const skinRoutineSchema = new Schema<ISkinRoutine>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    scanId: { type: Schema.Types.ObjectId, ref: 'SkinScan' },
    period: { type: String, enum: ['AM', 'PM'], required: true },
    name: { type: String, required: true, trim: true },
    steps: { type: [routineStepSchema], default: [] },
    rationale: { type: String, trim: true },
    generatedBy: { type: String, enum: ['ai', 'custom'], default: 'custom' },
    aiSource: { type: String, enum: ['gemini', 'fallback', 'custom'] },
    fallbackUsed: { type: Boolean, default: false },
    profileSnapshot: { type: Schema.Types.Mixed },
    safetyNotes: { type: [String], default: undefined },
    planSummary: { type: Schema.Types.Mixed },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'skin_routines' }
);

export const SkinRoutine = mongoose.model<ISkinRoutine>('SkinRoutine', skinRoutineSchema);
