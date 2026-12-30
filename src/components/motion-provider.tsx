"use client";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import type Lenis from "lenis";
const query = "(prefers-reduced-motion: reduce)";
let smooth: Lenis | null = null;

// Lenis would carry on with any wheel inertia, so move it to the new position too.
export function jumpTo(element: Element) {
  element.scrollIntoView();
  smooth?.scrollTo(window.scrollY, { immediate: true });
}
function subscribe(callback: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
export function MotionProvider({ children }: { children: ReactNode }) {
  const reduced = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => true,
  );
  useEffect(() => {
    if (reduced) return;
    let disposed = false;
    let cleanup = () => {};
    void Promise.all([import("lenis"), import("gsap")])
      .then(([{ default: Lenis }, { gsap }]) => {
        if (disposed) return;
        const lenis = new Lenis({
          lerp: 0.1,
          smoothWheel: true,
          syncTouch: false,
          anchors: { offset: -28 },
          prevent: (node) => ["SELECT", "TEXTAREA"].includes(node.tagName),
        });
        smooth = lenis;
        const tick = (time: number) => lenis.raf(time * 1000);
        gsap.ticker.add(tick);
        cleanup = () => {
          gsap.ticker.remove(tick);
          lenis.destroy();
          smooth = null;
        };
      })
      .catch(() => {
        /* Native scrolling remains available if enhancement fails. */
      });
    return () => {
      disposed = true;
      cleanup();
    };
  }, [reduced]);
  return children;
}
