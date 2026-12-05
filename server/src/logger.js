// Tiny structured logger. Rule for every caller: log codes, counts, statuses and
// durations only. NEVER log learner messages, API keys or request bodies.

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };

export function createLogger({ level = 'info', write = (line) => console.log(line) } = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;

  const emit = (name) => (message, fields = {}) => {
    if (LEVELS[name] < threshold) return;
    write(JSON.stringify({ time: new Date().toISOString(), level: name, message, ...fields }));
  };

  return {
    debug: emit('debug'),
    info: emit('info'),
    warn: emit('warn'),
    error: emit('error'),
  };
}

export const silentLogger = createLogger({ level: 'silent' });
