"use client";
import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { get, send } from "@/lib/api";
import { authLink } from "@/lib/sign-in";
import { withoutOutcome } from "@/lib/auth-link";
import { demoPlaces } from "@/lib/data";
import { openCatalog, type Catalog, type Facet } from "@/lib/catalog";
import { CatalogStore, type Backend, type CatalogState } from "@/lib/catalog-store";

const backend: Backend = {
  open: openCatalog,
  account: () => get("/me"),
  list: (name) => get(`/admin/${name}`),
  async save(placeId, saved) {
    const { error } = await send(saved ? "PUT" : "DELETE", `/me/favorites/${placeId}`);
    if (error) throw new Error(error.message);
  },
};

type Value = CatalogState & {
  // What can be browsed. Null until known.
  facets: Facet[] | null;
  // Cities with something to show, in order.
  cities: string[];
} & Pick<
    CatalogStore,
    | "setNotice"
    | "toggleSave"
    | "reload"
    | "retryAccount"
    | "loadDesk"
    | "accountChanged"
    | "signedOut"
  >;
const Context = createContext<Value | null>(null);
export const useCatalog = () => {
  const value = useContext(Context);
  if (!value) throw new Error("Missing catalog provider");
  return value;
};
// Answers are kept with their catalog, so going back is instant and a reload starts fresh.
const answers = new WeakMap<Catalog, Map<string, unknown>>();
// An answer the server already sent, shown until the browser has its own.
export type Seed<T> = { key: string; data: T };
type Latest<T> = { catalog: Catalog; key: string; data?: T; failed?: boolean };

// Loads what one page shows. While a new answer loads, data holds the previous one.
export function useCatalogData<T>(
  key: string,
  load: (catalog: Catalog) => Promise<T>,
  seed?: Seed<T>,
) {
  const { catalog } = useCatalog();
  const [latest, setLatest] = useState<Latest<T> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const run = useEffectEvent(load);
  useEffect(() => {
    if (!catalog) return;
    const known = answers.get(catalog) ?? new Map<string, unknown>();
    answers.set(catalog, known);
    let active = true;
    // Another page may have received this answer since this one was drawn, so show it too.
    const answer = known.has(key) ? Promise.resolve(known.get(key) as T) : run(catalog);
    answer.then(
      (data) => {
        known.set(key, data);
        if (active)
          setLatest((shown) =>
            shown?.key === key && shown.catalog === catalog && shown.data === data
              ? shown
              : { catalog, key, data },
          );
      },
      () => {
        if (active) setLatest({ catalog, key, failed: true });
      },
    );
    return () => {
      active = false;
    };
  }, [catalog, key, attempt]);
  const known = catalog ? answers.get(catalog) : undefined;
  const ready = !!known?.has(key);
  const seeded = seed?.key === key;
  const previous =
    latest?.data !== undefined && (latest.key === key || !seeded)
      ? latest.data
      : seed?.data;
  const data = ready ? (known!.get(key) as T) : previous;
  if (ready && catalog && (latest?.key !== key || latest.catalog !== catalog))
    setLatest({ catalog, key, data });
  const failed =
    !ready && !seeded && !!latest?.failed && latest.key === key && latest.catalog === catalog;
  return {
    data,
    loading: !ready && !seeded && !failed,
    failed,
    retry: () => {
      setLatest(null);
      setAttempt((n) => n + 1);
    },
  };
}
export function CatalogProvider({
  initialFacets = null,
  children,
}: {
  initialFacets?: Facet[] | null;
  children: ReactNode;
}) {
  const [store] = useState(
    () => new CatalogStore(backend, demoPlaces, authLink, initialFacets),
  );
  const state = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  useEffect(() => store.start(), [store]);
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void store.checkAccount();
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [store]);
  const facets = state.catalog?.facets ?? initialFacets;
  const cities = useMemo(
    () =>
      [...new Set(facets?.map((facet) => facet.city))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [facets],
  );
  // A reset token or a sign-in problem has been read by now, so take it out of the address.
  useEffect(() => {
    if (state.authLoading || !authLink) return;
    const search = withoutOutcome(location.search);
    if (search !== location.search)
      window.history.replaceState(null, "", location.pathname + search);
  }, [state.authLoading]);
  return (
    <Context.Provider
      value={{
        ...state,
        facets,
        cities,
        setNotice: store.setNotice,
        toggleSave: store.toggleSave,
        reload: store.reload,
        retryAccount: store.retryAccount,
        loadDesk: store.loadDesk,
        accountChanged: store.accountChanged,
        signedOut: store.signedOut,
      }}
    >
      {children}
    </Context.Provider>
  );
}
