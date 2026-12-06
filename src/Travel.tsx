import { AirfareLookup } from "./AirfareLookup";
import { useTransport } from "./transport";
import { arrivals, originFor, originLabel, originKey } from "./airports";
import { Calendar } from "./Calendar";
import { CostComparison } from "./CostComparison";
import { useEffect, useState } from "react";
import { Climate, LocalMoney, CountryWish, ComparisonChart } from "./Facts";
import { RatesInput, Scenarios, Monthly } from "./BudgetTools";
import { Gallery } from "./Gallery";
import { Icon } from "./Icon";
import {
  validDate,
  validCosts,
  inCountryCosts,
  localExpenseCount,
  budgetScenarios,
  tierLabel,
  costs,
  defaults,
  endDate,
  expenseNames,
  nav,
  photo,
  read,
  rub,
  save,
  storeCosts,
  tierInfo,
  tiers,
  type Costs,
  type Place,
  type Query,
} from "./model";
type Common = { p: Place; q: Query };
type SetQ = { setQ: (q: Query) => void };
const cssColors = [
  "#B15136",
  "#63897C",
  "#D09D60",
  "#6C89A1",
  "#A97887",
  "#7B8152",
  "#CE8C74",
  "#66718A",
  "#A08A6F",
  "#4A665D",
  "#C4A747",
  "#8E768F",
];
const byIndex = (tier: string) => Math.max(0, tiers.indexOf(tier));
const total = (a: Costs) => a.reduce<number>((s, n) => s + (n ?? 0), 0);
function ClassTabs({ q, setQ }: { q: Query } & SetQ) {
  return (
    <div className="chips tier">
      {tiers.map((t) => (
        <button
          key={tierLabel(t)}
          aria-pressed={q.tier === t}
          className={q.tier === t ? "active" : ""}
          onClick={() => setQ({ ...q, tier: t })}
        >
          {tierLabel(t)}
        </button>
      ))}
    </div>
  );
}
function Conditions({ q, setQ }: { q: Query } & SetQ) {
  return (
    <div className="fields conditions">
      <label>
        Departure city
        <input
          value={originLabel(q.origin)}
          list="origins"
          onChange={(e) => setQ({ ...q, origin: originKey(e.target.value) })}
        />
      </label>
      <label>
        Start date
        <input
          type="date"
          value={q.date}
          onChange={(e) => setQ({ ...q, date: e.target.value })}
        />
      </label>
      {(["nights", "guests"] as const).map((k, i) => (
        <label key={k}>
          {i ? "Travellers" : "Nights"}
          <input
            type="number"
            min="1"
            max={i ? 99 : 365}
            value={q[k]}
            onChange={(e) =>
              setQ({
                ...q,
                [k]: Math.min(
                  i ? 99 : 365,
                  Math.max(1, Math.trunc(+e.target.value)),
                ),
              })
            }
          />
        </label>
      ))}
    </div>
  );
}
function Offers({ p, q }: Common) {
  const data = useTransport(q, p.id);
  const dd = (s: string) => s.slice(8, 10) + s.slice(5, 7);
  const arrival = arrivals[p.id];
  const origin = originFor(q.origin);
  const dated =
    validDate(q.date) &&
    arrival &&
    origin &&
    q.guests <= 9 &&
    origin.iata !== arrival.iata;
  const flight = dated
    ? "https://www.aviasales.ru/search/" +
      origin.iata +
      dd(q.date) +
      arrival.iata +
      dd(endDate(q.date, q.nights)) +
      q.guests
    : "https://www.aviasales.ru/";
  const stay =
    "https://www.trip.com/hotels/list?" +
    new URLSearchParams({
      keyword: p.name,
      checkin: q.date,
      checkout: endDate(q.date, q.nights),
      adult: String(q.guests),
    });
  return (
    <section className="article-part">
      <h2>Getting there and staying over</h2>
      {data.map((o, i) => (
        <article key={i} className="offer">
          <b>
            {o.provider} · {rub(o.price)}
          </b>
          <p>
            {o.direction} · {o.carrier} · {o.duration} · stops: {o.stops} ·{" "}
            {o.baggage} · {o.service_class}
          </p>
          <small>Last checked {o.checked_at}</small>{" "}
          <a href={o.url} target="_blank" rel="noreferrer">
            View offer ↗
          </a>
        </article>
      ))}
      <div className="offer-grid">
        <div>
          <Icon name="plane" />
          <h3>Transport</h3>
          <p>
            {originLabel(q.origin)} → {p.name}.{" "}
            {data.length
              ? "Check the provider for availability."
              : "No verified fare for these dates."}
          </p>
          {arrival && (
            <p className="sub">
              Arrival airport: {arrival.name} ({arrival.iata}), about{" "}
              {arrival.km} km from the destination in a straight line. Check
              flights for your dates.
            </p>
          )}
          <a className="under" href={flight} target="_blank" rel="noreferrer">
            {dated ? "Search these dates" : "Open Aviasales"} ↗
          </a>
        </div>
        <div>
          <Icon name="pin" />
          <h3>Accommodation</h3>
          <p>
            {tierInfo[byIndex(q.tier)][0]}. Check the room type and rate with
            the property.
          </p>
          <a className="under" href={stay} target="_blank" rel="noreferrer">
            Find a place to stay ↗
          </a>
        </div>
      </div>
      <AirfareLookup
        key={[p.id, q.origin, q.date, q.nights].join("/")}
        p={p}
        q={q}
      />
      {!!p.stays?.length && (
        <div className="hotel-list">
          <h3>Where to stay</h3>
          <p className="sub">
            Properties listed in the destination guide. Check current rates and
            terms directly for your dates.
          </p>
          {[...p.stays]
            .sort(
              (a, b) => Number(b.tier === q.tier) - Number(a.tier === q.tier),
            )
            .slice(0, 4)
            .map((h) => (
              <div key={h.url + h.name}>
                <b>{h.name}</b>
                {h.address && <small>{h.address}</small>}
                <span>
                  {tierLabel(h.tier) || "Unclassified"} · rate unavailable
                </span>
                <a
                  className="under"
                  href={h.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Property website ↗
                </a>
              </div>
            ))}
          <a
            className="under"
            href={p.stays[0].source}
            target="_blank"
            rel="noreferrer"
          >
            Wikivoyage accommodation listings ↗
          </a>
        </div>
      )}
    </section>
  );
}
export function Guide({
  p,
  q,
  setQ,
  favorite,
  compared,
  fav,
  compare,
}: Common &
  SetQ & {
    favorite: boolean;
    compared: boolean;
    fav: () => void;
    compare: () => void;
  }) {
  return (
    <>
      <section
        className="guide-hero"
        style={
          p.image
            ? {
                backgroundImage:
                  'linear-gradient(0deg,#101d20cf,transparent 95%),url("' +
                  photo(p) +
                  '")',
              }
            : undefined
        }
      >
        <div className="wrap">
          <a href="#catalog">← Atlas</a>
          <p className="eyebrow">
            <a href={"#country/" + p.iso}>{p.country}</a>　/　FIELD GUIDE
          </p>
          <h1>{p.name}</h1>
          <p>{p.tags.join("　·　")}</p>
        </div>
      </section>
      <div className="wrap guide-layout">
        <div>
          <section className="article-part">
            <span className="eyebrow">
              <i />
              INTRODUCTION
            </span>
            <h2>About this place</h2>
            <p className="lead">{p.description}</p>
            {p.id === "vladivostok" && (
              <a className="primary" href="#city/vladivostok">
                Explore places in Vladivostok <Icon name="arrow" />
              </a>
            )}
            {p.sights.length > 0 && (
              <>
                <h3>What to see</h3>
                <ul>
                  {p.sights.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
          <section className="article-part">
            <h2>Travel style</h2>
            <ClassTabs q={q} setQ={setQ} />
            <div className="facts">
              {tierInfo[byIndex(q.tier)].map((s, i) => (
                <div key={s}>
                  <small>
                    {["Accommodation", "Transport", "Experiences"][i]}
                  </small>
                  <b>{s}</b>
                </div>
              ))}
            </div>
          </section>
          <Gallery key={p.id} p={p} />
          <Climate p={p} q={q} />
          <section className="article-part">
            <h2>Food and local customs</h2>
            <p>{p.food}</p>
            <p>{p.tip}</p>
            <a
              className="under"
              href={p.countryGuide}
              target="_blank"
              rel="noreferrer"
            >
              Country guide ↗
            </a>
          </section>
          <Offers p={p} q={q} />
          <section className="article-part">
            <h2>Before you go</h2>
            <dl>
              <dt>Currency</dt>
              <dd>{p.currency || "Check with a local provider"}</dd>
              {p.best && (
                <>
                  <dt>Season</dt>
                  <dd>{p.best}</dd>
                </>
              )}
              <dt>Entry and documents</dt>
              <dd>
                <b>{p.visa}</b>
                <p className="sub">
                  For Russian passport holders · {p.visaDate}. Requirements
                  depend on your documents, length of stay and purpose of
                  travel.{" "}
                  <a href={p.visaSource} target="_blank" rel="noreferrer">
                    Reference ↗
                  </a>
                </p>
                <a
                  href="https://www.kdmid.ru/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Russian consular department ↗
                </a>
              </dd>
              <dt>Payment</dt>
              <dd>
                Check acceptance with your card issuer and the merchant before
                paying.
              </dd>
            </dl>
            <LocalMoney p={p} />
            <a
              className="under"
              href={p.source}
              target="_blank"
              rel="noreferrer"
            >
              Destination source ↗
            </a>
            {p.credit && (
              <p className="sub">
                Photo credit:{" "}
                <a href={p.photoSource} target="_blank" rel="noreferrer">
                  {p.credit} · {p.license} ↗
                </a>
              </p>
            )}
          </section>
        </div>
        <aside className="sticky">
          <span className="eyebrow">YOUR TRIP</span>
          <details className="trip-settings">
            <summary>Edit trip details</summary>
            <Conditions q={q} setQ={setQ} />
          </details>
          <h3>{p.name}</h3>
          <p>
            {originLabel(q.origin)} · {q.guests} guests · {q.nights} nights
          </p>
          <a className="primary" href={"#budget/" + p.id}>
            Build a local budget <Icon name="arrow" />
          </a>
          <a className="listlink" href={"#plan/" + p.id}>
            Trip planner →
          </a>
          <button onClick={fav}>
            <Icon name={favorite ? "check" : "heart"} />
            {favorite ? "Saved to favourites" : "Save to favourites"}
          </button>
          <button onClick={compare}>
            <Icon name={compared ? "check" : "compare"} />
            {compared ? "Added to comparison" : "Add to comparison"}
          </button>
          <CountryWish key={p.id} p={p} />
          <a className="under" href={"#map/" + p.id}>
            View on globe ↗
          </a>
        </aside>
      </div>
    </>
  );
}
export function Budget({ p, q, setQ }: Common & SetQ) {
  const [variant, setVariant] = useState("Средний"),
    [, rev] = useState(0);
  const tierKey = (v: string) => q.tier + (v === "Средний" ? "" : "/" + v);
  const vals = costs(p.id, tierKey(variant), q),
    sum = total(vals),
    missing = vals.filter((x) => x === null).length;
  const edit = (i: number, v: string) => {
    const a = [...vals];
    a[i] = v === "" ? null : Math.max(0, Math.min(1e12, Number(v) || 0));
    storeCosts(p.id, tierKey(variant), q, a);
    rev((x) => x + 1);
  };
  let offset = 0;
  const grad = vals
    .map((n, i) => {
      const last = offset;
      offset += sum ? ((n ?? 0) / sum) * 100 : 0;
      return cssColors[i] + " " + last + "% " + offset + "%";
    })
    .join(",");
  return (
    <div className="wrap interior">
      <a href={"#place/" + p.id} className="under">
        ← {p.name}
      </a>
      <h1>In-country budget</h1>
      <p className="sub">
        Enter the group’s costs in rubles for the full stay. Flights and flight
        baggage are excluded. Enter zero for a known free item; leave unknown
        costs blank.
      </p>
      <Conditions q={q} setQ={setQ} />
      <ClassTabs q={q} setQ={setQ} />
      <RatesInput q={q} apply={edit} />
      <div className="budget-layout">
        <div>
          <div className="chips">
            {budgetScenarios.map(({ key: v, label }) => (
              <button
                key={v}
                className={v === variant ? "active" : ""}
                onClick={() => setVariant(v)}
              >
                {label}
              </button>
            ))}
          </div>
          {expenseNames.map(
            (n, i) =>
              i >= 2 && (
                <label key={n} className="expense">
                  <span>
                    <i style={{ background: cssColors[i] }} />
                    {n}
                  </span>
                  <input
                    aria-label={n}
                    type="number"
                    min="0"
                    placeholder="Unknown"
                    value={vals[i] ?? ""}
                    onChange={(e) => edit(i, e.target.value)}
                  />
                  <small>₽</small>
                </label>
              ),
          )}
        </div>
        <aside className="budget-box">
          <span className="eyebrow">KNOWN EXPENSES</span>
          <h2>{rub(sum)}</h2>
          <div
            className="donut"
            style={{
              background: sum ? "conic-gradient(" + grad + ")" : "#66766d",
            }}
          >
            <b>
              {localExpenseCount - missing}/{localExpenseCount}
            </b>
          </div>
          <p>{missing ? "Unknown expenses: " + missing : "Budget complete"}</p>
          <dl>
            <dt>Per person</dt>
            <dd>{rub(sum / q.guests)}</dd>
            <dt>Per day for the group</dt>
            <dd>{rub(sum / (q.nights + 1))}</dd>
          </dl>
          {vals.map((n, i) =>
            n && sum ? (
              <small key={i}>
                {expenseNames[i]} · {Math.round((n / sum) * 100)}%<br />
              </small>
            ) : null,
          )}
          <button onClick={() => window.print()}>Print / PDF</button>
        </aside>
      </div>
      <Scenarios p={p} q={q} />
      <Monthly p={p} q={q} />
    </div>
  );
}
export function Compare({
  places,
  ids,
  setIds,
  q,
  setQ,
  toast,
}: {
  places: Place[];
  ids: string[];
  setIds: (v: string[]) => void;
  q: Query;
  toast: (s: string) => void;
} & SetQ) {
  const [snapshot, setSnapshot] = useState<{
    conditions: string;
    budgets: Record<string, Costs>;
  } | null>(null);
  const conditions = (v: Query) =>
    JSON.stringify([v.origin, v.date, v.guests, v.nights, v.tier]);
  const shared =
    snapshot?.conditions === conditions(q) ? snapshot.budgets : null;
  const budgetFor = (id: string) => shared?.[id] ?? costs(id, q.tier, q);
  useEffect(() => {
    const applyLink = () => {
      const s = new URLSearchParams(location.hash.split("?")[1]);
      setSnapshot(null);
      if (!s.has("ids")) return;
      setIds(
        [...new Set((s.get("ids") || "").split(","))]
          .filter((id) => places.some((p) => p.id === id))
          .slice(0, 6),
      );
      let n = Number(s.get("n")),
        g = Number(s.get("g"));
      const query = {
        ...defaults,
        origin: originKey(s.get("from") || defaults.origin),
        nights: n >= 1 && n <= 365 ? Math.floor(n) : 7,
        guests: g >= 1 && g <= 99 ? Math.floor(g) : 2,
        date: validDate(s.get("d") || "") ? s.get("d")! : "",
        tier: tiers.includes(s.get("t") || "") ? s.get("t")! : "Стандарт",
      };
      setQ(query);
      try {
        const budgets: unknown = JSON.parse(s.get("cost") || "null");
        if (budgets && typeof budgets === "object" && !Array.isArray(budgets)) {
          const valid = Object.fromEntries(
            Object.entries(budgets)
              .filter(
                ([id, c]) => places.some((p) => p.id === id) && validCosts(c),
              )
              .slice(0, 6)
              .map(([id, c]) => [id, inCountryCosts(c)]),
          );
          setSnapshot({ conditions: conditions(query), budgets: valid });
        }
      } catch {
        setSnapshot(null);
      }
    };
    applyLink();
    window.addEventListener("hashchange", applyLink);
    return () => window.removeEventListener("hashchange", applyLink);
  }, []);
  const selected = ids
    .map((id) => places.find((p) => p.id === id))
    .filter((p): p is Place => !!p);
  async function share() {
    const url =
      location.href.split("#")[0] +
      "#compare?" +
      new URLSearchParams({
        ids: ids.join(","),
        d: q.date,
        g: String(q.guests),
        n: String(q.nights),
        from: q.origin,
        t: q.tier,
        cost: JSON.stringify(
          Object.fromEntries(ids.map((id) => [id, budgetFor(id)])),
        ),
      });
    try {
      await navigator.clipboard.writeText(url);
      toast("Comparison link copied");
    } catch {
      prompt("Comparison link", url);
    }
  }
  return (
    <div className="wrap interior">
      <span className="eyebrow">
        <i />
        TRIP PLANNING
      </span>
      <h1>Compare destinations</h1>
      <p>
        Compare up to six places for the same dates, party size and travel
        style.
      </p>
      {shared && (
        <p className="sub">
          Showing the budgets in the shared link.{" "}
          <button onClick={() => setSnapshot(null)}>Use my budgets</button>
        </p>
      )}
      <Conditions q={q} setQ={setQ} />
      <ClassTabs q={q} setQ={setQ} />
      <div className="toolbar">
        <select
          aria-label="Add to comparison"
          disabled={ids.length >= 6}
          value=""
          onChange={(e) => setIds([...ids, e.target.value])}
        >
          <option value="">Choose a destination</option>
          {places
            .filter((p) => !ids.includes(p.id))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.country}
              </option>
            ))}
        </select>
        {selected.length > 0 && (
          <button onClick={share}>Share comparison and budgets ↗</button>
        )}
      </div>
      {selected.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Destination</th>
                {selected.map((p) => (
                  <th key={p.id}>
                    {p.image && <img src={photo(p)} alt="" />}
                    <h3>{p.name}</h3>
                    <button
                      onClick={() => setIds(ids.filter((id) => id !== p.id))}
                    >
                      Remove
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                "Country",
                "Interests",
                "Sights",
                "Entry for Russian citizens",
                "Local currency",
                "Local transport",
                "Accommodation",
                "Food",
                "Total in-country budget",
              ].map((l, i) => (
                <tr key={l}>
                  <th>{l}</th>
                  {selected.map((p) => {
                    const c = budgetFor(p.id);
                    return (
                      <td key={p.id}>
                        {[
                          p.country,
                          p.tags.join(", "),
                          p.sights.slice(0, 3).join(" · "),
                          p.visa,
                          p.currency,
                          c[4] !== null ? rub(c[4]) : "",
                          c[2] !== null ? rub(c[2]) : "",
                          c[3] !== null ? rub(c[3]) : "",
                          c.every((v) => v !== null) ? rub(total(c)) : null,
                        ][i] ||
                          (i === 8 ? (
                            <a href={"#budget/" + p.id}>Build budget →</a>
                          ) : (
                            "Unavailable"
                          ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <ComparisonChart places={selected} q={q} />
          <CostComparison places={selected} budgetFor={budgetFor} />
        </div>
      ) : (
        <p className="empty">Choose your first destination above.</p>
      )}
    </div>
  );
}
type Plan = { date: string; days: string[] };
export function Planner({ p, q }: Common) {
  const initial = (): Plan => {
    const stored = read<Partial<Plan> | null>("plan/" + p.id, null);
    const date =
      typeof stored?.date === "string" && validDate(stored.date)
        ? stored.date
        : stored?.date === ""
          ? ""
          : q.date;
    const days =
      Array.isArray(stored?.days) &&
      stored.days.length &&
      stored.days.every((day) => typeof day === "string")
        ? stored.days
        : Array.from({ length: q.nights + 1 }, (_, i) => p.sights[i] || "");
    return { date, days };
  };
  const [v, set] = useState<Plan>(initial),
    [msg, status] = useState("");
  useEffect(() => {
    set(initial());
    status("");
  }, [p.id]);
  function edit(i: number, val: string) {
    set({ ...v, days: v.days.map((x, j) => (j === i ? val : x)) });
    status("");
  }
  return (
    <div className="wrap interior">
      <a className="under" href={"#place/" + p.id}>
        ← {p.name}
      </a>
      <h1>Trip planner</h1>
      <p className="lead">
        {p.name} · {p.country}
      </p>
      <label className="field">
        Arrival date
        <input
          type="date"
          value={v.date}
          onChange={(e) => {
            set({ ...v, date: e.target.value });
            status("");
          }}
        />
      </label>
      <Calendar start={v.date} days={v.days} />
      {v.days.map((d, i) => (
        <label className="plan-row" key={i}>
          <strong>
            {v.date
              ? new Date(endDate(v.date, i) + "T12:00:00").toLocaleDateString(
                  "en-GB",
                  { weekday: "short", day: "numeric", month: "long" },
                )
              : "Day " + (i + 1)}
          </strong>
          <input
            id={"plan-day-" + i}
            aria-label={"Day itinerary " + (i + 1)}
            value={d}
            placeholder="Add a place or activity"
            onChange={(e) => edit(i, e.target.value)}
          />
        </label>
      ))}
      <div className="toolbar">
        <button
          onClick={() => {
            set({ ...v, days: [...v.days, ""] });
            status("");
          }}
        >
          Add a day
        </button>
        <button
          className="primary"
          onClick={() => {
            save("plan/" + p.id, v);
            status("Itinerary saved to My trips");
          }}
        >
          Save itinerary
        </button>
        <button onClick={() => window.print()}>Print / PDF</button>
      </div>
      <p role="status">{msg}</p>
    </div>
  );
}
