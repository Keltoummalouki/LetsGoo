"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminHref, defaultCity, desk, errorText, slugify } from "@/lib/admin";
import { changedByOwner, changedValues, type Place } from "@/lib/data";
import { visitFields } from "@/lib/visit";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { Button } from "@/components/ui/button";
import {
  checkedPhone,
  ContactFields,
  CoverPhoto,
  DetailFields,
  SettingFields,
  usePhotoUpload,
} from "@/components/place-fields";
import type { Directory } from "./use-directory";

const list = desk("places");
// The server keeps these itself.
const fixed = ["id", "created_at", "owner_updated_at"];
const blank: Omit<Place, "id"> = {
  slug: "",
  name: "",
  category: "",
  neighborhood: "",
  description: "",
  price: null,
  image: "",
  address: "",
  hours: "",
  transport: "",
  parking: "",
  tips: "",
  audience: [],
  outdoor: false,
  kid_friendly: false,
  verified_at: null,
  website: "",
  phone: "",
  activities: "",
  published: false,
};

export function PlaceForm({
  place,
  places,
  directory,
}: {
  place?: Place;
  places: Place[];
  directory: Directory;
}) {
  const { reload, setNotice } = useCatalog();
  const router = useRouter();
  const { categories, cities, areas, owners } = directory;
  const firstArea = (city: string) =>
    areas.find((area) => area.city === city)?.name ?? "";
  const [form, setForm] = useState<Omit<Place, "id">>(() => {
    if (place)
      return Object.fromEntries(
        Object.entries(place).filter(([key]) => !fixed.includes(key)),
      ) as Omit<Place, "id">;
    const city = cities.includes(defaultCity) ? defaultCity : (cities[0] ?? "");
    return {
      ...blank,
      category: categories[0] ?? "",
      neighborhood: firstArea(city),
      city,
      owner_id: null,
    };
  });
  const [saving, setSaving] = useState(false);
  const { upload, uploading } = usePhotoUpload("/admin/photos", setForm);
  const busy = saving || uploading;
  // The owner's latest changes have not been checked yet.
  const [unchecked, setUnchecked] = useState(!!place && changedByOwner(place));
  const city = form.city ?? defaultCity;
  const cityAreas = areas.filter((area) => area.city === city);
  const update = (key: keyof typeof form, value: unknown) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (
      !categories.includes(form.category) ||
      !cityAreas.some((area) => area.name === form.neighborhood)
    ) {
      setNotice("Choose an available category and neighborhood before saving.");
      return;
    }
    try {
      const phone = checkedPhone(form, place?.phone, e.currentTarget);
      const payload = { ...form, ...visitFields(form.visit || {}), phone };
      const changes = place ? changedValues<Partial<Place>>(place, payload) : payload;
      setSaving(true);
      if (Object.keys(changes).length) {
        const { error } = place
          ? await list.update({ id: place.id }, changes)
          : await list.create(changes);
        if (error) throw new Error(errorText(error));
      }
      await reload();
      setNotice("Place saved.");
      router.push(adminHref("places"));
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not save this place.");
      setSaving(false);
    }
  }
  return (
    <form className="admin-form desk-panel" onSubmit={save}>
      <h2>{place ? `Edit ${place.name}` : "Add a place"}</h2>
      {unchecked && (
        <p className="desk-alert">
          The owner changed this page on{" "}
          {new Date(place!.owner_updated_at!).toLocaleDateString("en-GB")}. Once
          you’ve checked it, tick “I have verified these details” and save.
        </p>
      )}
      <div className="form-grid">
        <label>
          Name
          <input
            required
            value={form.name}
            onChange={(e) => {
              const name = e.target.value;
              // New places get their link from the name until it is edited.
              setForm((f) => ({
                ...f,
                name,
                slug:
                  !place && f.slug === slugify(f.name) ? slugify(name) : f.slug,
              }));
            }}
          />
        </label>
        <label>
          Page link (small letters, numbers and dashes)
          <input
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            value={form.slug}
            onChange={(e) => update("slug", e.target.value)}
          />
        </label>
        <label>
          Category
          <Dropdown
            value={form.category}
            onChange={(e) => update("category", e.target.value)}
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Dropdown>
        </label>
        <label>
          Owner
          <Dropdown
            value={form.owner_id ?? ""}
            onChange={(e) => update("owner_id", e.target.value || null)}
          >
            <option value="">No owner</option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
                {o.suspended ? " (suspended, hides this place)" : ""}
              </option>
            ))}
          </Dropdown>
        </label>
        <label>
          City
          <Dropdown
            value={city}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                city: e.target.value,
                neighborhood: firstArea(e.target.value),
              }))
            }
          >
            {cities.map((c) => (
              <option key={c}>{c}</option>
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
            {!cityAreas.length && (
              <option value="">Add a neighborhood to {city} first</option>
            )}
            {cityAreas.map(({ name }) => (
              <option key={name}>{name}</option>
            ))}
          </Dropdown>
        </label>
        <ContactFields form={form} update={update} />
        <label>
          Image URL
          <input
            pattern="(https://|/images/|/uploads/).+"
            title="A link starting with https://, or a photo path starting with /images/"
            value={form.image}
            onChange={(e) => update("image", e.target.value)}
          />
        </label>
        <CoverPhoto busy={busy} upload={(files) => void upload(files)} />
      </div>
      <DetailFields
        form={form}
        update={update}
        busy={busy}
        upload={(files) => void upload(files, true)}
        brands={Array.from(
          new Set(
            places
              .map((p) => p.visit?.franchise?.trim())
              .filter((brand): brand is string => !!brand),
          ),
        )}
      />
      <div className="check-row">
        <SettingFields form={form} update={update} />
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => update("published", e.target.checked)}
          />
          Published, visible to visitors
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={!!form.verified_at && !unchecked}
            onChange={(e) => {
              setUnchecked(false);
              update(
                "verified_at",
                e.target.checked ? new Date().toISOString() : null,
              );
            }}
          />{" "}
          I have verified these details
        </label>
      </div>
      <div className="actions">
        <Button disabled={busy}>{busy ? "Saving…" : "Save place"}</Button>
        <Link className="button button-outline" href={adminHref("places")}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
