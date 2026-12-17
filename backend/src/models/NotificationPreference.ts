import mongoose, { Document, Schema } from 'mongoose';

export interface INotificationPreference extends Document {
  userId: mongoose.Types.ObjectId;
  amEnabled: boolean;
  amTime: string; // HH:mm
  pmEnabled: boolean;
  pmTime: string; // HH:mm
  completionNudgeEnabled: boolean;
  weeklySummaryEnabled: boolean;
  weeklySummaryDay: string; // e.g. 'Sunday'
  updatedAt: Date;
}

const notificationPreferenceSchema = new Schema<INotificationPreference>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    amEnabled: { type: Boolean, default: false },
    amTime: { type: String, default: '08:00' },
    pmEnabled: { type: Boolean, default: false },
    pmTime: { type: String, default: '21:30' },
    completionNudgeEnabled: { type: Boolean, default: false },
    weeklySummaryEnabled: { type: Boolean, default: false },
    weeklySummaryDay: { type: String, default: 'Sunday' },
  },
  { timestamps: true, collection: 'notification_preferences' }
);

export const NotificationPreference = mongoose.model<INotificationPreference>(
  'NotificationPreference',
  notificationPreferenceSchema
);
