// Isolated localStorage persistence helpers for the TraceWise Learning Journal.
// Keeps all data strictly local to the user's browser.

export const JOURNAL_STORAGE_KEY = 'tracewise.learningJournal.v1';

export function loadJournalNotes(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!storage) return { text: '', updatedAt: null };
  try {
    const raw = storage.getItem(JOURNAL_STORAGE_KEY);
    if (!raw) return { text: '', updatedAt: null };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.text !== 'string') {
      return { text: '', updatedAt: null };
    }
    return {
      text: parsed.text,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { text: '', updatedAt: null };
  }
}

export function saveJournalNotes(text, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  const value = String(text ?? '');
  if (value === '') {
    if (storage) {
      try {
        storage.removeItem(JOURNAL_STORAGE_KEY);
      } catch {
        // ignore storage failures
      }
    }
    return { text: '', updatedAt: null };
  }

  const record = {
    text: value,
    updatedAt: new Date().toISOString(),
  };

  if (storage) {
    try {
      storage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // ignore storage failures (private mode / quota)
    }
  }
  return record;
}

export function clearJournalNotes(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (storage) {
    try {
      storage.removeItem(JOURNAL_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return { text: '', updatedAt: null };
}
