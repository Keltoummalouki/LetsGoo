"use client";
import { useEffect, useRef, useState } from "react";

export type PlaceTab = {
  id: string;
  label: string;
  short?: string;
  // On phones this section is grouped under the "Info" tab.
  underInfo?: boolean;
};
export function PlaceTabs({ tabs }: { tabs: PlaceTab[] }) {
  const [active, setActive] = useState(tabs[0].id);
  // A tapped tab stays lit until the visitor scrolls by hand.
  const chosen = useRef("");
  const row = useRef<HTMLElement>(null);
  const ids = tabs.map((tab) => tab.id).join();
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      if (chosen.current) return;
      // From 1024px the sidebar sits beside the text, so it is not a scroll stop.
      const beside = window.matchMedia("(min-width: 1024px)").matches;
      const sections = ids
        .split(",")
        .map((id) => document.getElementById(id))
        .filter(
          (el): el is HTMLElement =>
            el !== null && !(beside && el.closest("aside")),
        );
      const atEnd =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;
      const passed = sections.filter(
        (el) => el.getBoundingClientRect().top <= 190,
      );
      const current = atEnd && window.scrollY > 0 ? sections.at(-1) : (passed.at(-1) ?? sections[0]);
      if (current) setActive(current.id);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    const release = () => {
      chosen.current = "";
    };
    const manual = ["wheel", "touchmove", "keydown"] as const;
    manual.forEach((type) =>
      window.addEventListener(type, release, { passive: true }),
    );
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      manual.forEach((type) => window.removeEventListener(type, release));
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [ids]);
  const nested = tabs.some((tab) => tab.underInfo && tab.id === active);
  // With many tabs the row scrolls sideways on phones. Keep the lit one in sight.
  useEffect(() => {
    const lit = row.current?.querySelector<HTMLElement>("[aria-current], .covers-active");
    if (row.current && lit)
      row.current.scrollLeft = lit.offsetLeft - (row.current.clientWidth - lit.offsetWidth) / 2;
  }, [active, nested]);
  return (
    <nav ref={row} className="place-tabs" aria-label="Place sections">
      {tabs.map(({ id, label, short, underInfo }) => (
        <a
          key={id}
          href={`#${id}`}
          onClick={() => {
            chosen.current = id;
            setActive(id);
          }}
          aria-current={active === id ? "true" : undefined}
          className={
            [underInfo && "wide-tab", nested && id === "info" && "covers-active"]
              .filter(Boolean)
              .join(" ") || undefined
          }
        >
          {short ? (
            <>
              <span className="tab-short">{short}</span>
              <span className="tab-full">{label}</span>
            </>
          ) : (
            label
          )}
        </a>
      ))}
    </nav>
  );
}
