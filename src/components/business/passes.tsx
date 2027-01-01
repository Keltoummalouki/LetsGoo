"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pause, Pencil, Play, Plus, QrCode, Trash2, X } from "lucide-react";
import { send } from "@/lib/api";
import { moneyText } from "@/lib/booking";
import { businessHref, explain } from "@/lib/business";
import { changedValues, type Place } from "@/lib/data";
import { passText, planText, ticketPath, type OwnPlan, type PassRow } from "@/lib/ticket";
import { ConfirmButton, Status, useAction } from "@/components/admin/parts";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { LoadingSkeleton, LoadProblem } from "@/components/loading-skeleton";
import { PhoneField } from "@/components/phone-field";
import { stateText } from "@/components/ticket-view";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/use-confirm";
import { useLoad } from "@/components/use-load";
import "@/components/booking.css";

const listHref = businessHref({ section: "passes" });
export function Passes({
  places,
  editing,
  suspended,
}: {
  places: Place[];
  editing: string | null;
  suspended: boolean;
}) {
  const { reload: reloadCatalog } = useCatalog();
  const { data: plans, failed, reload } = useLoad<OwnPlan[]>("/business/pass-plans");
  const act = useAction(explain);
  // Visitors see the same passes on the place page.
  const refresh = async () => void (await Promise.all([reload(), reloadCatalog()]));
  if (!plans)
    return failed ? (
      <LoadProblem what="your passes" onRetry={() => void reload()} />
    ) : (
      <LoadingSkeleton label="Loading your passes" />
    );
  if (!places.length)
    return <p className="desk-panel">You can add passes once you manage a place.</p>;
  const plan = plans.find((p) => p.id === editing);
  if (!suspended && (plan || editing === "new"))
    return <PlanForm key={editing} places={places} plan={plan} onSaved={refresh} />;
  return (
    <>
      {!suspended && (
        <section className="desk-panel">
          <p>
            Day passes, monthly passes or ten-entry cards. People take one on your page, pay when
            they come, and you start it.
          </p>
          <Link
            className="button button-primary add-offer"
            href={businessHref({ section: "passes", plan: "new" })}
          >
            <Plus size={18} aria-hidden="true" /> Add a pass
          </Link>
          {plans.length > 0 && (
            <div className="desk-rows">
              {plans.map((p) => (
                <article className="desk-row" key={p.id}>
                  <div className="desk-row-main">
                    <h3>
                      {p.name}{" "}
                      <Status tone={p.active ? "on" : "off"}>
                        {p.active ? "On sale" : "Paused"}
                      </Status>
                    </h3>
                    <p>
                      {moneyText(p.price)} · {planText(p)}
                    </p>
                    <p>
                      {places.find((place) => place.id === p.place_id)?.name} · {p.sold} taken so
                      far
                    </p>
                  </div>
                  <div className="desk-row-actions">
                    <Link
                      className="button button-ghost"
                      aria-label={`Edit ${p.name}`}
                      href={businessHref({ section: "passes", plan: p.id })}
                    >
                      <Pencil size={16} aria-hidden="true" /> Edit
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      aria-label={`${p.active ? "Pause" : "Resume"} ${p.name}`}
                      onClick={async () => {
                        const done = p.active
                          ? "Paused. Passes already taken still work."
                          : "People can take it again.";
                        if (
                          await act(
                            send("PATCH", `/business/pass-plans/${p.id}`, { active: !p.active }),
                            done,
                          )
                        )
                          await refresh();
                      }}
                    >
                      {p.active ? (
                        <Pause size={16} aria-hidden="true" />
                      ) : (
                        <Play size={16} aria-hidden="true" />
                      )}{" "}
                      {p.active ? "Pause" : "Resume"}
                    </Button>
                    <ConfirmButton
                      icon={<Trash2 size={16} aria-hidden="true" />}
                      label="Delete"
                      name={p.name}
                      question={`Delete ${p.name}?`}
                      detail="It can’t be undone."
                      confirm="Delete"
                      danger
                      onConfirm={async () => {
                        if (
                          await act(send("DELETE", `/business/pass-plans/${p.id}`), "Pass deleted.")
                        )
                          await refresh();
                      }}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
      {(plans.length > 0 || suspended) && (
        <Holders plans={plans} suspended={suspended} onSold={reload} />
      )}
    </>
  );
}

const views = [
  { key: "active", label: "Active", none: "Nobody has an active pass." },
  { key: "waiting", label: "To be paid", none: "No passes waiting to be paid." },
  { key: "ended", label: "Ended", none: "No ended passes." },
];
function Holders({
  plans,
  suspended,
  onSold,
}: {
  plans: OwnPlan[];
  suspended: boolean;
  onSold: () => Promise<void>;
}) {
  const [view, setView] = useState(views[0]);
  const [selling, setSelling] = useState(false);
  const { data, loading, failed, reload } = useLoad<{ items: PassRow[]; more: boolean }>(
    `/business/passes?view=${view.key}`,
  );
  return (
    <section className="desk-panel" aria-labelledby="holders">
      <h2 id="holders">Who has a pass</h2>
      {!suspended &&
        (selling ? (
          <SellPass
            plans={plans}
            onClose={() => setSelling(false)}
            onSold={async () => {
              setView(views[0]);
              await Promise.all([reload(), onSold()]);
            }}
          />
        ) : (
          <Button className="add-offer" variant="outline" onClick={() => setSelling(true)}>
            <Plus size={18} aria-hidden="true" /> Sell a pass at the desk
          </Button>
        ))}
      <div className="booking-views holder-views" role="group" aria-label="Show">
        {views.map((v) => (
          <button
            key={v.key}
            type="button"
            aria-pressed={v.key === view.key}
            onClick={() => setView(v)}
          >
            {v.label}
          </button>
        ))}
      </div>
      {failed ? (
        <LoadProblem what="these passes" onRetry={() => void reload()} />
      ) : !data ? (
        <LoadingSkeleton label="Loading the passes" />
      ) : (
        <div aria-busy={loading}>
          {!data.items.length && <p className="desk-empty">{view.none}</p>}
          <div className="desk-rows">
            {data.items.map((pass) => (
              <Holder key={pass.id} pass={pass} suspended={suspended} onChange={reload} />
            ))}
          </div>
          {data.more && (
            <p>Only the latest 100 are shown. Scan a pass or type its code to find an older one.</p>
          )}
        </div>
      )}
    </section>
  );
}
function Holder({
  pass,
  suspended,
  onChange,
}: {
  pass: PassRow;
  suspended: boolean;
  onChange: () => Promise<void>;
}) {
  const ask = useConfirm();
  const act = useAction(explain);
  const name = pass.name || "Deleted account";
  const { label } = stateText(pass);
  const live = pass.state === "ready" || pass.state === "waiting";
  return (
    <article className="desk-row">
      <div className="desk-row-main">
        <h3>
          {name} {!live && <Status tone="off">{label}</Status>}
        </h3>
        <p>
          {pass.title} · {passText(pass)}
        </p>
        <p>
          Code <strong className="booking-code">{pass.code}</strong>
          {pass.phone && (
            <>
              {" · "}
              <a href={`tel:${pass.phone}`}>{pass.phone}</a>
            </>
          )}
        </p>
        {pass.cancel_reason && <p>Your reason: {pass.cancel_reason}</p>}
      </div>
      {live && (
        <div className="desk-row-actions">
          {pass.state === "waiting" && !suspended && (
            <ConfirmButton
              icon={<Play size={16} aria-hidden="true" />}
              label="Start"
              name={`the pass of ${name}`}
              question={`Has ${name} paid ${moneyText(pass.price)}?`}
              detail="The pass starts today."
              confirm="Yes, start it"
              onConfirm={async () => {
                await act(
                  send("POST", `/business/passes/${pass.id}/activate`),
                  "The pass is active.",
                );
                await onChange();
              }}
            />
          )}
          <Link
            className="button button-ghost"
            href={ticketPath(pass.code)}
            aria-label={`Show the QR code of ${name}`}
          >
            <QrCode size={16} aria-hidden="true" /> QR code
          </Link>
          <Button
            type="button"
            variant="ghost"
            aria-haspopup="dialog"
            aria-label={`Cancel the pass of ${name}`}
            onClick={() =>
              void ask({
                title: `Cancel the pass of ${name}?`,
                detail:
                  "It stops working now. If they paid, give them back what you owe. If they took it on LetsGoo, we email them your reason.",
                confirm: "Cancel the pass",
                cancel: "Keep it",
                danger: true,
                answer: "Your reason",
                run: async (reason) => {
                  if (!reason.trim()) return "Tell them why.";
                  await act(
                    send("POST", `/business/passes/${pass.id}/cancel`, { reason }),
                    "Pass cancelled.",
                  );
                  await onChange();
                },
              })
            }
          >
            <X size={16} aria-hidden="true" /> Cancel
          </Button>
        </div>
      )}
    </article>
  );
}
function SellPass({
  plans,
  onClose,
  onSold,
}: {
  plans: OwnPlan[];
  onClose: () => void;
  onSold: () => Promise<void>;
}) {
  const act = useAction(explain);
  const [form, setForm] = useState({ plan_id: plans[0].id, name: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [sold, setSold] = useState("");
  const plan = plans.find((p) => p.id === form.plan_id) ?? plans[0];
  return (
    <form
      className="admin-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const request = send<{ code: string }>("POST", "/business/passes", form);
        if (await act(request, "Pass sold. It works from today.")) {
          setSold((await request).data!.code);
          setForm({ ...form, name: "", phone: "" });
          await onSold();
        }
        setBusy(false);
      }}
    >
      <div className="form-grid">
        <label>
          Pass
          <Dropdown value={plan.id} onChange={(e) => setForm({ ...form, plan_id: e.target.value })}>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Dropdown>
        </label>
        <label>
          Their name
          <input
            required
            maxLength={80}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <PhoneField
          // Starts empty again after each sale.
          key={sold}
          label="Their phone number (optional)"
          value={form.phone}
          onChange={(phone) => setForm({ ...form, phone })}
        />
      </div>
      {sold && (
        <p className="form-message" role="status">
          Sold.{" "}
          <Link className="text-link" href={ticketPath(sold)}>
            Open its QR code
          </Link>{" "}
          and let them take a photo of it.
        </p>
      )}
      <div className="actions">
        <Button disabled={busy}>{busy ? "Saving…" : `They paid ${moneyText(plan.price)}`}</Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
      </div>
    </form>
  );
}

const lengths = [
  { days: 1, label: "One day" },
  { days: 7, label: "1 week" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 180, label: "180 days" },
  { days: 365, label: "1 year" },
];
type Draft = {
  place_id: string;
  name: string;
  description: string;
  price: string;
  entries: string | null;
  days: number;
};
const values = (draft: Draft) => ({
  name: draft.name.trim(),
  description: draft.description.trim(),
  price: Number(draft.price),
  entries: draft.entries === null ? null : Number(draft.entries),
  days: draft.days,
});
const draftOf = (plan: OwnPlan): Draft => ({
  ...plan,
  price: String(plan.price),
  entries: plan.entries === null ? null : String(plan.entries),
});
function PlanForm({
  places,
  plan,
  onSaved,
}: {
  places: Place[];
  plan?: OwnPlan;
  onSaved: () => Promise<void>;
}) {
  const router = useRouter();
  const { setNotice } = useCatalog();
  const act = useAction(explain);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Draft>(() =>
    plan
      ? draftOf(plan)
      : { place_id: places[0].id, name: "", description: "", price: "", entries: null, days: 1 },
  );
  const update = (part: Partial<Draft>) => setForm((before) => ({ ...before, ...part }));
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const changes = plan ? changedValues(values(draftOf(plan)), values(form)) : null;
    if (changes && !Object.keys(changes).length)
      return setNotice("You haven’t changed anything yet.");
    setBusy(true);
    const saved = await act(
      changes
        ? send("PATCH", `/business/pass-plans/${plan!.id}`, changes)
        : send("POST", "/business/pass-plans", { place_id: form.place_id, ...values(form) }),
      plan ? "Saved. Passes already taken stay as they were." : "Your pass is on sale.",
    );
    if (saved) {
      await onSaved();
      router.push(listHref);
    } else setBusy(false);
  }
  return (
    <form className="admin-form desk-panel offer-form" onSubmit={save}>
      <h2>{plan ? `Edit ${plan.name}` : "New pass"}</h2>
      <div className="form-grid">
        {!plan && places.length > 1 && (
          <label>
            Place
            <Dropdown value={form.place_id} onChange={(e) => update({ place_id: e.target.value })}>
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.name}
                </option>
              ))}
            </Dropdown>
          </label>
        )}
        <label>
          Name of the pass
          <input
            required
            maxLength={120}
            placeholder="e.g. Day pass, Ten entries, Monthly pass"
            value={form.name}
            onChange={(e) => update({ name: e.target.value })}
          />
        </label>
        <label>
          Price (MAD)
          <input
            required
            type="number"
            min={0}
            step="0.01"
            value={form.price}
            onChange={(e) => update({ price: e.target.value })}
          />
        </label>
      </div>
      <label>
        Description (optional)
        <textarea
          rows={3}
          maxLength={1000}
          placeholder="What it gives access to, who can use it…"
          value={form.description}
          onChange={(e) => update({ description: e.target.value })}
        />
      </label>
      <fieldset className="choices is-list">
        <legend>How many entries?</legend>
        {(
          [
            [true, "Unlimited", "Come and go as often as they like while it lasts"],
            [false, "A fixed number", "Like a ten-entry card. Each person who comes in uses one"],
          ] as const
        ).map(([unlimited, label, example]) => (
          <label key={label} className="choice">
            <input
              type="radio"
              name="entries"
              checked={(form.entries === null) === unlimited}
              onChange={() => update({ entries: unlimited ? null : "10" })}
            />
            <span>
              <strong>{label}</strong>
              <small>{example}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="form-grid">
        {form.entries !== null && (
          <label>
            Number of entries
            <input
              required
              type="number"
              min={1}
              max={1000}
              value={form.entries}
              onChange={(e) => update({ entries: e.target.value })}
            />
          </label>
        )}
        <label>
          It lasts, from the day they pay
          <Dropdown value={form.days} onChange={(e) => update({ days: Number(e.target.value) })}>
            {(lengths.some(({ days }) => days === form.days)
              ? lengths
              : [...lengths, { days: form.days, label: `${form.days} days` }]
            ).map(({ days, label }) => (
              <option key={days} value={days}>
                {label}
              </option>
            ))}
          </Dropdown>
        </label>
      </div>
      <div className="actions">
        <Button disabled={busy}>
          {busy ? "Saving…" : plan ? "Save changes" : "Save this pass"}
        </Button>
        <Link className="button button-outline" href={listHref}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
