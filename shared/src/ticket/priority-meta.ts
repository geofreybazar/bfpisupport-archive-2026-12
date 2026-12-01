import type { Priority } from '../enums.js';
import type { Tone } from './status-meta.js';

// Single central priority mapping (FR-083, design-system §6.2). `filled` means a tinted background.
export interface PriorityMeta {
  label: string;
  tone: Tone;
  icon: string;
  filled: boolean;
}

export const PRIORITY_META: Record<Priority, PriorityMeta> = {
  LOW: { label: 'Low', tone: 'slate', icon: 'chevron-down', filled: false },
  MEDIUM: { label: 'Medium', tone: 'info', icon: 'equal', filled: false },
  HIGH: { label: 'High', tone: 'warning', icon: 'chevron-up', filled: true },
  CRITICAL: { label: 'Critical', tone: 'danger', icon: 'triangle-alert', filled: true },
};
