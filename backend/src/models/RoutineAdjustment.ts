import mongoose, { Document, Schema } from 'mongoose';
import type { ProfileSnapshot } from '../services/profileRules';

export type AdjustmentTrigger =
  | 'reaction_trigger'
  | 'phase_unlock'
  | 'rescan_delta'
  | 'plan_management_change'
  | 'user_override';

export type AdjustmentStatus = 'pending' | 'accepted' | 'dismissed';

export interface IAdjustmentChange {
  field: string;
  from?: string;
  to?: string;
}

export interface IRoutineAdjustment extends Document {
  userId: mongoose.Types.ObjectId;
  checkInId?: mongoose.Types.ObjectId;
  routineId?: mongoose.Types.ObjectId;
  period?: 'AM' | 'PM' | 'BOTH';
  trigger: AdjustmentTrigger;
  status: AdjustmentStatus;
  summary: string;
  reason: string;
  changes: IAdjustmentChange[];
  currentRoutineUpdated: boolean;
  flaggedStepOrder?: number;
  profileSnapshot?: ProfileSnapshot;
  appliedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const changeSchema = new Schema<IAdjustmentChange>(
  {
    field: { type: String, required: true, trim: true },
    from: { type: String, trim: true },
    to: { type: String, trim: true },
  },
  { _id: false }
);

const routineAdjustmentSchema = new Schema<IRoutineAdjustment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    checkInId: { type: Schema.Types.ObjectId, ref: 'SkinCheckIn' },
    routineId: { type: Schema.Types.ObjectId, ref: 'SkinRoutine' },
    period: { type: String, enum: ['AM', 'PM', 'BOTH'], default: 'BOTH' },
    trigger: {
      type: String,
      enum: [
        'reaction_trigger',
        'phase_unlock',
        'rescan_delta',
        'plan_management_change',
        'user_override',
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'dismissed'],
      default: 'pending',
    },
    summary: { type: String, required: true, trim: true },
    reason: { type: String, required: true, trim: true },
    changes: { type: [changeSchema], default: [] },
    currentRoutineUpdated: { type: Boolean, default: false },
    flaggedStepOrder: { type: Number, min: 1 },
    profileSnapshot: { type: Schema.Types.Mixed },
    appliedAt: { type: Date },
  },
  { timestamps: true, collection: 'routine_adjustments' }
);

routineAdjustmentSchema.index({ userId: 1, createdAt: -1 });

export const RoutineAdjustment = mongoose.model<IRoutineAdjustment>(
  'RoutineAdjustment',
  routineAdjustmentSchema
);

