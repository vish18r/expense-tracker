import type { ParsedSmsTransaction } from './smsParser';

/**
 * Decides which parsed SMS candidates are genuinely new to import.
 *
 * A candidate is excluded only if:
 *   - its own SMS row id is already recorded as imported, or
 *   - it has a non-null UPI reference number that's already recorded as imported.
 *
 * Matching on the reference number (rather than date+amount+merchant) is deliberate: two
 * separate real transactions can share the same date, amount, and merchant (e.g. two identical
 * coffees bought the same day), but never share the same UPI reference number. When a
 * candidate has no reference number, it's only ever excluded by its own row id.
 */
export function filterNewSmsCandidates(
  parsed: ParsedSmsTransaction[],
  alreadyImportedSmsIds: ReadonlySet<string>,
  importedRefIds: ReadonlySet<string>,
): ParsedSmsTransaction[] {
  return parsed.filter(
    (p) => !alreadyImportedSmsIds.has(p.smsId) && !(p.refId !== null && importedRefIds.has(p.refId)),
  );
}
