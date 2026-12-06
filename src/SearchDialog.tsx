import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { originKey, originLabel } from "./airports";
import { tierLabel, tiers, type Place, type Query } from "./model";
export function SearchDialog({
  initial,
  places,
  close,
  apply,
}: {
  initial: Query;
  places: Place[];
  close: () => void;
  apply: (q: Query) => void;
}) {
  const [query, setQuery] = useState(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const change = <K extends keyof Query>(k: K, v: Query[K]) =>
    setQuery((q) => ({ ...q, [k]: v }));
  return (
    <dialog ref={dialog} onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply({ ...query, origin: query.origin.trim() });
        }}
      >
        <div className="section-title">
          <h3>Trip preferences</h3>
          <button type="button" aria-label="Close" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <div className="fields">
          {(
            ["origin", "where", "date", "nights", "guests", "budget"] as const
          ).map((k, i) => (
            <label key={k}>
              {
                [
                  "Departure city",
                  "Destination",
                  "Start date",
                  "Nights",
                  "Travellers",
                  "In-country group budget, ₽",
                ][i]
              }
              <input
                required={["origin", "guests", "nights"].includes(k)}
                list={k === "origin" ? "origins" : undefined}
                type={i < 2 ? "text" : i === 2 ? "date" : "number"}
                min={i === 5 ? 0 : 1}
                max={k === "guests" ? 99 : k === "nights" ? 365 : undefined}
                value={k === "origin" ? originLabel(query.origin) : query[k]}
                onChange={(e) =>
                  change(
                    k,
                    k === "guests" || k === "nights"
                      ? Number(e.target.value)
                      : k === "origin"
                        ? originKey(e.target.value)
                        : e.target.value,
                  )
                }
              />
            </label>
          ))}
          <label>
            Travel class
            <select
              value={query.tier}
              onChange={(e) => change("tier", e.target.value)}
            >
              {tiers.map((v) => (
                <option key={v} value={v}>
                  {tierLabel(v)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Travel style
            <select
              value={query.type}
              onChange={(e) => change("type", e.target.value)}
            >
              <option value="">Any style</option>
              {[...new Set(places.flatMap((p) => p.tags))].sort().map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Preferred monthly temperature, °C (±5)
            <input
              type="number"
              min="-60"
              max="60"
              placeholder="Any"
              value={query.temp || ""}
              onChange={(e) => change("temp", e.target.value)}
            />
          </label>
          <label>
            Connections
            <select
              aria-label="Connections"
              value={query.maxStops || ""}
              onChange={(e) => change("maxStops", e.target.value)}
            >
              <option value="">Any</option>
              <option value="0">Nonstop only</option>
              <option value="1">Up to one</option>
              <option value="2">Up to two</option>
            </select>
          </label>
          <label>
            Maximum travel time in hours
            <input
              type="number"
              min="1"
              max="96"
              value={query.maxHours || ""}
              placeholder="Any"
              onChange={(e) => change("maxHours", e.target.value)}
            />
          </label>
          <label>
            Entry requirements
            <select
              value={query.visaFree ? "free" : ""}
              onChange={(e) => change("visaFree", !!e.target.value)}
            >
              <option value="">Any</option>
              <option value="free">Visa-free or domestic</option>
            </select>
          </label>
        </div>
        <button className="primary">
          Show destinations <Icon name="arrow" />
        </button>
      </form>
    </dialog>
  );
}
