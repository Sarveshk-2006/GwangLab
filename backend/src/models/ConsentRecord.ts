import mongoose, { Document, Schema } from 'mongoose';

export interface IConsentRecord extends Document {
  userId: mongoose.Types.ObjectId;
  consentType: 'camera_processing' | 'photo_retention' | 'ai_disclosure' | 'terms';
  granted: boolean;
  version: string;
  grantedAt: Date;
  revokedAt?: Date;
}

const consentRecordSchema = new Schema<IConsentRecord>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    consentType: {
      type: String,
      enum: ['camera_processing', 'photo_retention', 'ai_disclosure', 'terms'],
      required: true,
    },
    granted: { type: Boolean, required: true },
    version: { type: String, default: '1.0' },
    grantedAt: { type: Date, default: Date.now },
    revokedAt: { type: Date },
  },
  { timestamps: true, collection: 'consent_records' }
);

export const ConsentRecord = mongoose.model<IConsentRecord>('ConsentRecord', consentRecordSchema);
