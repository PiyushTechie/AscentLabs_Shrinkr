import { MongoClient } from 'mongodb';

/**
 * Connect to MongoDB Atlas (or local MongoDB) and ensure required indexes exist.
 * @param {string} uri
 * @param {string} [dbName='shrinkr']
 */
export async function connectMongo(uri, dbName = 'shrinkr') {
  if (!uri) {
    throw new Error(
      'MONGODB_URI is required. Copy .env.example to .env and set your MongoDB Atlas connection string.'
    );
  }

  const client = new MongoClient(uri, {
    maxPoolSize: 25,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 8000,
  });

  await client.connect();
  const db = client.db(dbName);

  const usersCol = db.collection('users');
  const linksCol = db.collection('links');

  await Promise.all([
    usersCol.createIndex({ email: 1 }, { unique: true }),
    linksCol.createIndex({ code: 1 }, { unique: true }),
    linksCol.createIndex({ ownerId: 1, createdAt: -1 }),
    linksCol.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);

  return { client, db, usersCol, linksCol };
}
