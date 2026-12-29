"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Heart, House, Tag, User, X } from "lucide-react";
import { Suspense } from "react";
import { useCatalog } from "./catalog-provider";
import { AreaSelect } from "./area-select";
import { ThemeToggle } from "./theme-toggle";
import { exploreHref, readFilters } from "@/lib/discovery";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="LetsGoo home">
      Lets<span>Goo</span>
    </Link>
  );
}
function HeaderArea() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const filters = readFilters(params);
  const exploring = path === "/explore";
  return (
    <AreaSelect
      className="header-area"
      label="Browse by neighborhood"
      value={exploring ? filters.area : ""}
      onChange={(area) =>
        router.push(exploreHref(exploring ? { ...filters, area } : { area }))
      }
    />
  );
}
export function Header() {
  const path = usePathname();
  const {
    saved,
    user,
    notice,
    setNotice,
    admin,
    catalogError,
    reload,
    loading,
  } = useCatalog();
  const current = (href: string) => (path === href ? "page" : undefined);
  const savedLabel = saved.length
    ? `Saved places (${saved.length})`
    : "Saved places";
  return (
    <>
      <header
        className={
          path === "/"
            ? "header header-home"
            : path.startsWith("/places/")
              ? "header header-place"
              : "header"
        }
      >
        <div className="header-inner">
          <Brand />
          <nav className="nav" aria-label="Main navigation">
            <Link href="/explore" aria-current={current("/explore")}>
              Explore
            </Link>
            <Link href="/deals" aria-current={current("/deals")}>
              Deals
            </Link>
            <Link href="/about" aria-current={current("/about")}>
              About
            </Link>
            {admin && (
              <Link href="/admin" aria-current={current("/admin")}>
                Admin
              </Link>
            )}
          </nav>
          <div className="header-actions">
            <Suspense
              fallback={<span className="area-select header-area">Casablanca</span>}
            >
              <HeaderArea />
            </Suspense>
            <ThemeToggle />
            <Link
              className="header-saved"
              href="/saved"
              aria-label={savedLabel}
              aria-current={current("/saved")}
            >
              <Heart size={22} />
              {saved.length > 0 && <span aria-hidden="true">{saved.length}</span>}
            </Link>
            <Link
              className={user ? "header-account is-signed-in" : "header-account"}
              href="/account"
              aria-label={user ? "Your account" : "Sign in"}
              aria-current={current("/account")}
            >
              <User size={18} />
              <span>{user ? "Account" : "Sign in"}</span>
            </Link>
          </div>
        </div>
      </header>
      {catalogError && (
        <div className="catalog-status" role="status">
          <span>{catalogError}</span>
          <button
            className="button button-outline"
            disabled={loading}
            onClick={() => void reload()}
          >
            Try again
          </button>
        </div>
      )}
      {notice && (
        <div className="notice" role="status">
          <span>{notice}</span>
          <button
            aria-label="Dismiss message"
            className="icon-button"
            onClick={() => setNotice("")}
          >
            <X size={18} />
          </button>
        </div>
      )}
    </>
  );
}
const tabs = [
  { href: "/", label: "Explore", Icon: House, match: ["/", "/explore"] },
  { href: "/saved", label: "Saved", Icon: Heart, match: ["/saved"] },
  { href: "/deals", label: "Deals", Icon: Tag, match: ["/deals"] },
  { href: "/account", label: "Profile", Icon: User, match: ["/account"] },
];
export function TabBar() {
  const path = usePathname();
  // Place pages show their own action bar in this spot.
  if (path.startsWith("/places/")) return null;
  return (
    <nav className="tab-bar" aria-label="Mobile navigation">
      {tabs.map(({ href, label, Icon, match }) => {
        const active = match.includes(path);
        return (
          <Link
            key={href}
            href={href}
            className={active ? "active" : undefined}
            aria-current={path === href ? "page" : undefined}
          >
            <Icon size={23} fill={active ? "currentColor" : "none"} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <Brand />
        <p>Less searching. More exploring.</p>
        <nav aria-label="Footer">
          <Link href="/explore">Explore</Link>
          <Link href="/deals">Deals</Link>
          <Link href="/about">About</Link>
        </nav>
      </div>
    </footer>
  );
}
