"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import { adminHref, defaultCity, errorText, slugify } from "@/lib/admin";
import type { Place } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { visitFields } from "@/lib/visit";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { Button } from "@/components/ui/button";
import { VisitEditor } from "@/components/visit-editor";
import type { Directory } from "./use-directory";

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
  const { categories, cities, areas, owners, upgraded } = directory;
  const firstArea = (city: string) =>
    areas.find((area) => area.city === city)?.name ?? "";
  const [form, setForm] = useState<Omit<Place, "id">>(() => {
    if (place) {
      const { id: _id, ...fields } = place;
      void _id;
      return fields;
    }
    const city = cities.includes(defaultCity) ? defaultCity : (cities[0] ?? "");
    return {
      ...blank,
      category: categories[0] ?? "",
      neighborhood: firstArea(city),
      ...(upgraded ? { city, owner_id: null } : {}),
    };
  });
  const [busy, setBusy] = useState(false);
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
    const country = new FormData(e.currentTarget).get("phoneCountry");
    setBusy(true);
    try {
      const payload = { ...form, ...visitFields(form.visit || {}) };
      if (form.phone && form.phone !== place?.phone) {
        const phone = parsePhoneNumberFromString(
          form.phone,
          country as CountryCode,
        );
        if (!phone?.isValid())
          throw new Error(
            "Enter a valid phone number for the selected country.",
          );
        payload.phone = phone.number;
      }
      const table = supabase!.from("places");
      const { error } = place
        ? await table.update(payload).eq("id", place.id)
        : await table.insert(payload);
      if (error) throw new Error(errorText(error));
      await reload();
      setNotice("Place saved.");
      router.push(adminHref("places"));
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not save this place.");
      setBusy(false);
    }
  }
  async function upload(files: File[], extra = false) {
    if (!files.length || !supabase) return;
    if (
      files.some(
        (file) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 5 * 1024 * 1024,
      )
    ) {
      setNotice("Choose a JPG, PNG, or WebP image smaller than 5 MB.");
      return;
    }
    setBusy(true);
    try {
      for (const file of files) {
        const bucket = supabase.storage.from("place-images");
        const path = `${crypto.randomUUID()}.${file.type.split("/")[1]}`;
        const { error } = await bucket.upload(path, file);
        if (error) throw error;
        const url = bucket.getPublicUrl(path).data.publicUrl;
        // Read the latest form so edits made during the upload are kept.
        setForm((f) =>
          extra
            ? {
                ...f,
                visit: {
                  ...f.visit,
                  photos: [...(f.visit?.photos ?? []), url],
                },
              }
            : { ...f, image: url },
        );
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="admin-form desk-panel" onSubmit={save}>
      <h2>{place ? `Edit ${place.name}` : "Add a place"}</h2>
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
        {upgraded && (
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
        )}
        {upgraded && (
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
        )}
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
        <label>
          Address
          <input
            value={form.address}
            onChange={(e) => update("address", e.target.value)}
          />
        </label>
        <label>
          Website
          <input
            type="url"
            value={form.website}
            onChange={(e) => update("website", e.target.value)}
          />
        </label>
        <label>
          Price in MAD per person (0 if free, blank if unknown)
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.price ?? ""}
            onChange={(e) =>
              update(
                "price",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </label>
        <label>
          Image URL
          <input
            pattern="(https?://|/images/).+"
            title="A link starting with https://, or a photo path starting with /images/"
            value={form.image}
            onChange={(e) => update("image", e.target.value)}
          />
        </label>
        <label>
          <span>
            <Upload size={16} /> Cover photo · up to 5 MB
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => void upload(Array.from(e.target.files ?? []))}
          />
        </label>
      </div>
      <VisitEditor
        form={form}
        update={update}
        busy={busy}
        uploadPhotos={(files) => void upload(files, true)}
        brands={Array.from(
          new Set(
            places
              .map((p) => p.visit?.franchise?.trim())
              .filter((brand): brand is string => !!brand),
          ),
        )}
      />
      {(["description", "tips"] as const).map((k) => (
        <label key={k}>
          {k}
          <textarea
            required
            value={form[k]}
            onChange={(e) => update(k, e.target.value)}
          />
        </label>
      ))}
      <fieldset>
        <legend>Who is it for?</legend>
        {["Solo", "Couple", "Friends", "Family"].map((a) => (
          <label key={a} className="checkbox-label">
            <input
              type="checkbox"
              checked={form.audience.includes(a)}
              onChange={(e) =>
                update(
                  "audience",
                  e.target.checked
                    ? [...form.audience, a]
                    : form.audience.filter((x) => x !== a),
                )
              }
            />
            {a}
          </label>
        ))}
      </fieldset>
      <div className="check-row">
        {(["outdoor", "kid_friendly", "published"] as const).map((k) => (
          <label key={k} className="checkbox-label">
            <input
              type="checkbox"
              checked={form[k]}
              onChange={(e) => update(k, e.target.checked)}
            />
            {k === "published"
              ? "Published, visible to visitors"
              : k.replace("_", " ")}
          </label>
        ))}
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={!!form.verified_at}
            onChange={(e) =>
              update(
                "verified_at",
                e.target.checked ? new Date().toISOString() : null,
              )
            }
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
