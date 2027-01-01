"use client";
import { useState } from "react";
import { send } from "@/lib/api";
import { explain, type Choices, type Profile, type Proposal } from "@/lib/business";
import { blankPlace, defaultCity } from "@/lib/data";
import { readPhone } from "@/lib/phone";
import type { Visit } from "@/lib/visit";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { SettingFields, usePhotoUpload, type PlaceValues } from "@/components/place-fields";
import { PhoneField } from "@/components/phone-field";
import { Button } from "@/components/ui/button";
import {
  EmailField,
  EntryChecks,
  FacilityFields,
  ParkingFields,
  PhotoFields,
  SocialFields,
} from "@/components/visit-fields";
import { WeeklyHours } from "@/components/weekly-hours";

// What a business tells us before we confirm it. Its page is made from this.
export function ProfileForm({
  choices,
  owner,
  before,
  onSent,
}: {
  choices: Choices;
  // The owner so far, if they already manage a place.
  owner: Profile | null;
  // What they sent last time, if we could not confirm it.
  before: Proposal | null;
  onSent: () => Promise<void>;
}) {
  const { user, setNotice } = useCatalog();
  const cities = [...new Set(choices.areas.map((area) => area.city))];
  const [form, setForm] = useState<PlaceValues>(() => ({
    ...blankPlace,
    name: owner ? "" : (user?.business_name ?? ""),
    city: cities.includes(defaultCity) ? defaultCity : (cities[0] ?? ""),
    ...before,
    visit: {
      schedule: {},
      ...before?.visit,
      // One list here. The first photo is the cover.
      photos: [before?.image, ...(before?.visit?.photos ?? [])].filter((src) => !!src) as string[],
    },
  }));
  const [free, setFree] = useState(form.price === 0);
  // Accounts opened with Google have not told us yet, and older ones may hold a wrong number.
  const known = [owner?.phone, user?.phone].find((phone) => phone && readPhone(phone));
  const [ownPhone, setOwnPhone] = useState("");
  const [sending, setSending] = useState(false);
  const { upload, uploading } = usePhotoUpload("/business/photos", setForm);
  const busy = sending || uploading;
  const visit = form.visit ?? {};
  const update = (key: keyof PlaceValues, value: unknown) =>
    setForm((f) => ({ ...f, [key]: value }));
  const change = (part: Partial<Visit>) =>
    setForm((f) => ({ ...f, visit: { ...f.visit, ...part } }));
  const areas = choices.areas.filter((area) => area.city === form.city);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      if (!Object.keys(visit.schedule ?? {}).length)
        throw new Error("Choose at least one day when you’re open.");
      const [image, ...photos] = visit.photos ?? [];
      const { name, category, city, neighborhood, address, outdoor, kid_friendly, phone } = form;
      setSending(true);
      const { error } = await send("POST", "/business/requests", {
        business_name: owner?.name || user?.business_name || name.slice(0, 120),
        phone: known || ownPhone,
        proposal: {
          ...{ name, category, city, neighborhood, address, outdoor, kid_friendly, phone, image },
          price: free ? 0 : form.price,
          visit: { ...visit, photos, entry: free ? [] : visit.entry },
        },
      });
      if (error) throw new Error(explain(error));
      setNotice("Profile sent. We’ll email you once we’ve checked it.");
      await onSent();
    } catch (problem) {
      setNotice(
        problem instanceof Error && !(problem instanceof TypeError)
          ? problem.message
          : "Couldn’t reach the server. Check your connection and try again.",
      );
      setSending(false);
    }
  }
  return (
    <form className="admin-form" onSubmit={submit}>
      <div className="form-grid">
        <label>
          Business name
          <input
            required
            maxLength={160}
            autoComplete="organization"
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
          />
        </label>
        <label>
          Business type
          <Dropdown
            required
            value={form.category}
            onChange={(e) => update("category", e.target.value)}
          >
            <option value="">Choose a type</option>
            {choices.categories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Dropdown>
        </label>
        <label>
          City
          <Dropdown
            value={form.city}
            onChange={(e) => setForm((f) => ({ ...f, city: e.target.value, neighborhood: "" }))}
          >
            {cities.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Dropdown>
        </label>
        <label>
          Neighborhood
          <Dropdown
            required
            value={form.neighborhood}
            onChange={(e) => update("neighborhood", e.target.value)}
          >
            <option value="">Choose a neighborhood</option>
            {areas.map(({ name }) => (
              <option key={name}>{name}</option>
            ))}
          </Dropdown>
        </label>
        <label>
          Address
          <input
            required
            maxLength={500}
            value={form.address}
            onChange={(e) => update("address", e.target.value)}
          />
        </label>
        {!known && (
          <PhoneField
            label="Your phone number (only our team sees it)"
            required
            autoComplete="tel"
            value={ownPhone}
            onChange={setOwnPhone}
          />
        )}
      </div>
      <div className="visit-editor">
        <fieldset>
          <legend>Contact</legend>
          <PhoneField
            label="Business phone number (optional)"
            value={form.phone}
            onChange={(phone) => update("phone", phone)}
          />
          <EmailField visit={visit} change={change} />
          <small>Visitors see these on your page.</small>
        </fieldset>
        <SocialFields visit={visit} change={change} />
        <ParkingFields visit={visit} change={change} required />
        <fieldset>
          <legend>Opening hours</legend>
          <WeeklyHours
            schedule={visit.schedule ?? {}}
            onChange={(schedule) => change({ schedule })}
          />
        </fieldset>
        <fieldset>
          <legend>Prices</legend>
          <label className="checkbox-label">
            <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />
            Free entry
          </label>
          {!free && (
            <>
              <label>
                Price from, per person (MAD)
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.price || ""}
                  onChange={(e) =>
                    update("price", e.target.value === "" ? null : Number(e.target.value))
                  }
                />
              </label>
              <EntryChecks visit={visit} change={change} />
            </>
          )}
        </fieldset>
        <fieldset>
          <legend>Good to know</legend>
          <div className="check-row">
            <SettingFields form={form} update={update} />
          </div>
        </fieldset>
        <PhotoFields
          title="Photos"
          note="The first photo is your cover. Only add photos you have the right to use."
          visit={visit}
          change={change}
          busy={busy}
          required
          upload={(files) => void upload(files, true)}
        />
        <FacilityFields visit={visit} change={change} />
      </div>
      <p className="muted">
        Our team checks your profile. Once it’s confirmed, your page is online and people can find
        it in search.
      </p>
      <div className="actions">
        <Button disabled={busy}>
          {uploading ? "Uploading…" : sending ? "Sending…" : "Send my profile"}
        </Button>
      </div>
    </form>
  );
}
