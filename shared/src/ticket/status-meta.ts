import type { TicketStatus } from '../enums.js';

// Single central status mapping (FR-083, design-system §6.1). Tones map to design tokens; icons are
// lucide names. Every badge, list, email label and dashboard reads from here.
export type Tone = 'slate' | 'navy' | 'info' | 'warning' | 'success' | 'danger';

export interface StatusMeta {
  label: string;
  requesterLabel: string;
  tone: Tone;
  icon: string;
  dashed?: boolean;
}

export const TICKET_STATUS_META: Record<TicketStatus, StatusMeta> = {
  SUBMITTED: { label: 'Submitted', requesterLabel: 'Submitted', tone: 'slate', icon: 'inbox' },
  ASSIGNED: {
    label: 'Assigned',
    requesterLabel: 'Assigned to support',
    tone: 'navy',
    icon: 'user-check',
  },
  IN_PROGRESS: {
    label: 'In Progress',
    requesterLabel: 'Being worked on',
    tone: 'info',
    icon: 'loader-circle',
  },
  PENDING_USER_RESPONSE: {
    label: 'Pending User Response',
    requesterLabel: 'Waiting for your reply',
    tone: 'warning',
    icon: 'message-circle-question',
  },
  RESOLVED: {
    label: 'Resolved',
    requesterLabel: 'Resolved, please confirm',
    tone: 'success',
    icon: 'circle-check',
  },
  CLOSED: { label: 'Closed', requesterLabel: 'Closed', tone: 'slate', icon: 'lock' },
  REJECTED: {
    label: 'Rejected',
    requesterLabel: 'Not accepted',
    tone: 'slate',
    icon: 'circle-x',
    dashed: true,
  },
};
