import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ObjectId } from 'mongodb';

const scryptAsync = promisify(scrypt);

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64);
  return `${salt}:${derived.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash).split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = await scryptAsync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return timingSafeEqual(keyBuf, derived);
}

function toPublicUser(doc) {
  if (!doc) return null;
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
  };
}

/**
 * MongoDB-backed store for registered users.
 */
export class UserStore {
  /**
   * @param {import('mongodb').Collection} collection
   */
  constructor(collection) {
    this.collection = collection;
  }

  async getById(id) {
    if (!ObjectId.isValid(id)) return null;
    const doc = await this.collection.findOne({ _id: new ObjectId(id) });
    return toPublicUser(doc);
  }

  async createUser({ name, email, password }) {
    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await hashPassword(password);
    const doc = {
      _id: new ObjectId(),
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      createdAt: new Date(),
    };

    try {
      await this.collection.insertOne(doc);
      return toPublicUser(doc);
    } catch (err) {
      if (err.code === 11000) {
        const dup = new Error('An account with this email already exists.');
        dup.code = 'DUPLICATE_EMAIL';
        throw dup;
      }
      throw err;
    }
  }

  async authenticate({ email, password }) {
    const normalizedEmail = String(email ?? '').trim().toLowerCase();
    const doc = await this.collection.findOne({ email: normalizedEmail });
    if (!doc) return null;

    const ok = await verifyPassword(password, doc.passwordHash);
    if (!ok) return null;

    return toPublicUser(doc);
  }
}
