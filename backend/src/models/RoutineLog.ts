import mongoose, { Document, Schema } from 'mongoose';

export interface IRoutineLog extends Document {
  userId: mongoose.Types.ObjectId;
  routineId: mongoose.Types.ObjectId;
  period: 'AM' | 'PM';
  dateKey: string; // YYYY-MM-DD
  completedSteps: number[]; // step orders completed
  totalSteps: number;
  completedAll: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const routineLogSchema = new Schema<IRoutineLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    routineId: { type: Schema.Types.ObjectId, ref: 'SkinRoutine', required: true },
    period: { type: String, enum: ['AM', 'PM'], required: true },
    dateKey: { type: String, required: true },
    completedSteps: { type: [Number], default: [] },
    totalSteps: { type: Number, required: true },
    completedAll: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'routine_logs' }
);

// TRK-1: One record per user, routine and date; no duplicates
routineLogSchema.index({ userId: 1, routineId: 1, dateKey: 1 }, { unique: true });

export const RoutineLog = mongoose.model<IRoutineLog>('RoutineLog', routineLogSchema);
