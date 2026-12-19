import mongoose from 'mongoose';
import { getEnv } from './env';

export async function connectDatabase(): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(getEnv().mongodbUri, {
    dbName: 'gwanglab',
  });
  console.log('Connected to MongoDB Atlas (gwanglab)');
}
