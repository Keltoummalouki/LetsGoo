"use client";
import { useState } from "react";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import { Dropdown } from "./dropdown";
import { WeeklyHours } from "./weekly-hours";
import { reservations, routes, type Mode, type Visit } from "@/lib/visit";
import type { Place } from "@/lib/data";

type Form = Omit<Place, "id">;
export function VisitEditor({
  form,
  update,
  brands,
  busy,
  uploadPhotos,
}: {
  form: Form;
  update: (key: keyof Form, value: unknown) => void;
  brands?: string[];
  busy: boolean;
  uploadPhotos: (files: File[]) => void;
}) {
  const visit = form.visit || {};
  const change = (part: Partial<Visit>) => update("visit", { ...visit, ...part });
  const [draft, setDraft] = useState("");
  const [country, setCountry] = useState<CountryCode>(
    () => parsePhoneNumberFromString(form.phone, "MA")?.country || "MA",
  );
  const tags = form.activities
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const parsed = parsePhoneNumberFromString(form.phone, country);
  const national =
    form.phone.startsWith("+") && parsed?.country === country && parsed.isValid()
      ? parsed.formatNational()
      : form.phone;
  function commit() {
    const combined = [...tags];
    for (const tag of draft
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)) {
      if (!combined.some((t) => t.toLowerCase() === tag.toLowerCase())) combined.push(tag);
    }
    update("activities", combined.join(", "));
    setDraft("");
  }
  function removeActivity(tag: string) {
    const prices = { ...visit.prices };
    delete prices[tag];
    update("activities", tags.filter((t) => t !== tag).join(", "));
    if (visit.prices) change({ prices });
  }
  function priceChange(tag: string, part: { from?: string; unit?: string }) {
    const prices = { ...visit.prices };
    const next = { ...(prices[tag] ?? { from: "" }), ...part };
    if (next.from || next.unit) prices[tag] = next;
    else delete prices[tag];
    change({ prices });
  }
  return (
    <div className="visit-editor">
      <fieldset>
        <legend>Activities</legend>
        <div className="tags">
          {tags.map((tag) => (
            <button
              type="button"
              key={tag}
              aria-label={"Remove " + tag}
              onClick={() => removeActivity(tag)}
            >
              {tag} ×
            </button>
          ))}
        </div>
        <label>
          Add an activity
          <input
            value={draft}
            placeholder="Type an activity and press Enter"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (!e.nativeEvent.isComposing && (e.key === "Enter" || e.key === ",")) {
                e.preventDefault();
                commit();
              }
            }}
          />
        </label>
        {tags.map((tag) => (
          <div className="visit-row" key={tag}>
            <label>
              {tag}: price from (MAD, optional)
              <input
                type="number"
                min="0"
                step="0.01"
                required={!!visit.prices?.[tag]?.unit}
                value={visit.prices?.[tag]?.from ?? ""}
                onChange={(e) => priceChange(tag, { from: e.target.value })}
              />
            </label>
            <label>
              {tag}: price note
              <input
                value={visit.prices?.[tag]?.unit ?? ""}
                placeholder="e.g. Per person, per game"
                onChange={(e) => priceChange(tag, { unit: e.target.value })}
              />
            </label>
          </div>
        ))}
      </fieldset>
      <fieldset>
        <legend>More photos</legend>
        {!!visit.photos?.length && (
          <div className="photo-list">
            {visit.photos.map((photo, i) => (
              <div key={photo}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt={"Extra photo " + (i + 1)} />
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => change({ photos: visit.photos?.filter((p) => p !== photo) })}
                >
                  Remove photo {i + 1}
                </button>
              </div>
            ))}
          </div>
        )}
        <label>
          Add photos · up to 4 MB each
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              uploadPhotos(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
        </label>
        <small>These appear after the cover photo on the place page.</small>
      </fieldset>
      <fieldset>
        <legend>Reservations</legend>
        <label>
          Reservation
          <Dropdown
            value={visit.reservation || ""}
            onChange={(e) =>
              change({ reservation: (e.target.value || undefined) as Visit["reservation"] })
            }
          >
            <option value="">Not specified</option>
            {reservations.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Dropdown>
        </label>
        <label>
          Booking link (optional)
          <input
            type="url"
            value={visit.bookingUrl || ""}
            onChange={(e) => change({ bookingUrl: e.target.value.trim() })}
          />
        </label>
        <small>With a link, the place page shows a “Check availability” button.</small>
      </fieldset>
      <fieldset>
        <legend>Weekly opening hours</legend>
        {!visit.schedule && form.hours && <p>Current hours: {form.hours}</p>}
        {!visit.schedule ? (
          <button
            type="button"
            className="button button-outline"
            onClick={() => change({ schedule: {} })}
          >
            Set weekly schedule
          </button>
        ) : (
          <WeeklyHours schedule={visit.schedule} onChange={(schedule) => change({ schedule })} />
        )}
      </fieldset>
      <fieldset>
        <legend>Parking</legend>
        {!visit.parking && form.parking && <p>Current details: {form.parking}</p>}
        <label>
          Availability
          <Dropdown
            value={visit.parking?.kind || ""}
            onChange={(e) =>
              change({ parking: { kind: e.target.value as NonNullable<Visit["parking"]>["kind"] } })
            }
          >
            <option disabled value="">
              Choose availability
            </option>
            {["Unknown", "Unavailable", "Free", "Paid"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Dropdown>
        </label>
        {visit.parking?.kind === "Paid" && (
          <>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={visit.parking.rate !== undefined}
                onChange={(e) =>
                  change({ parking: { kind: "Paid", rate: e.target.checked ? "" : undefined } })
                }
              />
              Hourly price known
            </label>
            {visit.parking.rate !== undefined && (
              <label>
                Price per hour (MAD)
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={visit.parking.rate}
                  onChange={(e) => change({ parking: { kind: "Paid", rate: e.target.value } })}
                />
              </label>
            )}
          </>
        )}
      </fieldset>
      <fieldset>
        <legend>Getting there</legend>
        {!visit.routes && form.transport && <p>Current directions: {form.transport}</p>}
        {(Object.keys(routes) as Mode[]).map((mode) => {
          const pair = visit.routes?.[mode];
          return (
            <div className="visit-row" key={mode}>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={!!pair}
                  onChange={(e) => {
                    const next = { ...visit.routes };
                    if (e.target.checked) next[mode] = ["", ""];
                    else delete next[mode];
                    change({ routes: next });
                  }}
                />
                {mode}
              </label>
              {pair &&
                routes[mode].map((label, i) => (
                  <label key={label}>
                    {label}
                    <input
                      required
                      value={pair[i]}
                      placeholder={mode === "Tramway" && i === 0 ? "e.g. T1" : undefined}
                      onChange={(e) => {
                        const next: [string, string] = [...pair];
                        next[i] = e.target.value;
                        change({ routes: { ...visit.routes, [mode]: next } });
                      }}
                    />
                  </label>
                ))}
            </div>
          );
        })}
      </fieldset>
      <fieldset>
        <legend>{brands ? "Branch & contact" : "Contact"}</legend>
        {brands && (
          <>
            <label>
              Franchise name (optional)
              <input
                list="place-franchises"
                value={visit.franchise || ""}
                onChange={(e) => change({ franchise: e.target.value })}
              />
            </label>
            <datalist id="place-franchises">
              {brands.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
            <p>
              Use the same franchise name for each branch. Give each location its own listing,
              address and hours.
            </p>
          </>
        )}
        <label htmlFor="branch-phone">Phone number</label>
        <div className="branch-phone">
          <Dropdown
            aria-label="Country calling code"
            name="phoneCountry"
            value={country}
            onChange={(e) => {
              update("phone", national);
              setCountry(e.target.value as CountryCode);
            }}
          >
            {getCountries().map((c) => (
              <option key={c} value={c}>
                {c} (+{getCountryCallingCode(c)})
              </option>
            ))}
          </Dropdown>
          <input
            id="branch-phone"
            type="tel"
            autoComplete="tel-national"
            value={national}
            onChange={(e) => update("phone", e.target.value)}
            onBlur={() => {
              const p = parsePhoneNumberFromString(form.phone, country);
              if (p?.isValid()) {
                update("phone", p.number);
                if (p.country) setCountry(p.country);
              }
            }}
          />
        </div>
        {form.phone && !parsePhoneNumberFromString(form.phone, country)?.isValid() && (
          <small>Check the number and country calling code.</small>
        )}
        <label>
          Google Maps share link (optional)
          <input
            type="url"
            value={visit.googleMapsUrl || ""}
            onChange={(e) => change({ googleMapsUrl: e.target.value.trim() })}
          />
        </label>
        <label>
          Waze share link (optional)
          <input
            type="url"
            value={visit.wazeUrl || ""}
            onChange={(e) => change({ wazeUrl: e.target.value.trim() })}
          />
        </label>
        <small>
          Paste a branch’s map pin for exact directions, or leave blank to use its street address.
        </small>
      </fieldset>
    </div>
  );
}
