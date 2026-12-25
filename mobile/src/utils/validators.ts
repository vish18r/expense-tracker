export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const INDIAN_MOBILE_REGEX = /^[6-9][0-9]{9}$/;
/** Sign-up password: at least 4 characters, any characters (letters, digits, symbols, any case). */
export const PASSWORD_REGEX = /^.{4,}$/;

export function validateEmail(email: string): string | null {
  return EMAIL_REGEX.test(email.trim()) ? null : 'Enter a valid email address.';
}

export function validateMobile(mobile: string): string | null {
  return INDIAN_MOBILE_REGEX.test(mobile.trim())
    ? null
    : 'Enter a valid 10-digit mobile number starting with 6-9.';
}

export function validatePassword(password: string): string | null {
  return PASSWORD_REGEX.test(password)
    ? null
    : 'Password must be at least 4 characters.';
}

export function validateConfirmPassword(password: string, confirm: string): string | null {
  return password === confirm ? null : 'Passwords must match.';
}

export function validateRequired(value: string, label: string): string | null {
  return value.trim() ? null : `${label} is required.`;
}
