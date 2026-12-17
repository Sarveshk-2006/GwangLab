import mongoose, { Document, Schema } from 'mongoose';

export interface ISkinScan extends Document {
  userId: mongoose.Types.ObjectId;
  algorithmVersion: string;
  captureSource: 'camera' | 'upload';
  lightingNote?: string;
  photoRetained: boolean;
  photoDataUrl?: string;
  thumbnailDataUrl?: string;
  overallScore: number;
  strongestMetric: string;
  weakestMetric: string;
  observations: string[];
  heatmapGrid?: {
    rows: number;
    cols: number;
    oiliness: number[];
    redness: number[];
    texture: number[];
    hydration: number[];
  };
  landmarksSummary?: {
    foreheadCenter: { x: number; y: number };
    noseCenter: { x: number; y: number };
    leftCheekCenter: { x: number; y: number };
    rightCheekCenter: { x: number; y: number };
    chinCenter: { x: number; y: number };
    leftUnderEye: { x: number; y: number };
    rightUnderEye: { x: number; y: number };
  };
  createdAt: Date;
  updatedAt: Date;
}

const pointSchema = new Schema(
  { x: { type: Number, required: true }, y: { type: Number, required: true } },
  { _id: false }
);

const skinScanSchema = new Schema<ISkinScan>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    algorithmVersion: { type: String, required: true, default: '1.0.0' },
    captureSource: { type: String, enum: ['camera', 'upload'], required: true },
    lightingNote: { type: String, trim: true },
    photoRetained: { type: Boolean, default: false },
    photoDataUrl: { type: String },
    thumbnailDataUrl: { type: String },
    overallScore: { type: Number, required: true, min: 0, max: 100 },
    strongestMetric: { type: String, required: true },
    weakestMetric: { type: String, required: true },
    observations: { type: [String], default: [] },
    heatmapGrid: {
      rows: { type: Number },
      cols: { type: Number },
      oiliness: { type: [Number] },
      redness: { type: [Number] },
      texture: { type: [Number] },
      hydration: { type: [Number] },
    },
    landmarksSummary: {
      foreheadCenter: pointSchema,
      noseCenter: pointSchema,
      leftCheekCenter: pointSchema,
      rightCheekCenter: pointSchema,
      chinCenter: pointSchema,
      leftUnderEye: pointSchema,
      rightUnderEye: pointSchema,
    },
  },
  { timestamps: true, collection: 'skin_scans' }
);

skinScanSchema.index({ userId: 1, createdAt: -1 });

export const SkinScan = mongoose.model<ISkinScan>('SkinScan', skinScanSchema);
