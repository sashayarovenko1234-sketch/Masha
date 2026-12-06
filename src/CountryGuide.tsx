import { useState } from "react";
import { monthFor, rub, type Place, type Query } from "./model";
import "./country.css";

const overview: Record<string, string> = {
  AR: "Atlantic city life gives way to wine country and Patagonian distances. Choose a region before deciding how many stops to make.",
  AM: "Yerevan is a starting point for highland monasteries, canyon walks and the shores of Lake Sevan.",
  AT: "Rail-connected cities meet Alpine valleys. Museum days and mountain days run to different seasonal calendars.",
  AU: "Coastal cities, tropical reefs and inland landscapes lie far apart. Latitude matters as much as the month.",
  AZ: "The Caspian shore leads inland to Caucasus foothills, caravan towns and mountain landscapes.",
  BR: "Atlantic beaches and energetic cities share a country of continental distances and distinct regional climates.",
  CA: "Pacific rainforests, Rocky Mountain lakes and eastern cities make for very different journeys across Canada.",
  CH: "Lakefront towns sit below high mountain passes. A valley forecast tells only part of the story at altitude.",
  CL: "From the Atacama to Patagonia, Chile changes climate over an exceptionally long north–south journey.",
  CN: "Imperial capitals, river landscapes and contemporary megacities reward exploring one region at a time.",
  CU: "Caribbean ports and inland valleys reveal different sides of Cuba, from colonial streets to agricultural landscapes.",
  CZ: "Bohemian river towns and historic city centres lend themselves to short walks between squares, castles and cafés.",
  DE: "Germany’s regions link historic centres, contemporary culture and river or mountain landscapes by road and rail.",
  DK: "Copenhagen brings harbour walks, neighbourhood cafés and Danish design within one compact urban region.",
  EG: "Red Sea reefs and Nile Valley archaeology have different settings, travel times and conditions on the ground.",
  ES: "Spain’s Mediterranean, Atlantic and inland cities have distinct climates, cuisines and rhythms of daily life.",
  FR: "Atlantic and Mediterranean coasts, Alpine valleys and historic cities give each French region a different pace.",
  GB: "Historic cities, performing arts and upland walks make a varied journey across Britain’s distinct regions.",
  GE: "Tbilisi’s streets lead to wine country, Caucasus valleys and the Black Sea; weather changes sharply with elevation.",
  GR: "Ancient sites on the mainland and island harbours are linked by distinct road and ferry networks.",
  HU: "Budapest’s Danube banks, thermal baths and hillside viewpoints offer several ways to spend a city stay.",
  ID: "Volcanic islands separate coastal villages, temple landscapes and major cities; island transfers shape the itinerary.",
  IN: "Historic cities, tropical coasts and Himalayan regions have distinct monsoon patterns and very different distances.",
  IS: "Iceland’s settlements sit among volcanic landscapes and exposed coastlines. Daylight and road conditions shape outdoor days.",
  IT: "Italy changes character from Alpine lakes to Mediterranean ports. Regional food and walkable historic centres reward longer stops.",
  JO: "Desert valleys and rock-cut monuments lie inland from the capital and the small Red Sea coast.",
  JP: "Japan’s cities, mountain basins and volcanic landscapes offer different ways to travel, from neighbourhood walks to lakeside stays.",
  KE: "Indian Ocean coastal towns and inland highlands are separated by substantial distances and different seasonal conditions.",
  KH: "Mekong riverfronts and the temple landscapes around Siem Reap offer contrasting bases for exploring Cambodia.",
  KR: "Korean city districts bring street food and museums close to hill trails, with a different rhythm on the coast.",
  KZ: "Steppe, mountain ranges and modern cities stretch across Kazakhstan. Pick a regional base to limit transfer days.",
  LK: "Coastal Sri Lanka and its tea-growing highlands have distinct weather patterns and travelling times.",
  MA: "Atlantic towns, medinas and Atlas foothills offer different temperatures and landscapes within Morocco.",
  MU: "Mauritius pairs Indian Ocean lagoons with inland hills, markets and walking trails.",
  MV: "The Maldives is a chain of coral atolls. Island transfers and the choice of a local or resort island shape a stay.",
  MX: "Mexico’s highland cities, archaeological sites and Caribbean beaches sit in very different regions and climates.",
  MY: "Malaysian cities, tropical islands and forested hills offer distinct food traditions and seasonal conditions.",
  NL: "Waterways and compact city centres connect museums, markets and neighbourhood walks in the Netherlands.",
  NO: "Norway’s fjords and mountain roads make the journey part of the itinerary. Daylight and transport schedules vary with the season.",
  NP: "The Kathmandu Valley’s temples and Nepal’s mountain gateways sit at very different elevations.",
  NZ: "Volcanic landscapes, alpine valleys and coastal towns are spread across two main islands, with travel times shaped by terrain.",
  OM: "Oman’s coastal settlements give way to desert plateaus and mountain villages, where elevation changes the weather.",
  PE: "Peru rises from the Pacific coast to high Andean cities. Build time for altitude and overland journeys into the route.",
  PH: "Island landscapes, urban hubs and marine sites are spread across an archipelago where transfers depend on weather.",
  PT: "Portuguese river cities and Atlantic coasts invite neighbourhood walks, seafood stops and trips between distinct regions.",
  QA: "Doha brings Gulf waterfronts, museums and covered markets together; outdoor plans depend heavily on the season.",
  RU: "Pacific bays, Baltic ports and Siberian lakes belong to different regional trips. Start with one region and build around it.",
  SC: "The Seychelles combines granite islands, Indian Ocean beaches and forested interiors. Sea conditions affect island travel.",
  SE: "Stockholm spreads across waterways and islands, with museums, neighbourhood walks and access to an extensive archipelago.",
  SG: "Singapore puts hawker centres, tropical gardens, museums and harbour districts within a single city-state.",
  TH: "Thailand’s northern hills, capital and island coasts have distinct food traditions and different wet seasons.",
  TN: "Tunisia’s Mediterranean cities and inland archaeological sites offer different ways to combine culture and coastal time.",
  TR: "Istanbul’s waterways, Anatolian landscapes and Mediterranean resorts form distinct regions with different travel seasons.",
  TZ: "Mainland highlands and Zanzibar’s coast offer different climates, activities and transport connections.",
  US: "The United States spans multiple climates and time zones. Compare regions before combining cities in a single trip.",
  UZ: "Uzbekistan’s Silk Road cities link tiled monuments, bazaars and old quarters across a dry continental landscape.",
  VN: "Northern highlands, central coastal towns and southern cities have different rainfall patterns and local cuisines.",
  ZA: "South Africa combines Atlantic and Indian Ocean coasts with inland plateaus. Outdoor conditions vary greatly by region.",
  AE: "The Emirates span Gulf cities, desert landscapes and mountain foothills. Summer heat shapes the practical hours for outdoor visits.",
};
const months = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2025, i, 1)),
  ),
);
type Topic = "All" | "Nature" | "Culture" | "Beaches" | "Food";
const topics: Topic[] = ["All", "Nature", "Culture", "Beaches", "Food"];
const isOutdoor = (p: Place) =>
  p.tags.some((t) => ["Nature", "Skiing", "Active travel"].includes(t));
const isUrban = (p: Place) =>
  p.tags.some((t) => ["Culture", "Cities"].includes(t));
function match(p: Place, focus: Topic) {
  switch (focus) {
    case "Nature":
      return isOutdoor(p);
    case "Culture":
      return isUrban(p);
    case "Beaches":
      return p.tags.includes("Coast");
    case "Food":
      return Boolean(p.food?.trim());
    default:
      return true;
  }
}
const guideLink = (p: Place) =>
  p.id === "vladivostok" ? "#city/vladivostok" : "#place/" + p.id;
const prettyTemp = (t: number) => Math.round(t) + " °C";
const destinationTemp = (p: Place, month: number) => p.climate?.months[month];
function distance(a: Place, b: Place) {
  // Great-circle distance is only a screening rule. Terrain or sea crossings can take longer.
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
function parseAmount(value: string) {
  const num = Number(value);
  return value.trim() !== "" && Number.isFinite(num) && num >= 0 ? num : null;
}
function scale(label: string, count: number, total: number) {
  // 1 = no guide carries the tag; 10 = every guide does.
  const value = 1 + Math.round((9 * count) / total);
  return (
    <div className="country-score" key={label}>
      <div>
        <strong>{label}</strong>
        <span>{value} / 10</span>
      </div>
      <div aria-hidden="true" className="country-score-ticks">
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} className={i < value ? "lit" : ""} />
        ))}
      </div>
      <small>
        {count} of {total} guides match
      </small>
    </div>
  );
}
function CountryPage({ cities, q }: { cities: Place[]; q: Query }) {
  const hero = cities.find((p) => p.id === "vladivostok") ?? cities[0];
  const initialMonth = monthFor(q);
  const [month, setMonth] = useState(
    initialMonth >= 0 && initialMonth < 12
      ? initialMonth
      : new Date().getMonth(),
  );
  const [topic, setTopic] = useState<Topic>("All");
  const [baseId, setBaseId] = useState(hero.id);
  const [days, setDays] = useState(
    Math.min(90, Math.max(1, (q.nights || 6) + 1)),
  );
  const [budget, setBudget] = useState(q.budget ?? "");
  const [daily, setDaily] = useState("");
  const [transfer, setTransfer] = useState("");
  const [desired, setDesired] = useState(Number(q.temp || 20));
  const group = Math.max(1, q.guests || 1);
  const base = cities.find((p) => p.id === baseId) ?? hero;
  const reading = destinationTemp(base, month);
  const bestMonths = (base.climate?.months ?? [])
    .map((t, index) => ({ index, diff: Math.abs(t - desired) }))
    .filter((x) => Number.isFinite(x.diff))
    .sort((a, b) => a.diff - b.diff)
    .slice(0, 3)
    .sort((a, b) => a.index - b.index);
  const filtered = cities
    .filter((p) => match(p, topic))
    .sort((a, b) => {
      const ta = destinationTemp(a, month),
        tb = destinationTemp(b, month);
      return (
        (ta === undefined ? Infinity : Math.abs(ta - desired)) -
          (tb === undefined ? Infinity : Math.abs(tb - desired)) ||
        a.name.localeCompare(b.name)
      );
    });
  const dailyCost = parseAmount(daily),
    transferCost = parseAmount(transfer),
    limit = parseAmount(budget);
  const stayCost = dailyCost === null ? null : days * dailyCost * group;
  const maxBases = Math.min(3, Math.max(1, Math.floor(days / 3)));
  const itinerary = [base];
  for (let i = 1; i < maxBases; i++) {
    // When a spending ceiling is set, add bases only after the user has priced the transfer.
    if (
      limit !== null &&
      (stayCost === null ||
        transferCost === null ||
        stayCost + i * transferCost > limit)
    )
      break;
    const previous = itinerary[i - 1];
    const next = filtered
      .filter((p) => !itinerary.includes(p) && distance(previous, p) <= 350)
      .sort((a, b) => distance(previous, a) - distance(previous, b))[0];
    if (!next) break;
    itinerary.push(next);
  }
  const transferCount = itinerary.length - 1;
  const estimate =
    stayCost === null || (transferCount > 0 && transferCost === null)
      ? null
      : stayCost + transferCount * (transferCost ?? 0);
  const outdoorCount = cities.filter(isOutdoor).length,
    cityCount = cities.filter(isUrban).length;
  return (
    <article className="country-page" aria-label="Country guide">
      <section className="country-cover">
        <img
          src={hero.image}
          alt={hero.name + ", " + hero.country}
          fetchPriority="high"
        />
        <div className="country-cover-inner wrap">
          <a href="#countries">All countries</a>
          <h1>{hero.country}</h1>
          <p>
            {overview[hero.iso] ??
              `Explore regional destinations in ${hero.country}.`}
          </p>
          <div className="country-cover-links">
            {hero.iso === "RU" && (
              <a className="country-primary" href="#city/vladivostok">
                Explore Vladivostok
              </a>
            )}
            <button
              onClick={() =>
                document
                  .getElementById("country-itinerary")
                  ?.scrollIntoView({ block: "start" })
              }
            >
              Build an itinerary
            </button>
          </div>
        </div>
        <small className="country-caption">
          {hero.name} · {hero.credit}
        </small>
      </section>
      <div className="wrap">
        <section className="country-section country-profile">
          <div>
            <h2>Country profile</h2>
            <p>
              These scores describe the mix of destinations in this atlas. Each
              runs from 1, when no guide has a matching tag, to 10, when every
              guide does.
            </p>
            <p className="country-source">
              Country overview and practical context ·{" "}
              <a
                href={hero.countryGuide ?? hero.source}
                target="_blank"
                rel="noreferrer"
              >
                Read the guide
              </a>
            </p>
          </div>
          <div className="country-scores">
            {scale("Outdoor guide coverage", outdoorCount, cities.length)}
            {scale("City and culture coverage", cityCount, cities.length)}
            <small>
              Price level, tourist demand, crowding and air quality: comparable
              measurements unavailable.
            </small>
          </div>
        </section>
        <section className="country-section">
          <div className="country-section-heading">
            <h2>Where to go</h2>
            <label>
              Travel month
              <select value={month} onChange={(e) => setMonth(+e.target.value)}>
                {months.map((m, i) => (
                  <option value={i} key={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div
            className="country-topics"
            role="group"
            aria-label="Destinations by interest"
          >
            {topics.map((t) => (
              <button
                key={t}
                aria-pressed={t === topic}
                onClick={() => setTopic(t)}
              >
                {t} <span>{cities.filter((p) => match(p, t)).length}</span>
              </button>
            ))}
          </div>
          <p className="country-source">
            Guides ranked by closeness to your preferred temperature in{" "}
            {months[month]}. Food includes guides with a local dining note;
            Beaches includes coastal destinations.
          </p>
          {!filtered.length && (
            <p>
              No guide in this country currently covers {topic.toLowerCase()}.
            </p>
          )}
          <div className="country-cards">
            {filtered.map((p) => (
              <a key={p.id} href={guideLink(p)}>
                <img src={p.image} alt="" loading="lazy" />
                <div>
                  <small>
                    {destinationTemp(p, month) === undefined
                      ? "Climate unavailable"
                      : prettyTemp(destinationTemp(p, month)!) +
                        " in " +
                        months[month]}
                  </small>
                  <h3>{p.name}</h3>
                  <p>{topic === "Food" ? p.food : p.description}</p>
                </div>
              </a>
            ))}
          </div>
        </section>
        <section className="country-section" id="country-itinerary">
          <h2>Build your in-country itinerary</h2>
          <p>
            Begin with one base. Longer stays can include nearby destinations
            matching your interest. A stop is added only when there are at least
            three days per base and the next destination lies within 350 km in a
            straight line.
          </p>
          <div className="country-workbench">
            <div className="country-controls">
              <label>
                Starting destination
                <select
                  value={base.id}
                  onChange={(e) => setBaseId(e.target.value)}
                >
                  {cities.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Trip length, days
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={days}
                  onChange={(e) =>
                    setDays(
                      Math.max(
                        1,
                        Math.min(90, Math.floor(+e.target.value) || 1),
                      ),
                    )
                  }
                />
              </label>
              <label>
                Preferred monthly mean (°C)
                <input
                  type="number"
                  min={-40}
                  max={45}
                  value={desired}
                  onChange={(e) =>
                    setDesired(Math.min(45, Math.max(-40, +e.target.value)))
                  }
                />
              </label>
              <label>
                In-country budget for {group}{" "}
                {group === 1 ? "traveller" : "travellers"} (₽)
                <input
                  type="number"
                  min={0}
                  value={budget}
                  placeholder="Optional"
                  onChange={(e) => setBudget(e.target.value)}
                />
              </label>
              <label>
                All local costs per person per day (₽)
                <input
                  type="number"
                  min={0}
                  value={daily}
                  placeholder="Your estimate"
                  onChange={(e) => setDaily(e.target.value)}
                />
              </label>
              <label>
                Ground or ferry transfer per group, per leg (₽)
                <input
                  type="number"
                  min={0}
                  value={transfer}
                  placeholder="Your estimate"
                  onChange={(e) => setTransfer(e.target.value)}
                />
              </label>
              <small>
                Include accommodation, meals, local rides, entry fees and a
                reserve in the daily figure. Enter transfers between bases
                separately. All flights are excluded.
              </small>
            </div>
            <div className="country-plan" aria-live="polite">
              <h3>{days}-day itinerary</h3>
              {itinerary.map((p, i) => {
                const start = 1 + Math.floor((i * days) / itinerary.length),
                  end = Math.floor(((i + 1) * days) / itinerary.length);
                return (
                  <div className="country-leg" key={p.id}>
                    <small>
                      {start === end
                        ? "Day " + start
                        : "Days " + start + "–" + end}
                    </small>
                    <div>
                      <a href={guideLink(p)}>
                        <strong>{p.name}</strong>
                      </a>
                      <p>
                        {p.sights
                          .slice(0, Math.min(end - start + 1, 3))
                          .join(" · ") || p.description}
                      </p>
                      {i > 0 && (
                        <small>
                          From {itinerary[i - 1].name}: approx.{" "}
                          {Math.round(distance(itinerary[i - 1], p))} km
                          straight-line. Check road or ferry access and
                          schedules.
                        </small>
                      )}
                    </div>
                  </div>
                );
              })}
              <strong>
                {estimate === null
                  ? "Total awaiting your rates"
                  : rub(estimate) + " · estimated group total"}
              </strong>
              <p>
                {estimate !== null && limit !== null
                  ? estimate <= limit
                    ? `Within your limit by ${rub(limit - estimate)}.`
                    : `Over budget by ${rub(estimate - limit)}. Reduce trip length or adjust the daily allowance.`
                  : limit !== null
                    ? `Your ceiling is ${rub(limit / days / group)} per person per day before transfers.`
                    : "Estimates use your inputs and cover expenses inside the country."}
              </p>
              {limit !== null && transferCost === null && maxBases > 1 && (
                <small>
                  Enter a group transfer allowance to consider a second base.
                </small>
              )}
            </div>
          </div>
        </section>
        <section className="country-section country-profile">
          <div>
            <h2>Season & packing</h2>
            <p>
              {base.name} · {months[month]}
              {reading === undefined
                ? ""
                : ` · long-term mean ${prettyTemp(reading)}`}
            </p>
            {bestMonths.length > 0 && (
              <p>
                Closest to your {prettyTemp(desired)} preference:{" "}
                {bestMonths.map((m) => months[m.index]).join(", ")}.
              </p>
            )}
          </div>
          <div>
            <p>
              {reading === undefined
                ? "Check the local forecast for your travel dates."
                : reading < 5
                  ? "Pack warm insulating layers, a windproof shell and shoes with good grip."
                  : reading < 18
                    ? "Pack removable layers and a light outer shell for changing temperatures."
                    : "Pack breathable layers, water and sun protection for time outside."}{" "}
              {isOutdoor(base) || base.id === "vladivostok"
                ? "For trail days, bring closed shoes, long trousers and a downloaded map."
                : "For city walks, bring comfortable shoes and a compact day bag."}
            </p>
            {base.climate && (
              <a
                className="country-source"
                href={base.climate.source}
                target="_blank"
                rel="noreferrer"
              >
                Monthly climate averages · NASA POWER · retrieved{" "}
                {base.climate.date}
              </a>
            )}
          </div>
        </section>
      </div>
    </article>
  );
}
export default function CountryGuide({
  places,
  iso,
  q,
}: {
  places: Place[];
  iso: string;
  q: Query;
}) {
  const cities = places.filter(
    (p) => p.iso.toUpperCase() === iso.toUpperCase(),
  );
  if (!cities.length)
    return (
      <section className="wrap interior">
        <h1>Country guide unavailable</h1>
        <a href="#catalog">Browse destinations</a>
      </section>
    );
  return <CountryPage key={iso} cities={cities} q={q} />;
}
