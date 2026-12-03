import type { Page, Role, UserStatus } from '@isupport/shared';

export interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  rankOrPosition: string;
  officeId: number;
  unitId: number | null;
  contactNumber: string | null;
  status: UserStatus;
  deactivatedAt: string | null;
  createdAt: string;
  office: { id: number; name: string; code: string };
  roles: Role[];
  locked: boolean;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
}

export type UserPage = Page<AdminUser>;

export const fullName = (u: Pick<AdminUser, 'rankOrPosition' | 'firstName' | 'lastName'>) =>
  `${u.rankOrPosition} ${u.firstName} ${u.lastName}`;

export interface ImportPreview {
  previewId: string;
  validCount: number;
  invalid: { row: number; email: string; reasons: string[] }[];
}

// Leading = + - @ would run as a formula in a spreadsheet; prefix with ' (as the server's toCsv does).
const cell = (v: string | number) => {
  const s = String(v).replace(/^[=+\-@\t\r]/, "'$&");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const problemCsv = (rows: ImportPreview['invalid']) =>
  [
    'row,email,problems',
    ...rows.map((r) => [r.row, r.email, r.reasons.join('; ')].map(cell).join(',')),
  ].join('\n') + '\n';
