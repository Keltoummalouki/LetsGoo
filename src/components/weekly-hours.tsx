"use client";
import { closesNextDay, days, type Shift, type Visit } from "@/lib/visit";

type Schedule = NonNullable<Visit["schedule"]>;
export function WeeklyHours({
  schedule,
  onChange,
}: {
  schedule: Schedule;
  onChange: (schedule: Schedule) => void;
}) {
  function change(day: (typeof days)[number], shift?: Shift) {
    const next = { ...schedule };
    if (shift) next[day] = shift;
    else delete next[day];
    onChange(next);
  }
  return days.map((day) => {
    const s = schedule[day];
    return (
      <div className="visit-row" key={day}>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={!!s}
            onChange={(e) =>
              change(day, e.target.checked ? { open: "09:00", close: "18:00" } : undefined)
            }
          />
          {day}
        </label>
        {!s ? (
          <small>Closed</small>
        ) : (
          <>
            {(["open", "close"] as const).map((key) => (
              <label key={key}>
                {key === "open" ? "Opens" : "Closes"}
                <input
                  aria-label={day + " " + key}
                  type="time"
                  required
                  value={s[key]}
                  onChange={(e) => change(day, { ...s, [key]: e.target.value })}
                />
              </label>
            ))}
            {s.open && s.close && closesNextDay(s) && <small>Closes the next day</small>}
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={!!s.pause}
                onChange={(e) =>
                  change(day, {
                    ...s,
                    pause: e.target.checked ? { start: "12:00", end: "14:00" } : undefined,
                  })
                }
              />
              Midday break
            </label>
            {s.pause &&
              (["start", "end"] as const).map((key) => (
                <label key={key}>
                  Break {key}
                  <input
                    type="time"
                    required
                    value={s.pause![key]}
                    onChange={(e) =>
                      change(day, { ...s, pause: { ...s.pause!, [key]: e.target.value } })
                    }
                  />
                </label>
              ))}
          </>
        )}
      </div>
    );
  });
}
