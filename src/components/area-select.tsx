"use client";
import { useMemo } from "react";
import { MapPin } from "lucide-react";
import { useCatalog } from "./catalog-provider";
import { Dropdown } from "./dropdown";
import { defaultCity } from "@/lib/data";

export type Where = { city: string; area: string };
// Two cities can each have a "City center", so an option carries both names.
const encode = ({ city, area }: Where) =>
  city || area ? new URLSearchParams({ city, area }).toString() : "";
function decode(value: string): Where {
  const params = new URLSearchParams(value);
  return { city: params.get("city") ?? "", area: params.get("area") ?? "" };
}

// With one city, its name stands for "anywhere" and only neighborhoods are listed.
export function AreaSelect({
  value,
  onChange,
  className = "",
  label = "Neighborhood",
}: {
  value: Where;
  onChange: (where: Where) => void;
  className?: string;
  label?: string;
}) {
  const { facets, cities } = useCatalog();
  const areas = useMemo(() => {
    const byCity = new Map<string, Set<string>>();
    for (const { city, neighborhood } of facets ?? [])
      byCity.set(city, (byCity.get(city) ?? new Set()).add(neighborhood));
    return byCity;
  }, [facets]);
  const several = cities.length > 1;
  const listed = (city: string) =>
    [...(areas.get(city) ?? [])].sort((a, b) => a.localeCompare(b));
  // Links shared before there were several cities name only the neighborhood.
  const selected: Where = !several
    ? { city: value.city === cities[0] ? "" : value.city, area: value.area }
    : value.area && !value.city
      ? { ...value, city: cities.find((c) => areas.get(c)?.has(value.area)) ?? "" }
      : value;
  const known =
    (!selected.city && !selected.area) ||
    (several
      ? !selected.area
        ? cities.includes(selected.city)
        : !!areas.get(selected.city)?.has(selected.area)
      : !selected.city && !!areas.get(cities[0])?.has(selected.area));
  return (
    <span className={`area-select ${className}`}>
      <MapPin size={17} aria-hidden="true" />
      <Dropdown
        aria-label={several ? "City or neighborhood" : label}
        value={encode(selected)}
        onChange={(e) => onChange(decode(e.target.value))}
      >
        <option value="">{several ? "All cities" : (cities[0] ?? defaultCity)}</option>
        {!known && (
          <option value={encode(selected)}>{selected.area || selected.city}</option>
        )}
        {several
          ? cities.map((city) => (
              <optgroup key={city} label={city}>
                <option value={encode({ city, area: "" })}>All of {city}</option>
                {listed(city).map((area) => (
                  <option key={area} value={encode({ city, area })}>
                    {area}
                  </option>
                ))}
              </optgroup>
            ))
          : listed(cities[0]).map((area) => (
              <option key={area} value={encode({ city: "", area })}>
                {area}
              </option>
            ))}
      </Dropdown>
    </span>
  );
}
