import mongoose from 'mongoose';
import { env } from './env.js';

let listenersRegistered = false;

const registerConnectionListeners = () => {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    const { host, name } = mongoose.connection;
    console.log(`[db] MongoDB connected: ${host}/${name}`);
  });

  mongoose.connection.on('error', (error) => {
    console.error(`[db] MongoDB connection error: ${error.message}`);
  });

  mongoose.connection.on('disconnected', () => {
    console.log('[db] MongoDB disconnected');
  });
};

export const connectDatabase = async () => {
  registerConnectionListeners();

  if (!env.mongodbUri) {
    return { connected: false, reason: 'missing_uri' };
  }

  if (env.mongodbUri.includes('<username>') || env.mongodbUri.includes('<password>')) {
    return { connected: false, reason: 'placeholder_uri' };
  }

  try {
    await mongoose.connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
    });
    return { connected: true };
  } catch (error) {
    console.error(`[db] Failed to connect to MongoDB: ${error.message}`);
    throw error;
  }
};

export const disconnectDatabase = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
};
