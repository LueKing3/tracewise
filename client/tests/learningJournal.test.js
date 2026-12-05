import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clearJournalNotes,
  JOURNAL_STORAGE_KEY,
  loadJournalNotes,
  saveJournalNotes,
} from '../src/lib/learningJournal.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('learningJournal localStorage persistence', () => {
  it('handles empty and corrupted storage gracefully', () => {
    const storage = createMemoryStorage();
    assert.deepEqual(loadJournalNotes(storage), { text: '', updatedAt: null });

    storage.setItem(JOURNAL_STORAGE_KEY, '{bad json');
    assert.deepEqual(loadJournalNotes(storage), { text: '', updatedAt: null });
  });

  it('saves, edits, and persists notes across reloads', () => {
    const storage = createMemoryStorage();
    saveJournalNotes('Remember zero-based indexing: high = length - 1.', storage);
    const firstLoad = loadJournalNotes(storage);
    assert.equal(firstLoad.text, 'Remember zero-based indexing: high = length - 1.');
    assert.ok(firstLoad.updatedAt);

    saveJournalNotes('Remember zero-based indexing: high = length - 1.\nAlso update low = mid + 1.', storage);
    const secondLoad = loadJournalNotes(storage);
    assert.equal(
      secondLoad.text,
      'Remember zero-based indexing: high = length - 1.\nAlso update low = mid + 1.',
    );
  });

  it('handles empty text and explicit clear cleanly', () => {
    const storage = createMemoryStorage();
    saveJournalNotes('Some draft note', storage);
    assert.ok(storage.getItem(JOURNAL_STORAGE_KEY));

    saveJournalNotes('', storage);
    assert.equal(storage.getItem(JOURNAL_STORAGE_KEY), null);
    assert.deepEqual(loadJournalNotes(storage), { text: '', updatedAt: null });

    saveJournalNotes('Another note', storage);
    clearJournalNotes(storage);
    assert.equal(storage.getItem(JOURNAL_STORAGE_KEY), null);
    assert.deepEqual(loadJournalNotes(storage), { text: '', updatedAt: null });
  });
});
