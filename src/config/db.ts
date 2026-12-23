import { Db, MongoClient } from 'mongodb';
import { env } from './env.js';

let cachedDb: Db | null = null;
let connectionPromise: Promise<Db> | null = null;

export async function connectDatabase(): Promise<Db> {
  if (cachedDb) {
    return cachedDb;
  }

  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI environment variable is not configured');
  }

  if (!connectionPromise) {
    const mongoClient = new MongoClient(env.mongodbUri, {
      maxPoolSize: 5,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 20000,
      maxIdleTimeMS: 30000,
    });

    const resetCache = () => {
      cachedDb = null;
      connectionPromise = null;
    };
    mongoClient.on('close', resetCache);
    mongoClient.on('topologyClosed', resetCache);

    connectionPromise = mongoClient
      .connect()
      .then(() => {
        cachedDb = mongoClient.db(env.mongodbDbName);
        return cachedDb;
      })
      .catch((error) => {
        cachedDb = null;
        connectionPromise = null;
        void mongoClient.close().catch(() => {});
        throw error;
      });
  }

  return connectionPromise;
}

export function getDb(): Db {
  if (!cachedDb) {
    throw new Error('Database not initialized. Call connectDatabase() first.');
  }
  return cachedDb;
}

export const collections = {
  users: 'users',
  categories: 'categories',
  listings: 'listings',
  orders: 'orders',
  payments: 'payments',
  reviews: 'reviews',
  sellerApplications: 'sellerApplications',
  settings: 'settings',
} as const;
