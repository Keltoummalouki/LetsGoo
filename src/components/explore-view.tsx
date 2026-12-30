"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Shapes, SlidersHorizontal, X } from "lucide-react";
import { useCatalog } from "./catalog-provider";
import { AreaSelect } from "./area-select";
import { Dropdown } from "./dropdown";
import { jumpTo } from "./motion-provider";
import { Pagination } from "./pagination";
import { CardSkeletons, PlaceCard } from "./place-card";
import { Button } from "./ui/button";
import { categoryOrder, categoryStyle } from "./category-icon";
import {
  emptyFilters,
  exploreHref,
  filterPlaces,
  paginate,
  ratingsByPlace,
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
  area: (v) => v,
  group: (v) => v,
  budget: (v) => (Number(v) === 0 ? "No cost" : `Up to ${v} MAD`),
  entry: (v) => (v === "free" ? "Free entry" : "Paid entry"),
  setting: (v) => (v === "outdoor" ? "Outdoor" : "Indoor"),
  kids: () => "Kid-friendly",
  rating: (v) => `${v}+ stars`,
};

export function ExploreView() {
  const { places, reviews, demo, loading } = useCatalog();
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

  const ratings = useMemo(() => ratingsByPlace(reviews), [reviews]);
  const active = { ...filters, q: query };
  const results = filterPlaces(places, ratings, active);
  // A search still being typed is not in the URL yet, so its page is stale.
  const { page, pages, start, items } = paginate(
    results,
    query.trim() === filters.q ? readPage(params) : 1,
  );
  const total = `${results.length} ${results.length === 1 ? "place" : "places"}`;
  const goToPage = (href: string) => {
    window.history.pushState(null, "", href);
    if (!heading.current) return;
    heading.current.focus({ preventScroll: true });
    jumpTo(heading.current);
  };
  const categories = [
    ...new Set([
      ...categoryOrder,
      ...places.filter((p) => p.published).map((p) => p.category),
    ]),
  ];
  const chips = (Object.keys(chipLabel) as (keyof Filters)[]).filter((key) =>
    active[key].trim(),
  );
  const panelCount = panelKeys.filter((key) => filters[key]).length;
  const clear = () => apply({ ...emptyFilters, sort: filters.sort });
  return (
    <>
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
            value={filters.area}
            onChange={(area) => apply({ area })}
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
            const label = chipLabel[key]!(active[key]);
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
            {loading
              ? "Loading…"
              : pages > 1
                ? `${start + 1}–${start + items.length} of ${total}`
                : total}
          </span>
        </h2>
        <label>
          <span>Sort by</span>
          <Dropdown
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
      {demo && !loading && (
        <p className="demo-banner">
          You’re exploring the sample catalog. Places, prices, and photos are
          illustrative, not verified venue information.
        </p>
      )}
      {loading ? (
        <div className="place-grid">
          <CardSkeletons count={6} />
        </div>
      ) : results.length ? (
        <>
          <div className="place-grid">
            {items.map((p) => (
              <PlaceCard key={p.id} place={p} />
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
            {places.length
              ? "No places match just yet."
              : "Your Casablanca catalog starts here."}
          </h2>
          <p>
            {places.length
              ? "Try a different neighborhood or a little more room in your budget."
              : "An administrator can add the first verified places."}
          </p>
          {places.length > 0 && <Button onClick={clear}>Clear filters</Button>}
        </div>
      )}
    </>
  );
}
