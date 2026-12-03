import http from 'k6/http';
import { check, fail, sleep } from 'k6';

// Shared by the T142 load scripts (NFR-003). Development seed accounts on an `npm run perf:seed` database.
export const BASE = __ENV.BASE_URL || 'http://localhost:3000';
export const API = `${BASE}/api/v1`;
const PASSWORD = __ENV.PASSWORD || 'isupport dev password';

/** Signs `who` in once (in setup) and returns the cookie header every virtual user then reuses. */
export function session(who) {
  const jar = http.cookieJar();
  http.get(`${API}/auth/csrf`);
  const csrf = jar.cookiesForURL(API).csrf_token[0];
  const res = http.post(
    `${API}/auth/sign-in`,
    JSON.stringify({ email: `${who}.test@isupport.local`, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json', Origin: BASE, 'X-CSRF-Token': csrf } },
  );
  if (res.status !== 200) fail(`sign-in failed for ${who}: ${res.status} ${res.body}`);
  const c = jar.cookiesForURL(API);
  jar.clear(API);
  return `access_token=${c.access_token[0]}`;
}

/** GET with a role's session; `name` groups the URL in the results, `kind` picks the threshold. */
export function get(cookie, path, name, kind = 'list') {
  const res = http.get(`${API}${path}`, { headers: { Cookie: cookie }, tags: { name, kind } });
  check(res, { [`${name} 200`]: (r) => r.status === 200 });
  return res;
}

export const thresholds = {
  'http_req_duration{kind:list}': ['p(95)<2000'],
  'http_req_duration{kind:detail}': ['p(95)<2000'],
  'http_req_duration{kind:report}': ['p(95)<10000'],
  http_req_failed: ['rate<0.01'],
};

// 500 virtual users: ramp up, hold, ramp down (override with STAGES_SCALE=0.1 for a smoke run).
const scale = Number(__ENV.STAGES_SCALE || 1);
export const stages = [
  { duration: '1m', target: Math.ceil(500 * scale) },
  { duration: '3m', target: Math.ceil(500 * scale) },
  { duration: '30s', target: 0 },
];

export const pick = (a) => a[Math.floor(Math.random() * a.length)];

/**
 * Pause between page views, THINK_MIN to THINK_MAX seconds. The default 5–15 s (a view every ~10 s per
 * user) models 500 people working at once; THINK_MIN=1 THINK_MAX=3 is a stress run, 3× that rate.
 */
export function think() {
  const min = Number(__ENV.THINK_MIN || 5);
  const max = Number(__ENV.THINK_MAX || 15);
  sleep(min + Math.random() * (max - min));
}
