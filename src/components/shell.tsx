"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Compass,
  Heart,
  House,
  LayoutDashboard,
  Store,
  Tag,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import { Suspense } from "react";
import { useCatalog } from "./catalog-provider";
import { AreaSelect } from "./area-select";
import { SignInLink } from "./sign-in-link";
import { ThemeToggle } from "./theme-toggle";
import { signInNotice } from "@/lib/catalog-store";
import { exploreHref, readFilters } from "@/lib/discovery";
import { adminLogin, homeOf, roleOf, type Role } from "@/lib/roles";

// Each role only sees links to its own pages.
function useRole() {
  const { user } = useCatalog();
  const path = usePathname();
  if (user) return roleOf(user);
  // The server only shows the dashboard to administrators, so there is no need to wait.
  return path === "/admin" ? "admin" : "member";
}
export function Brand() {
  return (
    <Link className="brand" href={homeOf[useRole()]} aria-label="LetsGoo home">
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
      value={exploring ? filters : { city: "", area: "" }}
      onChange={(where) => {
        // Already there: the page follows the address without asking the server.
        if (exploring) window.history.pushState(null, "", exploreHref({ ...filters, ...where }));
        else router.push(exploreHref(where));
      }}
    />
  );
}
const links: Record<Role, { href: string; label: string }[]> = {
  admin: [{ href: "/admin", label: "Dashboard" }],
  business: [{ href: "/business", label: "My business" }],
  member: [
    { href: "/explore", label: "Explore" },
    { href: "/plan", label: "Plan" },
    { href: "/spin", label: "Spin" },
    { href: "/deals", label: "Deals" },
    { href: "/about", label: "About" },
  ],
};
export function Header() {
  const path = usePathname();
  const role = useRole();
  const { saved, user, notice, setNotice, catalogError, reload, loading } = useCatalog();
  // The administrators' sign-in page has no menu: nothing there is for visitors.
  const plain = path === adminLogin;
  const current = (href: string) => (path === href ? "page" : undefined);
  const savedLabel = saved.length ? `Saved places (${saved.length})` : "Saved places";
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
          {!plain && (
            <nav className="nav" aria-label="Main navigation">
              {links[role].map(({ href, label }) => (
                <Link key={href} href={href} aria-current={current(href)}>
                  {label}
                </Link>
              ))}
            </nav>
          )}
          <div className="header-actions">
            {role === "member" && !plain && (
              <Suspense fallback={<span className="area-select header-area">Casablanca</span>}>
                <HeaderArea />
              </Suspense>
            )}
            <ThemeToggle />
            {role === "member" && !plain && (
              <Link
                className="header-saved"
                href="/saved"
                aria-label={savedLabel}
                aria-current={current("/saved")}
              >
                <Heart size={22} />
                {saved.length > 0 && <span aria-hidden="true">{saved.length}</span>}
              </Link>
            )}
            {plain ? null : user ? (
              <Link
                className="header-account is-signed-in"
                href="/account"
                aria-label="Your account"
                aria-current={current("/account")}
              >
                <User size={18} />
                <span>Account</span>
              </Link>
            ) : (
              <SignInLink
                className="header-account"
                aria-label="Sign in"
                aria-current={current("/account")}
              >
                <User size={18} />
                <span>Sign in</span>
              </SignInLink>
            )}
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
          {notice === signInNotice && (
            <SignInLink className="notice-action" onClick={() => setNotice("")}>
              Sign in
            </SignInLink>
          )}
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
type Tab = { href: string; label: string; Icon: LucideIcon; match: string[] };
const profile: Tab = { href: "/account", label: "Profile", Icon: User, match: ["/account"] };
const tabs: Record<Role, Tab[]> = {
  admin: [
    { href: "/admin", label: "Dashboard", Icon: LayoutDashboard, match: ["/admin"] },
    profile,
  ],
  business: [
    { href: "/business", label: "My business", Icon: Store, match: ["/business"] },
    profile,
  ],
  member: [
    { href: "/", label: "Explore", Icon: House, match: ["/", "/explore"] },
    { href: "/plan", label: "Plan", Icon: Compass, match: ["/plan", "/spin"] },
    { href: "/saved", label: "Saved", Icon: Heart, match: ["/saved"] },
    { href: "/deals", label: "Deals", Icon: Tag, match: ["/deals"] },
    profile,
  ],
};
export function TabBar() {
  const path = usePathname();
  const role = useRole();
  // Place pages show their own action bar in this spot.
  if (path.startsWith("/places/") || path === adminLogin) return null;
  return (
    <nav className="tab-bar" aria-label="Mobile navigation">
      {tabs[role].map(({ href, label, Icon, match }) => {
        const active = match.includes(path);
        return (
          <Link
            key={href}
            href={href}
            className={active ? "active" : undefined}
            aria-current={path === href ? "page" : undefined}
          >
            {/* A filled compass would lose its needle. */}
            <Icon size={23} fill={active && Icon !== Compass ? "currentColor" : "none"} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
export function Footer() {
  const role = useRole();
  return (
    <footer className="footer">
      <div className="footer-inner">
        <Brand />
        <p>Less searching. More exploring.</p>
        <nav className="footer-links" aria-label="More">
          {role !== "admin" && <Link href="/business">For businesses</Link>}
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </div>
    </footer>
  );
}
