"use client";
import { useCallback, useEffect, useState } from "react";
import type { Area, Owner, PlaceRequest } from "@/lib/admin";
import { get } from "@/lib/api";

type Data = {
  categories: string[];
  cities: string[];
  areas: Area[];
  owners: Owner[];
  requests: PlaceRequest[];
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
  requests: [],
};

async function load(): Promise<Data> {
  const names = async (list: string) =>
    (await get<{ name: string }[]>(`/admin/${list}`)).map((row) => row.name);
  const [categories, cities, areas, owners, requests] = await Promise.all([
    names("categories"),
    names("cities"),
    get<Area[]>("/admin/neighborhoods"),
    get<Owner[]>("/admin/owners"),
    get<PlaceRequest[]>("/admin/requests"),
  ]);
  return { categories, cities, areas, owners, requests };
}
// Lists used across the dashboard: categories, cities, neighborhoods, owners and requests.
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
