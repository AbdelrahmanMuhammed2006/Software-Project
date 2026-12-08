const mongoose = require('mongoose');
const { validateRuntimeConfig } = require('../config/runtime');

const PRIVATE_TOKEN = Symbol('DatabaseManagerPrivate');

/**
 * Creational Pattern: Singleton.
 * Ensures a single shared Mongoose connection manager across the Express runtime.
 */
class DatabaseManager {
  static #instance = null;
  #connection = null;
  #connectPromise = null;

  constructor(token) {
    if (token !== PRIVATE_TOKEN) {
      throw new Error('DatabaseManager is a Singleton. Call DatabaseManager.getInstance() instead.');
    }
  }

  /**
   * Returns the unique DatabaseManager instance, creating it lazily on first call.
   * @returns {DatabaseManager}
   */
  static getInstance() {
    if (!DatabaseManager.#instance) {
      DatabaseManager.#instance = new DatabaseManager(PRIVATE_TOKEN);
    }
    return DatabaseManager.#instance;
  }

  /**
   * Connects to MongoDB idempotently and invokes seed initialization once per connection.
   * @param {Function} ensureCoreSeedsFn
   * @returns {Promise<import('mongoose').Connection>}
   */
  async connect(ensureCoreSeedsFn) {
    await validateRuntimeConfig();
    if (mongoose.connection.readyState === 1) {
      this.#connection = mongoose.connection;
      if (typeof ensureCoreSeedsFn === 'function') {
        await ensureCoreSeedsFn();
      }
      return this.#connection;
    }

    if (!this.#connectPromise) {
      this.#connectPromise = mongoose
        .connect(process.env.MONGO_URI)
        .then(async () => {
          this.#connection = mongoose.connection;
          if (typeof ensureCoreSeedsFn === 'function') {
            await ensureCoreSeedsFn();
          }
          return this.#connection;
        })
        .finally(() => {
          this.#connectPromise = null;
        });
    }

    return this.#connectPromise;
  }

  getConnection() {
    return this.#connection || (mongoose.connection.readyState === 1 ? mongoose.connection : null);
  }
}

module.exports = { DatabaseManager };
