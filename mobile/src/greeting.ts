// Home greeting. Pure (no React Native imports) so it can be unit-tested with node:test.

/** First word of a full name, or '' when there is no name. */
export function firstNameOf(fullName: string | undefined | null): string {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? '';
}

/** Time-of-day part of the greeting. Hours are 0–23 on the device clock. */
export function timeOfDayGreeting(hour: number): 'Good morning' | 'Good afternoon' | 'Good evening' | 'Good night' {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 21) return 'Good evening';
  return 'Good night';
}

/** "Good morning, Vishal" — or just "Good morning" when the name is not known yet. */
export function greetingFor(fullName: string | undefined | null, hour: number): string {
  const first = firstNameOf(fullName);
  const part = timeOfDayGreeting(hour);
  return first ? `${part}, ${first}` : part;
}
