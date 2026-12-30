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
import { authLink, supabase } from "@/lib/supabase";
import { demoPlaces } from "@/lib/data";
import type { Catalog, Facet } from "@/lib/catalog";
import { CatalogStore, type CatalogState } from "@/lib/catalog-store";

type Value = CatalogState & {
  // What can be browsed. Null until known.
  facets: Facet[] | null;
  // Cities with something to show, in order.
  cities: string[];
} & Pick<
    CatalogStore,
    "setNotice" | "toggleSave" | "reload" | "retryAccount" | "loadDesk"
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
    if (known.has(key)) return;
    let active = true;
    run(catalog).then(
      (data) => {
        known.set(key, data);
        if (active) setLatest({ catalog, key, data });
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
    () => new CatalogStore(supabase, demoPlaces, authLink, undefined, initialFacets),
  );
  const state = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  useEffect(() => store.start(), [store]);
  const facets = state.catalog?.facets ?? initialFacets;
  const cities = useMemo(
    () =>
      [...new Set(facets?.map((facet) => facet.city))].sort((a, b) =>
        a.localeCompare(b),
      ),
    [facets],
  );
  // Supabase clears its sign-in tokens from the URL, but the router restores them.
  // A failed Google sign-in also leaves its error in the query.
  useEffect(() => {
    if (state.authLoading || !/[#&](access_token|error)=/.test(location.hash)) return;
    const query = new URLSearchParams(location.search);
    for (const name of ["error", "error_code", "error_description"]) query.delete(name);
    window.history.replaceState(
      null,
      "",
      location.pathname + (query.size ? `?${query}` : ""),
    );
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
      }}
    >
      {children}
    </Context.Provider>
  );
}
