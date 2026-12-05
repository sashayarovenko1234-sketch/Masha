import { SearchDialog } from "./SearchDialog";
import { useTransport } from "./transport";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import {
  cities,
  monthFor,
  countLabel,
  defaults,
  nav,
  photo,
  read,
  save,
  tiers,
  costs,
  type Place,
  type Query,
} from "./model";
import { Collections } from "./Collections";
import { Budget, Compare, Guide, Planner } from "./Travel";
const World = lazy(() => import("./World"));
const themes = [
  {
    name: "Япония",
    site: "Пагода Тюрэйто",
    img: "/media/japan.webp",
    coord: "35°30′ с. ш.  ·  138°48′ в. д.",
    id: "japan",
    scene: "Фудзиёсида",
  },
  {
    name: "Италия",
    site: "Озеро Комо",
    img: "/media/Lake_Como.webp",
    video: "/media/como-panorama.mp4",
    coord: "46°00′ с. ш.  ·  9°16′ в. д.",
    id: "italy",
    scene: "Ломбардия",
  },
  {
    name: "Норвегия",
    site: "Гейрангер-фьорд",
    img: "/media/Geirangerfjord.webp",
    coord: "62°06′ с. ш.  ·  7°12′ в. д.",
    id: "norway",
    scene: "Гейрангер",
  },
];
function usePref<T>(key: string, initial: T) {
  const [v, set] = useState<T>(() => read(key, initial));
  useEffect(() => save(key, v), [key, v]);
  return [v, set] as const;
}
const path = () => location.hash.slice(1).split("?")[0] || "home";
export function App({ places }: { places: Place[] }) {
  const [route, setRoute] = useState(path),
    [query, setQuery] = usePref<Query>("search", defaults),
    [favs, fav] = usePref<string[]>("favorites", []),
    [ids, compare] = usePref<string[]>("comparison", []),
    [dark, setDark] = usePref("dark", false),
    [reduce, motion] = usePref(
      "reducedMotion",
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [toast, status] = useState(""),
    [menu, toggleMenu] = useState(false),
    [filter, showFilter] = useState(false),
    [slide, slideTo] = useState(0),
    [paused, pause] = useState(false),
    [collection, setCollection] = useState("Все направления"),
    [sort, sortBy] = useState("По названию"),
    [history, setHistory] = usePref<string[]>("history", []);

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
  const [page, param] = route.split("/");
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
            home: "Мир ближе, чем кажется",
            catalog: "Направления",
            map: "Карта мира",
            compare: "Сравнение",
            saved: "Мои поездки",
            budget: "Бюджет поездки",
          } as Record<string, string>
        )[page] ||
        "Путешествия") + " — ATLAS TRAVEL";
  }, [route]);
  function toggleFav(id: string) {
    fav((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  }
  function toggleCompare(id: string) {
    if (ids.includes(id)) compare(ids.filter((x) => x !== id));
    else if (ids.length < 6) compare([...ids, id]);
    else status("Можно сравнить до шести направлений");
  }
  const isHome = page === "home",
    theme = themes[slide];
  const change = <K extends keyof Query>(k: K, v: Query[K]) =>
    setQuery((q) => ({ ...q, [k]: v }));
  function find() {
    showFilter(false);
    setCollection("Все направления");
    nav("catalog");
  }
  const labels = ["Все направления", "Природа", "Море", "Города", "По России"];
  const matches = (p: Place, label: string) =>
    label === "Все направления" ||
    (label === "По России"
      ? p.iso.toUpperCase() === "RU"
      : label === "Природа"
        ? /природ|гор[ыа]|озер|фьорд|парк/i.test(
            p.tags.join(" ") + " " + p.description,
          )
        : label === "Море"
          ? /пляж|море|побереж|остров/i.test(
              p.tags.join(" ") + " " + p.description,
            )
          : /город|архитектур|культур/i.test(
              p.tags.join(" ") + " " + p.description,
            ));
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
      (!query.visaFree || p.visa === "Без визы" || p.iso === "RU") &&
      (!query.temp ||
        (!!p.climate &&
          Math.abs(p.climate.months[monthFor(query)] - Number(query.temp)) <=
            5)) &&
      (!requiresRoute || routeIds.has(p.id)) &&
      allowed(p),
  );
  if (sort === "По названию")
    found.sort((a, b) => a.name.localeCompare(b.name, "ru"));
  if (sort === "По близости к температуре")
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
  if (sort === "По бюджету")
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
          aria-label={"Избранное: " + p.name}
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
              (query.temp || sort === "По близости к температуре") &&
              p.climate && (
                <small className="match-reason">
                  В выбранном месяце около{" "}
                  {Math.round(p.climate.months[monthFor(query)])} °C
                </small>
              )}
            {page === "catalog" && query.visaFree && (
              <small className="match-reason">{p.visa}</small>
            )}
          </div>
          <a
            className="round"
            aria-label={"Открыть " + p.name}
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
        <a className="brand" href="#home" aria-label="ATLAS TRAVEL — главная">
          <Icon name="compass" size={32} />
          ATLAS<span>TRAVEL</span>
        </a>
        <nav className={menu ? "open" : ""}>
          {[
            ["home", "Главная"],
            ["catalog", "Направления"],
            ["map", "Карта мира"],
            ["compare", "Сравнение"],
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
            aria-label="Переключить тему"
            onClick={() => setDark(!dark)}
          >
            <Icon name={dark ? "moon" : "sun"} />
          </button>
          <a className="saved-link" href="#saved">
            <Icon name="heart" size={17} />
            <span>Мои поездки</span>
          </a>
          <button
            className="iconbtn hamburger"
            onClick={() => toggleMenu(!menu)}
            aria-label="Меню"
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
                      <video autoPlay loop muted playsInline aria-hidden="true" poster={th.img} src={th.video} />
                    )}
                  </div>
                ))}
              </div>
              <div className="shade" />
              <div className="hero-body">
                <div className="eyebrow">
                  <i />
                  АТЛАС ПУТЕШЕСТВИЙ
                </div>
                <h1>
                  Мир ближе,
                  <br />
                  <em>чем кажется.</em>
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
                    aria-label="Предыдущая панорама"
                    onClick={() => slideTo((slide + 2) % 3)}
                  >
                    <Icon name="back" size={16} />
                  </button>
                  <button
                    aria-label={
                      paused ? "Продолжить показ" : "Остановить показ"
                    }
                    onClick={() => pause(!paused)}
                  >
                    <Icon name={paused ? "play" : "pause"} size={13} />
                  </button>
                  <button
                    aria-label="Следующая панорама"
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
                    ОТКУДА
                    <input
                      list="origins"
                      required
                      value={query.origin}
                      onChange={(e) => change("origin", e.target.value)}
                    />
                  </span>
                </label>
                <label>
                  <Icon name="world" />
                  <span>
                    КУДА
                    <input
                      placeholder="Куда угодно"
                      value={query.where}
                      onChange={(e) => change("where", e.target.value)}
                    />
                  </span>
                </label>
                <label>
                  <Icon name="calendar" />
                  <span className="date-proxy">
                    ДАТА ВЫЕЗДА
                    <input
                      className={query.date ? "" : "no-date"}
                      aria-label="Дата выезда"
                      type="date"
                      value={query.date}
                      onChange={(e) => change("date", e.target.value)}
                    />
                    {!query.date && (
                      <span className="date-hint">Выбрать дату</span>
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
                    ПАРАМЕТРЫ
                    <strong>
                      {countLabel(
                        query.guests,
                        "турист",
                        "туриста",
                        "туристов",
                      )}{" "}
                      · {countLabel(query.nights, "ночь", "ночи", "ночей")}
                    </strong>
                  </span>
                </button>
                <button className="primary search-go">
                  <Icon name="search" size={18} />
                  Найти
                </button>
              </form>
              <section className="curated">
                <div className="section-title">
                  <div>
                    <span className="eyebrow">
                      <i />
                      ВЫБОР РЕДАКЦИИ
                    </span>
                    <h2>Направления для вдохновения</h2>
                  </div>
                  <a className="under" href="#catalog">
                    Все направления <Icon name="arrow" size={18} />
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
                    ИНТЕРАКТИВНАЯ КАРТА
                  </span>
                  <h2>Исследовать мир</h2>
                  <span className="under">
                    Открыть глобус <Icon name="arrow" />
                  </span>
                </div>
                <img src="/media/orbit-japan.webp" alt="Рельеф Земли" />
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
            {section("АТЛАС", "Каталог направлений")}
            <div className="toolbar">
              <label className="quick">
                <Icon name="search" />
                <input
                  aria-label="Поиск по каталогу"
                  placeholder="Город, страна или достопримечательность"
                  value={query.where}
                  onChange={(e) => change("where", e.target.value)}
                />
              </label>
              <button onClick={() => showFilter(true)}>
                <Icon name="filter" />
                Параметры
              </button>
              <select
                aria-label="Сортировка"
                value={sort}
                onChange={(e) => sortBy(e.target.value)}
              >
                <option>По названию</option>
                <option>По бюджету</option>
                <option>Выбор редакции</option>
                <option>По близости к температуре</option>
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
              {countLabel(
                found.length,
                "направление",
                "направления",
                "направлений",
              )}{" "}
              · из города {query.origin}
              {query.budget
                ? " · с полным расчётом до " + query.budget + " ₽"
                : ""}
            </p>
            {found.length ? (
              <div className="grid">{found.map(card)}</div>
            ) : (
              <div className="empty">
                <h3>Совпадений пока нет</h3>
                <p>
                  {requiresRoute
                    ? "Для ограничений по времени и пересадкам нужны проверенные предложения на указанные даты."
                    : query.budget
                      ? "Для фильтра по бюджету нужен заполненный расчёт."
                      : "Попробуйте другое название, тип отдыха или месяц поездки."}
                </p>
                <button
                  onClick={() => {
                    setQuery(defaults);
                    setCollection(labels[0]);
                  }}
                >
                  Сбросить параметры
                </button>
              </div>
            )}
          </section>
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
          <Suspense fallback={<p className="wrap">Загружаем карту…</p>}>
            <World places={places} q={query} />
          </Suspense>
        ) : page === "budget" ? (
          <Budget p={place || places[0]} q={query} setQ={setQuery} />
        ) : page === "compare" ? (
          <Compare
            places={places}
            ids={ids}
            setIds={compare}
            q={query}
            setQ={setQuery}
            toast={status}
          />
        ) : page === "plan" ? (
          <Planner p={place || places[0]} q={query} />
        ) : page === "saved" ? (
          <section className="wrap interior">
            {section("ЛИЧНАЯ КОЛЛЕКЦИЯ", "Мои поездки")}
            <div className="section-title">
              <h3>Избранное</h3>
              <a href="#catalog" className="under">
                Открыть каталог →
              </a>
            </div>
            {favs.length ? (
              <div className="grid">
                {places.filter((p) => favs.includes(p.id)).map(card)}
              </div>
            ) : (
              <p className="empty">
                Сохраняйте направления сердечком на фотографии.
              </p>
            )}
            <h3>Желаемые страны</h3>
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
            <h3>Сохранённые маршруты</h3>
            {places
              .filter((p) => read("plan/" + p.id, false))
              .map((p) => (
                <a className="listlink" href={"#plan/" + p.id} key={p.id}>
                  {p.name} →
                </a>
              ))}
            {!places.some((p) => read("plan/" + p.id, false)) && (
              <p>Откройте путеводитель и выберите «План поездки».</p>
            )}
            <h3>Недавно просмотренные</h3>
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
            <h2>Страница не найдена</h2>
            <a href="#home">Вернуться на главную</a>
          </section>
        )}
      </main>
      <footer>
        <a href="#home" className="brand">
          <Icon name="compass" />
          ATLAS <span>TRAVEL</span>
        </a>
        <button onClick={() => motion(!reduce)}>
          Анимации: {reduce ? "выключены" : "включены"}
        </button>
        <a href="/credits.html">Фотографии и источники ↗</a>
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
