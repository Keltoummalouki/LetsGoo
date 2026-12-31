"use client";
import Link from "next/link";
import {
  ArrowRight,
  CircleCheck,
  MapPin,
  MessageSquare,
  Star,
  Store,
  Tag,
} from "lucide-react";
import { adminHref, dealState, plural } from "@/lib/admin";
import { changedByOwner, type Place } from "@/lib/data";
import { useCatalog } from "@/components/catalog-provider";
import type { Directory } from "./use-directory";

export function Overview({
  places,
  directory,
}: {
  places: Place[];
  directory: Directory;
}) {
  const { deals, reviews, reports } = useCatalog();
  const published = places.filter((p) => p.published).length;
  const live = deals.filter((d) => dealState(d) === "live").length;
  const suspended = directory.owners.filter((o) => o.suspended).length;
  const metrics = [
    {
      label: "Places",
      value: places.length,
      note: `${published} published`,
      section: "places",
      Icon: MapPin,
    },
    {
      label: "Live deals",
      value: live,
      note: `${deals.length} in total`,
      section: "deals",
      Icon: Tag,
    },
    {
      label: "Reviews",
      value: reviews.length,
      note: `${plural(new Set(reviews.map((r) => r.place_id)).size, "place")} reviewed`,
      section: "reviews",
      Icon: MessageSquare,
    },
    {
      label: "Owners",
      value: directory.owners.length,
      note: suspended ? `${suspended} suspended` : "None suspended",
      section: "owners",
      Icon: Store,
    },
  ];
  const count = (test: (p: Place) => boolean) => places.filter(test).length;
  const pending = reviews.filter((r) => r.status === "pending").length;
  const reported = new Set(reports.map((r) => r.review_id)).size;
  const reviewTasks = [
    { count: pending, text: "waiting for approval", status: "pending" },
    { count: reported, text: "reported by visitors", status: "reported" },
  ].filter((task) => task.count > 0);
  const waiting = directory.requests.filter((r) => r.status === "pending").length;
  const tasks = [
    {
      count: count(changedByOwner),
      text: "changed by their owner, to check",
      href: adminHref("places", { status: "owner-changed" }),
    },
    {
      count: count((p) => !p.image),
      text: "without a photo",
      href: adminHref("places", { status: "no-photo" }),
    },
    {
      count: count((p) => p.price === null),
      text: "without a confirmed price",
      href: adminHref("places", { status: "no-price" }),
    },
    {
      count: places.length - published,
      text: "still in draft",
      href: adminHref("places", { status: "draft" }),
    },
  ].filter((task) => task.count > 0);
  const ended = deals.filter((d) => dealState(d) === "ended").length;
  return (
    <>
      <div className="desk-metrics">
        {metrics.map(({ label, value, note, section, Icon }) => (
          <Link key={section} href={adminHref(section)}>
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{note}</small>
          </Link>
        ))}
      </div>
      <div className="desk-overview">
        <section className="desk-panel">
          <h2>To finish</h2>
          {tasks.length || reviewTasks.length || waiting || ended ? (
            <ul className="desk-tasks">
              {waiting > 0 && (
                <li>
                  <Link href={adminHref("requests", { status: "pending" })}>
                    <span>
                      <strong>{plural(waiting, "owner request")}</strong> to
                      answer
                    </span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                </li>
              )}
              {reviewTasks.map((task) => (
                <li key={task.status}>
                  <Link href={adminHref("reviews", { status: task.status })}>
                    <span>
                      <strong>{plural(task.count, "review")}</strong> {task.text}
                    </span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                </li>
              ))}
              {tasks.map((task) => (
                <li key={task.text}>
                  <Link href={task.href}>
                    <span>
                      <strong>{plural(task.count, "place")}</strong> {task.text}
                    </span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                </li>
              ))}
              {ended > 0 && (
                <li>
                  <Link href={adminHref("deals", { status: "ended" })}>
                    <span>
                      <strong>{plural(ended, "deal")}</strong> ended, to renew
                      or delete
                    </span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                </li>
              )}
            </ul>
          ) : (
            <p className="desk-empty">
              <CircleCheck size={18} aria-hidden="true" /> Every place is
              complete and published.
            </p>
          )}
        </section>
        <section className="desk-panel">
          <h2>Latest reviews</h2>
          {reviews.length ? (
            <ul className="desk-latest">
              {reviews.slice(0, 4).map((r) => (
                <li key={r.id}>
                  <strong>
                    {places.find((p) => p.id === r.place_id)?.name ??
                      "Removed place"}
                  </strong>
                  <span className="desk-stars">
                    <Star size={14} fill="currentColor" aria-hidden="true" />{" "}
                    {r.rating}/5
                  </span>
                  <p>{r.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="desk-empty">No reviews yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
