"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, Shapes, SlidersHorizontal, X } from "lucide-react";
import { useCatalog, useCatalogData, type Seed } from "./catalog-provider";
import { AreaSelect } from "./area-select";
import { Dropdown } from "./dropdown";
import { LoadProblem } from "./loading-skeleton";
import { jumpTo } from "./motion-provider";
import { Pagination } from "./pagination";
import { CardSkeletons, PlaceCard } from "./place-card";
import { Button } from "./ui/button";
import { categoriesIn, categoryStyle } from "./category-icon";
import type { Results } from "@/lib/catalog";
import { defaultCity } from "@/lib/data";
import {
  emptyFilters,
  exploreHref,
  readFilters,
  readPage,
  type Filters,
} from "@/lib/discovery";

const panelKeys = [
  "group",
  "entry",
  "budget",
  "setting",
  "rating",
  "kids",
] as const;
const chipLabel: Partial<Record<keyof Filters, (value: string) => string>> = {
  q: (v) => `“${v}”`,
  category: (v) => v,
  city: (v) => v,
  area: (v) => v,
  group: (v) => v,
  budget: (v) => (Number(v) === 0 ? "No cost" : `Up to ${v} MAD`),
  entry: (v) => (v === "free" ? "Free entry" : "Paid entry"),
  setting: (v) => (v === "outdoor" ? "Outdoor" : "Indoor"),
  kids: () => "Kid-friendly",
  rating: (v) => `${v}+ stars`,
};

// The first row on phones. More would hold up the styles on a slow connection.
const firstRow = 2;

export function ExploreView({ first }: { first?: Seed<Results> }) {
  const { facets: known, cities, demo } = useCatalog();
  const params = useSearchParams();
  const filters = readFilters(params);
  const heading = useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState(false);
  // Type into local state, then publish to the URL once typing pauses.
  const [query, setQuery] = useState(filters.q);
  const [seen, setSeen] = useState(filters.q);
  const [published, setPublished] = useState<string | null>(null);
  if (filters.q !== seen) {
    setSeen(filters.q);
    if (filters.q !== published) {
      setQuery(filters.q);
      setPublished(null);
    }
  }
  const apply = (next: Partial<Filters>) => {
    const merged = { ...filters, q: query.trim(), ...next };
    if (next.q !== undefined) setQuery(next.q);
    setPublished(merged.q);
    window.history.replaceState(null, "", exploreHref(merged));
  };
  useEffect(() => {
    const q = query.trim();
    if (q === seen) return;
    const timer = setTimeout(() => {
      setPublished(q);
      const current = readFilters(new URLSearchParams(window.location.search));
      window.history.replaceState(null, "", exploreHref({ ...current, q }));
    }, 300);
    return () => clearTimeout(timer);
  }, [query, seen]);

  const requested = readPage(params);
  const { data, loading, failed, retry } = useCatalogData(
    exploreHref(filters, requested),
    (source) => source.search(filters, requested),
    first,
  );
  const { items, page, pages, start } = data ?? { items: [], page: 1, pages: 1, start: 0 };
  const total = `${data?.total ?? 0} ${data?.total === 1 ? "place" : "places"}`;
  const facets = known ?? [];
  const place =
    filters.city || (cities.length > 1 ? "Morocco" : (cities[0] ?? defaultCity));
  const goToPage = (href: string) => {
    window.history.pushState(null, "", href);
    if (!heading.current) return;
    heading.current.focus({ preventScroll: true });
    jumpTo(heading.current);
  };
  const categories = [
    ...new Set([
      ...categoriesIn(facets),
      ...(filters.category ? [filters.category] : []),
    ]),
  ];
  const chips = (Object.keys(chipLabel) as (keyof Filters)[]).filter((key) =>
    filters[key].trim(),
  );
  const panelCount = panelKeys.filter((key) => filters[key]).length;
  const clear = () => apply({ ...emptyFilters, sort: filters.sort });
  return (
    <>
      <h1>Explore {place}</h1>
      <div className="explore-bar">
        <div className="explore-search">
          <Search size={21} aria-hidden="true" />
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Search places and activities"
            placeholder="What do you feel like doing?"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <AreaSelect
            className="explore-area"
            value={filters}
            onChange={apply}
          />
        </div>
        <button
          className="filter-button"
          aria-expanded={open}
          aria-controls="explore-filters"
          onClick={() => setOpen(!open)}
        >
          <SlidersHorizontal size={19} aria-hidden="true" />
          <span>Filters</span>
          {panelCount > 0 && <b>{panelCount}</b>}
        </button>
      </div>
      {open && (
        <div id="explore-filters" className="filter-panel">
          <label>
            Who’s coming?
            <Dropdown
              value={filters.group}
              onChange={(e) => apply({ group: e.target.value })}
            >
              <option value="">Everyone</option>
              {["Solo", "Couple", "Friends", "Family"].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </Dropdown>
          </label>
          <label>
            Entry
            <Dropdown
              value={filters.entry}
              onChange={(e) => apply({ entry: e.target.value })}
            >
              <option value="">Free & paid</option>
              <option value="free">Free entry</option>
              <option value="paid">Paid entry</option>
            </Dropdown>
          </label>
          <label>
            Budget per person
            <Dropdown
              value={filters.budget}
              onChange={(e) => apply({ budget: e.target.value })}
            >
              <option value="">Any budget</option>
              <option value="50">Up to 50 MAD</option>
              <option value="150">Up to 150 MAD</option>
              <option value="300">Up to 300 MAD</option>
            </Dropdown>
          </label>
          <label>
            Setting
            <Dropdown
              value={filters.setting}
              onChange={(e) => apply({ setting: e.target.value })}
            >
              <option value="">Indoor & outdoor</option>
              <option value="indoor">Indoor</option>
              <option value="outdoor">Outdoor</option>
            </Dropdown>
          </label>
          <label>
            Visitor rating
            <Dropdown
              value={filters.rating}
              onChange={(e) => apply({ rating: e.target.value })}
            >
              <option value="">All ratings</option>
              <option value="4">4 stars and up</option>
              <option value="3">3 stars and up</option>
            </Dropdown>
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={!!filters.kids}
              onChange={(e) => apply({ kids: e.target.checked ? "1" : "" })}
            />
            Kid-friendly
          </label>
        </div>
      )}
      <div
        className="category-chips"
        role="group"
        aria-label="Place categories"
        data-lenis-prevent-horizontal
      >
        {["", ...categories].map((name) => {
          const { Icon, tone } = name
            ? categoryStyle(name)
            : { Icon: Shapes, tone: "ink" };
          return (
            <button
              key={name || "all"}
              className={`category-chip tone-${tone}`}
              aria-pressed={filters.category === name}
              onClick={() => apply({ category: name })}
            >
              <Icon size={18} aria-hidden="true" /> {name || "All places"}
            </button>
          );
        })}
      </div>
      {chips.length > 0 && (
        <div className="active-filters" role="group" aria-label="Active filters">
          {chips.map((key) => {
            const label = chipLabel[key]!(filters[key]);
            return (
              <button
                key={key}
                onClick={() => apply({ [key]: "" })}
                aria-label={`Remove ${label} filter`}
              >
                {label} <X size={14} aria-hidden="true" />
              </button>
            );
          })}
          <button className="reset-all" onClick={clear}>
            Clear all
          </button>
        </div>
      )}
      <div className="results-heading">
        <h2 ref={heading} tabIndex={-1}>
          {filters.category || "All places"}{" "}
          <span role="status" aria-live="polite" aria-atomic="true">
            {loading || !data
              ? failed
                ? ""
                : "Loading…"
              : pages > 1
                ? `${start + 1}–${start + items.length} of ${total}`
                : total}
          </span>
        </h2>
        <label>
          <span>Sort by</span>
          <Dropdown
            aria-label="Sort by"
            value={filters.sort}
            onChange={(e) => apply({ sort: e.target.value })}
          >
            <option value="">Recommended</option>
            <option value="popular">Most reviewed</option>
            <option value="price">Price: low to high</option>
            <option value="name">Name: A–Z</option>
          </Dropdown>
        </label>
      </div>
      {demo && (
        <p className="demo-banner">
          You’re exploring the sample catalog. Places, prices, and photos are
          illustrative, not verified venue information.
        </p>
      )}
      {failed ? (
        <LoadProblem what="these places" onRetry={retry} />
      ) : !data ? (
        <div className="place-grid">
          <CardSkeletons count={6} />
        </div>
      ) : items.length ? (
        <>
          <div className="place-grid" aria-busy={loading}>
            {items.map((p, i) => (
              <PlaceCard key={p.id} place={p} eager={i < firstRow} />
            ))}
          </div>
          <Pagination
            page={page}
            pages={pages}
            href={(n) => exploreHref({ ...filters, q: query.trim() }, n)}
            onNavigate={goToPage}
          />
        </>
      ) : (
        <div className="empty-state">
          <Search size={32} aria-hidden="true" />
          <h2>
            {facets.length
              ? "No places match just yet."
              : `Your ${place} catalog starts here.`}
          </h2>
          <p>
            {facets.length
              ? "Try a different neighborhood or a little more room in your budget."
              : "An administrator can add the first verified places."}
          </p>
          {facets.length > 0 && <Button onClick={clear}>Clear filters</Button>}
        </div>
      )}
    </>
  );
}
