// Pure helpers so a double tap or a retry can never create two ledger entries.

// A fresh ID per sale, reused for retries of that sale only.
export function prepareManualEntry(newId: () => string) {
  const clientId = newId();
  return { clientId, idempotencyKey: 'manual:' + clientId };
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
