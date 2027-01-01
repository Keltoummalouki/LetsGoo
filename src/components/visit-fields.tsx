"use client";
import {
  entryKinds,
  facilities,
  networks,
  socialLink,
  type Network,
  type Visit,
} from "@/lib/visit";
import { Dropdown } from "./dropdown";

// Parts of a place’s page, shared by the profile a business completes and the forms that edit it.
type Part = { visit: Visit; change: (part: Partial<Visit>) => void };

export function EmailField({ visit, change }: Part) {
  return (
    <label>
      Business email (optional)
      <input
        type="email"
        maxLength={254}
        value={visit.email ?? ""}
        onChange={(e) => change({ email: e.target.value })}
      />
    </label>
  );
}

export function SocialFields({ visit, change }: Part) {
  return (
    <fieldset>
      <legend>Social media (optional)</legend>
      {(Object.keys(networks) as Network[]).map((network) => {
        const { label } = networks[network];
        const value = visit.social?.[network] ?? "";
        const wrong = !!value.trim() && !socialLink(network, value);
        return (
          <label key={network}>
            {label}
            <input
              // The browser then refuses to send the form, and says why.
              ref={(input) =>
                input?.setCustomValidity(
                  wrong ? `Enter your ${label} name, or a link to your page.` : "",
                )
              }
              autoCapitalize="none"
              spellCheck={false}
              maxLength={300}
              placeholder="@yourbusiness, or a link"
              value={value}
              onChange={(e) => change({ social: { ...visit.social, [network]: e.target.value } })}
            />
          </label>
        );
      })}
    </fieldset>
  );
}

export function ParkingFields({
  visit,
  change,
  current,
  required,
}: Part & {
  // What the page says today, from before these choices existed.
  current?: string;
  required?: boolean;
}) {
  const { parking } = visit;
  return (
    <fieldset>
      <legend>Parking</legend>
      {!parking && current && <p>Current details: {current}</p>}
      <label>
        Availability
        <Dropdown
          required={required}
          value={parking?.kind || ""}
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
      {parking?.kind === "Paid" && (
        <>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={parking.rate !== undefined}
              onChange={(e) =>
                change({ parking: { kind: "Paid", rate: e.target.checked ? "" : undefined } })
              }
            />
            Hourly price known
          </label>
          {parking.rate !== undefined && (
            <label>
              Price per hour (MAD)
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={parking.rate}
                onChange={(e) => change({ parking: { kind: "Paid", rate: e.target.value } })}
              />
            </label>
          )}
        </>
      )}
    </fieldset>
  );
}

function Checks<T extends string>({
  options,
  chosen = [],
  onChange,
}: {
  options: readonly T[];
  chosen?: T[];
  onChange: (chosen: T[]) => void;
}) {
  return (
    <div className="check-row">
      {options.map((option) => (
        <label key={option} className="checkbox-label">
          <input
            type="checkbox"
            checked={chosen.includes(option)}
            onChange={(e) =>
              onChange(
                e.target.checked ? [...chosen, option] : chosen.filter((one) => one !== option),
              )
            }
          />
          {option}
        </label>
      ))}
    </div>
  );
}
export function EntryChecks({ visit, change }: Part) {
  return (
    <>
      <p>What do people need to get in? Leave blank if nothing.</p>
      <Checks options={entryKinds} chosen={visit.entry} onChange={(entry) => change({ entry })} />
    </>
  );
}
export function FacilityFields({ visit, change }: Part) {
  return (
    <fieldset>
      <legend>Facilities</legend>
      <Checks
        options={facilities}
        chosen={visit.facilities}
        onChange={(chosen) => change({ facilities: chosen })}
      />
    </fieldset>
  );
}

export function PhotoFields({
  title,
  note,
  visit,
  change,
  busy,
  required,
  upload,
}: Part & {
  title: string;
  note: string;
  busy: boolean;
  required?: boolean;
  upload: (files: File[]) => void;
}) {
  const photos = visit.photos ?? [];
  return (
    <fieldset>
      <legend>{title}</legend>
      {photos.length > 0 && (
        <div className="photo-list">
          {photos.map((photo, i) => (
            <div key={photo}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo} alt={`Photo ${i + 1}`} />
              <button
                type="button"
                className="button button-outline"
                onClick={() => change({ photos: photos.filter((p) => p !== photo) })}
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
          required={required && !photos.length}
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={(e) => {
            upload(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </label>
      <small>{note}</small>
    </fieldset>
  );
}
