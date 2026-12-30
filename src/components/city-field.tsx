"use client";
import { useCatalog } from "./catalog-provider";
import { Dropdown } from "./dropdown";
import { defaultCity } from "@/lib/data";

// Where to look when nobody has chosen. Empty while there is a single city.
export function useStartCity() {
  const { cities } = useCatalog();
  if (cities.length < 2) return "";
  return cities.includes(defaultCity) ? defaultCity : cities[0];
}
// Hidden until the catalog covers a second city.
export function CityField({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (city: string) => void;
  disabled?: boolean;
}) {
  const { cities } = useCatalog();
  if (cities.length < 2) return null;
  return (
    <label className="field">
      <span>City</span>
      <Dropdown
        name="city"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {cities.map((city) => (
          <option key={city}>{city}</option>
        ))}
      </Dropdown>
    </label>
  );
}
