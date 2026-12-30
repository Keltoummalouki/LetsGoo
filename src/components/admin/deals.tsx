"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { adminHref, dealState, plural } from "@/lib/admin";
import { matches } from "@/lib/discovery";
import type { Deal, Place } from "@/lib/data";
import { scheduleText, week } from "@/lib/deal-schedule";
import { supabase } from "@/lib/supabase";
import { useCatalog } from "@/components/catalog-provider";
import { DatePicker } from "@/components/date-picker";
import { Dropdown } from "@/components/dropdown";
import { Button } from "@/components/ui/button";
import { ConfirmButton, SearchBox, Status, useAction } from "./parts";

const stateLabels = {
  live: { label: "Live", tone: "on" },
  scheduled: { label: "Scheduled", tone: "warn" },
  ended: { label: "Ended", tone: "off" },
} as const;

function DealForm({
  deal,
  places,
  placeId,
}: {
  deal?: Deal;
  places: Place[];
  placeId: string;
}) {
  const { reload } = useCatalog();
  const router = useRouter();
  const act = useAction();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    place_id: deal?.place_id ?? placeId,
    title: deal?.title ?? "",
    description: deal?.description ?? "",
    conditions: deal?.conditions ?? "",
    starts_on: deal?.starts_on ?? "",
    expires_at: deal?.expires_at ?? "",
    min_members: deal?.min_members ?? (null as number | null),
    weekdays: deal?.weekdays ?? (null as number[] | null),
  });
  const change = (part: Partial<typeof form>) =>
    setForm((f) => ({ ...f, ...part }));
  const back = adminHref("deals", { place: placeId });
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.starts_on || !form.expires_at || form.starts_on > form.expires_at)
      return setError("Choose a start date and an end date on or after it.");
    if (form.weekdays?.length === 0)
      return setError("Select at least one weekday.");
    setError("");
    setBusy(true);
    const table = supabase!.from("deals");
    const saved = await act(
      deal ? table.update(form).eq("id", deal.id) : table.insert(form),
      "Deal saved.",
    );
    if (saved) {
      await reload();
      router.push(back);
    } else setBusy(false);
  }
  return (
    <form className="admin-form desk-panel" onSubmit={save}>
      <h2>{deal ? "Edit deal" : "Add a deal"}</h2>
      <div className="form-grid">
        <label>
          Place
          <Dropdown
            required
            value={form.place_id}
            onChange={(e) => change({ place_id: e.target.value })}
          >
            <option value="">Choose a place</option>
            {places.map((p) => (
              <option value={p.id} key={p.id}>
                {p.name}
              </option>
            ))}
          </Dropdown>
        </label>
        <label>
          Title
          <input
            required
            placeholder="e.g. 20% off on weekdays"
            value={form.title}
            onChange={(e) => change({ title: e.target.value })}
          />
        </label>
        <label>
          Description
          <input
            required
            value={form.description}
            onChange={(e) => change({ description: e.target.value })}
          />
        </label>
        <label>
          Conditions (optional)
          <input
            value={form.conditions}
            onChange={(e) => change({ conditions: e.target.value })}
          />
        </label>
        <DatePicker
          label="Start date"
          value={form.starts_on}
          onChange={(starts_on) => change({ starts_on })}
        />
        <DatePicker
          label="End date"
          value={form.expires_at}
          onChange={(expires_at) => change({ expires_at })}
        />
      </div>
      <fieldset>
        <legend>Who and when</legend>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={form.min_members !== null}
            onChange={(e) =>
              change({ min_members: e.target.checked ? 2 : null })
            }
          />
          Minimum group size
        </label>
        {form.min_members !== null && (
          <label>
            Number of people
            <input
              type="number"
              min="1"
              step="1"
              required
              value={form.min_members || ""}
              onChange={(e) => change({ min_members: Number(e.target.value) })}
            />
          </label>
        )}
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={form.weekdays !== null}
            onChange={(e) =>
              change({
                weekdays: e.target.checked ? [1, 2, 3, 4, 5, 6, 7] : null,
              })
            }
          />
          Only on some weekdays
        </label>
        {form.weekdays &&
          week.map((day, i) => (
            <label key={day} className="checkbox-label">
              <input
                type="checkbox"
                checked={form.weekdays!.includes(i + 1)}
                onChange={(e) =>
                  change({
                    weekdays: e.target.checked
                      ? [...form.weekdays!, i + 1].sort()
                      : form.weekdays!.filter((n) => n !== i + 1),
                  })
                }
              />
              {day}
            </label>
          ))}
      </fieldset>
      {error && (
        <p role="alert" className="desk-alert">
          {error}
        </p>
      )}
      <div className="actions">
        <Button disabled={busy}>{busy ? "Saving…" : "Save deal"}</Button>
        <Link className="button button-outline" href={back}>
          Cancel
        </Link>
      </div>
    </form>
  );
}

export function Deals({
  places,
  edit,
  placeId,
  status,
}: {
  places: Place[];
  edit: string;
  placeId: string;
  status: string;
}) {
  const { deals, reload } = useCatalog();
  const router = useRouter();
  const act = useAction();
  const [search, setSearch] = useState("");
  const editing = deals.find((d) => d.id === edit);
  if (edit === "new" || editing)
    return (
      <DealForm key={edit} deal={editing} places={places} placeId={placeId} />
    );
  const filter = (part: { place?: string; status?: string }) =>
    router.replace(adminHref("deals", { place: placeId, status, ...part }), {
      scroll: false,
    });
  const shown = deals
    .filter(
      (d) =>
        (!placeId || d.place_id === placeId) &&
        (!status || dealState(d) === status) &&
        matches(
          search,
          d.title,
          d.description,
          places.find((p) => p.id === d.place_id)?.name,
        ),
    )
    .sort((a, b) => b.expires_at.localeCompare(a.expires_at));
  return (
    <section className="desk-panel">
      <div className="desk-tools">
        <SearchBox label="Search deals" value={search} onChange={setSearch} />
        <Dropdown
          aria-label="Place"
          value={placeId}
          onChange={(e) => filter({ place: e.target.value })}
        >
          <option value="">All places</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Dropdown>
        <Dropdown
          aria-label="Status"
          value={status}
          onChange={(e) => filter({ status: e.target.value })}
        >
          <option value="">Any status</option>
          {Object.entries(stateLabels).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Dropdown>
        <Link
          className="button button-primary"
          href={adminHref("deals", { edit: "new", place: placeId })}
        >
          <Plus size={17} aria-hidden="true" /> Add deal
        </Link>
      </div>
      <p className="desk-count" role="status">
        {plural(shown.length, "deal")}
      </p>
      <div className="desk-rows">
        {shown.map((d) => {
          const { label, tone } = stateLabels[dealState(d)];
          const place = places.find((p) => p.id === d.place_id);
          return (
            <article className="desk-row" key={d.id}>
              <div className="desk-row-main">
                <h3>
                  {d.title} <Status tone={tone}>{label}</Status>
                </h3>
                <p>{place?.name ?? "Removed place"}</p>
                <p>{scheduleText(d)}</p>
              </div>
              <div className="desk-row-actions">
                <Link
                  className="button button-ghost"
                  aria-label={`Edit ${d.title}`}
                  href={adminHref("deals", { edit: d.id, place: placeId })}
                >
                  <Pencil size={16} aria-hidden="true" /> Edit
                </Link>
                <ConfirmButton
                  icon={<Trash2 size={16} />}
                  label="Delete"
                  name={d.title}
                  question={`Delete “${d.title}”?`}
                  detail="It can’t be undone."
                  confirm="Delete deal"
                  danger
                  onConfirm={async () => {
                    if (
                      await act(
                        supabase!.from("deals").delete().eq("id", d.id),
                        "Deal deleted.",
                      )
                    )
                      await reload();
                  }}
                />
              </div>
            </article>
          );
        })}
      </div>
      {!shown.length && (
        <p className="desk-empty">
          {deals.length
            ? "No deals match."
            : "No deals yet. Add one and it appears on the home page while it is live."}
        </p>
      )}
    </section>
  );
}
