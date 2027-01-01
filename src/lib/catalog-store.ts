import type { Account } from "./account.ts";
import type { AuthLink } from "./auth-link.ts";
import { liveCatalog, localCatalog, type Catalog, type Facet } from "./catalog.ts";
import type { Deal, Place, Report, Review } from "./data.ts";

// What the store asks the server. Tests stand in for it.
export type Backend = {
  open(): Promise<Catalog>;
  account(): Promise<{ user: Account | null; saved: string[] }>;
  save(placeId: string, saved: boolean): Promise<void>;
  list<T>(name: string): Promise<T[]>;
};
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
  user: Account | null;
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

export const signInNotice = "Sign in to save places to your shortlist.";
const accountProblem = "We couldn’t load your account access or saved places. Please try again.";

// Discards answers for an earlier account, including late ones after sign-out.
export class CatalogStore {
  private state: CatalogState;
  private initial: CatalogState;
  private listeners = new Set<() => void>();
  private pending = new Set<string>();
  // Changes with the account.
  private generation = 0;
  private catalogRequest = 0;
  private accountRequest = 0;
  private deskRequest = 0;
  private deskOpen = false;
  private active = false;
  private backend: Backend;
  private samples: Catalog;
  // What the server already put on screen.
  private facets: Facet[] | null;

  constructor(
    backend: Backend,
    samples: Place[],
    authLink: AuthLink = null,
    facets: Facet[] | null = null,
  ) {
    this.backend = backend;
    this.samples = localCatalog(samples);
    this.facets = facets;
    this.state = this.initial = {
      ...emptyDesk,
      catalog: null,
      saved: [],
      user: null,
      authLink,
      admin: false,
      demo: false,
      loading: true,
      authLoading: true,
      savedLoading: true,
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
    void this.refresh();
    void this.retryAccount();
    return () => {
      this.active = false;
      ++this.generation;
      ++this.catalogRequest;
      ++this.accountRequest;
      ++this.deskRequest;
    };
  };

  reload = async () => {
    await Promise.all([this.refresh(), this.deskOpen && this.loadDesk()]);
  };

  private refresh = async () => {
    if (!this.active) return;
    const request = ++this.catalogRequest;
    const current = () => this.active && request === this.catalogRequest;
    this.update({ loading: true, catalogError: "" });
    try {
      const catalog = await this.backend.open();
      if (current()) this.update({ catalog, demo: false });
    } catch {
      if (!current()) return;
      // Real places already on screen beat samples.
      const onScreen = this.state.demo ? null : this.state.catalog;
      if (onScreen || this.facets)
        this.update({
          catalog: onScreen ?? liveCatalog(this.facets!),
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

  // The server decides who may see these; this only avoids pointless requests.
  loadDesk = async () => {
    if (!this.active || !this.state.admin) return;
    this.deskOpen = true;
    const request = ++this.deskRequest;
    const failed: string[] = [];
    const list = async <T>(name: string, label = name) => {
      try {
        return await this.backend.list<T>(name);
      } catch {
        failed.push(label);
        return null;
      }
    };
    const [places, deals, reviews, reports] = await Promise.all([
      list<Place>("places"),
      list<Deal>("deals", "offers"),
      list<Review>("reviews"),
      list<Report>("reports"),
    ]);
    if (!this.active || request !== this.deskRequest) return;
    this.update({
      places: places ?? this.state.places,
      deals: deals ?? this.state.deals,
      reviews: reviews ?? this.state.reviews,
      reports: reports ?? this.state.reports,
      deskLoading: false,
      ...(failed.length && {
        catalogError: `We couldn’t load ${failed.join(" and ")}. Please try again.`,
      }),
    });
  };

  private show(user: Account | null, saved: string[]) {
    const settled = { authLoading: false, savedLoading: false, accountError: "" };
    if (user?.id !== this.state.user?.id) {
      ++this.generation;
      ++this.deskRequest;
      this.deskOpen = false;
      this.pending.clear();
      this.update({
        ...emptyDesk,
        ...settled,
        user,
        admin: !!user?.admin,
        saved,
        pendingSaves: [],
      });
    } else
      this.update({
        ...settled,
        user,
        admin: !!user?.admin,
        // A save still on its way is newer than this answer.
        ...(this.pending.size === 0 && { saved }),
      });
  }
  private loadAccount = async (quietly: boolean) => {
    if (!this.active) return;
    const request = ++this.accountRequest;
    const current = () => this.active && request === this.accountRequest;
    if (!quietly) this.update({ authLoading: true, savedLoading: true, accountError: "" });
    try {
      const { user, saved } = await this.backend.account();
      if (current()) this.show(user, saved);
    } catch {
      if (!current()) return;
      // A failed check in the background changes nothing on screen.
      const settled = { authLoading: false, savedLoading: false };
      this.update(quietly ? settled : { ...settled, accountError: accountProblem });
    }
  };
  retryAccount = () => this.loadAccount(false);
  // Someone may have signed in or out in another tab.
  checkAccount = async () => {
    if (!this.state.authLoading) await this.loadAccount(!this.state.accountError);
  };
  // After signing in, or changing something about the account.
  accountChanged = async () => {
    this.update({ authLink: null });
    await this.loadAccount(false);
  };
  signedOut = () => {
    ++this.accountRequest;
    this.update({ authLink: null });
    this.show(null, []);
  };

  toggleSave = async (id: string) => {
    const { user, demo, saved, authLoading, savedLoading, accountError } = this.state;
    if (demo) {
      this.setNotice(
        "Sample places cannot be saved. Try a live listing when the catalog is available.",
      );
      return;
    }
    if (authLoading || savedLoading || accountError) {
      this.setNotice("Your saved places aren’t ready yet. Open Account to retry.");
      return;
    }
    if (!user) {
      this.setNotice(signInNotice);
      return;
    }
    if (this.pending.has(id)) return;
    this.pending.add(id);
    this.update({ pendingSaves: [...this.pending] });
    const generation = this.generation;
    const current = () => this.active && generation === this.generation;
    const exists = saved.includes(id);
    try {
      await this.backend.save(id, !exists);
      if (!current()) return;
      this.update({
        saved: exists
          ? this.state.saved.filter((value) => value !== id)
          : [...new Set([...this.state.saved, id])],
      });
    } catch {
      if (current()) this.setNotice("Couldn’t update your saved places. Please try again.");
    } finally {
      if (current()) {
        this.pending.delete(id);
        this.update({ pendingSaves: [...this.pending] });
      }
    }
  };
}
