"use client";
import { useCallback, useEffect, useState } from "react";
import { defaultCity, isOutdated, type Area, type Owner } from "@/lib/admin";
import { supabase } from "@/lib/supabase";

type Data = {
  categories: string[];
  cities: string[];
  areas: Area[];
  owners: Owner[];
  // False until the admin dashboard migration has been run.
  upgraded: boolean;
};
export type Directory = Data & {
  status: "loading" | "ready" | "error";
  reload: () => Promise<void>;
};
const empty: Data = {
  categories: [],
  cities: [],
  areas: [],
  owners: [],
  upgraded: true,
};

async function load(): Promise<Data> {
  const client = supabase!;
  const [categories, cities, owners] = await Promise.all([
    client.from("categories").select("name").order("name"),
    client.from("cities").select("name").order("name"),
    client.from("owners").select("*").order("name"),
  ]);
  const upgraded = !isOutdated(cities.error) && !isOutdated(owners.error);
  const areas = await client
    .from("neighborhoods")
    .select(upgraded ? "name,city" : "name")
    .order("name");
  if (
    categories.error ||
    areas.error ||
    (upgraded && (cities.error || owners.error))
  )
    throw new Error("Directory unavailable");
  const names = (rows: { name: string }[] | null) =>
    (rows ?? []).map((row) => row.name);
  return {
    categories: names(categories.data),
    cities: upgraded ? names(cities.data) : [defaultCity],
    areas: (areas.data as unknown as Partial<Area>[]).map((area) => ({
      name: area.name!,
      city: area.city ?? defaultCity,
    })),
    owners: upgraded ? (owners.data as Owner[]) : [],
    upgraded,
  };
}
// Lists used across the dashboard: categories, cities, neighborhoods and owners.
export function useDirectory(userId: string | undefined): Directory {
  const [data, setData] = useState(empty);
  const [status, setStatus] = useState<Directory["status"]>("loading");
  const reload = useCallback(async () => {
    try {
      setData(await load());
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    load()
      .then((next) => {
        if (!active) return;
        setData(next);
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [userId]);
  return { ...data, status, reload };
}
