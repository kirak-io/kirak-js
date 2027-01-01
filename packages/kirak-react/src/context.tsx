import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import type { KirakClient } from "kirak";

const KirakContext = createContext<KirakClient | null>(null);

export interface KirakProviderProps {
  // A client of any schema: the hooks are typed by the registered one
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: KirakClient<any>;
  children: ReactNode;
}

/** Makes a `createClient(...)` instance available to every hook in this package,
 * anywhere below it in the tree. One provider per app - the client already
 * manages its own session/auth state internally. */
export function KirakProvider({ client, children }: KirakProviderProps) {
  return <KirakContext.Provider value={client}>{children}</KirakContext.Provider>;
}

/** The client passed to the nearest `<KirakProvider>`. Throws outside one - a
 * missing provider is a setup bug, not a runtime condition to handle gracefully. */
export function useKirak(): KirakClient {
  const client = useContext(KirakContext);
  if (!client) {
    throw new Error("useKirak() was called outside a <KirakProvider>");
  }
  return client;
}
