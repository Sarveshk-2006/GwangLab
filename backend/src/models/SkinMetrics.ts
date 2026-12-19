import mongoose, { Document, Schema } from 'mongoose';

export interface ISkinMetrics extends Document {
  scanId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  luminosity: number;
  hydrationSebumBalance: number;
  poreTexture: number;
  toneEvenness: number;
  barrierRedness: number;
  overallScore?: number;
  createdAt: Date;
}

const skinMetricsSchema = new Schema<ISkinMetrics>(
  {
    scanId: { type: Schema.Types.ObjectId, ref: 'SkinScan', required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    luminosity: { type: Number, required: true, min: 0, max: 100 },
    hydrationSebumBalance: { type: Number, required: true, min: 0, max: 100 },
    poreTexture: { type: Number, required: true, min: 0, max: 100 },
    toneEvenness: { type: Number, required: true, min: 0, max: 100 },
    barrierRedness: { type: Number, required: true, min: 0, max: 100 },
    overallScore: { type: Number, min: 0, max: 100 },
  },
  { timestamps: true, collection: 'skin_metrics' }
);

export const SkinMetrics = mongoose.model<ISkinMetrics>('SkinMetrics', skinMetricsSchema);
