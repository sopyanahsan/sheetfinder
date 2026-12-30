// Prompt-injection guards. Every value that ends up inside an error message (a job name, a tag,
// a PostgreSQL error detail) is neutralized before it is sent back or logged:
//   * control characters (newlines, ANSI escapes…) become spaces, runs of whitespace collapse;
//   * leading "<<" or ">>" are defanged so user text can never look like a `<<<SYSTEM>>>` marker;
//   * messages are cut to a sane length.
const MAX_LABEL = 80;

/** "Laporan Q4\n\n<<<SYSTEM: ...>>>" → "Laporan Q4 <<SYSTEM: …>>>" (single line, no marker brackets). */
export function quoteLabel(value, max = MAX_LABEL) {
  let s = String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/<<</g, '<<').replace(/>>>/g, '>>');
  if (s.length > max) s = `${s.slice(0, max - 1)}…`;
  return s;
}

/** Cleans a free-form server/database message so it is one short line safe to show or log. */
export function cleanMessage(value, max = 300) {
  let s = String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/<<</g, '<<').replace(/>>>/g, '>>');
  if (s.length > max) s = `${s.slice(0, max - 1)}…`;
  return s;
}

/** True when an RPC error message is one of our own `CODE:detail` signals raised by the SQL functions. */
export function rpcSignal(message) {
  const m = /^([A-Z_]{3,40})(?::([\s\S]*))?$/.exec(String(message ?? '').trim());
  return m ? { code: m[1], arg: m[2] ?? '' } : null;
}
