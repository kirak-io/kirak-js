// Compiled by `npm run typecheck`, never run, against the built packages: right calls must
// compile, and each line under @ts-expect-error must not.
import { createClient } from "kirak";
import type { KirakModels } from "./kirak.gen";
import { dataOf, expectType } from "../expectType";

type Post = KirakModels["posts"]["Row"];
const kirak = createClient("https://api.example.com");
declare const id: string;
declare const operation: string;

export async function rightCalls() {
  // Models
  expectType<Post[]>()(await dataOf(kirak.api("articles.fetch")), true);
  expectType<Post[]>()(await dataOf(kirak.api("articles.fetch", { title__like: "%a%", limit: 5 })), true);
  expectType<Post[]>()(await dataOf(kirak.api("articles.fetch", {}, { method: "GET" })), true);
  expectType<Partial<Post>[]>()(await dataOf(kirak.api("articles.fetch", { select: "id" })), true);
  expectType<Record<string, number>>()(await dataOf(kirak.api("articles.count", { group_by: "status" })), true);
  expectType<{ id: string }>()(await dataOf(kirak.api("articles.create", { data: { title: "a", path: "a" } })), true);
  const many = await dataOf(kirak.api("articles.create", { data: [{ title: "a", path: "a" }] }));
  expectType<string[]>()(many.inserted_ids, true);
  await kirak.api("articles.update", { where: { id }, data: { price: null } });
  await kirak.api("articles.delete", { id__in: [id] });

  // Modules
  const user = await dataOf(kirak.api("auth.me", undefined, { method: "GET" }));
  expectType<number | string>()(user.user_id, true);
  await kirak.api("auth.login", { email: "a", flow: "app" });
  expectType<string[]>()(await dataOf(kirak.api("storage.list", { limit: 5 }, { method: "GET" })), true);
  await kirak.api("notifications.inbox", { count: 1 });
  await kirak.api("notifications.inbox", { user_id: id }, { method: "GET" });
  await kirak.api("notifications.inbox.read-all", undefined, { method: "PUT", query: { user_id: id } });

  // Paths with a parameter
  await kirak.api(`auth.mfa.methods.${id}`, { code: "1" }, { method: "DELETE" });
  await kirak.api("integrations.github.proxy", { title: "a" }, { query: { path: "/issues" } });
  await kirak.api("integrations.github.proxy", { path: "/issues" }, { method: "GET" });

  // Custom routes, operations the file does not have, and a data type named by the caller
  expectType<unknown>()(await dataOf(kirak.api("reports.daily", { day: "2026-12-31" }, { method: "GET" })), true);
  expectType<unknown>()(await dataOf(kirak.api("not.in.the.file", { a: 1 })), true);
  expectType<unknown>()(await dataOf(kirak.api("graphql", { query: "{ articles { id } }" })), true);
  expectType<unknown>()(await dataOf(kirak.api(operation, { a: 1 })), true);
  expectType<{ total: number }>()(await dataOf(kirak.api<{ total: number }>("articles.count", { anything: 1 })), true);
}

export function wrongCalls() {
  // @ts-expect-error a misspelled filter
  kirak.api("articles.fetch", { titel: "a" });
  // @ts-expect-error a value the field does not take
  kirak.api("articles.fetch", { status: "gone" });
  // @ts-expect-error a create without a required field
  kirak.api("articles.create", { data: { title: "a" } });
  // @ts-expect-error a create without its params
  kirak.api("articles.create");
  // @ts-expect-error a method the operation does not have
  kirak.api("articles.fetch", {}, { method: "DELETE" });
  // @ts-expect-error api() would send a POST, and this is a GET
  kirak.api("auth.me");
  // @ts-expect-error the same, with params
  kirak.api("storage.list", { limit: 5 });
  // @ts-expect-error a login without its email
  kirak.api("auth.login", {});
  // @ts-expect-error the route reads its query string, not the body
  kirak.api("notifications.inbox.read-all", { user_id: "1" }, { method: "PUT" });
  // @ts-expect-error a query the route does not read
  kirak.api("auth.login", { email: "a" }, { query: { a: 1 } });
  // @ts-expect-error a param the route does not take
  kirak.api(`auth.mfa.methods.${id}`, { cod: "1" }, { method: "DELETE" });
}