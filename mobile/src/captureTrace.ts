import * as SecureStore from 'expo-secure-store';

// A short step log for the notification capture, saved on the phone so it can be read after the fact
// (release builds don't print JavaScript logs). Only step names, package names and error names are written:
// never the payer's name, the amount or the notification text.
const KEY = 'capture_trace_v1';
const MAX_LINES = 80;

let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

function stamp(ms: number): string {
  const d = new Date(ms + 5.5 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCDate()}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

export function traceStep(step: string, detail?: string): Promise<void> {
  const line = `${stamp(Date.now())} ${step}${detail ? ` ${detail}` : ''}`;
  return serialize(async () => {
    try {
      const raw = await SecureStore.getItemAsync(KEY);
      const lines: string[] = raw ? JSON.parse(raw) : [];
      lines.push(line);
      await SecureStore.setItemAsync(KEY, JSON.stringify(lines.slice(-MAX_LINES)));
    } catch {
      // Tracing is diagnostics only; it must never affect capture.
    }
  });
}

export async function readTrace(): Promise<string[]> {
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function clearTrace(): Promise<void> {
  return serialize(async () => {
    try {
      await SecureStore.deleteItemAsync(KEY);
    } catch {
      // ignore
    }
  });
}
