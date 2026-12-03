import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * File-backed JSON store for shortened links.
 * Uses an in-memory map for fast lookups and a serialized atomic write queue.
 */
export class LinkStore {
  /**
   * @param {string} filePath
   */
  constructor(filePath) {
    this.filePath = filePath;
    this.links = new Map();
    this._writeQueue = Promise.resolve();
  }

  async init() {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.code === 'string') {
            this.links.set(item.code, item);
          }
        }
      }
    } catch (err) {
      if (err.code !== 'ENOENT') {
        throw err;
      }
      await this._persist();
    }
  }

  /**
   * Persist current links atomically via a temp file.
   * @returns {Promise<void>}
   */
  _persist() {
    const snapshot = JSON.stringify(this.getAll(), null, 2);
    const tmpPath = `${this.filePath}.tmp`;
    this._writeQueue = this._writeQueue.then(async () => {
      await writeFile(tmpPath, snapshot, 'utf8');
      await rename(tmpPath, this.filePath);
    });
    return this._writeQueue;
  }

  /**
   * Return all links sorted newest first.
   */
  getAll() {
    return Array.from(this.links.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  /**
   * @param {string} code
   */
  getByCode(code) {
    return this.links.get(code) ?? null;
  }

  /**
   * @param {{ code: string, originalUrl: string }} entry
   */
  async create({ code, originalUrl }) {
    if (this.links.has(code)) {
      const err = new Error(`Short code "${code}" is already in use.`);
      err.code = 'DUPLICATE_CODE';
      throw err;
    }

    const record = {
      code,
      originalUrl,
      clicks: 0,
      createdAt: new Date().toISOString(),
      lastClickedAt: null,
    };
    this.links.set(code, record);
    await this._persist();
    return record;
  }

  /**
   * Increment click count and update timestamp for a link.
   * @param {string} code
   */
  async incrementClick(code) {
    const record = this.links.get(code);
    if (!record) return null;

    record.clicks += 1;
    record.lastClickedAt = new Date().toISOString();
    await this._persist();
    return record;
  }

  /**
   * Delete a link by code.
   * @param {string} code
   * @returns {Promise<boolean>}
   */
  async remove(code) {
    const existed = this.links.delete(code);
    if (existed) {
      await this._persist();
    }
    return existed;
  }
}
