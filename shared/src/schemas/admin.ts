import { z } from 'zod';
import { HANDLING_TYPES, OFFICE_LEVELS, ROLES } from '../enums.js';

// Admin inputs (US6). Strict objects: unknown keys are rejected (constitution §IV).
const name = (max: number) => z.string().trim().min(2).max(max);
const id = z.coerce.number().int().positive();

export const officeCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{2,20}$/, 'Use 2–20 letters, digits or hyphens');

export const createOfficeInput = z.strictObject({
  code: officeCode,
  name: name(150),
  level: z.enum(OFFICE_LEVELS),
  parentId: id.nullable(),
});
export const updateOfficeInput = z.strictObject({ name: name(150) });
export const moveOfficeInput = z.strictObject({ parentId: id });
export const unitInput = z.strictObject({ name: name(150) });

// PH mobile (09XX XXX XXXX / +639…) or landline with area code; spaces and hyphens allowed.
export const contactNumber = z
  .string()
  .trim()
  .regex(/^(\+63|0)[0-9][0-9 -]{6,14}$/, 'Enter a Philippine mobile or landline number');

const personFields = {
  firstName: name(100),
  middleName: z.string().trim().max(100).optional().nullable(),
  lastName: name(100),
  rankOrPosition: name(100),
  officeId: id,
  unitId: id.optional().nullable(),
  contactNumber: contactNumber.optional().nullable(),
};

export const createUserInput = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  ...personFields,
  roles: z.array(z.enum(ROLES)).max(ROLES.length).default([]),
});
export const updateUserInput = z.strictObject(personFields);
export const setRolesInput = z.strictObject({ roles: z.array(z.enum(ROLES)).max(ROLES.length) });

export const teamInput = z.strictObject({
  name: name(120),
  officeId: id,
  tier: z.number().int().min(1).max(3),
  leadUserId: z.uuid().nullable(),
});
export const teamMembersInput = z.strictObject({ userIds: z.array(z.uuid()).max(200) });

export const systemInput = z.strictObject({
  name: name(120),
  description: z.string().trim().max(500).default(''),
  ownerOfficeId: id,
  defaultTeamId: id.nullable(),
  isActive: z.boolean().default(true),
});

export const categoryInput = z.strictObject({
  name: name(80),
  description: z.string().trim().max(200).default(''),
  handlingType: z.enum(HANDLING_TYPES),
  descriptionPrompt: z.string().trim().max(500).default(''),
  isComplaint: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
});

/** One CSV row of the personnel import (FR-064, R-19). Roles are `;`-separated names. */
export const importUserRow = z.strictObject({
  lastName: name(100),
  firstName: name(100),
  middleName: z.string().trim().max(100).optional().default(''),
  rankOrPosition: name(100),
  officeCode,
  email: z.email().max(254).toLowerCase(),
  contactNumber: z
    .union([contactNumber, z.literal('')])
    .optional()
    .default(''),
  roles: z
    .string()
    .trim()
    .optional()
    .default('')
    .transform((s) =>
      s
        .split(';')
        .map((r) => r.trim().toUpperCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.enum(ROLES))),
});

export type CreateOfficeInput = z.infer<typeof createOfficeInput>;
export type CreateUserInput = z.infer<typeof createUserInput>;
export type UpdateUserInput = z.infer<typeof updateUserInput>;
export type TeamInput = z.infer<typeof teamInput>;
export type SystemInput = z.infer<typeof systemInput>;
export type CategoryInput = z.infer<typeof categoryInput>;
export type ImportUserRow = z.infer<typeof importUserRow>;
