import mongoose, { Document, Schema } from 'mongoose';

export type StepFeedbackReaction =
  | 'none'
  | 'dryness'
  | 'stinging'
  | 'redness'
  | 'irritation'
  | 'breakout'
  | 'skipped';

export interface IRoutineStepFeedback {
  stepOrder?: number;
  reaction: StepFeedbackReaction;
  note?: string;
  loggedAt: Date;
}

export interface IRoutineLog extends Document {
  userId: mongoose.Types.ObjectId;
  routineId: mongoose.Types.ObjectId;
  period: 'AM' | 'PM';
  dateKey: string; // YYYY-MM-DD
  completedSteps: number[]; // step orders completed
  skippedSteps: number[]; // step orders skipped
  feedback: IRoutineStepFeedback[];
  totalSteps: number;
  completedAll: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const stepFeedbackSchema = new Schema<IRoutineStepFeedback>(
  {
    stepOrder: { type: Number, min: 1 },
    reaction: {
      type: String,
      enum: ['none', 'dryness', 'stinging', 'redness', 'irritation', 'breakout', 'skipped'],
      required: true,
    },
    note: { type: String, trim: true, maxlength: 240 },
    loggedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const routineLogSchema = new Schema<IRoutineLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    routineId: { type: Schema.Types.ObjectId, ref: 'SkinRoutine', required: true },
    period: { type: String, enum: ['AM', 'PM'], required: true },
    dateKey: { type: String, required: true },
    completedSteps: { type: [Number], default: [] },
    skippedSteps: { type: [Number], default: [] },
    feedback: { type: [stepFeedbackSchema], default: [] },
    totalSteps: { type: Number, required: true },
    completedAll: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'routine_logs' }
);

// TRK-1: One record per user, routine and date; no duplicates
routineLogSchema.index({ userId: 1, routineId: 1, dateKey: 1 }, { unique: true });

export const RoutineLog = mongoose.model<IRoutineLog>('RoutineLog', routineLogSchema);
