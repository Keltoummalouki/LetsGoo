"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { send } from "@/lib/api";
import { businessHref, explain, ownerChanges } from "@/lib/business";
import { changedValues, type Place } from "@/lib/data";
import { useCatalog } from "@/components/catalog-provider";
import { PlaceImage } from "@/components/place-card";
import {
  checkedPhone,
  ContactFields,
  CoverPhoto,
  DetailFields,
  SettingFields,
  usePhotoUpload,
  type PlaceValues,
} from "@/components/place-fields";
import { Button } from "@/components/ui/button";

export function OwnPlaceForm({ place, onSaved }: { place: Place; onSaved: () => Promise<void> }) {
  const { reload, setNotice } = useCatalog();
  const router = useRouter();
  const [form, setForm] = useState<PlaceValues>(place);
  const [saving, setSaving] = useState(false);
  const { upload, uploading } = usePhotoUpload("/business/photos", setForm);
  const busy = saving || uploading;
  const update = (key: keyof PlaceValues, value: unknown) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const phone = checkedPhone(form, place.phone, e.currentTarget);
      const changes = changedValues(ownerChanges(place), ownerChanges({ ...form, phone }));
      if (!Object.keys(changes).length) {
        setNotice("You haven’t changed anything yet.");
        return;
      }
      setSaving(true);
      const { error } = await send("PATCH", `/business/places/${place.id}`, changes);
      if (error) throw new Error(explain(error));
      await Promise.all([onSaved(), reload()]);
      setNotice(
        place.published
          ? "Saved. Visitors see your changes now."
          : "Saved. We’ll publish the page once it’s complete.",
      );
      router.push(businessHref());
    } catch (problem) {
      setNotice(problem instanceof Error ? problem.message : "Could not save this place.");
      setSaving(false);
    }
  }
  return (
    <form className="admin-form desk-panel" onSubmit={save}>
      <div>
        <h2>Edit {place.name}</h2>
        <p className="muted">
          {place.category} · {place.neighborhood}, {place.city}. To change these or the name,
          contact us.
        </p>
      </div>
      <div className="cover-field">
        <PlaceImage src={form.image} sizes="180px" />
        <CoverPhoto busy={busy} upload={(files) => void upload(files)} />
      </div>
      <div className="form-grid">
        <ContactFields form={form} update={update} />
      </div>
      <DetailFields
        form={form}
        update={update}
        busy={busy}
        upload={(files) => void upload(files, true)}
      />
      <div className="check-row">
        <SettingFields form={form} update={update} />
      </div>
      <div className="actions">
        <Button disabled={busy}>
          {uploading ? "Uploading…" : saving ? "Saving…" : "Save changes"}
        </Button>
        <Link className="button button-outline" href={businessHref()}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
