import mongoose, { Document, Schema } from 'mongoose';

export interface IPlanManagement {
  pacing?: 'gentle' | 'balanced' | 'progressive';
  checkInCadence?: 'daily' | 'every_other_day' | 'weekly';
  maxAmSteps?: number;
  maxPmSteps?: number;
}

export interface ISkinProfile extends Document {
  userId: mongoose.Types.ObjectId;
  ageRange?: string;
  skinType?: string;
  concerns: string[];
  sensitivities: string[];
  currentRoutine?: string;
  goals: string[];
  budget?: string;
  routineComplexity?: string;
  planManagement?: IPlanManagement;
  onboardingCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const planManagementSchema = new Schema<IPlanManagement>(
  {
    pacing: { type: String, enum: ['gentle', 'balanced', 'progressive'] },
    checkInCadence: { type: String, enum: ['daily', 'every_other_day', 'weekly'] },
    maxAmSteps: { type: Number, min: 3, max: 7 },
    maxPmSteps: { type: Number, min: 3, max: 7 },
  },
  { _id: false }
);

const skinProfileSchema = new Schema<ISkinProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    ageRange: { type: String, trim: true },
    skinType: { type: String, trim: true },
    concerns: { type: [String], default: [] },
    sensitivities: { type: [String], default: [] },
    currentRoutine: { type: String, trim: true },
    goals: { type: [String], default: [] },
    budget: { type: String, trim: true },
    routineComplexity: { type: String, trim: true },
    planManagement: { type: planManagementSchema, default: undefined },
    onboardingCompleted: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'skin_profiles' }
);

export const SkinProfile = mongoose.model<ISkinProfile>('SkinProfile', skinProfileSchema);
