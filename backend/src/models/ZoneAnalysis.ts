import mongoose, { Document, Schema } from 'mongoose';

export type ZoneName =
  | 'tZone'
  | 'uZone'
  | 'underEye'
  | 'underEyeLeft'
  | 'underEyeRight'
  | 'forehead'
  | 'nose'
  | 'leftCheek'
  | 'rightCheek'
  | 'chin';

export interface IZoneDetail {
  zone: ZoneName;
  pixelCount?: number;
  meanL: number;
  meanA: number;
  meanB: number;
  luminosity: number;
  hydrationSebumBalance: number;
  poreTexture: number;
  toneEvenness: number;
  barrierRedness: number;
  oilinessLevel: number;
  rednessLevel: number;
  textureLevel: number;
  hydrationLevel: number;
  levels?: {
    oiliness: 'low' | 'moderate' | 'elevated';
    redness: 'low' | 'moderate' | 'elevated';
    texture: 'low' | 'moderate' | 'elevated';
    dehydration: 'low' | 'moderate' | 'elevated';
  };
  summary: string;
}

export interface IZoneAnalysis extends Document {
  scanId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  zones: IZoneDetail[];
  createdAt: Date;
}

const zoneDetailSchema = new Schema<IZoneDetail>(
  {
    zone: {
      type: String,
      enum: [
        'tZone',
        'uZone',
        'underEye',
        'underEyeLeft',
        'underEyeRight',
        'forehead',
        'nose',
        'leftCheek',
        'rightCheek',
        'chin',
      ],
      required: true,
    },
    pixelCount: { type: Number },
    meanL: { type: Number, required: true },
    meanA: { type: Number, required: true },
    meanB: { type: Number, required: true },
    luminosity: { type: Number, required: true },
    hydrationSebumBalance: { type: Number, required: true },
    poreTexture: { type: Number, required: true },
    toneEvenness: { type: Number, required: true },
    barrierRedness: { type: Number, required: true },
    oilinessLevel: { type: Number, required: true },
    rednessLevel: { type: Number, required: true },
    textureLevel: { type: Number, required: true },
    hydrationLevel: { type: Number, required: true },
    levels: {
      oiliness: { type: String, enum: ['low', 'moderate', 'elevated'] },
      redness: { type: String, enum: ['low', 'moderate', 'elevated'] },
      texture: { type: String, enum: ['low', 'moderate', 'elevated'] },
      dehydration: { type: String, enum: ['low', 'moderate', 'elevated'] },
    },
    summary: { type: String, required: true },
  },
  { _id: false }
);

const zoneAnalysisSchema = new Schema<IZoneAnalysis>(
  {
    scanId: { type: Schema.Types.ObjectId, ref: 'SkinScan', required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    zones: { type: [zoneDetailSchema], default: [] },
  },
  { timestamps: true, collection: 'zone_analysis' }
);

export const ZoneAnalysis = mongoose.model<IZoneAnalysis>('ZoneAnalysis', zoneAnalysisSchema);
