// Pure helpers so a double tap or a retry can never create two ledger entries.

/** The idempotency key and local fingerprint are made ONCE when the form opens, before anything is saved. */
export function prepareManualEntry(newId: () => string): { fingerprint: string; idempotencyKey: string } {
  const key = `manual:${newId()}`;
  return { fingerprint: key, idempotencyKey: key };
}

/** Wraps an async action so repeated calls while it runs share the one in-flight run. */
export function singleFlight<A extends unknown[], R>(fn: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  let inFlight: Promise<R> | null = null;
  return (...args: A) => {
    if (inFlight) return inFlight;
    inFlight = fn(...args).finally(() => {
      inFlight = null;
    });
    return inFlight;
  };
}
