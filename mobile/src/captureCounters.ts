export const COUNTER_WINDOW_MS = 24 * 60 * 60 * 1000;

export type CounterKind = 'seen' | 'seenPaytm' | 'parsedOk' | 'parseFailed' | 'saved' | 'duplicate';

export type CounterSummary = Record<CounterKind, number> & {
  lastSeenAt: number | null;
  lastSavedAt: number | null;
  lastHeadlessAt: number | null;
};

type Event = { kind: CounterKind; at: number };
type PackageHit = { pkg: string; at: number };

const KINDS: CounterKind[] = ['seen', 'seenPaytm', 'parsedOk', 'parseFailed', 'saved', 'duplicate'];

/**
 * Counts only: no names, amounts or notification text. Events older than 24 hours are dropped.
 * Pure (no storage, no clock of its own) so it can be unit tested; persistence lives in captureHealthStore.ts.
 */
export class CaptureCounters {
  private events: Event[] = [];
  private packageHits: PackageHit[] = [];
  private lastHeadlessAt: number | null = null;

  record(kind: CounterKind, at: number): void {
    this.events.push({ kind, at });
  }

  recordPackage(pkg: string, at: number): void {
    this.packageHits.push({ pkg, at });
  }

  markHeadless(at: number): void {
    this.lastHeadlessAt = at;
  }

  prune(now: number): void {
    const cutoff = now - COUNTER_WINDOW_MS;
    this.events = this.events.filter((e) => e.at >= cutoff);
    this.packageHits = this.packageHits.filter((p) => p.at >= cutoff);
  }

  summary(now: number): CounterSummary {
    this.prune(now);
    const out = {} as Record<CounterKind, number>;
    for (const k of KINDS) out[k] = 0;
    let lastSeenAt: number | null = null;
    let lastSavedAt: number | null = null;
    for (const e of this.events) {
      out[e.kind] += 1;
      if (e.kind === 'seen' && (lastSeenAt === null || e.at > lastSeenAt)) lastSeenAt = e.at;
      if (e.kind === 'saved' && (lastSavedAt === null || e.at > lastSavedAt)) lastSavedAt = e.at;
    }
    return { ...out, lastSeenAt, lastSavedAt, lastHeadlessAt: this.lastHeadlessAt };
  }

  /** Package names only, with how many notifications each posted in the last 24 hours, busiest first. */
  packages(now: number): { pkg: string; count: number }[] {
    this.prune(now);
    const counts = new Map<string, number>();
    for (const p of this.packageHits) counts.set(p.pkg, (counts.get(p.pkg) ?? 0) + 1);
    return [...counts.entries()].map(([pkg, count]) => ({ pkg, count })).sort((a, b) => b.count - a.count);
  }

  toJSON(): { events: Event[]; lastHeadlessAt: number | null } {
    return { events: this.events, lastHeadlessAt: this.lastHeadlessAt };
  }

  static fromJSON(data: unknown, now: number): CaptureCounters {
    const c = new CaptureCounters();
    const d = data as { events?: unknown; lastHeadlessAt?: unknown } | null;
    if (d && Array.isArray(d.events)) {
      c.events = d.events.filter(
        (e): e is Event =>
          !!e && KINDS.includes((e as Event).kind) && typeof (e as Event).at === 'number',
      );
    }
    if (d && typeof d.lastHeadlessAt === 'number') c.lastHeadlessAt = d.lastHeadlessAt;
    c.prune(now);
    return c;
  }
}
