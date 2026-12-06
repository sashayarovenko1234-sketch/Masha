import { useEffect, useRef, useState } from "react";
import { rub, type Place, type Query } from "./model";
type Fare = {
  price: number;
  airline: string;
  url: string;
  origin_airport: string;
  arrival_airport: string;
  departure: string;
  return_at?: string;
  stops: number | null;
  return_stops: number | null;
  minutes: number | null;
  return_minutes: number | null;
};
type Result = { status: string; checked_at?: string; offers: Fare[] };
export function AirfareLookup({ p, q }: { p: Place; q: Query }) {
  const [result, set] = useState<Result | null>(null),
    [busy, loading] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function check() {
    const controller = new AbortController();
    pending.current = controller;
    loading(true);
    try {
      const response = await fetch(
        "/api/airfares?" +
          new URLSearchParams({
            id: p.id,
            origin: q.origin,
            date: q.date,
            nights: String(q.nights),
          }),
        { signal: controller.signal },
      );
      if (!response.ok) throw Error();
      const value = await response.json();
      set(value);
    } catch {
      if (!controller.signal.aborted)
        set({ status: "unavailable", offers: [] });
    } finally {
      if (!controller.signal.aborted) loading(false);
    }
  }
  return (
    <section className="fare-lookup">
      <button disabled={busy || !q.date} onClick={check}>
        {busy ? "Checking…" : "Check cached Aviasales fares"}
      </button>
      {!q.date && <small>Choose a start date in your trip preferences.</small>}
      {result && (
        <div role="status">
          <p>
            {
              {
                parameters:
                  "Choose a future date and different departure and arrival airports.",
                unconfigured:
                  "Automatic fare lookup is not connected. Use the flight search link above.",
                unavailable: "The fare service is temporarily unavailable.",
                stale:
                  "Last saved results. The fare service is currently unavailable.",
                cached: result.offers.length
                  ? "Cached provider prices for one passenger."
                  : "The provider has no cached fares for these dates.",
              }[result.status]
            }
          </p>
          {result.checked_at && (
            <small>
              Cache checked on{" "}
              {new Date(result.checked_at).toLocaleString("en-GB")}.
            </small>
          )}
          {result.offers.map((o) => (
            <div className="offer" key={o.url}>
              <strong>
                {rub(o.price)} · {o.return_at ? "round trip" : "one way"}
              </strong>
              <p>
                {o.origin_airport} → {o.arrival_airport} · {o.airline} ·{" "}
                {o.departure.slice(0, 10)}
                {o.return_at ? " — " + o.return_at.slice(0, 10) : ""}
              </p>
              <small>
                Outbound: {o.minutes ?? "—"} min, connections: {o.stops ?? "—"}.{" "}
                {o.return_at
                  ? "Return: " +
                    (o.return_minutes ?? "—") +
                    " min, connections: " +
                    (o.return_stops ?? "—") +
                    ". "
                  : ""}
                Confirm baggage and cabin class with the seller.
              </small>{" "}
              <a
                className="under"
                href={o.url}
                target="_blank"
                rel="noreferrer"
              >
                Check fare ↗
              </a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
