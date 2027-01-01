import { describe, expect, it } from "vitest";
import { createClient, KirakError } from "../src/index.js";
import { fakeFetch } from "./helpers/fakeFetch.js";

const OK = { statusCode: 200, status: "success", message: "ok", data: [{ id: 1 }] };

describe("api()", () => {
  it("infers GET for a model read action and builds a query string", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { prefix: "/api", fetch: fetchImpl });

    const { data, error } = await kirak.api("posts.fetch", { status: "published", limit: 20 });

    expect(error).toBeNull();
    expect(data).toEqual(OK.data);
    expect(fetchImpl.calls).toHaveLength(1);
    const call = fetchImpl.calls[0]!;
    expect(call.url).toContain("/api/posts/fetch?");
    expect(call.url).toContain("status=published");
    expect(call.url).toContain("limit=20");
    expect(call.init?.method).toBe("GET");
  });

  it("infers POST for create and sends params as a JSON body", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: { ...OK, data: { id: 2 } } });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });

    await kirak.api("posts.create", { data: { title: "Hello" } });

    const call = fetchImpl.calls[0]!;
    expect(call.url).toBe("https://api.example.com/posts/create");
    expect(call.init?.method).toBe("POST");
    expect(call.init?.body).toBe(JSON.stringify({ data: { title: "Hello" } }));
  });

  it.each([
    ["update", "PUT"],
    ["upsert", "PUT"],
    ["restore", "PATCH"],
  ])("sends %s as %s with a JSON body", async (action, method) => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });
    const params = { where: { id: 1 }, data: { title: "x" } };

    await kirak.api(`posts.${action}`, params);

    const call = fetchImpl.calls[0]!;
    expect(call.url).toBe(`https://api.example.com/posts/${action}`);
    expect(call.init?.method).toBe(method);
    expect(call.init?.body).toBe(JSON.stringify(params));
  });

  it.each(["delete", "destroy"])("sends %s filters in the query string, with no body", async (action) => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { prefix: "/api", fetch: fetchImpl });

    await kirak.api(`posts.${action}`, { id__in: [42, 43], status: "draft" });

    const call = fetchImpl.calls[0]!;
    const url = new URL(call.url);
    expect(url.pathname).toBe(`/api/posts/${action}`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ id__in: "42,43", status: "draft" });
    expect(call.init?.method).toBe("DELETE");
    expect(call.init?.body).toBeUndefined();
  });

  it.each([
    ["undefined", { status: "draft", id: undefined }],
    ["null", { status: "draft", id: null }],
    ["a null in a list", { id__in: [1, null] }],
    ["an object (the old { query } form)", { query: { id: 1 } }],
    ["a list item with a comma, which the server would split", { title__in: ["a,b"] }],
  ])("refuses a delete filter that is %s instead of deleting other records", async (_name, params) => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });

    await expect(kirak.api("posts.delete", params)).rejects.toThrow(KirakError);
    expect(fetchImpl.calls).toHaveLength(0);
  });

  it("sends storage.delete to the storage module, not to a model under the prefix", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { prefix: "/api", fetch: fetchImpl });

    await kirak.api("storage.delete", { path: "avatars/1.png" });

    const call = fetchImpl.calls[0]!;
    expect(call.url).toBe("https://api.example.com/storage/delete?path=avatars%2F1.png");
    expect(call.init?.method).toBe("DELETE");
    expect(call.init?.body).toBeUndefined();
  });

  it("routes graphql through the configurable prefix, POST", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: { ...OK, data: { posts: [] } } });
    const kirak = createClient("https://api.example.com", { prefix: "/api", fetch: fetchImpl });

    await kirak.api("graphql", { query: "{ posts { id } }" });

    const call = fetchImpl.calls[0]!;
    expect(call.url).toBe("https://api.example.com/api/graphql");
    expect(call.init?.method).toBe("POST");
  });

  it("does not apply the model prefix to non-model operations", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { prefix: "/api", fetch: fetchImpl });

    await kirak.api("scheduler.run-now", { job_id: 1 });

    // Not a recognized 2-segment model verb, so it defaults to POST and is
    // never prefixed - only model CRUD + graphql are mounted under `prefix`.
    const call = fetchImpl.calls[0]!;
    expect(call.url).toBe("https://api.example.com/scheduler/run-now");
    expect(call.init?.method).toBe("POST");
  });

  it("lets opts.method override the inferred default for a non-model endpoint", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });

    await kirak.api("storage.url", { path: "avatars/1.png" }, { method: "GET" });

    const call = fetchImpl.calls[0]!;
    expect(call.init?.method).toBe("GET");
    expect(call.url).toContain("/storage/url?path=avatars");
  });

  it("sends opts.query as a query string beside a JSON body", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });

    await kirak.api("integrations.github.proxy", { title: "a" }, { query: { path: "/issues", page: undefined } });

    const call = fetchImpl.calls[0]!;
    expect(call.url).toBe("https://api.example.com/integrations/github/proxy?path=%2Fissues");
    expect(call.init?.method).toBe("POST");
    expect(call.init?.body).toBe(JSON.stringify({ title: "a" }));
  });

  it("sends opts.query with a PUT that has no body", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });

    await kirak.api("notifications.inbox.read-all", undefined, { method: "PUT", query: { user_id: 7 } });

    const call = fetchImpl.calls[0]!;
    expect(call.url).toBe("https://api.example.com/notifications/inbox/read-all?user_id=7");
    expect(call.init?.body).toBeUndefined();
  });

  it("adds opts.query to the params of a GET", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });

    await kirak.api("posts.fetch", { limit: 5 }, { query: { page: 2 } });

    expect(fetchImpl.calls[0]!.url).toBe("https://api.example.com/posts/fetch?limit=5&page=2");
  });

  it("refuses a DELETE whose opts.query has a missing value", async () => {
    const fetchImpl = fakeFetch({ status: 200, body: OK });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });

    await expect(
      kirak.api("notifications.inbox.7", undefined, { method: "DELETE", query: { user_id: undefined } }),
    ).rejects.toBeInstanceOf(KirakError);
    expect(fetchImpl.calls).toHaveLength(0);
  });
  it("rejects (does not resolve to an error tuple) on a malformed operation string - a usage bug, not a network condition", async () => {
    const kirak = createClient("https://api.example.com", { fetch: fakeFetch({ status: 200, body: OK }) });
    await expect(kirak.api(".posts.fetch")).rejects.toThrow(KirakError);
    await expect(kirak.api("posts..fetch")).rejects.toThrow(KirakError);
    await expect(kirak.api("")).rejects.toThrow(KirakError);
  });

  it("returns a KirakError in the result tuple for a server-side failure, never throws", async () => {
    const fetchImpl = fakeFetch({
      status: 404,
      body: { statusCode: 404, status: "error", error: "NOT_FOUND", message: "Model not found", data: null },
    });
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });

    const { data, error } = await kirak.api("ghosts.fetch");

    expect(data).toBeNull();
    expect(error).toBeInstanceOf(KirakError);
    expect(error?.code).toBe("NOT_FOUND");
    expect(error?.httpStatus).toBe(404);
  });

  it("returns CORS_OR_UNREACHABLE instead of throwing when fetch itself rejects", async () => {
    const fetchImpl = async () => {
      throw new TypeError("Failed to fetch");
    };
    const kirak = createClient("https://api.example.com", { fetch: fetchImpl });

    const { data, error } = await kirak.api("posts.fetch");

    expect(data).toBeNull();
    expect(error?.code).toBe("CORS_OR_UNREACHABLE");
  });
});
