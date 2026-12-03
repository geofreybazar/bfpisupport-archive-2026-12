import type { HandlingType } from '@isupport/shared';

// FR-002 categories with handling types and the per-category description prompt (IA §4.2).
export const CATEGORIES: {
  name: string;
  handlingType: HandlingType;
  description: string;
  prompt: string;
  isComplaint?: boolean;
}[] = [
  {
    name: 'System Bug / Error',
    handlingType: 'INCIDENT',
    description: 'Something shows an error or is wrong',
    prompt: 'What were you doing? What happened? What did you expect? When did it start?',
  },
  {
    name: 'Technical Issue',
    handlingType: 'INCIDENT',
    description: "Can't access, slow, not loading",
    prompt: 'Which page or feature? Since when? Does it happen to others in your office?',
  },
  {
    name: 'Feature Request',
    handlingType: 'REQUEST',
    description: 'A new capability you need',
    prompt: 'What do you need to do, and why? How do you do it today?',
  },
  {
    name: 'System Enhancement Recommendation',
    handlingType: 'REQUEST',
    description: 'Improve what exists',
    prompt: 'What should change, and how would it help your work?',
  },
  {
    name: 'Complaint',
    handlingType: 'INCIDENT',
    description: 'About an ICT system or ICT support service',
    prompt: 'What happened, when, and which system or service was involved?',
    isComplaint: true,
  },
  {
    name: 'Suggestion',
    handlingType: 'REQUEST',
    description: 'An idea to make things better',
    prompt: 'What is your idea and what problem does it solve?',
  },
  {
    name: 'General Inquiry',
    handlingType: 'INQUIRY',
    description: 'A question about a system',
    prompt: 'What would you like to know?',
  },
  {
    name: 'Other Concern',
    handlingType: 'INQUIRY',
    description: 'Anything else',
    prompt: 'Tell us what you need.',
  },
];
