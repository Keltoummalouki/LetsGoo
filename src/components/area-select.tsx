"use client";
import { useMemo } from "react";
import { MapPin } from "lucide-react";
import { useCatalog } from "./catalog-provider";
import { Dropdown } from "./dropdown";
import { neighborhoods } from "@/lib/data";

export function AreaSelect({
  value,
  onChange,
  className = "",
  label = "Neighborhood",
}: {
  value: string;
  onChange: (area: string) => void;
  className?: string;
  label?: string;
}) {
  const { places } = useCatalog();
  const areas = useMemo(
    () => [
      ...new Set([
        ...neighborhoods,
        ...places.filter((p) => p.published).map((p) => p.neighborhood),
        ...(value ? [value] : []),
      ]),
    ],
    [places, value],
  );
  return (
    <span className={`area-select ${className}`}>
      <MapPin size={17} aria-hidden="true" />
      <Dropdown
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Casablanca</option>
        {areas.map((area) => (
          <option key={area}>{area}</option>
        ))}
      </Dropdown>
    </span>
  );
}
