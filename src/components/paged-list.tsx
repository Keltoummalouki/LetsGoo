"use client";
import { Suspense, useRef, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { paginate, readPage } from "@/lib/discovery";
import { jumpTo } from "./motion-provider";
import { Pagination } from "./pagination";

type Props<T> = {
  items: T[];
  // Where the list lives. The page number is added to it.
  path: string;
  // What the items are called, in the plural.
  noun: string;
  children: (items: T[]) => ReactNode;
};

// Splits a list that is already loaded into pages, and keeps the page in the URL.
export function PagedList<T>(props: Props<T>) {
  return (
    <Suspense fallback={null}>
      <Paged {...props} />
    </Suspense>
  );
}
function Paged<T>({ items: all, path, noun, children }: Props<T>) {
  const range = useRef<HTMLParagraphElement>(null);
  const { items, page, pages, start } = paginate(all, readPage(useSearchParams()));
  const goToPage = (href: string) => {
    window.history.pushState(null, "", href);
    if (!range.current) return;
    range.current.focus({ preventScroll: true });
    jumpTo(range.current);
  };
  return (
    <>
      {pages > 1 && (
        <p ref={range} tabIndex={-1} className="list-range" role="status">
          {start + 1}–{start + items.length} of {all.length} {noun}
        </p>
      )}
      {children(items)}
      <Pagination
        page={page}
        pages={pages}
        href={(n) => (n > 1 ? `${path}?page=${n}` : path)}
        onNavigate={goToPage}
      />
    </>
  );
}
