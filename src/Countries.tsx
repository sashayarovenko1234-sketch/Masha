import "./country.css";
import { useState } from "react";
import { type Place } from "./model";
import { Icon } from "./Icon";

export default function Countries({ places }: { places: Place[] }) {
  const [term, setTerm] = useState("");
  const groups = new Map<string, Place[]>();
  for (const p of places) {
    if (!groups.has(p.iso)) groups.set(p.iso, []);
    groups.get(p.iso)!.push(p);
  }
  const countries = [...groups.values()].sort((a, b) =>
    a[0].country.localeCompare(b[0].country, "en"),
  );
  const featured = ["RU", "JP", "IT"]
    .map((iso) => groups.get(iso))
    .filter((g): g is Place[] => !!g);
  const results = countries.filter((g) =>
    [g[0].country, ...g.map((p) => p.name)].some((s) =>
      s.toLowerCase().includes(term.trim().toLowerCase()),
    ),
  );
  return (
    <section className="wrap interior country-index">
      <div className="country-index-heading">
        <h1>Countries</h1>
        <p>
          {countries.length} country guides · {places.length} destinations
        </p>
      </div>
      {!term && (
        <div className="country-features">
          {featured.map((group) => {
            const first = group[0],
              cover = group.find((p) => p.id === "vladivostok") ?? first;
            return (
              <a key={first.iso} href={"#country/" + first.iso}>
                <img src={cover.image} alt="" />
                <span>{first.country}</span>
              </a>
            );
          })}
        </div>
      )}
      <label className="quick">
        <Icon name="search" />
        <input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-label="Find a country or city"
          placeholder="Find a country or city"
        />
      </label>
      <div className="country-directory">
        {results.map((group) => (
          <a key={group[0].iso} href={"#country/" + group[0].iso}>
            <span>{group[0].country}</span>
            <small>
              {group.length} {group.length === 1 ? "guide" : "guides"}
            </small>
          </a>
        ))}
      </div>
      {!results.length && <p>No country or city matches your search.</p>}
    </section>
  );
}
