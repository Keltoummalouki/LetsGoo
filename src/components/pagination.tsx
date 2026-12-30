import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pageNumbers } from "@/lib/discovery";

export function Pagination({
  page,
  pages,
  href,
  onNavigate,
}: {
  page: number;
  pages: number;
  href: (page: number) => string;
  onNavigate: (href: string) => void;
}) {
  if (pages < 2) return null;
  // Real links, so a page can open in a new tab. The catalog is already
  // loaded, so ordinary clicks only change the URL.
  const link = (n: number) => ({
    href: href(n),
    prefetch: false,
    onNavigate: (e: { preventDefault: () => void }) => {
      e.preventDefault();
      if (n !== page) onNavigate(href(n));
    },
  });
  const step = "pagination-link pagination-step";
  const previous = (
    <>
      <ChevronLeft size={18} aria-hidden="true" /> Previous
    </>
  );
  const next = (
    <>
      Next <ChevronRight size={18} aria-hidden="true" />
    </>
  );
  return (
    <nav className="pagination" aria-label="Result pages">
      {page > 1 ? (
        <Link {...link(page - 1)} className={step} rel="prev">
          {previous}
        </Link>
      ) : (
        <span className={step} aria-disabled="true">
          {previous}
        </span>
      )}
      <span className="pagination-summary">
        Page {page} of {pages}
      </span>
      <ol>
        {pageNumbers(page, pages).map((n, i) => (
          <li key={n ?? `gap-${i}`}>
            {n ? (
              <Link
                {...link(n)}
                className="pagination-link"
                aria-label={`Page ${n}`}
                aria-current={n === page ? "page" : undefined}
              >
                {n}
              </Link>
            ) : (
              <span aria-hidden="true">…</span>
            )}
          </li>
        ))}
      </ol>
      {page < pages ? (
        <Link {...link(page + 1)} className={step} rel="next">
          {next}
        </Link>
      ) : (
        <span className={step} aria-disabled="true">
          {next}
        </span>
      )}
    </nav>
  );
}
