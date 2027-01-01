import { vi } from "vitest";

export interface FakeResponse {
  status: number;
  body: unknown;
}

/** A minimal fetch stand-in: pass canned responses (consumed one per call, the
 * last one repeats once the queue is empty) or a function for call-by-call
 * logic (inspecting the URL/init a real 401-then-retry flow needs). Every
 * call is recorded in `.calls` for assertions on URL/method/body/headers. */
export function fakeFetch(
  responses: FakeResponse | FakeResponse[] | ((url: string, init?: RequestInit) => FakeResponse),
) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const queue = Array.isArray(responses) ? [...responses] : undefined;

  const impl = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const picked =
      typeof responses === "function"
        ? responses(url, init)
        : (queue && (queue.length > 1 ? queue.shift() : queue[0])) ?? (responses as FakeResponse);
    return new Response(JSON.stringify(picked.body), {
      status: picked.status,
      headers: { "content-type": "application/json" },
    });
  });

  return Object.assign(impl, { calls });
}
