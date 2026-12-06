import { useEffect, useState } from "react";
import { endDate } from "./model";
export function Calendar({ start, days }: { start: string; days: string[] }) {
  const base = start || new Date().toISOString().slice(0, 10);
  const [offset, move] = useState(0);
  useEffect(() => move(0), [start]);
  const first = new Date(base + "T12:00:00Z");
  first.setUTCDate(1);
  first.setUTCMonth(first.getUTCMonth() + offset);
  const month = first.getUTCMonth(),
    blank = (first.getUTCDay() + 6) % 7;
  const last = new Date(first);
  last.setUTCMonth(month + 1, 0);
  const fmt = (n: number) =>
    first.toISOString().slice(0, 8) + String(n).padStart(2, "0");
  const arrival = start ? Date.parse(start + "T12:00:00Z") : NaN;
  return (
    <section className="calendar">
      <div className="toolbar">
        <button aria-label="Previous month" onClick={() => move(offset - 1)}>
          ←
        </button>
        <h3>
          {first.toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </h3>
        <button aria-label="Next month" onClick={() => move(offset + 1)}>
          →
        </button>
      </div>
      <div className="calendar-grid">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <small key={d}>{d}</small>
        ))}
        {Array.from({ length: blank }, (_, i) => (
          <span key={"blank" + i} />
        ))}
        {Array.from({ length: last.getUTCDate() }, (_, i) => {
          const date = fmt(i + 1),
            ix = Math.round(
              (Date.parse(date + "T12:00:00Z") - arrival) / 86400000,
            ),
            active = ix >= 0 && ix < days.length;
          return active ? (
            <a
              key={date}
              href={"#day-" + ix}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById("plan-day-" + ix)?.focus();
              }}
              title={days[ix] || "Open day"}
            >
              {i + 1}
              <small>{days[ix]}</small>
            </a>
          ) : (
            <span key={date}>{i + 1}</span>
          );
        })}
      </div>
      {start && (
        <small>
          Travel dates: {start} — {endDate(start, Math.max(0, days.length - 1))}
        </small>
      )}
    </section>
  );
}
