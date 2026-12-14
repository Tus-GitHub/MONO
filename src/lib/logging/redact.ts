/**
 * Scrubs text before it is written to the admin log. The log must never become a second copy of
 * private data, so anything that looks like an identity, credential or secret is replaced.
 */
const RULES: Array<[RegExp, string]> = [
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]*/gi, "[url]"], // connection strings, links with tokens
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [token]"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "[ip]"],
  [/\b(?:[A-Fa-f0-9]{1,4}:){3,7}[A-Fa-f0-9]{1,4}\b/g, "[ip]"],
  [/\b(?=[A-Za-z0-9_+/=-]*\d)[A-Za-z0-9_+/=-]{24,}\b/g, "[token]"], // ids, hashes, keys, JWT segments (needs a digit, so long class names like PrismaClientKnownRequestError stay readable)
];

export function redact(text: string): string {
  let out = text;
  for (const [pattern, replacement] of RULES) out = out.replace(pattern, replacement);
  return out;
}

/** Strip machine-specific absolute paths so stack frames are readable and leak no host layout. */
export function tidyStack(stack: string): string {
  return stack
    .replace(/\\/g, "/")
    .replace(/(?:file:\/\/)?\/?(?:var\/task|vercel\/path\d*)\//g, "")
    .replace(/(?:file:\/\/\/)?[A-Za-z]:\/[^\s()]*?\/Date_Calendar\//g, "");
}

export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Messages that differ only by numbers (retry times, byte counts) are the same event. */
export function normaliseForFingerprint(text: string): string {
  return text.replace(/\d+/g, "#");
}
