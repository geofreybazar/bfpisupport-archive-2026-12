import { z } from 'zod';

// FR-065 password policy (clarified 2026-12-01): 12+ characters, no composition rules, not a common or
// breached password, not the user's email. Only common passwords of 12+ characters need listing,
// since shorter ones already fail the length rule.
// shortcut: a short bundled list; swap in a larger breached-password corpus if the PO wants stronger coverage.
const COMMON_LONG_PASSWORDS = new Set([
  '123456789012',
  '1234567890123',
  '12345678901234',
  '123456789000',
  '111111111111',
  '000000000000',
  'password1234',
  'password12345',
  'password123!',
  'password@123',
  'passwordpassword',
  'qwertyuiop12',
  'qwertyuiopasdf',
  'qwerty123456',
  '1q2w3e4r5t6y',
  'iloveyou1234',
  'abcdefghijkl',
  'abc123456789',
  'administrator',
  'administrator1',
  'welcome12345',
  'welcome@1234',
  'changeme1234',
  'letmein12345',
  'bfp123456789',
  'bfppassword1',
  'firefighter1',
  'firefighter123',
  'philippines1',
  'philippines123',
  'manila123456',
  'isupport1234',
]);

export const PASSWORD_MIN_LENGTH = 12;

/** Returns the problem with a password, or null when it meets the policy. */
export function passwordProblem(password: string, email?: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH)
    return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (password.length > 128) return 'Use at most 128 characters.';
  const lower = password.toLowerCase();
  if (COMMON_LONG_PASSWORDS.has(lower)) return 'This password is too common. Choose another.';
  if (email && lower === email.trim().toLowerCase())
    return 'Do not use your email as your password.';
  return null;
}

export const signInInput = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});
export type SignInInput = z.infer<typeof signInInput>;

export const changePasswordInput = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().max(128),
});
export type ChangePasswordInput = z.infer<typeof changePasswordInput>;
