import mongoose, { Document, Schema } from 'mongoose';

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash?: string;
  googleId?: string;
  avatarDataUrl?: string | null;
  avatarUpdatedAt?: Date | null;
  tokenVersion: number;
  termsAcceptedAt: Date;
  favoriteIngredients: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String },
    googleId: { type: String, sparse: true },
    avatarDataUrl: { type: String, default: null },
    avatarUpdatedAt: { type: Date, default: null },
    tokenVersion: { type: Number, default: 0 },
    termsAcceptedAt: { type: Date, required: true, default: Date.now },
    favoriteIngredients: [{ type: Schema.Types.ObjectId, ref: 'Ingredient' }],
  },
  { timestamps: true, collection: 'users' }
);

export const User = mongoose.model<IUser>('User', userSchema);
