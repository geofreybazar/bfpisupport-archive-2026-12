import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleX,
  Equal,
  Inbox,
  LoaderCircle,
  Lock,
  MessageCircleQuestion,
  TriangleAlert,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import type { Tone } from '@isupport/shared';

// The lucide names used by the shared status and priority metadata (design-system §5, §6).
export const META_ICONS: Record<string, LucideIcon> = {
  inbox: Inbox,
  'user-check': UserCheck,
  'loader-circle': LoaderCircle,
  'message-circle-question': MessageCircleQuestion,
  'circle-check': CircleCheck,
  lock: Lock,
  'circle-x': CircleX,
  'chevron-down': ChevronDown,
  equal: Equal,
  'chevron-up': ChevronUp,
  'triangle-alert': TriangleAlert,
};

export const TONE_CLASSES: Record<Tone, string> = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  navy: 'bg-navy-50 text-navy-700 border-navy-100',
  info: 'bg-info-50 text-info-700 border-info-200',
  warning: 'bg-warning-50 text-warning-700 border-warning-200',
  success: 'bg-success-50 text-success-700 border-success-200',
  danger: 'bg-danger-700 text-white border-danger-700',
};
