"use client";
import { Pencil, Trash2 } from "lucide-react";
import { defaultCity, plural } from "@/lib/admin";
import type { Place } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { useCatalog } from "@/components/catalog-provider";
import { AddName, NameRow, useAction } from "./parts";
import type { Directory } from "./use-directory";

const icons = { edit: <Pencil size={16} />, remove: <Trash2 size={16} /> };

export function Locations({
  places,
  directory,
}: {
  places: Place[];
  directory: Directory;
}) {
  const { reload } = useCatalog();
  const act = useAction();
  const { cities, areas, upgraded } = directory;
  const table = (name: "cities" | "neighborhoods") => supabase!.from(name);
  const inCity = (city: string) =>
    places.filter((p) => (p.city ?? defaultCity) === city);
  async function after(done: boolean) {
    if (done) await Promise.all([directory.reload(), reload()]);
    return done;
  }
  // Before the migration a neighborhood is identified by its name alone.
  const key = (city: string, name: string): Record<string, string> =>
    upgraded ? { city, name } : { name };
  return (
    <>
      {upgraded && (
        <section className="desk-panel">
          <h2>Add a city</h2>
          <AddName
            label="City name"
            action="Add city"
            onAdd={async (name) =>
              after(
                await act(
                  table("cities").insert({ name }),
                  `${name} added. Give it at least one neighborhood next.`,
                ),
              )
            }
          />
        </section>
      )}
      {cities.map((city) => {
        const cityAreas = areas.filter((area) => area.city === city);
        const cityPlaces = inCity(city);
        const summary = `${plural(cityAreas.length, "neighborhood")} · ${plural(cityPlaces.length, "place")}`;
        return (
          <section className="desk-panel" key={city} aria-label={city}>
            {upgraded ? (
              <NameRow
                heading
                name={city}
                icons={icons}
                used={cityAreas.length > 0}
                note={summary}
                onRename={async (next) =>
                  after(
                    await act(
                      table("cities").update({ name: next }).eq("name", city),
                      `Renamed to ${next}.`,
                    ),
                  )
                }
                onDelete={async () =>
                  after(
                    await act(
                      table("cities").delete().eq("name", city),
                      `${city} deleted.`,
                    ),
                  )
                }
              />
            ) : (
              <>
                <h2>{city}</h2>
                <p>{summary}</p>
              </>
            )}
            <AddName
              label={`New neighborhood in ${city}`}
              action="Add neighborhood"
              onAdd={async (name) =>
                after(
                  await act(
                    table("neighborhoods").insert(key(city, name)),
                    `${name} added to ${city}.`,
                  ),
                )
              }
            />
            <div className="desk-rows">
              {cityAreas.map(({ name }) => {
                const count = cityPlaces.filter(
                  (p) => p.neighborhood === name,
                ).length;
                return (
                  <NameRow
                    key={name}
                    name={name}
                    icons={icons}
                    used={count > 0}
                    note={count ? plural(count, "place") : "No places yet"}
                    onRename={async (next) =>
                      after(
                        await act(
                          table("neighborhoods")
                            .update({ name: next })
                            .match(key(city, name)),
                          `Renamed to ${next}.`,
                        ),
                      )
                    }
                    onDelete={async () =>
                      after(
                        await act(
                          table("neighborhoods")
                            .delete()
                            .match(key(city, name)),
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
      })}
    </>
  );
}
