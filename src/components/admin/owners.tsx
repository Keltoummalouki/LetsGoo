"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, Crown, Pencil, Plus, Trash2, UserCheck } from "lucide-react";
import { desk, adminHref, plural, premiumState, type Owner } from "@/lib/admin";
import { send } from "@/lib/api";
import { dayText } from "@/lib/booking";
import { matches } from "@/lib/discovery";
import type { Place } from "@/lib/data";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { PhoneField } from "@/components/phone-field";
import { PremiumStatus } from "@/components/premium-status";
import { Button } from "@/components/ui/button";
import { ConfirmButton, SearchBox, Status, useAction } from "./parts";
import { PremiumForm } from "./premium-form";
import type { Directory } from "./use-directory";

const list = desk("owners");
const premiumViews = {
  on: { label: "Premium now", states: ["on", "ending"] },
  ending: { label: "Ending soon", states: ["ending"] },
  ended: { label: "Premium ended", states: ["ended"] },
};
function OwnerForm({ owner, onSaved }: { owner?: Owner; onSaved: () => Promise<void> }) {
  const router = useRouter();
  const act = useAction();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: owner?.name ?? "",
    email: owner?.email ?? "",
    phone: owner?.phone ?? "",
    notes: owner?.notes ?? "",
  });
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  });
  return (
    <form
      className="admin-form desk-panel"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const values = {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone,
          notes: form.notes.trim(),
        };
        const saved = await act(
          owner ? list.update({ id: owner.id }, values) : list.create(values),
          owner ? "Owner saved." : "Owner added. Choose them on a place next.",
        );
        if (saved) {
          await onSaved();
          router.push(adminHref("owners"));
        } else setBusy(false);
      }}
    >
      <h2>{owner ? `Edit ${owner.name}` : "Add an owner"}</h2>
      <div className="form-grid">
        <label>
          Name or business
          <input required maxLength={120} {...field("name")} />
        </label>
        <label>
          Email (optional)
          <input type="email" maxLength={254} {...field("email")} />
        </label>
        <PhoneField
          label="Phone (optional)"
          value={form.phone}
          onChange={(phone) => setForm({ ...form, phone })}
        />
      </div>
      <label>
        Private notes (optional)
        <textarea maxLength={2000} {...field("notes")} />
      </label>
      <p className="muted">Only administrators can see owner details.</p>
      <div className="actions">
        <Button disabled={busy}>{busy ? "Saving…" : "Save owner"}</Button>
        <Link className="button button-outline" href={adminHref("owners")}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function Owners({
  places,
  directory,
  edit,
}: {
  places: Place[];
  directory: Directory;
  edit: string;
}) {
  const { reload } = useCatalog();
  const act = useAction();
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const [premium, setPremium] = useState<keyof typeof premiumViews | "">("");
  const [premiumFor, setPremiumFor] = useState("");
  const { owners } = directory;
  const editing = owners.find((owner) => owner.id === edit);
  if (edit === "new" || editing)
    return <OwnerForm key={edit} owner={editing} onSaved={directory.reload} />;
  const shown = owners.filter(
    (o) =>
      (!state || o.suspended === (state === "suspended")) &&
      (!premium || premiumViews[premium].states.includes(premiumState(o.premium_until))) &&
      matches(search, o.name, o.email, o.phone),
  );
  // Whoever has to renew first comes first.
  if (premium) shown.sort((a, b) => (a.premium_until ?? "").localeCompare(b.premium_until ?? ""));
  async function after(done: boolean) {
    if (done) await Promise.all([directory.reload(), reload()]);
  }
  return (
    <section className="desk-panel">
      <div className="desk-tools">
        <SearchBox label="Search owners" value={search} onChange={setSearch} />
        <Dropdown aria-label="Status" value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </Dropdown>
        <Dropdown
          aria-label="Premium"
          value={premium}
          onChange={(e) => setPremium(e.target.value as typeof premium)}
        >
          <option value="">Premium or not</option>
          {Object.entries(premiumViews).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Dropdown>
        <Link className="button button-primary" href={adminHref("owners", { edit: "new" })}>
          <Plus size={17} aria-hidden="true" /> Add owner
        </Link>
      </div>
      <p className="desk-count" role="status">
        {plural(shown.length, "owner")}
      </p>
      <div className="desk-rows">
        {shown.map((owner) => {
          const owned = places.filter((p) => p.owner_id === owner.id);
          return (
            <article className="desk-row" key={owner.id}>
              <div className="desk-row-main">
                <h3>
                  {owner.name}{" "}
                  <Status tone={owner.suspended ? "off" : "on"}>
                    {owner.suspended ? "Suspended" : "Active"}
                  </Status>{" "}
                  {owner.user_id && (
                    <>
                      <Status tone="on">Has an account</Status>{" "}
                      <PremiumStatus until={owner.premium_until} />{" "}
                      {owner.premium_until &&
                        owner.premium_reminded_for === owner.premium_until && (
                          <Status tone="warn">Reminder sent</Status>
                        )}
                    </>
                  )}
                </h3>
                <p>
                  {[owner.email, owner.phone].filter(Boolean).join(" · ") || "No contact details"}
                </p>
                <p>
                  {owned.length
                    ? owned.map((p, i) => (
                        <span key={p.id}>
                          {i > 0 && ", "}
                          <Link href={adminHref("places", { edit: p.id })}>{p.name}</Link>
                        </span>
                      ))
                    : "No places yet. Choose this owner when you edit a place."}
                </p>
              </div>
              <div className="desk-row-actions">
                <Link
                  className="button button-ghost"
                  aria-label={`Edit ${owner.name}`}
                  href={adminHref("owners", { edit: owner.id })}
                >
                  <Pencil size={16} aria-hidden="true" /> Edit
                </Link>
                {owner.user_id && (
                  <Button
                    variant="ghost"
                    aria-label={`Premium for ${owner.name}`}
                    aria-expanded={premiumFor === owner.id}
                    onClick={() => setPremiumFor(premiumFor === owner.id ? "" : owner.id)}
                  >
                    <Crown size={16} aria-hidden="true" /> Premium
                  </Button>
                )}
                <ConfirmButton
                  icon={owner.suspended ? <UserCheck size={16} /> : <Ban size={16} />}
                  label={owner.suspended ? "Reactivate" : "Suspend"}
                  name={owner.name}
                  question={
                    owner.suspended ? `Reactivate ${owner.name}?` : `Suspend ${owner.name}?`
                  }
                  detail={
                    owner.suspended
                      ? "Their published places come back online."
                      : `This hides ${owned.length ? plural(owned.length, "place") : "any place they are given"} from visitors, with its deals and reviews.`
                  }
                  confirm={owner.suspended ? "Reactivate" : "Suspend"}
                  onConfirm={async () =>
                    after(
                      await act(
                        list.update({ id: owner.id }, { suspended: !owner.suspended }),
                        owner.suspended
                          ? `${owner.name} is active again.`
                          : `${owner.name} is suspended.`,
                      ),
                    )
                  }
                />
                {!owned.length && (
                  <ConfirmButton
                    icon={<Trash2 size={16} />}
                    label="Delete"
                    name={owner.name}
                    question={`Delete ${owner.name}?`}
                    detail="This also deletes their contact details and premium history. It can’t be undone."
                    confirm="Delete owner"
                    danger
                    onConfirm={async () =>
                      after(await act(list.remove({ id: owner.id }), `${owner.name} deleted.`))
                    }
                  />
                )}
              </div>
              {premiumFor === owner.id && (
                <PremiumForm
                  owner={owner}
                  onCancel={() => setPremiumFor("")}
                  onSave={async (change) => {
                    const saved = await act(
                      send("PUT", `/admin/owners/${owner.id}/premium`, change),
                      change.until
                        ? `${owner.name} is premium until ${dayText(change.until)}.`
                        : `${owner.name} is no longer premium.`,
                    );
                    if (saved) setPremiumFor("");
                    await after(saved);
                  }}
                />
              )}
            </article>
          );
        })}
      </div>
      {!shown.length && (
        <p className="desk-empty">
          {owners.length
            ? "No owners match."
            : "No owners yet. Add the first person or business you work with."}
        </p>
      )}
    </section>
  );
}
