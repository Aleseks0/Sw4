// Keep the established keys readable by older builds and backup tooling. A
// journal exists only while the pair is being changed, and contains old values
// only for keys which actually change. An interrupted save is rolled back.
export const STATE_STORAGE_KEYS = Object.freeze({
  state: 'smeny-v2',
  history: 'smeny-history-v1',
  journal: 'smeny-pending-v1',
});
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const dataKeys = [STATE_STORAGE_KEYS.history, STATE_STORAGE_KEYS.state];
const parse = (raw) => {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

export class StorageCommitError extends Error {
  constructor(cause, recoveryPending = false) {
    super(
      recoveryPending
        ? 'Změny se nepodařilo uložit. Poslední uložená verze je zachována v obnovovacím záznamu. Uvolněte místo a zkuste to znovu.'
        : 'Změny se nepodařilo uložit. Poslední uložená data zůstala zachována. Uvolněte místo a zkuste to znovu.',
    );
    this.name = 'StorageCommitError';
    this.cause = cause;
    this.recoveryPending = recoveryPending;
  }
}

export function createStateStorage(storage) {
  if (
    !storage ||
    ['getItem', 'setItem', 'removeItem'].some((method) => typeof storage[method] !== 'function')
  )
    throw new TypeError('Chybí úložiště aplikace.');
  const put = (key, value) =>
    value === null ? storage.removeItem(key) : storage.setItem(key, value);
  function readJournal() {
    const raw = storage.getItem(STATE_STORAGE_KEYS.journal);
    if (raw === null) return null;
    let journal;
    try {
      journal = JSON.parse(raw);
    } catch {
      throw new StorageCommitError(Error('Neplatný obnovovací záznam.'), true);
    }
    const before = journal?.before,
      keys =
        before && typeof before === 'object' && !Array.isArray(before) ? Object.keys(before) : [];
    if (
      journal?.version !== 1 ||
      !keys.length ||
      keys.some(
        (key) =>
          !dataKeys.includes(key) || (before[key] !== null && typeof before[key] !== 'string'),
      )
    )
      throw new StorageCommitError(Error('Neplatný obnovovací záznam.'), true);
    return journal;
  }
  function rollback(journal) {
    let failure = null;
    for (const key of dataKeys)
      if (own(journal.before, key))
        try {
          if (storage.getItem(key) !== journal.before[key]) put(key, journal.before[key]);
        } catch (error) {
          failure ??= error;
        }
    if (!failure)
      try {
        storage.removeItem(STATE_STORAGE_KEYS.journal);
      } catch (error) {
        failure = error;
      }
    return failure;
  }
  function recover() {
    const journal = readJournal();
    if (!journal) return null;
    const failure = rollback(journal);
    return failure ? { journal, failure } : null;
  }
  function read(key) {
    const pending = recover();
    // If the device still rejects writes, expose the previous complete values,
    // not a half-written state/history pair. A later read retries recovery.
    return parse(
      pending && own(pending.journal.before, key)
        ? pending.journal.before[key]
        : storage.getItem(key),
    );
  }
  function commit(state, history) {
    if (
      !state ||
      typeof state !== 'object' ||
      Array.isArray(state) ||
      !history ||
      typeof history !== 'object' ||
      Array.isArray(history)
    )
      throw new TypeError('Data a historie musí být objekty.');
    // Serialize before changing storage; circular/unsupported data cannot begin
    // a transaction. JSON.stringify may itself throw and leaves storage intact.
    const next = {
      [STATE_STORAGE_KEYS.state]: JSON.stringify(state),
      [STATE_STORAGE_KEYS.history]: JSON.stringify(history),
    };
    if (dataKeys.some((key) => typeof next[key] !== 'string'))
      throw new TypeError('Data nelze převést na JSON.');
    let journal,
      prepared = false;
    try {
      const pending = recover();
      if (pending) throw new StorageCommitError(pending.failure, true);
      const before = {};
      for (const key of dataKeys) {
        const previous = storage.getItem(key);
        if (previous !== next[key]) before[key] = previous;
      }
      if (!Object.keys(before).length) return true;
      journal = { version: 1, before };
      storage.setItem(STATE_STORAGE_KEYS.journal, JSON.stringify(journal));
      prepared = true;
      for (const key of dataKeys) if (own(before, key)) storage.setItem(key, next[key]);
      storage.removeItem(STATE_STORAGE_KEYS.journal);
      return true;
    } catch (error) {
      if (!prepared) {
        if (error instanceof StorageCommitError) throw error;
        throw new StorageCommitError(error);
      }
      const failure = rollback(journal);
      throw new StorageCommitError(error, Boolean(failure));
    }
  }
  return {
    readState: () => read(STATE_STORAGE_KEYS.state),
    readHistory: () => read(STATE_STORAGE_KEYS.history),
    commit,
  };
}
