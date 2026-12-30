"use client";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import type Lenis from "lenis";
const query = "(prefers-reduced-motion: reduce)";
let smooth: Lenis | null = null;

// Lenis would carry on with any wheel inertia, so move it to the new position too.
export function jumpTo(element: Element, block: ScrollLogicalPosition = "start") {
  element.scrollIntoView({ block });
  smooth?.scrollTo(window.scrollY, { immediate: true });
}
// Moves the page only as far as it takes to show all of an element, unless told where
// the element belongs.
export function glideTo(element: Element, block: ScrollLogicalPosition = "nearest") {
  const still = window.matchMedia(query).matches;
  element.scrollIntoView({ block, behavior: still ? "auto" : "smooth" });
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
    void import("lenis")
      .then(({ default: Lenis }) => {
        if (disposed) return;
        const lenis = new Lenis({
          autoRaf: true,
          lerp: 0.1,
          smoothWheel: true,
          syncTouch: false,
          anchors: { offset: -28 },
          prevent: (node) =>
            ["SELECT", "TEXTAREA"].includes(node.tagName) ||
            node.classList.contains("swal2-container"),
        });
        smooth = lenis;
        cleanup = () => {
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
