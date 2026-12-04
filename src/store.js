function toPublicLink(doc) {
  if (!doc) return null;
  return {
    code: doc.code,
    originalUrl: doc.originalUrl,
    ownerId: doc.ownerId ?? null,
    clicks: doc.clicks ?? 0,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
    lastClickedAt:
      doc.lastClickedAt instanceof Date
        ? doc.lastClickedAt.toISOString()
        : (doc.lastClickedAt ?? null),
    expiresAt:
      doc.expiresAt instanceof Date
        ? doc.expiresAt.toISOString()
        : (doc.expiresAt ?? null),
  };
}

/**
 * MongoDB-backed store for shortened links.
 */
export class LinkStore {
  /**
   * @param {import('mongodb').Collection} collection
   */
  constructor(collection) {
    this.collection = collection;
  }

  /**
   * Return all links owned by a specific user, sorted newest first.
   * @param {string} ownerId
   */
  async getAllByOwner(ownerId) {
    const docs = await this.collection
      .find({ ownerId })
      .sort({ createdAt: -1 })
      .toArray();
    return docs.map(toPublicLink);
  }

  /**
   * @param {string} code
   */
  async getByCode(code) {
    const doc = await this.collection.findOne({ code });
    return toPublicLink(doc);
  }

  /**
   * @param {{ code: string, originalUrl: string, ownerId?: string | null, expiresAt?: Date | null }} entry
   */
  async create({ code, originalUrl, ownerId = null, expiresAt = null }) {
    const doc = {
      code,
      originalUrl,
      ownerId,
      clicks: 0,
      createdAt: new Date(),
      lastClickedAt: null,
      expiresAt,
    };

    try {
      await this.collection.insertOne(doc);
      return toPublicLink(doc);
    } catch (err) {
      if (err.code === 11000) {
        const dup = new Error(`Short code "${code}" is already in use.`);
        dup.code = 'DUPLICATE_CODE';
        throw dup;
      }
      throw err;
    }
  }

  /**
   * Atomically increment click count and update timestamp for a link.
   * @param {string} code
   */
  async incrementClick(code) {
    const result = await this.collection.findOneAndUpdate(
      { code },
      { $inc: { clicks: 1 }, $set: { lastClickedAt: new Date() } },
      { returnDocument: 'after' }
    );
    return toPublicLink(result);
  }

  /**
   * Delete a link by code, verifying ownership when ownerId is provided.
   * @param {string} code
   * @param {string} [ownerId]
   * @returns {Promise<'DELETED' | 'NOT_FOUND' | 'FORBIDDEN'>}
   */
  async remove(code, ownerId) {
    const record = await this.collection.findOne({ code });
    if (!record) return 'NOT_FOUND';
    if (ownerId && record.ownerId !== ownerId) return 'FORBIDDEN';

    await this.collection.deleteOne({ code });
    return 'DELETED';
  }
}
