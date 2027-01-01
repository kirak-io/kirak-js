// Without a registered schema: a client is untyped, as before, unless its schema is named.
import { createClient, type KirakClient } from "kirak";
import { KirakProvider, useApi, useMutation } from "kirak-react";
import type { KirakModels, KirakSchema } from "./kirak.gen";
import { dataOf, expectType } from "../expectType";

const untyped = createClient("https://a.example.com");
const typed = createClient<KirakSchema>("https://b.example.com");

export async function calls() {
  expectType<unknown>()(await dataOf(untyped.api("articles.fetch", { titel: "a" })), true);
  expectType<string[]>()(await dataOf(untyped.api<string[]>("auth.me", undefined, { method: "GET" })), true);
  expectType<KirakModels["posts"]["Row"][]>()(await dataOf(typed.api("articles.fetch", { limit: 5 })), true);
  // @ts-expect-error a misspelled filter
  typed.api("articles.fetch", { titel: "a" });
}

export function Hooks({ client }: { client: KirakClient }) {
  expectType<unknown>()(useApi("articles.fetch", { titel: "a" }).data, true);
  expectType<string | null>()(useApi<string>("articles.fetch").data, true);
  const [create] = useMutation<{ id: number }>("posts.create");
  create({ data: {} }).then((result) => result.data?.id);
  return (
    <KirakProvider client={typed}>
      <KirakProvider client={client}>a</KirakProvider>
    </KirakProvider>
  );
}