"use client";
import { useState } from "react";
import type { Owner, PremiumChange } from "@/lib/admin";
import { dayText, moneyText } from "@/lib/booking";
import { isPremium } from "@/lib/business";
import { DatePicker } from "@/components/date-picker";
import { LoadProblem } from "@/components/loading-skeleton";
import { Button } from "@/components/ui/button";
import { useLoad } from "@/components/use-load";

// Switches premium on until a day, moves that day, or switches it off.
export function PremiumForm({
  owner,
  onSave,
  onCancel,
}: {
  owner: Owner;
  onSave: (change: Pick<PremiumChange, "until" | "paid">) => Promise<void>;
  onCancel: () => void;
}) {
  const premium = isPremium(owner.premium_until);
  const [until, setUntil] = useState((premium && owner.premium_until) || "");
  const [paid, setPaid] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(change: Pick<PremiumChange, "until" | "paid">) {
    setBusy(true);
    await onSave(change);
    setBusy(false);
  }
  return (
    <div className="premium-panel">
      <form
        className="admin-form"
        aria-label={`Premium for ${owner.name}`}
        onSubmit={(e) => {
          e.preventDefault();
          void save({ until, paid: Number(paid) });
        }}
      >
        <DatePicker label="Last day of premium" value={until} onChange={setUntil} />
        <label>
          Amount paid (MAD, 0 if free)
          <input
            required
            type="number"
            min="0"
            max="1000000"
            step="0.01"
            value={paid}
            onChange={(e) => setPaid(e.target.value)}
          />
        </label>
        <div className="actions">
          <Button disabled={busy || !until}>{busy ? "Saving…" : "Save"}</Button>
          {premium && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void save({ until: null, paid: null })}
            >
              Turn off premium
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
      <History ownerId={owner.id} />
    </div>
  );
}

function History({ ownerId }: { ownerId: string }) {
  const { data, failed, reload } = useLoad<PremiumChange[]>(`/admin/owners/${ownerId}/premium`);
  return (
    <section aria-label="Premium history">
      <h4>History</h4>
      {failed ? (
        <LoadProblem what="the history" onRetry={() => void reload()} />
      ) : !data ? (
        <p role="status">Loading…</p>
      ) : data.length ? (
        <ul className="premium-history">
          {data.map((change) => (
            <li key={change.id}>
              <strong>
                {change.until ? `On until ${dayText(change.until)}` : "Switched off"}
                {change.paid !== null && ` · ${moneyText(change.paid)}`}
              </strong>
              <span>
                {new Date(change.created_at).toLocaleDateString("en-GB", {
                  timeZone: "Africa/Casablanca",
                })}{" "}
                by {change.changed_by ?? "a former administrator"}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>Never premium so far.</p>
      )}
    </section>
  );
}
