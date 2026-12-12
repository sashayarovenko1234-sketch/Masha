import { useState } from "react";
import places from "./data/vladivostok-places.json";
import coast from "./data/vladivostok-coast.json";
import { read, save, type Query } from "./model";
import { Icon } from "./Icon";
import "./city-explorer.css";

const categories = [
  ["sightseeing", "Sightseeing"],
  ["beaches", "Beaches"],
  ["nature", "Nature"],
  ["food", "Food"],
  ["culture", "Culture"],
  ["photo-spots", "Photo spots"],
  ["nightlife", "Nightlife"],
];
type Stop = (typeof places)[number];
const categoryName = (key: string) =>
  categories.find(([id]) => id === key)?.[1] ?? key;
const stopNumber = (p: Stop) => String(places.indexOf(p) + 1).padStart(2, "0");
const vx = (longitude: number) => (longitude - 131.78) * 1580;
const vy = (latitude: number) => (43.25 - latitude) * 2170;

function CityMap({
  stops,
  active,
  select,
}: {
  stops: Stop[];
  active: Stop;
  select: (p: Stop) => void;
}) {
  // Clustered downtown venues share addresses. Displace label centres, retaining true anchors.
  const markers: {
    x: number;
    y: number;
    ax: number;
    ay: number;
    stop: Stop;
  }[] = [];
  for (const stop of stops) {
    const ax = vx(stop.lon),
      ay = vy(stop.lat);
    let x = ax,
      y = ay;
    for (
      let i = 1;
      markers.some((m) => Math.hypot(m.x - x, m.y - y) < 30) && i < 80;
      i++
    ) {
      const r = 9 * Math.sqrt(i);
      x = ax + r * Math.cos(i * 2.4);
      y = ay + r * Math.sin(i * 2.4);
    }
    markers.push({ x, y, ax, ay, stop });
  }
  return (
    <figure className="ce-map">
      <svg
        viewBox="0 0 616 478"
        aria-label="Map of Vladivostok and the surrounding bays"
      >
        <defs>
          <pattern
            id="ce-grid"
            width="62"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M62 0H0V48"
              fill="none"
              stroke="#719993"
              strokeWidth=".6"
            />
          </pattern>
        </defs>
        <rect width="616" height="478" fill="#204b50" />
        {coast.map((polygon, i) => (
          <polygon
            key={i}
            points={polygon.map(([x, y]) => vx(x) + "," + vy(y)).join(" ")}
            fill="#c6d0b1"
            stroke="#e8e4c9"
            strokeWidth="1.5"
          />
        ))}
        <rect
          width="616"
          height="478"
          fill="url(#ce-grid)"
          pointerEvents="none"
        />
        <g className="ce-chart-type" fill="#e1e9d8">
          <text x="19" y="207" transform="rotate(-78 19 207)">
            AMUR BAY
          </text>
          <text x="425" y="392">
            USSURI BAY
          </text>
        </g>
        {markers.map(({ x, y, ax, ay, stop }) => (
          <g key={stop.id} pointerEvents="none" aria-hidden="true">
            <line x1={ax} y1={ay} x2={x} y2={y} stroke="#453c2c" />
            <circle cx={ax} cy={ay} r="2" fill="#453c2c" />
          </g>
        ))}
        {markers.map(({ x, y, stop }) => (
          <g
            key={stop.id}
            className="ce-marker"
            role="button"
            tabIndex={0}
            aria-label={"Show " + stop.name}
            aria-pressed={active.id === stop.id}
            onClick={() => select(stop)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                select(stop);
              }
            }}
          >
            <circle
              className="ce-disc"
              cx={x}
              cy={y}
              r={active.id === stop.id ? 14 : 12}
            />
            <text x={x} y={y + 4} textAnchor="middle">
              {stopNumber(stop)}
            </text>
            <title>{stop.name}</title>
          </g>
        ))}
      </svg>
      <figcaption>
        Coastline: Natural Earth · Select a numbered place
      </figcaption>
    </figure>
  );
}

function DayPicker({ stop, q }: { stop: Stop; q: Query }) {
  const key = "plan/vladivostok";
  const plan = read<{ date: string; days: string[] } | null>(key, null);
  const days: string[] =
    Array.isArray(plan?.days) &&
    plan.days.length &&
    plan.days.every((d) => typeof d === "string")
      ? plan.days
      : Array(q.nights + 1).fill("");
  const [day, choose] = useState(0);
  const [error, fail] = useState(false);
  const [, refresh] = useState(0);
  const included = days[day].split(" · ").includes(stop.name);
  function add() {
    const next = days.slice();
    next[day] = [days[day], stop.name].filter(Boolean).join(" · ");
    save(key, { date: plan?.date ?? q.date, days: next });
    fail(read<{ days: string[] } | null>(key, null)?.days?.[day] !== next[day]);
    refresh((v) => v + 1);
  }
  return (
    <div className="ce-save">
      <select
        aria-label="Itinerary day"
        value={day}
        onChange={(e) => choose(Number(e.target.value))}
      >
        {days.map((_, i) => (
          <option value={i} key={i}>
            Day {i + 1}
          </option>
        ))}
      </select>
      <button className="primary" disabled={included} onClick={add}>
        {included ? "Added to plan" : "Add to plan"}
      </button>
      <a className="under" href="#plan/vladivostok">
        View itinerary
      </a>
      {error && (
        <span role="alert">
          Could not save your plan. Check browser storage.
        </span>
      )}
    </div>
  );
}
export default function CityExplorer({ q }: { q: Query }) {
  const [category, filter] = useState("all");
  const [view, setView] = useState<"list" | "map">("list");
  const [selected, select] = useState(
    () =>
      places.find(
        (p) =>
          p.id ===
          new URLSearchParams(location.hash.split("?")[1]).get("place"),
      ) ?? places[0],
  );
  const filtered =
    category === "all" ? places : places.filter((p) => p.category === category);
  const chooseCategory = (key: string) => {
    filter(key);
    if (key !== "all" && selected.category !== key)
      select(places.find((p) => p.category === key)!);
  };
  return (
    <article className="city-explorer">
      <section className="ce-cover">
        <img
          src="/media/destinations/g-vladivostok.webp"
          alt="Golden Bridge in Vladivostok"
        />
        <div className="ce-cover-copy">
          <a href="#country/RU">Russia / Primorsky Krai</a>
          <h1>Vladivostok</h1>
          <p>
            Follow the Pacific coast from the harbour streets to the headlands
            of Ussuri Bay.
          </p>
        </div>
      </section>
      <div className="ce-content">
        <div className="ce-section-title">
          <div>
            <p className="eyebrow">City field guide</p>
            <h2>Places to explore</h2>
          </div>
          <div className="ce-tabs">
            {(["list", "map"] as const).map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {v === "list" ? "List" : "Map"}
              </button>
            ))}
          </div>
        </div>
        <div className="ce-filters" aria-label="Place categories">
          {[["all", "All places"], ...categories].map(([key, label]) => (
            <button
              key={key}
              aria-pressed={category === key}
              onClick={() => chooseCategory(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ce-layout">
          {view === "map" ? (
            <CityMap stops={filtered} active={selected} select={select} />
          ) : (
            <div className="ce-place-list" aria-label="Places">
              {filtered.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={selected.id === p.id}
                  onClick={() => select(p)}
                >
                  <span className="ce-no">{stopNumber(p)}</span>
                  <span>
                    {p.name}
                    <small>
                      {categoryName(p.category)} · {p.area}
                    </small>
                  </span>
                  <Icon name="arrow" size={18} />
                </button>
              ))}
            </div>
          )}
          <section className="ce-details" aria-live="polite">
            <div className="ce-details-top">
              <span>{categoryName(selected.category)}</span>
              <span>
                {stopNumber(selected)} / {places.length}
              </span>
            </div>
            <h3>{selected.name}</h3>
            <p>{selected.description}</p>
            <dl>
              {[
                ["When to go", selected.season],
                ["What to bring", selected.pack],
                ["Costs & access", selected.fees],
              ].map(([l, v]) => (
                <div key={l}>
                  <dt>{l}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <DayPicker stop={selected} q={q} />
            <a
              className="under"
              href={selected.source}
              target="_blank"
              rel="noreferrer"
            >
              {selected.sourceLabel} ↗
            </a>
          </section>
        </div>
        <div className="ce-next">
          <a href="#place/vladivostok">
            Vladivostok travel guide <Icon name="arrow" />
          </a>
          <a href="#budget/vladivostok">
            Plan an in-country budget <Icon name="arrow" />
          </a>
        </div>
      </div>
    </article>
  );
}
