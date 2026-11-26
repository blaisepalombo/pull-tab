import type { Fetch } from './ApiClient';

export interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  auth: string | null;
}

type Handler = (call: Call) => { status: number; body?: unknown } | 'network-error';

/** Test double for `fetch`: routes "METHOD /path" to handlers and records every call. */
export function fakeFetch(routes: Record<string, Handler>): { fetch: Fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetch: Fetch = async (input, init) => {
    const url = new URL(input);
    const headers = (init.headers ?? {}) as Record<string, string>;
    const call: Call = {
      method: init.method ?? 'GET',
      path: url.pathname,
      query: url.searchParams,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      auth: headers.Authorization?.replace('Bearer ', '') ?? null,
    };
    calls.push(call);
    const route = routes[`${call.method} ${call.path}`] ?? Object.entries(routes).find(([k]) => matches(k, call))?.[1];
    if (!route) return new Response(JSON.stringify({ error: { code: 'not_found', message: 'no route' } }), { status: 404 });
    const result = route(call);
    if (result === 'network-error') throw new TypeError('Network request failed');
    return new Response(result.body === undefined ? null : JSON.stringify(result.body), { status: result.status });
  };
  return { fetch, calls };
}

/** "PATCH /collection/:id" style patterns. */
function matches(pattern: string, call: Call): boolean {
  const [method, path] = pattern.split(' ');
  if (method !== call.method || !path) return false;
  const re = new RegExp(`^${path.replace(/:[^/]+/g, '[^/]+')}$`);
  return re.test(call.path);
}
