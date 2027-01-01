"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { adminHref, plural, type PlaceRequest } from "@/lib/admin";
import { send } from "@/lib/api";
import { explain, isComplete } from "@/lib/business";
import type { Place } from "@/lib/data";
import { matches } from "@/lib/discovery";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { Button } from "@/components/ui/button";
import { ConfirmButton, SearchBox, Status, useAction } from "./parts";
import { RequestProfile } from "./request-profile";
import type { Directory } from "./use-directory";

const statuses = {
  pending: { label: "To answer", tone: "warn" },
  approved: { label: "Approved", tone: "on" },
  refused: { label: "Refused", tone: "off" },
} as const;

export function Requests({
  places,
  directory,
  status,
}: {
  places: Place[];
  directory: Directory;
  status: string;
}) {
  const { reload } = useCatalog();
  const router = useRouter();
  const act = useAction(explain);
  const [search, setSearch] = useState("");
  const [refusing, setRefusing] = useState("");
  const { requests, owners } = directory;
  const placeOf = (request: PlaceRequest) => places.find((p) => p.id === request.place_id);
  const nameOf = (request: PlaceRequest) =>
    placeOf(request)?.name ?? request.proposal?.name ?? "Removed place";
  const shown = requests.filter(
    (r) =>
      (!status || r.status === status) &&
      matches(search, nameOf(r), r.business_name, r.email, r.phone),
  );
  async function answer(request: PlaceRequest, decision: object, done: string) {
    const saved = await act(send("PATCH", `/admin/requests/${request.id}`, decision), done);
    // Someone else may have answered it meanwhile, so show the latest either way.
    await Promise.all([directory.reload(), reload()]);
    return saved;
  }
  return (
    <section className="desk-panel">
      <div className="desk-tools">
        <SearchBox label="Search requests" value={search} onChange={setSearch} />
        <Dropdown
          aria-label="Status"
          value={status}
          onChange={(e) =>
            router.replace(adminHref("requests", { status: e.target.value }), { scroll: false })
          }
        >
          <option value="">Any status</option>
          {Object.entries(statuses).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Dropdown>
      </div>
      <p className="desk-count" role="status">
        {plural(shown.length, "request")}
      </p>
      <div className="desk-rows">
        {shown.map((r) => {
          const place = placeOf(r);
          const name = nameOf(r);
          const owner = owners.find((o) => o.id === place?.owner_id);
          return (
            <article className="desk-row" key={r.id}>
              <div className="desk-row-main">
                <h3>
                  {place ? (
                    <Link href={adminHref("places", { edit: place.id })}>{name}</Link>
                  ) : (
                    name
                  )}{" "}
                  <Status tone={statuses[r.status].tone}>{statuses[r.status].label}</Status>{" "}
                  {r.proposal && <Status tone="off">New place</Status>}
                </h3>
                {r.proposal && (
                  <p>
                    {r.proposal.category} · {r.proposal.neighborhood}, {r.proposal.city} ·{" "}
                    {r.proposal.address}
                  </p>
                )}
                <p>
                  {r.business_name} · <a href={`mailto:${r.email}`}>{r.email}</a> ·{" "}
                  <a href={`tel:${r.phone.replace(/[^+\d]/g, "")}`}>{r.phone}</a> ·{" "}
                  {new Date(r.created_at).toLocaleDateString("en-GB")}
                </p>
                {r.proof && <p className="desk-quote">{r.proof}</p>}
                {r.proposal && (
                  <RequestProfile proposal={r.proposal} open={r.status === "pending"} />
                )}
                {r.status === "pending" && owner && <p>Owner today: {owner.name}</p>}
                {r.answer && <p>Your answer: {r.answer}</p>}
              </div>
              {r.status === "pending" && refusing !== r.id && (
                <div className="desk-row-actions">
                  <ConfirmButton
                    icon={<Check size={16} />}
                    label="Approve"
                    name={`the request for ${name}`}
                    question={`Let ${r.business_name} manage ${name}?`}
                    detail={
                      !r.proposal
                        ? "Check who they are first. Their changes show to visitors straight away."
                        : isComplete(r.proposal)
                          ? "Check the profile first. Their page goes online and appears in search straight away."
                          : "This profile isn’t complete, so the page starts as a draft. They complete it, then you publish it."
                    }
                    confirm="Approve"
                    onConfirm={() =>
                      answer(r, { status: "approved" }, `${r.business_name} now manages ${name}.`)
                    }
                  />
                  <Button
                    variant="ghost"
                    aria-label={`Refuse the request for ${name}`}
                    onClick={() => setRefusing(r.id)}
                  >
                    <X size={16} aria-hidden="true" /> Refuse
                  </Button>
                </div>
              )}
              {refusing === r.id && r.status === "pending" && (
                <RefuseForm
                  name={name}
                  onCancel={() => setRefusing("")}
                  onRefuse={async (reason) => {
                    if (await answer(r, { status: "refused", answer: reason }, "Request refused."))
                      setRefusing("");
                  }}
                />
              )}
            </article>
          );
        })}
      </div>
      {!shown.length && (
        <p className="desk-empty">
          {requests.length
            ? "No requests match."
            : "No requests yet. They appear when a business asks to manage its place."}
        </p>
      )}
    </section>
  );
}

function RefuseForm({
  name,
  onRefuse,
  onCancel,
}: {
  name: string;
  onRefuse: (reason: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="desk-rename"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onRefuse(reason);
        setBusy(false);
      }}
    >
      <input
        autoFocus
        required
        maxLength={1000}
        aria-label={`Why you refuse the request for ${name}`}
        placeholder="Why? We email this to them."
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <Button disabled={busy}>{busy ? "Sending…" : "Refuse"}</Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  );
}
