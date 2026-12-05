import { useState } from "react";
import { monthFor, read, rub, save, type Place, type Query } from "./model";
export const months = [
  "Янв",
  "Фев",
  "Мар",
  "Апр",
  "Май",
  "Июн",
  "Июл",
  "Авг",
  "Сен",
  "Окт",
  "Ноя",
  "Дек",
];
export function Climate({ p, q }: { p: Place; q: Query }) {
  const c = p.climate;
  const [active, select] = useState(monthFor(q));
  if (!c) return <p>Климатические данные недоступны.</p>;
  const target = Number(q.temp || 22);
  const closest = c.months
    .map((temp, index) => ({ index, temp }))
    .sort((a, b) => Math.abs(a.temp - target) - Math.abs(b.temp - target))
    .slice(0, 3)
    .sort((a, b) => a.index - b.index);
  const min = Math.min(...c.months) - 2,
    max = Math.max(...c.months) + 2,
    points = c.months.map((t, i) => [
      22 + i * 50,
      130 - ((t - min) / (max - min)) * 100,
    ]);
  return (
    <section className="article-part">
      <span className="eyebrow">
        <i />
        КЛИМАТ
      </span>
      <h2>Год в {p.name === "Кавагутико" ? p.name : "цифрах"}</h2>
      <p>Среднемесячная температура воздуха · °C</p>
      <div className="climate-chart">
        <svg
          viewBox="0 0 595 155"
          role="img"
          aria-label="График среднемесячных температур"
        >
          <path
            d={
              "M " +
              points.map((x) => x.join(" ")).join(" L ") +
              " L572 145 L22 145 Z"
            }
            fill="#c59f7538"
          />
          <polyline
            points={points.map((x) => x.join(",")).join(" ")}
            fill="none"
            stroke="#ae5735"
            strokeWidth="3"
          />
          {points.map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={active === i ? 6 : 3}
              fill={active === i ? "#963a27" : "#c59167"}
            />
          ))}
        </svg>
        <div className="month-tabs">
          {months.map((s, i) => (
            <button
              key={s}
              onClick={() => select(i)}
              aria-pressed={i === active}
              title={s + ": " + c.months[i] + " °C"}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      <p>
        <strong>
          {months[active]} · {c.months[active].toLocaleString("ru-RU")} °C
        </strong>
      </p>
      <p>
        Ближе всего к {target} °C по многолетним средним:{" "}
        {closest
          .map(
            (v) =>
              months[v.index].toLowerCase() +
              " (" +
              Math.round(v.temp) +
              " °C)",
          )
          .join(", ")}
        .
      </p>
      <small>
        Климатология NASA POWER, MERRA-2 ·{" "}
        {c.period.match(/20\d\d/g)?.join("–")}.{" "}
        <a className="under" href={c.source} target="_blank" rel="noreferrer">
          Данные ↗
        </a>
      </small>
    </section>
  );
}
export function LocalMoney({ p }: { p: Place }) {
  const [amount, set] = useState("100");
  if (!p.rate || !p.currency || p.currency === "RUB") return null;
  return (
    <div className="currency">
      <label>
        Сумма в {p.currency}
        <input
          type="number"
          min="0"
          value={amount}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <b>{amount !== "" && +amount >= 0 ? rub(+amount * p.rate) : "—"}</b>
      <small>
        Курс ЦБ РФ на {p.rateDate}.{" "}
        <a
          href="https://www.cbr.ru/currency_base/daily/"
          target="_blank"
          rel="noreferrer"
        >
          Источник ↗
        </a>
      </small>
    </div>
  );
}
export function CountryWish({ p }: { p: Place }) {
  const [on, set] = useState(() =>
    read<string[]>("wishlist", []).includes(p.iso),
  );
  function change() {
    const a = read<string[]>("wishlist", []);
    save(
      "wishlist",
      on ? a.filter((x) => x !== p.iso) : [...new Set([...a, p.iso])],
    );
    set(!on);
  }
  return (
    <button onClick={change} aria-pressed={on}>
      {on ? "Страна в списке желаний" : "Хочу посетить страну"}
    </button>
  );
}
export function ComparisonChart({ places, q }: { places: Place[]; q: Query }) {
  const m = monthFor(q),
    valid = places.filter((p) => p.climate);
  if (!valid.length) return null;
  return (
    <section className="article-part">
      <h2>Климат в месяц поездки</h2>
      <p>{months[m]} · среднемесячная температура NASA POWER</p>
      {valid.map((p) => (
        <div className="barrow" key={p.id}>
          <span>{p.name}</span>
          <div>
            <i
              style={{
                width:
                  Math.max(
                    3,
                    Math.min(100, ((p.climate!.months[m] + 40) / 85) * 100),
                  ) + "%",
              }}
            />
          </div>
          <b>{p.climate!.months[m].toFixed(1)} °C</b>
        </div>
      ))}
    </section>
  );
}
