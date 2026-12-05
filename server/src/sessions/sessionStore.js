// Temporary, in-memory session store with sliding-TTL expiry. Nothing is written
// to disk, no personal data is collected, and a restart clears everything.
//
// Time is injected (`now`) so tests can expire sessions without sleeping.

import { randomUUID } from 'node:crypto';
import { AppError } from '../errors.js';
import { createRunState } from './runState.js';

export class SessionStore {
  #runs = new Map();
  #expiredIds = new Map(); // tombstones, so an expired run reports 410 rather than 404
  #timer = null;

  constructor({ ttlMs, maxActive = 5000, maxTombstones = 2000, now = Date.now, createId = randomUUID }) {
    this.ttlMs = ttlMs;
    this.maxActive = maxActive;
    this.maxTombstones = maxTombstones;
    this.now = now;
    this.createId = createId;
  }

  get size() {
    return this.#runs.size;
  }

  #isExpired(run) {
    // A run that is mid-turn is never expired underneath the request.
    return !run.processing && this.now() - run.lastAccessAt > this.ttlMs;
  }

  #expire(run) {
    this.#runs.delete(run.id);
    this.#expiredIds.set(run.id, this.now());
    if (this.#expiredIds.size > this.maxTombstones) {
      this.#expiredIds.delete(this.#expiredIds.keys().next().value);
    }
  }

  create() {
    this.purgeExpired();
    if (this.#runs.size >= this.maxActive) {
      throw new AppError(
        503,
        'SERVER_BUSY',
        'The server is handling the maximum number of active runs right now. Please try again in a few minutes.',
      );
    }
    const run = createRunState({ id: this.createId(), now: this.now() });
    this.#runs.set(run.id, run);
    return run;
  }

  /** @returns {{ state: 'active', run: object } | { state: 'expired' } | { state: 'missing' }} */
  find(id) {
    if (typeof id !== 'string') return { state: 'missing' };
    const run = this.#runs.get(id);
    if (run) {
      if (this.#isExpired(run)) {
        this.#expire(run);
        return { state: 'expired' };
      }
      return { state: 'active', run };
    }
    return this.#expiredIds.has(id) ? { state: 'expired' } : { state: 'missing' };
  }

  touch(run) {
    run.lastAccessAt = this.now();
  }

  expiresAt(run) {
    return run.lastAccessAt + this.ttlMs;
  }

  // Replaces the run's state with a brand-new one under the same id.
  reset(id) {
    const fresh = createRunState({ id, now: this.now() });
    this.#runs.set(id, fresh);
    return fresh;
  }

  purgeExpired() {
    for (const run of [...this.#runs.values()]) {
      if (this.#isExpired(run)) this.#expire(run);
    }
  }

  startSweeper(intervalMs = 60_000) {
    if (this.#timer) return;
    this.#timer = setInterval(() => this.purgeExpired(), intervalMs);
    this.#timer.unref(); // never keep the process alive just for housekeeping
  }

  stopSweeper() {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
  }
}
