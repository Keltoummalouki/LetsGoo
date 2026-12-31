"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { get } from "@/lib/api";

type Answer<T> = { path: string; data?: T; failed?: boolean };
// Reads something personal from the backend. Catalog pages use useCatalogData instead.
// A null path waits. The last answer stays available while the next one loads.
export function useLoad<T>(path: string | null) {
  const [answer, setAnswer] = useState<Answer<T> | null>(null);
  const wanted = useRef(path);
  const load = useCallback(async () => {
    wanted.current = path;
    if (!path) return;
    // Only the latest question counts, however slow the others were.
    const keep = (next: (before: Answer<T> | null) => Answer<T>) => {
      if (wanted.current === path) setAnswer(next);
    };
    try {
      const data = await get<T>(path);
      keep(() => ({ path, data }));
    } catch {
      keep((before) => ({ path, data: before?.data, failed: true }));
    }
  }, [path]);
  useEffect(() => void load(), [load]);
  const current = answer?.path === path;
  return {
    data: answer?.data,
    loading: !!path && !current,
    failed: current && !!answer?.failed,
    reload: load,
  };
}
