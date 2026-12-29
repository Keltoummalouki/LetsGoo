"use client";
import { Pencil, Trash2 } from "lucide-react";
import { plural } from "@/lib/admin";
import type { Place } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { useCatalog } from "@/components/catalog-provider";
import { AddName, NameRow, useAction } from "./parts";
import type { Directory } from "./use-directory";

const icons = { edit: <Pencil size={16} />, remove: <Trash2 size={16} /> };

export function Categories({
  places,
  directory,
}: {
  places: Place[];
  directory: Directory;
}) {
  const { reload } = useCatalog();
  const act = useAction();
  const table = () => supabase!.from("categories");
  async function after(done: boolean) {
    if (done) await Promise.all([directory.reload(), reload()]);
    return done;
  }
  return (
    <section className="desk-panel">
      <h2>Add a category</h2>
      <AddName
        label="Category name"
        action="Add category"
        onAdd={async (name) =>
          after(await act(table().insert({ name }), `${name} added.`))
        }
      />
      <div className="desk-rows">
        {directory.categories.map((name) => {
          const count = places.filter((p) => p.category === name).length;
          return (
            <NameRow
              key={name}
              name={name}
              icons={icons}
              used={count > 0}
              note={
                count
                  ? `${plural(count, "place")} · move them before deleting`
                  : "No places yet"
              }
              onRename={async (next) =>
                after(
                  await act(
                    table().update({ name: next }).eq("name", name),
                    `Renamed to ${next}.`,
                  ),
                )
              }
              onDelete={async () =>
                after(
                  await act(
                    table().delete().eq("name", name),
                    `${name} deleted.`,
                  ),
                )
              }
            />
          );
        })}
      </div>
    </section>
  );
}
