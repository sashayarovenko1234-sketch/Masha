import { useEffect, useState } from "react";
import type { Query } from "./model";
export type RouteOffer = {
  id: string;
  stops: number;
  duration_minutes?: number;
  checked_at: string;
  price: number;
  provider: string;
  direction: string;
  carrier: string;
  duration: string;
  baggage: string;
  service_class: string;
  url: string;
};
export function useTransport(q: Query, id?: string, enabled = true) {
  const params = new URLSearchParams({
    origin: q.origin,
    date: q.date,
    nights: String(q.nights),
    guests: String(q.guests),
    tier: q.tier,
  });
  if (id) params.set("id", id);
  const url = "/api/" + (id ? "offers" : "routes") + "?" + params;
  const [result, set] = useState<{ url: string; rows: RouteOffer[] } | null>(
    null,
  );
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : []))
      .then((rows) => {
        if (!controller.signal.aborted)
          set({ url, rows: Array.isArray(rows) ? rows : [] });
      })
      .catch(() => {
        if (!controller.signal.aborted) set({ url, rows: [] });
      });
    return () => controller.abort();
  }, [url, enabled]);
  return result?.url === url ? result.rows : [];
}
