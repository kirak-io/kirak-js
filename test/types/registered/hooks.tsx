// The same for kirak-react, whose hooks take the operations of the registered schema.
import { createClient } from "kirak";
import { KirakProvider, useApi, useKirak, useMutation } from "kirak-react";
import type { KirakModels, KirakSchema } from "./kirak.gen";
import { expectType } from "../expectType";

type Post = KirakModels["posts"]["Row"];

export function RightCalls({ id, operation }: { id: string; operation: string }) {
  expectType<Post[] | null>()(useApi("articles.fetch", { limit: 5 }, { skip: !id }).data, true);
  expectType<Partial<Post>[] | null>()(useApi("articles.fetch", { select: "id" }).data, true);
  expectType<string | number | undefined>()(useApi("auth.me", undefined, { method: "GET", skip: true }).data?.user_id, true);
  expectType<unknown>()(useApi("not.in.the.file", { a: 1 }, { skip: true }).data, true);
  expectType<unknown>()(useApi(operation).data, true);
  expectType<Post | null>()(useApi<Post>("articles.fetch", { anything: 1 }).data, true);

  const [create, creation] = useMutation("articles.create");
  const one = create({ data: { title: "a", path: "a" } });
  one.then((result) => expectType<{ id: string } | null>()(result.data, true));
  create({ data: [{ title: "a", path: "a" }] }).then((result) => result.data?.inserted_ids);
  expectType<boolean>()(creation.loading, true);
  const [readAll] = useMutation("notifications.inbox.read-all", { method: "PUT", query: { user_id: id } });
  readAll().then((result) => result.data?.count);
  const [remove] = useMutation(`auth.mfa.methods.${id}`, { method: "DELETE" });
  remove({ code: "1" });
  const [other] = useMutation<{ ok: boolean }>("not.in.the.file");
  other({ a: 1 }).then((result) => result.data?.ok);
  useKirak().api("articles.fetch", { limit: 5 });
  return null;
}

export function WrongCalls() {
  // @ts-expect-error a misspelled filter
  useApi("articles.fetch", { titel: "a" });
  // @ts-expect-error a GET has to be named
  useApi("auth.me");
  const [create] = useMutation("articles.create");
  // @ts-expect-error a create without a required field
  create({ data: { title: "a" } });
  // @ts-expect-error a GET has to be named
  useMutation("auth.me");
  return null;
}

export const App = () => (
  <>
    <KirakProvider client={createClient("https://a.example.com")}>a</KirakProvider>
    <KirakProvider client={createClient<KirakSchema>("https://b.example.com")}>b</KirakProvider>
  </>
);