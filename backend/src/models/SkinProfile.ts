import mongoose, { Document, Schema } from 'mongoose';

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
  onboardingCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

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
    onboardingCompleted: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'skin_profiles' }
);

export const SkinProfile = mongoose.model<ISkinProfile>('SkinProfile', skinProfileSchema);
