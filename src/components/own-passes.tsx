"use client";
import Link from "next/link";
import { QrCode as QrIcon, X } from "lucide-react";
import { send } from "@/lib/api";
import { moneyText } from "@/lib/booking";
import { explain } from "@/lib/business";
import { passText, ticketPath, type OwnPass } from "@/lib/ticket";
import { ConfirmButton, useAction } from "./admin/parts";
import { LoadProblem } from "./loading-skeleton";
import { stateText } from "./ticket-view";
import { useLoad } from "./use-load";
import "./booking.css";

export function OwnPasses() {
  const { data, failed, reload } = useLoad<OwnPass[]>("/me/passes");
  const act = useAction(explain);
  if (failed && !data)
    return (
      <section>
        <h2>Your passes</h2>
        <LoadProblem what="your passes" onRetry={() => void reload()} />
      </section>
    );
  if (!data?.length) return null;
  const ended = (pass: OwnPass) => !["ready", "waiting"].includes(pass.state);
  const row = (pass: OwnPass) => {
    const { label, tone } = stateText(pass);
    return (
      <li key={pass.id}>
        <h3>
          {pass.place.slug ? (
            <Link href={`/places/${pass.place.slug}`}>{pass.place.name}</Link>
          ) : (
            pass.place.name
          )}
        </h3>
        <span className={`own-status ${tone}`}>{label}</span>
        <p>
          <strong>{pass.title}</strong>
          {pass.state === "waiting" && ` · ${moneyText(pass.price)} at the venue`}
        </p>
        <p>{passText(pass)}</p>
        {pass.state === "cancelled" && pass.cancelled_by === "business" && (
          <p>The venue cancelled: {pass.cancel_reason}</p>
        )}
        {!ended(pass) && (
          <div className="own-actions">
            <Link
              className="button button-outline"
              href={ticketPath(pass.code)}
              aria-label={`Show my pass for ${pass.place.name}`}
            >
              <QrIcon size={17} aria-hidden="true" /> Show my pass
            </Link>
            {pass.state === "waiting" && (
              <ConfirmButton
                icon={<X size={16} aria-hidden="true" />}
                label="Cancel"
                name={`your pass for ${pass.place.name}`}
                question={`Cancel your pass for ${pass.place.name}?`}
                detail="You haven’t paid for it yet."
                confirm="Cancel my pass"
                keep="Keep it"
                danger
                onConfirm={async () => {
                  await act(send("POST", `/passes/${pass.id}/cancel`), "Pass cancelled.");
                  await reload();
                }}
              />
            )}
          </div>
        )}
      </li>
    );
  };
  const current = data.filter((pass) => !ended(pass));
  const old = data.filter(ended);
  return (
    <section aria-labelledby="own-passes">
      <h2 id="own-passes">Your passes</h2>
      {current.length > 0 && <ul className="own-bookings">{current.map(row)}</ul>}
      {old.length > 0 && (
        <details className="past-bookings">
          <summary>Used and expired passes</summary>
          <ul className="own-bookings">{old.map(row)}</ul>
        </details>
      )}
    </section>
  );
}
