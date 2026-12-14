// Pure password rules (no React Native imports) so they can be unit-tested with node:test.

export const MIN_PASSWORD_LENGTH = 10;

export type PasswordCheck = { ok: boolean; problems: string[] };

/** At least 10 characters, with at least one letter and one number. */
export function validatePasswordRules(password: string): PasswordCheck {
  const problems: string[] = [];
  if (password.length < MIN_PASSWORD_LENGTH) problems.push(`At least ${MIN_PASSWORD_LENGTH} characters`);
  if (!/[A-Za-z]/.test(password)) problems.push('At least one letter');
  if (!/[0-9]/.test(password)) problems.push('At least one number');
  return { ok: problems.length === 0, problems };
}

/** The first problem with a "set a new password" form, or null when it can be submitted. */
export function validateNewPasswordForm(current: string, next: string, confirm: string): string | null {
  if (current.length === 0) return 'Enter your current (temporary) password.';
  const rules = validatePasswordRules(next);
  if (!rules.ok) return `New password: ${rules.problems.join(', ').toLowerCase()}.`;
  if (next === current) return 'The new password must be different from the current one.';
  if (next !== confirm) return 'The two new passwords do not match.';
  return null;
}
