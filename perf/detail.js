import { get, pick, session, stages, think, thresholds } from './lib.js';

// T142, quickstart V16: ticket detail and timeline at 500 virtual users (NFR-003).
export const options = { stages, thresholds, setupTimeout: '60s' };

export function setup() {
  const requester = session('requester');
  const lead = session('lead');
  const refs = (c, path) =>
    JSON.parse(get(c, path, 'setup').body).items.map((t) => t.referenceNumber);
  const mine = refs(requester, '/tickets/mine?page=1&pageSize=100');
  const team = [1, 2, 3, 4, 5].flatMap((p) =>
    refs(lead, `/tickets?preset=all&page=${p}&pageSize=100&sort=-submittedAt`),
  );
  return { requester, lead, mine, team };
}

export default function (s) {
  // Half the users are requesters opening their own tickets, half are staff opening team tickets.
  const staff = __VU % 2 === 0;
  const c = staff ? s.lead : s.requester;
  const ref = pick(staff ? s.team : s.mine);
  get(c, `/tickets/${ref}`, 'ticket detail', 'detail');
  get(c, `/tickets/${ref}/timeline?page=1&pageSize=50`, 'ticket timeline', 'detail');
  think();
}
