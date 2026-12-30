import type { SupabaseClient, User } from "@supabase/supabase-js";
import { isOutdated } from "./admin.ts";
import type { AuthLink } from "./auth-link.ts";
import {
  allRows,
  liveCatalog,
  localCatalog,
  openCatalog,
  type Catalog,
  type Facet,
} from "./catalog.ts";
import type { Deal, Place, Report, Review } from "./data.ts";

// What the dashboard manages: every row, drafts included. Visitors never load it.
type Desk = {
  places: Place[];
  deals: Deal[];
  reviews: Review[];
  reports: Report[];
  deskLoading: boolean;
};
const emptyDesk: Desk = {
  places: [],
  deals: [],
  reviews: [],
  reports: [],
  deskLoading: true,
};
export type CatalogState = Desk & {
  // Null until the first load settles. Pages ask it for just what they show.
  catalog: Catalog | null;
  saved: string[];
  user: User | null;
  authLink: AuthLink;
  admin: boolean;
  demo: boolean;
  loading: boolean;
  authLoading: boolean;
  savedLoading: boolean;
  pendingSaves: string[];
  catalogError: string;
  accountError: string;
  notice: string;
};

// Discard responses from previous sessions, including late requests after sign-out.
export const signInNotice = "Sign in to save places to your shortlist.";
export class CatalogStore {
  private state: CatalogState;
  private initial: CatalogState;
  private listeners = new Set<() => void>();
  private pending = new Set<string>();
  private generation = 0;
  private catalogRequest = 0;
  private accountRequest = 0;
  private deskRequest = 0;
  private deskOpen = false;
  private active = false;
  private identity: string | null | undefined;
  private client: SupabaseClient | null;
  private samples: Catalog;
  private open: (client: SupabaseClient) => Promise<Catalog>;
  // What the server already put on screen.
  private facets: Facet[] | null;

  constructor(
    client: SupabaseClient | null,
    samples: Place[],
    authLink: AuthLink = null,
    open = openCatalog,
    facets: Facet[] | null = null,
  ) {
    this.client = client;
    this.samples = localCatalog(samples);
    this.open = open;
    this.facets = facets;
    this.state = this.initial = {
      ...emptyDesk,
      catalog: client ? null : this.samples,
      saved: [],
      user: null,
      authLink,
      admin: false,
      demo: !client,
      loading: !!client,
      authLoading: !!client,
      savedLoading: !!client,
      pendingSaves: [],
      catalogError: "",
      accountError: "",
      notice: "",
    };
  }

  getSnapshot = () => this.state;
  getServerSnapshot = () => this.initial;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(patch: Partial<CatalogState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }
  setNotice = (notice: string) => this.update({ notice });

  start = () => {
    this.active = true;
    this.identity = undefined;
    if (!this.client)
      return () => {
        this.active = false;
      };
    void this.refresh();
    const {
      data: { subscription },
    } = this.client.auth.onAuthStateChange((event, session) => {
      if (!this.active) return;
      const user = session?.user ?? null;
      const identity = user?.id ?? null;
      // A recovery link stays open until the password changes or the account does.
      const sameVisit =
        this.identity === undefined || this.identity === identity;
      const authLink =
        event === "PASSWORD_RECOVERY"
          ? "recovery"
          : event !== "USER_UPDATED" && sameVisit
            ? this.state.authLink
            : null;
      if (this.identity === identity) {
        this.update({ user, authLink });
        return;
      }
      this.identity = identity;
      const generation = ++this.generation;
      ++this.accountRequest;
      ++this.deskRequest;
      this.deskOpen = false;
      this.pending.clear();
      this.update({
        user,
        authLink,
        admin: false,
        saved: [],
        pendingSaves: [],
        accountError: "",
        authLoading: !!user,
        savedLoading: !!user,
        ...emptyDesk,
      });
      // Keep auth callbacks synchronous; query after Supabase releases its lock.
      queueMicrotask(() => {
        if (!this.active || generation !== this.generation) return;
        if (user) void this.retryAccount();
      });
    });
    return () => {
      this.active = false;
      ++this.generation;
      ++this.catalogRequest;
      subscription.unsubscribe();
    };
  };

  reload = async () => {
    await Promise.all([this.refresh(), this.deskOpen && this.loadDesk()]);
  };

  private refresh = async () => {
    if (!this.client || !this.active) return;
    const request = ++this.catalogRequest;
    const current = () => this.active && request === this.catalogRequest;
    this.update({ loading: true, catalogError: "" });
    try {
      const catalog = await this.open(this.client);
      if (current()) this.update({ catalog, demo: false });
    } catch {
      if (!current()) return;
      // Real places already on screen beat samples.
      const onScreen = this.state.demo ? null : this.state.catalog;
      if (onScreen || this.facets)
        this.update({
          catalog: onScreen ?? liveCatalog(this.client, this.facets!),
          demo: false,
          catalogError: "We couldn’t refresh the places. Please try again.",
        });
      else
        this.update({
          catalog: this.samples,
          demo: true,
          catalogError:
            "Live places are unavailable right now. You can still explore the sample ideas.",
        });
    } finally {
      if (current()) this.update({ loading: false });
    }
  };

  // Row-level security decides which rows come back; this only avoids pointless requests.
  loadDesk = async () => {
    const { client } = this;
    if (!client || !this.active || !this.state.admin) return;
    this.deskOpen = true;
    const request = ++this.deskRequest;
    const current = () => this.active && request === this.deskRequest;
    const failed: string[] = [];
    const list = async <T>(table: string, label: string, order: string, ascending: boolean) => {
      try {
        return await allRows<T>((from, to) =>
          client.from(table).select("*").order(order, { ascending }).order("id").range(from, to),
        );
      } catch (error) {
        // Reports arrive with the reviews migration.
        if (table !== "review_reports" || !isOutdated(error as { code?: string; message: string }))
          failed.push(label);
        return null;
      }
    };
    const [places, deals, reviews, reports] = await Promise.all([
      list<Place>("places", "places", "name", true),
      list<Deal>("deals", "offers", "expires_at", false),
      list<Review>("reviews", "reviews", "created_at", false),
      list<Report>("review_reports", "reports", "created_at", false),
    ]);
    if (!current()) return;
    this.update({
      places: places ?? this.state.places,
      deals: deals ?? this.state.deals,
      reviews: reviews ?? this.state.reviews,
      reports: reports ?? [],
      deskLoading: false,
      ...(failed.length && {
        catalogError: `We couldn’t load ${failed.join(" and ")}. Please try again.`,
      }),
    });
  };

  retryAccount = async () => {
    const user = this.state.user;
    if (!this.client || !user || !this.active) return;
    const generation = this.generation;
    const request = ++this.accountRequest;
    const current = () =>
      this.active &&
      generation === this.generation &&
      request === this.accountRequest;
    this.update({ authLoading: true, savedLoading: true, accountError: "" });
    try {
      const [membership, favorites] = await Promise.all([
        this.client
          .from("admins")
          .select("user_id")
          .eq("user_id", user.id)
          .maybeSingle(),
        this.client.from("favorites").select("place_id").eq("user_id", user.id),
      ]);
      if (!current()) return;
      this.update({
        admin: !membership.error && !!membership.data,
        saved: favorites.error
          ? []
          : (favorites.data ?? []).map((row) => row.place_id),
        accountError:
          membership.error || favorites.error
            ? "We couldn’t load your account access or saved places. Please try again."
            : "",
      });
    } catch {
      if (current())
        this.update({
          admin: false,
          saved: [],
          accountError:
            "We couldn’t load your account access or saved places. Please try again.",
        });
    } finally {
      if (current()) this.update({ authLoading: false, savedLoading: false });
    }
  };

  toggleSave = async (id: string) => {
    const { user, demo, saved, authLoading, savedLoading, accountError } =
      this.state;
    if (demo) {
      this.setNotice(
        "Sample places cannot be saved. Try a live listing when the catalog is available.",
      );
      return;
    }
    if (!user || !this.client) {
      this.setNotice(signInNotice);
      return;
    }
    if (authLoading || savedLoading || accountError) {
      this.setNotice(
        "Your saved places aren’t ready yet. Open Account to retry.",
      );
      return;
    }
    if (this.pending.has(id)) return;
    this.pending.add(id);
    this.update({ pendingSaves: [...this.pending] });
    const generation = this.generation;
    const current = () => this.active && generation === this.generation;
    const exists = saved.includes(id);
    try {
      const { error } = exists
        ? await this.client
            .from("favorites")
            .delete()
            .eq("user_id", user.id)
            .eq("place_id", id)
        : await this.client
            .from("favorites")
            .insert({ user_id: user.id, place_id: id });
      if (!current()) return;
      if (error) throw error;
      this.update({
        saved: exists
          ? this.state.saved.filter((value) => value !== id)
          : [...new Set([...this.state.saved, id])],
      });
    } catch {
      if (current())
        this.setNotice("Couldn’t update your saved places. Please try again.");
    } finally {
      if (current()) {
        this.pending.delete(id);
        this.update({ pendingSaves: [...this.pending] });
      }
    }
  };
}
