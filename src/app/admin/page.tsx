"use client";
import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Compass,
  LayoutDashboard,
  Map,
  MapPin,
  MessageSquare,
  Shapes,
  Store,
  Tag,
  Users as UsersIcon,
} from "lucide-react";
import { adminHref, migrationFile, reviewsMigrationFile } from "@/lib/admin";
import { useCatalog } from "@/components/catalog-provider";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { SignInLink } from "@/components/sign-in-link";
import { Button } from "@/components/ui/button";
import { Categories } from "@/components/admin/categories";
import { Deals } from "@/components/admin/deals";
import { Locations } from "@/components/admin/locations";
import { Overview } from "@/components/admin/overview";
import { Owners } from "@/components/admin/owners";
import { Places } from "@/components/admin/places";
import { Reviews } from "@/components/admin/reviews";
import { Users } from "@/components/admin/users";
import { useDirectory } from "@/components/admin/use-directory";
import "./dashboard.css";

const sections = [
  { key: "overview", label: "Overview", Icon: LayoutDashboard },
  { key: "places", label: "Places", Icon: MapPin },
  { key: "deals", label: "Deals", Icon: Tag },
  { key: "reviews", label: "Reviews", Icon: MessageSquare },
  { key: "owners", label: "Place owners", Icon: Store },
  { key: "users", label: "Users", Icon: UsersIcon },
  { key: "categories", label: "Categories", Icon: Shapes },
  { key: "locations", label: "Locations", Icon: Map },
];

export default function Admin() {
  return (
    <Suspense fallback={<LoadingSkeleton label="Loading dashboard" />}>
      <Gate />
    </Suspense>
  );
}
function Gate() {
  const { admin, user, authLoading, accountError, retryAccount } = useCatalog();
  if (authLoading)
    return (
      <main id="main" className="page empty-state">
        <h1>Dashboard</h1>
        <p role="status">Checking your administrator access…</p>
      </main>
    );
  if (!user)
    return (
      <main id="main" className="page empty-state">
        <h1>Dashboard</h1>
        <p>Sign in with an administrator account to continue.</p>
        <SignInLink className="button button-primary">Sign in</SignInLink>
      </main>
    );
  if (!admin && accountError)
    return (
      <main id="main" className="page empty-state">
        <h1>Could not check administrator access</h1>
        <p role="alert">{accountError}</p>
        <Button onClick={() => void retryAccount()}>Try again</Button>
      </main>
    );
  if (!admin)
    return (
      <main id="main" className="page empty-state">
        <h1>Admin access required</h1>
        <p>
          This account can’t manage the catalog. The setup guide explains how to
          grant access in Supabase.
        </p>
        <Link href="/">Back to discovery</Link>
      </main>
    );
  return <Dashboard userId={user.id} />;
}
function Dashboard({ userId }: { userId: string }) {
  const params = useSearchParams();
  const { places, deskLoading, loadDesk, catalog } = useCatalog();
  useEffect(() => void loadDesk(), [loadDesk]);
  const directory = useDirectory(userId);
  const current =
    sections.find(({ key }) => key === params.get("section")) ?? sections[0];
  // On phones the sections scroll sideways; keep the open one in view.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const tab = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (tab)
      nav.current!.scrollLeft =
        tab.offsetLeft - (nav.current!.clientWidth - tab.offsetWidth) / 2;
  }, [current.key]);
  const edit = params.get("edit") ?? "";
  const placeId = params.get("place") ?? "";
  const status = params.get("status") ?? "";
  const waiting = directory.status === "loading" || deskLoading;
  return (
    <main id="main" className="page admin-page city-desk">
      <aside className="desk-rail">
        <div className="desk-brand">
          <Compass size={26} aria-hidden="true" /> Dashboard
        </div>
        <nav ref={nav} className="desk-nav" aria-label="Dashboard sections">
          {sections.map(({ key, label, Icon }) => (
            <Link
              key={key}
              href={adminHref(key)}
              aria-current={key === current.key ? "page" : undefined}
            >
              <Icon size={18} aria-hidden="true" /> {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="desk-work">
        <h1>{current.label}</h1>
        {!directory.upgraded && (
          <p className="desk-alert" role="status">
            Owners, cities and the user list need a database update. Run{" "}
            <code>{migrationFile}</code> in the Supabase SQL editor, then reload
            this page.
          </p>
        )}
        {directory.upgraded && catalog && !catalog.moderated && (
          <p className="desk-alert" role="status">
            Review approval, reports and fast search need a database update. Run{" "}
            <code>{reviewsMigrationFile}</code> in the Supabase SQL editor, then
            reload this page.
          </p>
        )}
        {directory.status === "error" && (
          <div className="desk-alert" role="alert">
            <p>Couldn’t load categories, locations and owners.</p>
            <Button variant="outline" onClick={() => void directory.reload()}>
              Try again
            </Button>
          </div>
        )}
        {waiting ? (
          <LoadingSkeleton label="Loading dashboard" />
        ) : (
          <>
            {current.key === "overview" && (
              <Overview places={places} directory={directory} />
            )}
            {current.key === "places" && (
              <Places
                places={places}
                directory={directory}
                edit={edit}
                status={status}
              />
            )}
            {current.key === "deals" && (
              <Deals
                places={places}
                edit={edit}
                placeId={placeId}
                status={status}
              />
            )}
            {current.key === "reviews" && (
              <Reviews places={places} placeId={placeId} status={status} />
            )}
            {current.key === "owners" && directory.upgraded && (
              <Owners places={places} directory={directory} edit={edit} />
            )}
            {current.key === "users" && <Users />}
            {current.key === "categories" && (
              <Categories places={places} directory={directory} />
            )}
            {current.key === "locations" && (
              <Locations places={places} directory={directory} />
            )}
          </>
        )}
      </div>
    </main>
  );
}
