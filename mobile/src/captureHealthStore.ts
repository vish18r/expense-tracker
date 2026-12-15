import * as SecureStore from 'expo-secure-store';
import { CaptureCounters, COUNTER_WINDOW_MS, type CounterKind } from './captureCounters';

const KEY = 'capture_counters_v1';
let counters: CaptureCounters | null = null;
let loading: Promise<CaptureCounters> | null = null;

async function ensure(): Promise<CaptureCounters> {
  if (counters) return counters;
  if (!loading) {
    loading = (async () => {
      let data: unknown = null;
      try {
        const raw = await SecureStore.getItemAsync(KEY);
        data = raw ? JSON.parse(raw) : null;
      } catch {
        data = null;
      }
      counters = CaptureCounters.fromJSON(data, Date.now());
      return counters;
    })();
  }
  return loading;
}

/** Counts only, no personal data. Saved after each event so the numbers survive a closed app. */
export async function recordCapture(kind: CounterKind, at: number, code?: string): Promise<void> {
  const c = await ensure();
  c.record(kind, at, code);
  await save(c);
}

/** Always recorded (the on-screen switch only controls whether the list is shown). */
export async function recordPackageSeen(pkg: string, at: number): Promise<void> {
  const c = await ensure();
  c.recordPackage(pkg, at);
  // Saved like the other counters: the headless task can run in a fresh process with no memory of this list.
  await save(c);
}

export async function markHeadlessRun(at: number): Promise<void> {
  const c = await ensure();
  c.markHeadless(at);
  await save(c);
}

async function save(c: CaptureCounters): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(c.toJSON()));
  } catch {
    // Counters are diagnostics only; a failed write must never affect capture.
  }
}

export async function getCaptureHealth(now: number = Date.now()) {
  const c = await ensure();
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
