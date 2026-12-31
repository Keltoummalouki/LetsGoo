"use client";
import { useState, type Dispatch, type SetStateAction } from "react";
import { Upload } from "lucide-react";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { send } from "@/lib/api";
import type { Place } from "@/lib/data";
import { useCatalog } from "./catalog-provider";
import { VisitEditor } from "./visit-editor";

// What administrators and owners both fill in about a place.
export type PlaceValues = Omit<Place, "id">;
type Update = (key: keyof PlaceValues, value: unknown) => void;
type Part = { form: PlaceValues; update: Update };

// Checks a number that was changed, and returns it in international form.
export function checkedPhone(form: PlaceValues, before: string | undefined, element: HTMLFormElement) {
  if (!form.phone || form.phone === before) return form.phone;
  const country = new FormData(element).get("phoneCountry") as CountryCode;
  const phone = parsePhoneNumberFromString(form.phone, country);
  if (!phone?.isValid())
    throw new Error("Enter a valid phone number for the selected country.");
  return phone.number;
}

export function usePhotoUpload(path: string, setForm: Dispatch<SetStateAction<PlaceValues>>) {
  const { setNotice } = useCatalog();
  const [uploading, setUploading] = useState(false);
  async function upload(files: File[], extra = false) {
    if (!files.length) return;
    if (
      files.some(
        (file) =>
          !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
          file.size > 4 * 1024 * 1024,
      )
    ) {
      setNotice("Choose a JPG, PNG, or WebP image smaller than 4 MB.");
      return;
    }
    setUploading(true);
    try {
      for (const file of files) {
        const { data, error } = await send<{ url: string }>("POST", path, file);
        if (error) throw new Error(error.message);
        const { url } = data;
        // Read the latest form so edits made during the upload are kept.
        setForm((f) =>
          extra
            ? { ...f, visit: { ...f.visit, photos: [...(f.visit?.photos ?? []), url] } }
            : { ...f, image: url },
        );
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }
  return { upload, uploading };
}

export function ContactFields({ form, update }: Part) {
  return (
    <>
      <label>
        Address
        <input
          maxLength={500}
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
            update("price", e.target.value === "" ? null : Number(e.target.value))
          }
        />
      </label>
    </>
  );
}
export function CoverPhoto({ busy, upload }: { busy: boolean; upload: (files: File[]) => void }) {
  return (
    <label>
      <span>
        <Upload size={16} /> Cover photo · up to 4 MB
      </span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={busy}
        onChange={(e) => {
          upload(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
    </label>
  );
}
export function DetailFields({
  form,
  update,
  busy,
  upload,
  brands,
}: Part & {
  busy: boolean;
  upload: (files: File[], extra: true) => void;
  // Left out for owners, who cannot change the brand.
  brands?: string[];
}) {
  return (
    <>
      <VisitEditor
        form={form}
        update={update}
        busy={busy}
        uploadPhotos={(files) => upload(files, true)}
        brands={brands}
      />
      {(["description", "tips"] as const).map((k) => (
        <label key={k}>
          {k === "tips" ? "Tips" : "Description"}
          <textarea
            required
            maxLength={k === "tips" ? 2000 : 5000}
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
    </>
  );
}
export function SettingFields({ form, update }: Part) {
  return (["outdoor", "kid_friendly"] as const).map((k) => (
    <label key={k} className="checkbox-label">
      <input
        type="checkbox"
        checked={form[k]}
        onChange={(e) => update(k, e.target.checked)}
      />
      {k === "outdoor" ? "Outdoor" : "Kid-friendly"}
    </label>
  ));
}
