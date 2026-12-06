import { useMemo, useState } from "react";
import { costs, monthFor, tiers, type Query, type Place, rub } from "./model";
const options = [
  "Editor’s picks",
  "Lower budgets",
  "Value per sight",
  "Premium",
  "Visa-free",
  "Beaches",
  "Skiing",
  "Active travel",
  "Off the beaten path",
  "Russia",
  "By season",
];
const popular = ["istanbul", "phuket", "tokyo", "dubai", "hanoi", "sochi"];
export function Collections({
  places,
  q,
  open,
}: {
  places: Place[];
  q: Query;
  open: (id: string, tier?: string) => void;
}) {
  const [kind, select] = useState(options[0]);
  const fromCosts = kind === "Lower budgets" || kind === "Value per sight";
  const results = useMemo(() => {
    const preferredTemperature = Number(q.temp || 22);
    const a = places.map((p) => {
      const c = costs(p.id, q.tier, q);
      return {
        p,
        amount: c.every((x) => x !== null)
          ? c.reduce<number>((s, n) => s + (n || 0), 0)
          : null,
      };
    });
    switch (kind) {
      case "Editor’s picks":
        return popular
          .map((id) => a.find((v) => v.p.id === id))
          .filter((v): v is (typeof a)[number] => !!v);
      case "Lower budgets":
      case "Value per sight":
        return a
          .filter((v) => v.amount !== null)
          .sort((x, y) =>
            kind === "Lower budgets"
              ? x.amount! - y.amount!
              : x.amount! / Math.max(1, x.p.sights.length) -
                y.amount! / Math.max(1, y.p.sights.length),
          );
      case "Premium":
        return a.filter((v) =>
          [
            "dubai",
            "zermatt",
            "male",
            "lake-como",
            "italy",
            "maafushi",
            "doha",
          ].includes(v.p.id),
        );
      case "Visa-free":
        return a.filter((v) => v.p.visa === "Visa-free");
      case "Beaches":
        return a.filter((v) => /coast|beach/i.test(v.p.tags.join(" ")));
      case "Skiing":
        return a.filter((v) => /ski/i.test(v.p.tags.join(" ")));
      case "Active travel":
        return a.filter((v) => v.p.tags.includes("Active travel"));
      case "Off the beaten path":
        return a.filter((v) =>
          [
            "petra",
            "wadi-rum",
            "ushuaia",
            "san-pedro-de-atacama",
            "troms",
            "goreme",
          ].includes(v.p.id),
        );
      case "Russia":
        return a.filter((v) => v.p.iso === "RU");
      default:
        return a
          .filter(
            (v) =>
              v.p.climate &&
              Math.abs(v.p.climate.months[monthFor(q)] - preferredTemperature) <
                5,
          )
          .sort(
            (a, b) =>
              Math.abs(
                a.p.climate!.months[monthFor(q)] - preferredTemperature,
              ) -
              Math.abs(b.p.climate!.months[monthFor(q)] - preferredTemperature),
          );
    }
  }, [places, q, kind]);
  return (
    <section className="collections">
      <span className="eyebrow">
        <i />
        COLLECTIONS
      </span>
      <h2>Where to go</h2>
      <div className="chips">
        {options.map((o) => (
          <button
            key={o}
            className={kind === o ? "active" : ""}
            onClick={() => select(o)}
          >
            {o}
          </button>
        ))}
      </div>
      {kind === "Editor’s picks" && (
        <small>A shortlist chosen by the ATLAS editors.</small>
      )}
      {kind === "Value per sight" && (
        <small>
          Ranked by your complete in-country budget per sight in the guide.
        </small>
      )}
      {!results.length ? (
        <p className="empty">
          {fromCosts
            ? "Fill in all in-country expenses for a destination to include it here."
            : "No destinations match this collection for your trip."}
        </p>
      ) : (
        <div className="collection-grid">
          {results.slice(0, 6).map(({ p, amount }) => (
            <button
              key={p.id}
              onClick={() =>
                open(p.id, kind === "Premium" ? tiers[3] : undefined)
              }
            >
              <img src={p.image} alt="" loading="lazy" />
              <span>
                <small>{p.country}</small>
                <b>{p.name}</b>
                <em>
                  {fromCosts
                    ? rub(amount!)
                    : kind === "By season"
                      ? p.climate!.months[monthFor(q)].toFixed(0) +
                        " °C in your travel month"
                      : kind === "Visa-free"
                        ? "Entry guide for Russian citizens"
                        : p.tags[0]}
                </em>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
