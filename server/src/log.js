/**
 * Minimal structured logger: one line per event, readable in the Render log view.
 * Silenced under the Node test runner (or when NODE_ENV is "test").
 */
const silent = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT);

function write(level, event, fields) {
  if (silent) return;
  const extra = fields && Object.keys(fields).length ? ' ' + JSON.stringify(fields) : '';
  const line = `${new Date().toISOString()} ${level.padEnd(5)} ${event}${extra}`;
  if (level === 'error') console.error(line); else console.log(line);
}

export const log = {
  info: (event, fields) => write('info', event, fields),
  warn: (event, fields) => write('warn', event, fields),
  error: (event, fields) => write('error', event, fields)
};
