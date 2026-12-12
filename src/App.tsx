import { useQueryPreference, usePreference } from "./preferences";
import { originKey, originLabel } from "./airports";
import Countries from "./Countries";
import { SearchDialog } from "./SearchDialog";
import { useTransport } from "./transport";
import { lazy, Suspense, useEffect, useState } from "react";
import { Icon } from "./Icon";
import {
  cities,
  monthFor,
  defaults,
  nav,
  photo,
  read,
  costs,
  type Place,
  type Query,
} from "./model";
import { Collections } from "./Collections";
import { Budget, Compare, Guide, Planner } from "./Travel";
const CityExplorer = lazy(() => import("./CityExplorer"));
const CountryGuide = lazy(() => import("./CountryGuide"));
const World = lazy(() => import("./World"));
const themes = [
  {
    name: "Japan",
    site: "Chureito Pagoda",
    img: "/media/japan.webp",
    coord: "35°30′ N  ·  138°48′ E",
    id: "japan",
    scene: "Fujiyoshida",
  },
  {
    name: "Italy",
    site: "Lake Como",
    img: "/media/Lake_Como.webp",
    video: "/media/como-panorama.mp4",
    coord: "46°00′ N  ·  9°16′ E",
    id: "italy",
    scene: "Lombardy",
  },
  {
    name: "Norway",
    site: "Geirangerfjord",
    img: "/media/Geirangerfjord.webp",
    coord: "62°06′ N  ·  7°12′ E",
    id: "norway",
    scene: "Geiranger",
  },
];
const path = () => location.hash.slice(1) || "home";
export function App({ places }: { places: Place[] }) {
  const [route, setRoute] = useState(path),
    [query, setQuery] = useQueryPreference(),
    [favs, fav] = usePreference<string[]>("favorites", []),
    [ids, compare] = usePreference<string[]>("comparison", []),
    [dark, setDark] = usePreference<boolean>("dark", false),
    [reduce, motion] = usePreference(
      "reducedMotion",
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [toast, status] = useState(""),
    [menu, toggleMenu] = useState(false),
    [filter, showFilter] = useState(false),
    [slide, slideTo] = useState(0),
    [paused, pause] = useState(false),
    [collection, setCollection] = useState("All destinations"),
    [sort, sortBy] = useState("Name"),
    [history, setHistory] = usePreference<string[]>("history", []);

  useEffect(() => {
    const update = () => {
      setRoute(path());
      toggleMenu(false);
      showFilter(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.dataset.motion = reduce ? "off" : "on";
  }, [dark, reduce]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => status(""), 2500);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (route !== "home" || reduce || paused) return;
    const id = setInterval(() => slideTo((i) => (i + 1) % 3), 10000);
    return () => clearInterval(id);
  }, [route, reduce, paused]);
  const [page, param] = route.split("?")[0].split("/");
  const place = places.find((p) => p.id === param);
  useEffect(() => {
    if (page === "place" && place)
      setHistory((h) =>
        [place.id, ...h.filter((x) => x !== place.id)].slice(0, 30),
      );
    document.title =
      (place?.name ||
        (
          {
            home: "The world is closer than you think",
            countries: "Countries",
            country:
              places.find((p) => p.iso === param)?.country || "Country guide",
            catalog: "Destinations",
            map: "World map",
            compare: "Compare",
            saved: "My trips",
            budget: "Trip budget",
          } as Record<string, string>
        )[page] ||
        "Travel") + " — ATLAS TRAVEL";
  }, [route]);
  function toggleFav(id: string) {
    fav((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  }
  function toggleCompare(id: string) {
    if (ids.includes(id)) compare(ids.filter((x) => x !== id));
    else if (ids.length < 6) compare([...ids, id]);
    else status("You can compare up to six destinations");
  }
  const isHome = page === "home",
    theme = themes[slide];
  const change = <K extends keyof Query>(k: K, v: Query[K]) =>
    setQuery((q) => ({ ...q, [k]: v }));
  function find() {
    showFilter(false);
    setCollection("All destinations");
    nav("catalog");
  }
  const labels = ["All destinations", "Nature", "Coast", "Cities", "Russia"];
  const matches = (p: Place, label: string) =>
    label === "All destinations" ||
    (label === "Russia" ? p.iso === "RU" : p.tags.includes(label));
  const allowed = (p: Place) =>
    !query.budget ||
    (() => {
      const a = costs(p.id, query.tier, query);
      return (
        a.every((v) => v !== null) &&
        a.reduce<number>((s, x) => s + (x || 0), 0) <= Number(query.budget)
      );
    })();
  const requiresRoute = Boolean(query.maxHours || query.maxStops);
  const routes = useTransport(
    query,
    undefined,
    page === "catalog" && requiresRoute,
  );
  const routeIds = new Set(
    routes
      .filter(
        (r) =>
          (!query.maxStops || r.stops <= Number(query.maxStops)) &&
          (!query.maxHours ||
            (r.duration_minutes !== undefined &&
              r.duration_minutes <= Number(query.maxHours) * 60)),
      )
      .map((r) => r.id),
  );
  const found = places.filter(
    (p) =>
      (!query.where ||
        [p.name, p.country, ...p.sights, ...p.tags]
          .join(" ")
          .toLocaleLowerCase()
          .includes(query.where.toLocaleLowerCase().trim())) &&
      matches(p, collection) &&
      (!query.type || p.tags.includes(query.type)) &&
      (!query.visaFree || p.visa === "Visa-free" || p.iso === "RU") &&
      (!query.temp ||
        (!!p.climate &&
          Math.abs(p.climate.months[monthFor(query)] - Number(query.temp)) <=
            5)) &&
      (!requiresRoute || routeIds.has(p.id)) &&
      allowed(p),
  );
  if (sort === "Name") found.sort((a, b) => a.name.localeCompare(b.name, "en"));
  if (sort === "Closest temperature")
    found.sort(
      (a, b) =>
        Math.abs(
          (a.climate?.months[monthFor(query)] ?? Infinity) -
            Number(query.temp || 22),
        ) -
        Math.abs(
          (b.climate?.months[monthFor(query)] ?? Infinity) -
            Number(query.temp || 22),
        ),
    );
  if (sort === "Lowest budget")
    found.sort((a, b) => {
      const sum = (p: Place) => {
        const ar = costs(p.id, query.tier, query);
        return ar.every((n) => n !== null)
          ? ar.reduce<number>((s, n) => s + (n || 0), 0)
          : Infinity;
      };
      return sum(a) - sum(b);
    });
  function card(p: Place) {
    return (
      <article
        className="card"
        key={p.id}
        onPointerMove={(e) => {
          if (reduce || e.pointerType !== "mouse") return;
          const el = e.currentTarget,
            r = el.getBoundingClientRect();
          el.style.setProperty(
            "--tilt-x",
            (0.5 - (e.clientY - r.top) / r.height) * 4 + "deg",
          );
          el.style.setProperty(
            "--tilt-y",
            ((e.clientX - r.left) / r.width - 0.5) * 5 + "deg",
          );
        }}
        onPointerLeave={(e) => {
          e.currentTarget.style.removeProperty("--tilt-x");
          e.currentTarget.style.removeProperty("--tilt-y");
        }}
      >
        <a href={"#place/" + p.id} className="card-image">
          {p.image ? (
            <img src={photo(p)} loading="lazy" alt={p.name} />
          ) : (
            <span className="type-cover">{p.name}</span>
          )}
          <span className="country">{p.country}</span>
        </a>
        <button
          className={"heart " + (favs.includes(p.id) ? "on" : "")}
          aria-label={"Favourite: " + p.name}
          aria-pressed={favs.includes(p.id)}
          onClick={() => toggleFav(p.id)}
        >
          <Icon name="heart" size={17} />
        </button>
        <div className="caption">
          <div>
            <a href={"#place/" + p.id}>
              <h3>{p.name}</h3>
            </a>
            <small>{p.tags.slice(0, 2).join(" · ")}</small>
            {page === "catalog" &&
              (query.temp || sort === "Closest temperature") &&
              p.climate && (
                <small className="match-reason">
                  Monthly average{" "}
                  {Math.round(p.climate.months[monthFor(query)])} °C
                </small>
              )}
            {page === "catalog" && query.visaFree && (
              <small className="match-reason">{p.visa}</small>
            )}
          </div>
          <a
            className="round"
            aria-label={"Open " + p.name}
            href={"#place/" + p.id}
          >
            <Icon name="arrow" />
          </a>
        </div>
      </article>
    );
  }
  const prefix = places.slice(0, 3);
  const homePicks = themes
    .map((x) => places.find((p) => p.id === x.id))
    .filter((p): p is Place => !!p);
  const section = (label: string, title: string) => (
    <div className="section-title">
      <div>
        <span className="eyebrow">
          <i />
          {label}
        </span>
        <h2>{title}</h2>
      </div>
    </div>
  );
  return (
    <>
      <header className={isHome ? "over" : ""}>
        <a className="brand" href="#home" aria-label="ATLAS TRAVEL — home">
          <Icon name="compass" size={32} />
          ATLAS<span>TRAVEL</span>
        </a>
        <nav className={menu ? "open" : ""}>
          {[
            ["home", "Home"],
            ["catalog", "Destinations"],
            ["countries", "Countries"],
            ["map", "World map"],
            ["compare", "Compare"],
          ].map(([key, l]) => (
            <a
              className={page === key ? "current" : ""}
              key={key}
              href={"#" + key}
            >
              {l}
              {key === "compare" && ids.length > 0 ? " · " + ids.length : ""}
            </a>
          ))}
        </nav>
        <div className="header-end">
          <button
            className="iconbtn"
            aria-label="Switch theme"
            onClick={() => setDark(!dark)}
          >
            <Icon name={dark ? "moon" : "sun"} />
          </button>
          <a className="saved-link" href="#saved">
            <Icon name="heart" size={17} />
            <span>My trips</span>
          </a>
          <button
            className="iconbtn hamburger"
            onClick={() => toggleMenu(!menu)}
            aria-label="Menu"
          >
            <Icon name="menu" />
          </button>
        </div>
      </header>
      <main key={route} data-country={place?.iso}>
        {isHome ? (
          <>
            <section className="hero">
              <div className="hero-images">
                {themes.map((th, i) => (
                  <div
                    key={th.id}
                    className={i === slide ? "live" : ""}
                    style={{ backgroundImage: 'url("' + th.img + '")' }}
                  >
                    {th.video && i === slide && !reduce && !paused && (
                      <video
                        autoPlay
                        loop
                        muted
                        playsInline
                        aria-hidden="true"
                        poster={th.img}
                        src={th.video}
                      />
                    )}
                  </div>
                ))}
              </div>
              <div className="shade" />
              <div className="hero-body">
                <div className="eyebrow">
                  <i />
                  World travel atlas
                </div>
                <h1>
                  The world is closer
                  <br />
                  <em>than you think.</em>
                </h1>
                <a href={"#place/" + theme.id} className="location">
                  <Icon name="pin" size={17} />
                  {theme.name} <b>/</b> {theme.site}
                </a>
              </div>
              <div className="hero-side">
                <span>{String(slide + 1).padStart(2, "0")}</span>
                <i />
                03
              </div>
              <div className="hero-foot">
                <span className="coords">{theme.coord}</span>
                <div className="controls">
                  <button
                    aria-label="Previous panorama"
                    onClick={() => slideTo((slide + 2) % 3)}
                  >
                    <Icon name="back" size={16} />
                  </button>
                  <button
                    aria-label={paused ? "Resume slideshow" : "Pause slideshow"}
                    onClick={() => pause(!paused)}
                  >
                    <Icon name={paused ? "play" : "pause"} size={13} />
                  </button>
                  <button
                    aria-label="Next panorama"
                    onClick={() => slideTo((slide + 1) % 3)}
                  >
                    <Icon name="chev" size={16} />
                  </button>
                </div>
              </div>
            </section>
            <div className="wrap">
              <form
                className="searchbar"
                onSubmit={(e) => {
                  e.preventDefault();
                  find();
                }}
              >
                <label>
                  <Icon name="plane" />
                  <span>
                    FROM
                    <input
                      list="origins"
                      required
                      value={originLabel(query.origin)}
                      onChange={(e) =>
                        change("origin", originKey(e.target.value))
                      }
                    />
                  </span>
                </label>
                <label>
                  <Icon name="world" />
                  <span>
                    TO
                    <input
                      placeholder="Anywhere"
                      value={query.where}
                      onChange={(e) => change("where", e.target.value)}
                    />
                  </span>
                </label>
                <label>
                  <Icon name="calendar" />
                  <span className="date-proxy">
                    DEPARTURE
                    <input
                      className={query.date ? "" : "no-date"}
                      aria-label="Departure date"
                      type="date"
                      value={query.date}
                      onChange={(e) => change("date", e.target.value)}
                    />
                    {!query.date && (
                      <span className="date-hint">Choose dates</span>
                    )}
                  </span>
                </label>
                <button
                  type="button"
                  className="trip-param"
                  onClick={() => showFilter(true)}
                >
                  <Icon name="users" />
                  <span>
                    TRIP DETAILS
                    <strong>
                      {query.guests} {query.guests === 1 ? "guest" : "guests"} ·{" "}
                      {query.nights} {query.nights === 1 ? "night" : "nights"}
                    </strong>
                  </span>
                </button>
                <button className="primary search-go">
                  <Icon name="search" size={18} />
                  Search
                </button>
              </form>
              <div className="field-note">
                <a href="#country/RU">Russia</a>
                <span>/</span>
                <a href="#city/vladivostok">
                  Explore Vladivostok’s coast, culture and city life{" "}
                  <Icon name="arrow" size={16} />
                </a>
              </div>
              <section className="curated">
                <div className="section-title">
                  <div>
                    <span className="eyebrow">
                      <i />
                      The editors’ selection
                    </span>
                    <h2>Places to go next</h2>
                  </div>
                  <a className="under" href="#catalog">
                    All destinations <Icon name="arrow" size={18} />
                  </a>
                </div>
                <div className="grid">
                  {(homePicks.length ? homePicks : prefix).map(card)}
                </div>
              </section>
              <a className="map-promo" href="#map">
                <div>
                  <span className="eyebrow">
                    <i />
                    Interactive world map
                  </span>
                  <h2>Explore the globe</h2>
                  <span className="under">
                    Open globe <Icon name="arrow" />
                  </span>
                </div>
                <img src="/media/orbit-japan.webp" alt="Earth relief" />
              </a>
              <Collections
                places={places}
                q={query}
                open={(id, tier) => {
                  if (tier) change("tier", tier);
                  nav("place/" + id);
                }}
              />
            </div>
          </>
        ) : page === "catalog" ? (
          <section className="wrap interior">
            {section("ATLAS", "Destination directory")}
            <div className="toolbar">
              <label className="quick">
                <Icon name="search" />
                <input
                  aria-label="Search destinations"
                  placeholder="City, country or sight"
                  value={query.where}
                  onChange={(e) => change("where", e.target.value)}
                />
              </label>
              <button onClick={() => showFilter(true)}>
                <Icon name="filter" />
                Filters
              </button>
              <select
                aria-label="Sort destinations"
                value={sort}
                onChange={(e) => sortBy(e.target.value)}
              >
                <option>Name</option>
                <option>Lowest budget</option>
                <option>Editor's picks</option>
                <option>Closest temperature</option>
              </select>
            </div>
            <div className="chips">
              {labels.map((l) => (
                <button
                  key={l}
                  className={collection === l ? "active" : ""}
                  onClick={() => setCollection(l)}
                >
                  {l}
                </button>
              ))}
            </div>
            <p className="sub">
              {found.length}{" "}
              {found.length === 1 ? "destination" : "destinations"} · from{" "}
              {originLabel(query.origin)}
              {query.budget
                ? " · complete in-country budget up to " + query.budget + " ₽"
                : ""}
            </p>
            {found.length ? (
              <div className="grid">{found.map(card)}</div>
            ) : (
              <div className="empty">
                <h3>No destinations match</h3>
                <p>
                  {requiresRoute
                    ? "These flight filters require a verified offer for your dates."
                    : query.budget
                      ? "This budget filter requires a complete in-country estimate."
                      : "Try another name, trip style or month."}
                </p>
                <button
                  onClick={() => {
                    setQuery(defaults);
                    setCollection(labels[0]);
                  }}
                >
                  Reset filters
                </button>
              </div>
            )}
          </section>
        ) : page === "countries" ? (
          <Countries places={places} />
        ) : page === "country" && places.some((p) => p.iso === param) ? (
          <Suspense fallback={<p className="wrap">Opening country guide…</p>}>
            <CountryGuide places={places} iso={param} q={query} />
          </Suspense>
        ) : page === "city" && param === "vladivostok" ? (
          <Suspense fallback={<p className="wrap">Opening city guide…</p>}>
            <CityExplorer q={query} />
          </Suspense>
        ) : page === "place" && place ? (
          <Guide
            p={place}
            q={query}
            setQ={setQuery}
            favorite={favs.includes(place.id)}
            compared={ids.includes(place.id)}
            fav={() => toggleFav(place.id)}
            compare={() => toggleCompare(place.id)}
          />
        ) : page === "map" ? (
          <Suspense fallback={<p className="wrap">Loading map…</p>}>
            <World places={places} q={query} />
          </Suspense>
        ) : page === "budget" && place ? (
          <Budget p={place} q={query} setQ={setQuery} />
        ) : page === "compare" ? (
          <Compare
            places={places}
            ids={ids}
            setIds={compare}
            q={query}
            setQ={setQuery}
            toast={status}
          />
        ) : page === "plan" && place ? (
          <Planner p={place} q={query} />
        ) : page === "saved" ? (
          <section className="wrap interior">
            {section("Personal collection", "My trips")}
            <div className="section-title">
              <h3>Favourites</h3>
              <a href="#catalog" className="under">
                Open directory →
              </a>
            </div>
            {favs.length ? (
              <div className="grid">
                {places.filter((p) => favs.includes(p.id)).map(card)}
              </div>
            ) : (
              <p className="empty">
                Select the heart on a destination to save it here.
              </p>
            )}
            <h3>Countries on your list</h3>
            <div className="chips">
              {[
                ...new Set(
                  places
                    .filter((p) =>
                      read<string[]>("wishlist", []).includes(p.iso),
                    )
                    .map((p) => p.country),
                ),
              ].map((c) => (
                <button
                  key={c}
                  onClick={() => {
                    setQuery({ ...defaults, where: c });
                    setCollection(labels[0]);
                    nav("catalog");
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
            <h3>Saved itineraries</h3>
            {places
              .filter((p) => read("plan/" + p.id, false))
              .map((p) => (
                <a className="listlink" href={"#plan/" + p.id} key={p.id}>
                  {p.name} →
                </a>
              ))}
            {!places.some((p) => read("plan/" + p.id, false)) && (
              <p>Open a destination and choose its trip planner.</p>
            )}
            <h3>Recently viewed</h3>
            <div className="chips">
              {history
                .map((id) => places.find((p) => p.id === id))
                .filter((p): p is Place => !!p)
                .map((p) => (
                  <a href={"#place/" + p.id} key={p.id}>
                    {p.name}
                  </a>
                ))}
            </div>
          </section>
        ) : (
          <section className="wrap interior">
            <h2>Page not found</h2>
            <a href="#home">Return home</a>
          </section>
        )}
      </main>
      <footer>
        <a href="#home" className="brand">
          <Icon name="compass" />
          ATLAS <span>TRAVEL</span>
        </a>
        <button onClick={() => motion(!reduce)}>
          Motion: {reduce ? "off" : "on"}
        </button>
        <a href="/credits.html">Photography and sources ↗</a>
      </footer>
      <datalist id="origins">
        {cities.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </datalist>
      {toast && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
      {filter && (
        <SearchDialog
          initial={query}
          places={places}
          close={() => showFilter(false)}
          apply={(v) => {
            setQuery(v);
            find();
          }}
        />
      )}
    </>
  );
}
