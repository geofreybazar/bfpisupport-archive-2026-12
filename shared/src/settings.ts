import { z } from 'zod';
import { PRIORITIES } from './enums.js';

// Per-key schemas and defaults for the Setting table (data-model §2). P2 keys arrive with P2.
const days = z.number().int().min(1).max(365);

export const SETTING_SCHEMAS = {
  'ticket.autoCloseResolvedDays': days,
  'ticket.autoClosePendingDays': days,
  'ticket.pendingReminderDaysBefore': z.number().int().min(0).max(30),
  'ticket.reopenWindowDays': days,
  'ticket.submissionRateLimitPerHour': z.number().int().min(1).max(1000),
  'attachment.maxBytes': z
    .number()
    .int()
    .min(1024)
    .max(50 * 1024 * 1024),
  'attachment.maxPerMessage': z.number().int().min(1).max(20),
  'attachment.maxPerTicket': z.number().int().min(1).max(100),
  'attachment.allowedKinds': z
    .array(z.enum(['png', 'jpeg', 'webp', 'pdf', 'docx', 'xlsx', 'pptx', 'txt', 'log']))
    .min(1),
  'security.lockoutThreshold': z.number().int().min(3).max(20),
  'security.lockoutMinutes': z.number().int().min(1).max(1440),
  'security.mfaRequiredForAdmins': z.boolean(),
  'priority.definitions': z.strictObject(
    Object.fromEntries(PRIORITIES.map((p) => [p, z.string().min(1).max(500)])) as Record<
      (typeof PRIORITIES)[number],
      z.ZodString
    >,
  ),
} as const;

export type SettingKey = keyof typeof SETTING_SCHEMAS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTING_SCHEMAS)[K]>;
export type Settings = { [K in SettingKey]: SettingValue<K> };

export const SETTING_DEFAULTS: Settings = {
  'ticket.autoCloseResolvedDays': 7,
  'ticket.autoClosePendingDays': 14,
  'ticket.pendingReminderDaysBefore': 2,
  'ticket.reopenWindowDays': 7,
  'ticket.submissionRateLimitPerHour': 10,
  'attachment.maxBytes': 10 * 1024 * 1024,
  'attachment.maxPerMessage': 5,
  'attachment.maxPerTicket': 20,
  'attachment.allowedKinds': ['png', 'jpeg', 'webp', 'pdf', 'docx', 'xlsx', 'pptx', 'txt', 'log'],
  'security.lockoutThreshold': 5,
  'security.lockoutMinutes': 15,
  'security.mfaRequiredForAdmins': true,
  'priority.definitions': {
    LOW: 'Minor inconvenience or a question; a workaround exists and work can continue.',
    MEDIUM: 'Some users or functions are affected; work continues with difficulty.',
    HIGH: 'A key function is unavailable for an office or many users; no reasonable workaround.',
    CRITICAL: 'A system is down or data is at risk across offices; immediate action needed.',
  },
};

export const SETTING_KEYS = Object.keys(SETTING_SCHEMAS) as SettingKey[];

export function isSettingKey(key: string): key is SettingKey {
  return key in SETTING_SCHEMAS;
}
