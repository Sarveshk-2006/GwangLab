import mongoose, { Document, Schema } from 'mongoose';
import type { ProfileSnapshot } from '../services/profileRules';

export interface IScanQualityIssue {
  code: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface IScanImageQuality {
  passed: boolean;
  issues: IScanQualityIssue[];
  brightness?: number;
  overexposedRatio?: number;
  laplacianVariance?: number;
  faceCount?: number;
  yawDeg?: number | null;
  pitchDeg?: number | null;
  rollDeg?: number | null;
}

export interface IScanConfidence {
  score: number;
  level: 'high' | 'medium' | 'low';
  reasons: string[];
}

export interface ISkinScan extends Document {
  userId: mongoose.Types.ObjectId;
  algorithmVersion: string;
  analysisStatus: 'completed' | 'rejected_quality' | 'failed';
  captureSource: 'camera' | 'upload';
  lightingNote?: string;
  imageQuality?: IScanImageQuality;
  confidence?: IScanConfidence;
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
  heatmapFaceMask?: number[];
  faceOvalPolygon?: number[][];
  zonePolygons?: Record<string, number[][]>;
  scoringWeights?: Record<string, number>;
  profileSnapshot?: ProfileSnapshot;
  disclaimer?: string;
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

const qualityIssueSchema = new Schema(
  {
    code: { type: String, required: true },
    message: { type: String, required: true },
    severity: { type: String, enum: ['error', 'warning'], default: 'error' },
  },
  { _id: false }
);

const skinScanSchema = new Schema<ISkinScan>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    algorithmVersion: { type: String, required: true, default: '1.0.0' },
    analysisStatus: {
      type: String,
      enum: ['completed', 'rejected_quality', 'failed'],
      default: 'completed',
    },
    captureSource: { type: String, enum: ['camera', 'upload'], required: true },
    lightingNote: { type: String, trim: true },
    imageQuality: {
      passed: { type: Boolean },
      issues: { type: [qualityIssueSchema], default: undefined },
      brightness: { type: Number },
      overexposedRatio: { type: Number },
      laplacianVariance: { type: Number },
      faceCount: { type: Number },
      yawDeg: { type: Number },
      pitchDeg: { type: Number },
      rollDeg: { type: Number },
    },
    confidence: {
      score: { type: Number, min: 0, max: 100 },
      level: { type: String, enum: ['high', 'medium', 'low'] },
      reasons: { type: [String], default: undefined },
    },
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
    heatmapFaceMask: { type: [Number], default: undefined },
    faceOvalPolygon: { type: [[Number]], default: undefined },
    zonePolygons: { type: Schema.Types.Mixed },
    scoringWeights: { type: Schema.Types.Mixed },
    profileSnapshot: { type: Schema.Types.Mixed },
    disclaimer: { type: String },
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
