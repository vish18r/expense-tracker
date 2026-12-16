import * as SecureStore from 'expo-secure-store';
import { CaptureCounters, COUNTER_WINDOW_MS, type CounterKind } from './captureCounters';

const KEY = 'capture_counters_v1';

// The headless notification task and the screen can run in separate JavaScript contexts, each with its own
// memory. So every update re-reads the saved counters, applies one change and saves, one at a time. That way
// two notifications arriving together cannot overwrite each other's counts.
let queue: Promise<unknown> = Promise.resolve();

function serialize<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function loadFresh(): Promise<CaptureCounters> {
  let data: unknown = null;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  return CaptureCounters.fromJSON(data, Date.now());
}

/** Counts only, no personal data. Saved after each event so the numbers survive a closed app. */
export function recordCapture(kind: CounterKind, at: number, code?: string): Promise<void> {
  return serialize(async () => {
    const c = await loadFresh();
    c.record(kind, at, code);
    await save(c);
  });
}

/** Always recorded (the on-screen switch only controls whether the list is shown). */
export function recordPackageSeen(pkg: string, at: number): Promise<void> {
  return serialize(async () => {
    const c = await loadFresh();
    c.recordPackage(pkg, at);
    await save(c);
  });
}

export function markHeadlessRun(at: number): Promise<void> {
  return serialize(async () => {
    const c = await loadFresh();
    c.markHeadless(at);
    await save(c);
  });
}

async function save(c: CaptureCounters): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(c.toJSON()));
  } catch {
    // Counters are diagnostics only; a failed write must never affect capture.
  }
}

export async function getCaptureHealth(now: number = Date.now()) {
  const c = await serialize(loadFresh);
  return { summary: c.summary(now), packages: c.packages(now) };
}

// "Seen apps" switch: in memory only, off by default, turns itself off after 24 hours.
let seenPackagesAt: number | null = Date.now();

export function setSeenPackagesOn(on: boolean, now: number = Date.now()): void {
  seenPackagesAt = on ? now : null;
}

export function isSeenPackagesOn(now: number = Date.now()): boolean {
  if (seenPackagesAt === null) return false;
  if (now - seenPackagesAt >= COUNTER_WINDOW_MS) {
    seenPackagesAt = null;
    return false;
  }
  return true;
}
