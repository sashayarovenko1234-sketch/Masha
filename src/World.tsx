import { Relief } from "./Relief";
import { originFor } from "./airports";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  geoDistance,
  geoEquirectangular,
  geoGraticule10,
  geoOrthographic,
  geoPath,
} from "d3-geo";
import { feature } from "topojson-client";
import geography from "world-atlas/countries-110m.json";
import { costs, rub, type Place, type Query } from "./model";
import { Icon } from "./Icon";
const land = feature(
  geography as any,
  geography.objects.countries as any,
) as any;
export default function World({ places, q }: { places: Place[]; q: Query }) {
  const specified = location.hash.split("/")[1];
  const [relief, setRelief] = useState(
    document.documentElement.dataset.motion !== "off",
  );
  const [id, setId] = useState(specified || "japan"),
    [query, search] = useState(""),
    [cap, budget] = useState(""),
    [sphere, mode] = useState(true),
    [zoom, scale] = useState(1);
  const [visaOnly, setVisa] = useState(false),
    [priceLayer, setPrice] = useState(false),
    [country, setCountry] = useState(""),
    [hover, setHover] = useState<Place | null>(null);
  const amounts = useMemo(
    () =>
      Object.fromEntries(
        places.map((v) => {
          const c = costs(v.id, q.tier, q);
          return [
            v.id,
            c.every((n) => n !== null)
              ? c.reduce<number>((s, n) => s + (n || 0), 0)
              : null,
          ];
        }),
      ),
    [places, q],
  );
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const p = places.find((v) => v.id === id) || places[0];
  const [center, rotate] = useState<[number, number]>([p.lon - 12, p.lat - 5]);
  const drag = useRef<{
    x: number;
    y: number;
    center: [number, number];
  } | null>(null);
  const filtered = useMemo(
    () =>
      places.filter((v) => {
        if (
          (visaOnly && v.visa !== "Без визы" && v.iso !== "RU") ||
          (country && v.country !== country)
        )
          return false;
        if (
          !(v.name + " " + v.country)
            .toLowerCase()
            .includes(query.toLowerCase())
        )
          return false;
        if (!cap) return true;
        const c = costs(v.id, q.tier, q);
        return (
          c.every((n) => n !== null) &&
          c.reduce<number>((s, n) => s + (n || 0), 0) <= Number(cap)
        );
      }),
    [places, query, cap, q, visaOnly, country],
  );
  function focus(dest: Place) {
    setId(dest.id);
    setHover(null);
    cancelAnimationFrame(frame.current);
    const target: [number, number] = [dest.lon - 10, dest.lat];
    if (document.documentElement.dataset.motion === "off") {
      rotate(target);
      return;
    }
    const started = performance.now(),
      delta = ((((target[0] - center[0] + 540) % 360) + 360) % 360) - 180;
    function step(now: number) {
      const t = Math.min(1, (now - started) / 450),
        e = 1 - (1 - t) ** 3;
      rotate([center[0] + delta * e, center[1] + (target[1] - center[1]) * e]);
      if (t < 1) frame.current = requestAnimationFrame(step);
    }
    frame.current = requestAnimationFrame(step);
  }
  const proj = sphere
    ? geoOrthographic()
        .rotate([-center[0], -center[1]])
        .scale(270 * zoom)
        .translate([450, 315])
    : geoEquirectangular()
        .rotate([-center[0], 0])
        .scale(140 * zoom)
        .translate([450, 310 + center[1] * zoom * 1.6]);
  const path = geoPath(proj);
  const city = originFor(q.origin);
  const origin: [number, number] | undefined = city
    ? [city.lon, city.lat]
    : undefined;
  const visible = (lon: number, lat: number) =>
    !sphere || geoDistance([lon, lat], center) < Math.PI / 2;
  const selected = filtered.some((v) => v.id === p.id);
  const point = proj([p.lon, p.lat]);
  return (
    <section className="atlas-map">
      <div className="map-menu">
        <span className="eyebrow">
          <i />
          АТЛАС
        </span>
        <h1>Карта мира</h1>
        <label className="quick">
          <Icon name="search" />
          <input
            placeholder="Страна или город"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label className="field">
          Лимит полного расчёта, ₽
          <input
            type="number"
            min="0"
            placeholder="Любой"
            value={cap}
            onChange={(e) => budget(e.target.value)}
          />
        </label>
        <label className="field">
          Страна
          <select
            aria-label="Страна"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
          >
            <option value="">Весь мир</option>
            {[...new Set(places.map((v) => v.country))].sort().map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <div className="map-filters">
          <label>
            <input
              type="checkbox"
              checked={visaOnly}
              onChange={(e) => setVisa(e.target.checked)}
            />{" "}
            Без визы
          </label>
          <label>
            <input
              type="checkbox"
              checked={priceLayer}
              onChange={(e) => setPrice(e.target.checked)}
            />{" "}
            Стоимость
          </label>
        </div>
        <div className="map-list">
          {filtered.slice(0, 150).map((v) => (
            <button
              key={v.id}
              aria-current={v.id === p.id}
              onClick={() => focus(v)}
            >
              {v.name}
              <small>{v.country}</small>
            </button>
          ))}
          {!filtered.length && <p>Нет направлений с такими параметрами.</p>}
        </div>
      </div>
      <div className="map-panel">
        <div className="map-actions">
          {sphere && (
            <button aria-pressed={relief} onClick={() => setRelief(!relief)}>
              Рельеф
            </button>
          )}
          <button onClick={() => mode(!sphere)}>
            {sphere ? "Плоская карта" : "Глобус"}
          </button>
          <button
            aria-label="Уменьшить"
            onClick={() => scale(Math.max(0.75, zoom - 0.25))}
          >
            −
          </button>
          <button
            aria-label="Приблизить"
            onClick={() => scale(Math.min(4, zoom + 0.25))}
          >
            +
          </button>
        </div>
        <svg
          viewBox="0 0 900 640"
          className="earth"
          role="img"
          aria-label="Карта направлений. Перетащите для вращения или выберите город в списке."
          onPointerDown={(e) => {
            if ((e.target as Element).closest("[data-marker]")) return;
            cancelAnimationFrame(frame.current);
            drag.current = { x: e.clientX, y: e.clientY, center };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => (drag.current = null)}
          onPointerUp={() => (drag.current = null)}
          onPointerMove={(e) => {
            if (drag.current) {
              const a = drag.current;
              rotate([
                a.center[0] - ((e.clientX - a.x) * 0.22) / zoom,
                Math.max(
                  -80,
                  Math.min(80, a.center[1] + ((e.clientY - a.y) * 0.22) / zoom),
                ),
              ]);
            }
          }}
        >
          <defs>
            <radialGradient id="ocean" cx=".35" cy=".29" r=".8">
              <stop stopColor="#57736a" />
              <stop offset=".7" stopColor="#294640" />
              <stop offset="1" stopColor="#132924" />
            </radialGradient>
            <radialGradient id="rim" cx=".32" cy=".32" r=".72">
              <stop offset=".42" stopColor="#15231f" stopOpacity="0" />
              <stop offset="1" stopColor="#071410" stopOpacity=".72" />
            </radialGradient>
          </defs>
          <path
            d={path({ type: "Sphere" }) || ""}
            fill="url(#ocean)"
            stroke="#819486"
          />
          {land.features.map((f: any, i: number) => (
            <path
              key={i}
              d={path(f) || ""}
              fill="#b9bb9a"
              stroke="#71867a"
              strokeWidth=".65"
            />
          ))}
          <path
            d={path(geoGraticule10()) || ""}
            fill="none"
            stroke="#d4e6cd"
            strokeOpacity=".14"
            strokeWidth=".7"
          />
          {sphere && (
            <path d={path({ type: "Sphere" }) || ""} fill="url(#rim)" />
          )}
          {sphere && relief && <Relief center={center} zoom={zoom} />}
          {selected && origin && (
            <path
              d={
                path({
                  type: "LineString",
                  coordinates: [origin, [p.lon, p.lat]],
                }) || ""
              }
              stroke="#ffc28e"
              strokeWidth="2"
              fill="none"
              className="flight"
            />
          )}
          {filtered
            .filter((v) => visible(v.lon, v.lat))
            .map((v) => {
              const [cx, cy] = proj([v.lon, v.lat])!;
              return (
                <g
                  key={v.id}
                  data-marker=""
                  onPointerEnter={() => setHover(v)}
                  onPointerLeave={() => setHover(null)}
                  onClick={() => focus(v)}
                  className="marker"
                >
                  <title>
                    {v.name} · {v.country}
                  </title>
                  <circle cx={cx} cy={cy} r="9" fill="transparent" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={v.id === id ? 5 : 2.7}
                    fill={
                      priceLayer
                        ? amounts[v.id] === null
                          ? "#b9b8ad"
                          : amounts[v.id]! < 100000
                            ? "#83c995"
                            : amounts[v.id]! < 250000
                              ? "#ffc376"
                              : "#ef8073"
                        : v.id === id
                          ? "#ffb17a"
                          : "#ffe6c1"
                    }
                    stroke="#384c42"
                  />
                </g>
              );
            })}
          {selected && point && visible(p.lon, p.lat) && (
            <text x={point[0] + 10} y={point[1] - 10} className="map-label">
              {p.name}
            </text>
          )}
        </svg>
        {priceLayer && (
          <div className="map-key">
            Личный бюджет · зелёный до 100 тыс. ₽ · жёлтый до 250 тыс. ₽ ·
            красный выше · серый без расчёта
          </div>
        )}
        {(hover || selected) && (
          <a href={"#place/" + (hover || p).id} className="map-card">
            {(hover || p).image && <img src={(hover || p).image} alt="" />}
            <div>
              <small>{(hover || p).country}</small>
              <h3>{(hover || p).name}</h3>
              <span>
                {amounts[(hover || p).id] !== null
                  ? rub(amounts[(hover || p).id]!)
                  : "Стоимость не рассчитана"}{" "}
                · Подробнее →
              </span>
            </div>
          </a>
        )}
        <small className="carto">Картография · Natural Earth</small>
      </div>
    </section>
  );
}
