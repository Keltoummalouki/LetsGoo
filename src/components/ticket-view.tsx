"use client";
import Link from "next/link";
import { MapPin, Phone, ScanLine } from "lucide-react";
import { moneyText, peopleText, whenText } from "@/lib/booking";
import { businessHref } from "@/lib/business";
import { passText, ticketPath, type Ticket } from "@/lib/ticket";
import { useCatalog } from "./catalog-provider";
import { LoadingSkeleton, LoadProblem } from "./loading-skeleton";
import { QrCode } from "./qr-code";
import { useLoad } from "./use-load";

export function stateText({ state, kind }: Pick<Ticket, "state" | "kind">) {
  const texts = {
    ready: { label: kind === "pass" ? "Active" : "Confirmed", tone: "tone-green" },
    early: { label: "Confirmed", tone: "tone-green" },
    waiting: { label: "To pay at the venue", tone: "tone-yellow" },
    used: { label: kind === "pass" ? "Used up" : "Used", tone: "tone-ink" },
    over: { label: kind === "pass" ? "Expired" : "Past", tone: "tone-ink" },
    cancelled: { label: "Cancelled", tone: "tone-rose" },
  };
  return texts[state];
}

// Works without signing in, so it opens fast at the entrance.
export function TicketView({ code }: { code: string }) {
  const { user } = useCatalog();
  const { data: ticket, failed, reload } = useLoad<Ticket>(`/tickets/${code}`);
  if (!ticket)
    return (
      <main id="main" className="page">
        {failed ? (
          <>
            <h1>Ticket {code}</h1>
            <LoadProblem
              what="this ticket. Check that the link is complete"
              onRetry={() => void reload()}
            />
          </>
        ) : (
          <LoadingSkeleton label="Loading your ticket" />
        )}
      </main>
    );
  const { place } = ticket;
  const { label, tone } = stateText(ticket);
  const usable = ["ready", "early", "waiting"].includes(ticket.state);
  return (
    <main id="main" className="page ticket-page">
      <article className={usable ? "ticket" : "ticket is-spent"} aria-labelledby="ticket-title">
        <header>
          <span className={`own-status ${tone}`}>{label}</span>
          <h1 id="ticket-title">{ticket.title}</h1>
          <p>
            {place.slug ? <Link href={`/places/${place.slug}`}>{place.name}</Link> : place.name}
          </p>
        </header>
        {usable && (
          <QrCode
            text={window.location.origin + ticketPath(code)}
            label={`QR code of ticket ${code}`}
          />
        )}
        <p className="booking-code">{code}</p>
        <div className="ticket-facts">
          {ticket.when ? (
            <p>
              <strong>{whenText(ticket.when)}</strong> · {peopleText(ticket.people!)}
            </p>
          ) : (
            <p>
              <strong>{passText(ticket)}</strong>
            </p>
          )}
          {ticket.price > 0 &&
            (ticket.state === "waiting" || (ticket.kind === "booking" && usable)) && (
              <p>
                You pay {moneyText(ticket.price)} at the venue.
                {ticket.state === "waiting" && " It starts once they’ve been paid."}
              </p>
            )}
          {place.address && (
            <p>
              <MapPin size={17} aria-hidden="true" /> {place.address}
            </p>
          )}
          {place.phone && (
            <p>
              <Phone size={17} aria-hidden="true" />{" "}
              <a href={`tel:${place.phone}`}>{place.phone}</a>
            </p>
          )}
        </div>
        {usable && (
          <small>
            Show this at the entrance. No signal there? Take a screenshot now. Don’t share it:
            whoever shows it first gets in.
          </small>
        )}
        {user?.business && (
          <Link className="button button-outline" href={businessHref({ section: "scan", code })}>
            <ScanLine size={18} aria-hidden="true" /> Check this guest in
          </Link>
        )}
      </article>
    </main>
  );
}
