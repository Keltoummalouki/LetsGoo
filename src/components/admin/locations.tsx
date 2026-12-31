"use client";
import { Pencil, Trash2 } from "lucide-react";
import { desk, defaultCity, plural } from "@/lib/admin";
import type { Place } from "@/lib/data";
import { useCatalog } from "@/components/catalog-provider";
import { AddName, NameRow, useAction } from "./parts";
import type { Directory } from "./use-directory";

const cityList = desk("cities");
const areaList = desk("neighborhoods");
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
  const { cities, areas } = directory;
  const inCity = (city: string) =>
    places.filter((p) => (p.city ?? defaultCity) === city);
  async function after(done: boolean) {
    if (done) await Promise.all([directory.reload(), reload()]);
    return done;
  }
  return (
    <>
      <section className="desk-panel">
        <h2>Add a city</h2>
        <AddName
          label="City name"
          action="Add city"
          onAdd={async (name) =>
            after(
              await act(
                cityList.create({ name }),
                `${name} added. Give it at least one neighborhood next.`,
              ),
            )
          }
        />
      </section>
      {cities.map((city) => {
        const cityAreas = areas.filter((area) => area.city === city);
        const cityPlaces = inCity(city);
        const summary = `${plural(cityAreas.length, "neighborhood")} · ${plural(cityPlaces.length, "place")}`;
        return (
          <section className="desk-panel" key={city} aria-label={city}>
            <NameRow
              heading
              name={city}
              icons={icons}
              used={cityAreas.length > 0}
              note={summary}
              onRename={async (next) =>
                after(
                  await act(
                    cityList.update({ name: city }, { name: next }),
                    `Renamed to ${next}.`,
                  ),
                )
              }
              onDelete={async () =>
                after(
                  await act(
                    cityList.remove({ name: city }),
                    `${city} deleted.`,
                  ),
                )
              }
            />
            <AddName
              label={`New neighborhood in ${city}`}
              action="Add neighborhood"
              onAdd={async (name) =>
                after(
                  await act(
                    areaList.create({ city, name }),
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
                          areaList.update({ city, name }, { name: next }),
                          `Renamed to ${next}.`,
                        ),
                      )
                    }
                    onDelete={async () =>
                      after(
                        await act(
                          areaList.remove({ city, name }),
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
