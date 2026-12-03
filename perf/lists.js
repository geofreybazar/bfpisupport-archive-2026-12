import { get, pick, session, stages, think, thresholds } from './lib.js';

// T142, quickstart V16: staff and requester lists and dashboards at 500 virtual users (NFR-003).
export const options = { stages, thresholds, setupTimeout: '60s' };

const ROLES = ['requester', 'agent', 'lead', 'triage', 'management'];
// Share of virtual users per role: mostly requesters, as in the Bureau.
const MIX = [
  ['requester', 50],
  ['agent', 25],
  ['lead', 10],
  ['triage', 10],
  ['management', 5],
];

export function setup() {
  return Object.fromEntries(ROLES.map((r) => [r, session(r)]));
}

function roleOf(vu) {
  let n = vu % 100;
  for (const [role, share] of MIX) if ((n -= share) < 0) return role;
  return 'requester';
}

const WORDS = ['printer', 'FIIS', 'email', 'map', 'password', 'export'];

export default function (s) {
  const role = roleOf(__VU);
  const c = s[role];
  switch (role) {
    case 'requester':
      get(c, '/tickets/mine?page=1&pageSize=20', 'my tickets');
      get(c, '/dashboards/requester', 'requester dashboard');
      break;
    case 'agent':
      get(c, '/tickets?preset=queue_me&page=1&pageSize=25', 'my queue');
      get(c, '/dashboards/agent', 'agent dashboard');
      break;
    case 'lead':
      get(c, '/tickets?preset=queue_team&page=1&pageSize=25', 'team queue');
      get(c, '/dashboards/team-lead', 'team-lead dashboard');
      break;
    case 'triage':
      get(c, '/tickets?preset=triage&page=1&pageSize=25', 'triage queue');
      get(c, `/tickets?preset=all&q=${pick(WORDS)}&page=1&pageSize=25`, 'search');
      break;
    case 'management':
      get(c, '/tickets?preset=all&status=CLOSED&page=3&pageSize=25', 'all tickets');
      get(c, '/dashboards/management?period=this_year', 'management 12-month', 'report');
      break;
  }
  think();
}
