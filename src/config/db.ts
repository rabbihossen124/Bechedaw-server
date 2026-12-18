import { Db, MongoClient } from 'mongodb';
import { env } from './env.js';

let client: MongoClient | null = null;
let cachedDb: Db | null = null;

export async function connectDatabase(): Promise<Db> {
  if (cachedDb) {
    return cachedDb;
  }

  if (!env.mongodbUri) {
    throw new Error('MONGODB_URI environment variable is not configured');
  }

  if (!client) {
    client = new MongoClient(env.mongodbUri);
  }

  await client.connect();
  cachedDb = client.db(env.mongodbDbName);
  return cachedDb;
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
} as const;
