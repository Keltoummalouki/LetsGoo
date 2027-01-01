"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Compass, Dices, LayoutDashboard, LogOut, Plus, Star, Store } from "lucide-react";
import { hasPassword, type Account } from "@/lib/account";
import type { ReviewStatus } from "@/lib/data";
import { emptyFilters, exploreHref } from "@/lib/discovery";
import { adminLogin, roleOf } from "@/lib/roles";
import { signOut } from "@/lib/sign-in";
import { useCatalog, useCatalogData } from "./catalog-provider";
import { DeleteAccount } from "./delete-account";
import { LoadProblem } from "./loading-skeleton";
import { CardSkeletons, PlaceCard } from "./place-card";
import { OwnBookings } from "./own-bookings";
import { OwnPasses } from "./own-passes";
import { SectionHeading } from "./section-heading";
import { Button } from "./ui/button";

// One row of cards on wide screens.
const shown = 3;

// Accounts opened with Google come with a name. The others only have an email.
const givenName = (user: Account) => user.name.trim().split(/\s+/)[0];

function Suggestions() {
  const { data, loading, failed, retry } = useCatalogData("account-ideas", (catalog) =>
    catalog.search({ ...emptyFilters, sort: "popular" }, 1, { size: shown }),
  );
  return (
    <section aria-labelledby="shortlist">
      <SectionHeading id="shortlist" title="Start your shortlist" href={exploreHref()} />
      <p className="account-lead">Tap a heart and the place is kept here for you.</p>
      {failed ? (
        <LoadProblem what="these places" onRetry={retry} />
      ) : (
        <div className="place-grid account-cards">
          {loading && !data ? (
            <CardSkeletons count={shown} />
          ) : (
            data?.items.map((place) => <PlaceCard key={place.id} place={place} />)
          )}
        </div>
      )}
    </section>
  );
}

function Shortlist() {
  const { saved, savedLoading } = useCatalog();
  const { data, loading, failed, retry } = useCatalogData(
    `saved:${[...saved].sort().join()}`,
    (catalog) => catalog.cards(saved),
  );
  if (!savedLoading && !saved.length) return <Suggestions />;
  const list = (data ?? []).filter((place) => saved.includes(place.id));
  return (
    <section aria-labelledby="shortlist">
      <SectionHeading id="shortlist" title="Your shortlist" href="/saved" />
      {failed ? (
        <LoadProblem what="your saved places" onRetry={retry} />
      ) : (
        <div className="place-grid account-cards">
          {savedLoading || (loading && !list.length) ? (
            <CardSkeletons count={shown} />
          ) : (
            <>
              {list.slice(0, shown).map((place) => (
                <PlaceCard key={place.id} place={place} />
              ))}
              {list.length < shown && (
                <Link className="add-place" href="/explore">
                  <Plus size={26} aria-hidden="true" />
                  Find another place
                </Link>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

const statuses: Record<ReviewStatus, { label: string; tone: string }> = {
  pending: { label: "Waiting for approval", tone: "tone-yellow" },
  published: { label: "Published", tone: "tone-green" },
  hidden: { label: "Hidden by our team", tone: "tone-rose" },
};
function OwnReviews({ userId }: { userId: string }) {
  const { data, loading, failed, retry } = useCatalogData(`reviews-by:${userId}`, (catalog) =>
    catalog.ownReviews(),
  );
  return (
    <section aria-labelledby="own-reviews">
      <h2 id="own-reviews">Your latest reviews</h2>
      {failed ? (
        <LoadProblem what="your reviews" onRetry={retry} />
      ) : loading && !data ? (
        <p className="account-lead" role="status">
          Loading your reviews…
        </p>
      ) : data?.length ? (
        <ul className="own-reviews">
          {data.map(({ review, place }) => {
            const { label, tone } = statuses[review.status ?? "published"];
            return (
              <li key={review.id}>
                <h3>
                  <Link href={`/places/${place.slug}#reviews`}>{place.name}</Link>
                </h3>
                <span className={`own-status ${tone}`}>{label}</span>
                <span
                  className="review-stars"
                  role="img"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} size={16} fill={n <= review.rating ? "currentColor" : "none"} />
                  ))}
                </span>
                <p>{review.body}</p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="account-lead">
          Been somewhere good? Open its page and share what’s worth knowing.
        </p>
      )}
    </section>
  );
}

export function AccountHome({
  user,
  deleting,
  children,
}: {
  user: Account;
  // Google has just confirmed that this person wants their account deleted.
  deleting: boolean;
  // Messages about what just happened.
  children?: ReactNode;
}) {
  const { admin, authLoading, accountError, retryAccount, setNotice, signedOut } = useCatalog();
  const router = useRouter();
  const name = givenName(user);
  const withPassword = hasPassword(user);
  const role = roleOf(user);
  return (
    <main id="main" className="page account-home">
      <header className="account-hello">
        <span className="account-avatar" aria-hidden="true">
          {(name || user.email)[0].toUpperCase()}
        </span>
        <div>
          <h1>{name ? `Hi, ${name}.` : "You’re in."}</h1>
          <p>Where to next?</p>
        </div>
        {role === "business" && (
          <Link className="button button-outline" href="/business">
            <Store size={18} aria-hidden="true" /> My business
          </Link>
        )}
        {admin && (
          <Link className="button button-outline" href="/admin">
            <LayoutDashboard size={18} aria-hidden="true" /> Manage the catalog
          </Link>
        )}
      </header>
      {children}
      {accountError && (
        <div className="form-message is-error account-problem">
          <p role="alert">{accountError}</p>
          <Button variant="outline" onClick={() => void retryAccount()}>
            Try again
          </Button>
        </div>
      )}
      <div className="account-columns">
        <div className="account-main">
          <OwnBookings key={user.id} />
          <OwnPasses key={`passes-${user.id}`} />
          {role === "member" && !accountError && <Shortlist />}
          <OwnReviews userId={user.id} />
        </div>
        <aside className="account-side">
          {role === "member" && (
            <section aria-labelledby="ideas">
              <h2 id="ideas">Need an idea?</h2>
              <div className="helpers">
                <Link className="helper tone-violet" href="/plan">
                  <Compass size={26} aria-hidden="true" />
                  <strong>Get 3 ideas</strong>
                  <span>Answer a few quick questions.</span>
                </Link>
                <Link className="helper tone-orange" href="/spin">
                  <Dices size={26} aria-hidden="true" />
                  <strong>Spin the wheel</strong>
                  <span>Let luck choose the place.</span>
                </Link>
              </div>
            </section>
          )}
          <section className="account-details" aria-labelledby="details">
            <h2 id="details">Account details</h2>
            <dl>
              <div>
                <dt>Email</dt>
                <dd>{user.email}</dd>
              </div>
              <div>
                <dt>You sign in with</dt>
                <dd>
                  {!withPassword
                    ? "Google"
                    : user.providers.includes("google")
                      ? "Google or your password"
                      : "Email and password"}
                </dd>
              </div>
              <div>
                <dt>Member since</dt>
                <dd>
                  {new Date(user.created_at).toLocaleDateString("en-GB", {
                    month: "long",
                    year: "numeric",
                  })}
                </dd>
              </div>
            </dl>
            <Button
              variant="outline"
              onClick={async () => {
                const problem = await signOut();
                if (problem) {
                  setNotice(problem);
                  return;
                }
                signedOut();
                // Forget the pages kept for this role, redirects included.
                router.refresh();
                if (admin) router.replace(adminLogin);
              }}
            >
              <LogOut size={17} aria-hidden="true" /> Sign out
            </Button>
            {admin ? (
              <small>
                To delete an administrator account, ask another administrator to remove its access
                first.
              </small>
            ) : (
              !authLoading &&
              !accountError && (
                <DeleteAccount
                  key={user.id}
                  id={user.id}
                  email={user.email}
                  withGoogle={!withPassword}
                  confirmed={deleting}
                  business={user.business}
                />
              )
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
