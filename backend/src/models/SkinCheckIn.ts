import mongoose, { Document, Schema } from 'mongoose';
import type { ProfileSnapshot } from '../services/profileRules';

export interface IScanDelta {
  overallScore: number;
  luminosity?: number;
  hydrationSebumBalance?: number;
  poreTexture?: number;
  toneEvenness?: number;
  barrierRedness?: number;
}

export type CheckInRecommendation = 'hold' | 'advance' | 'adjust_gentle' | 'pause_active';

export interface ISkinCheckIn extends Document {
  userId: mongoose.Types.ObjectId;
  dateKey: string;
  skinFeel: 'great' | 'steady' | 'dry' | 'sensitive' | 'oily' | 'breakout';
  reactions: string[];
  notes?: string;
  scanId?: mongoose.Types.ObjectId;
  previousScanId?: mongoose.Types.ObjectId;
  delta?: IScanDelta;
  recommendation: CheckInRecommendation;
  explanation: string;
  profileSnapshot?: ProfileSnapshot;
  createdAt: Date;
  updatedAt: Date;
}

const skinCheckInSchema = new Schema<ISkinCheckIn>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    dateKey: { type: String, required: true },
    skinFeel: {
      type: String,
      enum: ['great', 'steady', 'dry', 'sensitive', 'oily', 'breakout'],
      required: true,
    },
    reactions: { type: [String], default: [] },
    notes: { type: String, trim: true, maxlength: 400 },
    scanId: { type: Schema.Types.ObjectId, ref: 'SkinScan' },
    previousScanId: { type: Schema.Types.ObjectId, ref: 'SkinScan' },
    delta: {
      overallScore: { type: Number },
      luminosity: { type: Number },
      hydrationSebumBalance: { type: Number },
      poreTexture: { type: Number },
      toneEvenness: { type: Number },
      barrierRedness: { type: Number },
    },
    recommendation: {
      type: String,
      enum: ['hold', 'advance', 'adjust_gentle', 'pause_active'],
      required: true,
    },
    explanation: { type: String, required: true, trim: true },
    profileSnapshot: { type: Schema.Types.Mixed },
  },
  { timestamps: true, collection: 'skin_check_ins' }
);

skinCheckInSchema.index({ userId: 1, createdAt: -1 });

export const SkinCheckIn = mongoose.model<ISkinCheckIn>('SkinCheckIn', skinCheckInSchema);

