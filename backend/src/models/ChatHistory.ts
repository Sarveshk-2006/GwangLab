import mongoose, { Document, Schema } from 'mongoose';

export interface IChatMessage extends Document {
  userId: mongoose.Types.ObjectId;
  role: 'user' | 'assistant';
  content: string;
  contextUsed?: {
    hasProfile: boolean;
    hasLatestScan: boolean;
    hasRoutines: boolean;
  };
  createdAt: Date;
}

const chatHistorySchema = new Schema<IChatMessage>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    contextUsed: {
      hasProfile: { type: Boolean, default: false },
      hasLatestScan: { type: Boolean, default: false },
      hasRoutines: { type: Boolean, default: false },
    },
  },
  { timestamps: true, collection: 'chat_history' }
);

chatHistorySchema.index({ userId: 1, createdAt: 1 });

export const ChatHistory = mongoose.model<IChatMessage>('ChatHistory', chatHistorySchema);
