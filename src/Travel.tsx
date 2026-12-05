import { AirfareLookup } from "./AirfareLookup";
import { useTransport } from "./transport";
import { arrivals, originFor } from "./airports";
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
          key={t}
          aria-pressed={q.tier === t}
          className={q.tier === t ? "active" : ""}
          onClick={() => setQ({ ...q, tier: t })}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
function Conditions({ q, setQ }: { q: Query } & SetQ) {
  return (
    <div className="fields conditions">
      <label>
        Отправление
        <input
          value={q.origin}
          list="origins"
          onChange={(e) => setQ({ ...q, origin: e.target.value })}
        />
      </label>
      <label>
        Дата выезда
        <input
          type="date"
          value={q.date}
          onChange={(e) => setQ({ ...q, date: e.target.value })}
        />
      </label>
      {(["nights", "guests"] as const).map((k, i) => (
        <label key={k}>
          {i ? "Путешественники" : "Ночей"}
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
      <h2>Билеты и проживание</h2>
      {data.map((o, i) => (
        <article key={i} className="offer">
          <b>
            {o.provider} · {rub(o.price)}
          </b>
          <p>
            {o.direction} · {o.carrier} · {o.duration} · пересадки: {o.stops} ·{" "}
            {o.baggage} · {o.service_class}
          </p>
          <small>Последняя проверка {o.checked_at}</small>{" "}
          <a href={o.url} target="_blank" rel="noreferrer">
            Предложение ↗
          </a>
        </article>
      ))}
      <div className="offer-grid">
        <div>
          <Icon name="plane" />
          <h3>Транспорт</h3>
          <p>
            {q.origin} → {p.name}.{" "}
            {data.length
              ? "Доступные источники для поиска."
              : "Проверенная цена недоступна."}
          </p>
          {arrival && (
            <p className="sub">
              Аэропорт для поиска: {arrival.name} ({arrival.iata}), около{" "}
              {arrival.km} км от точки назначения по прямой. Наличие рейсов
              проверяется на выбранные даты.
            </p>
          )}
          <a className="under" href={flight} target="_blank" rel="noreferrer">
            {dated ? "Поиск на выбранные даты" : "Открыть Aviasales"} ↗
          </a>
        </div>
        <div>
          <Icon name="pin" />
          <h3>Проживание</h3>
          <p>
            {tierInfo[byIndex(q.tier)][0]}. Уточните тариф и категорию номера
            при поиске.
          </p>
          <a className="under" href={stay} target="_blank" rel="noreferrer">
            Выбрать размещение ↗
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
          <h3>Где остановиться</h3>
          <p className="sub">
            Объекты из путеводителя. Актуальные условия и цену за выбранные даты
            уточните у объекта.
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
                  {h.tier || "Категория не указана"} · цена недоступна
                </span>
                <a
                  className="under"
                  href={h.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Сайт объекта ↗
                </a>
              </div>
            ))}
          <a
            className="under"
            href={p.stays[0].source}
            target="_blank"
            rel="noreferrer"
          >
            Список размещения Wikivoyage ↗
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
          <a href="#catalog">← Каталог</a>
          <p className="eyebrow">{p.country}　/　ПУТЕВОДИТЕЛЬ</p>
          <h1>{p.name}</h1>
          <p>{p.tags.join("　·　")}</p>
        </div>
      </section>
      <div className="wrap guide-layout">
        <div>
          <section className="article-part">
            <span className="eyebrow">
              <i />
              ЗНАКОМСТВО
            </span>
            <h2>Об этом месте</h2>
            <p className="lead">{p.description}</p>
            {p.sights.length > 0 && (
              <>
                <h3>Что посмотреть</h3>
                <ul>
                  {p.sights.map((v) => (
                    <li key={v}>{v}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
          <section className="article-part">
            <h2>Стиль путешествия</h2>
            <ClassTabs q={q} setQ={setQ} />
            <div className="facts">
              {tierInfo[byIndex(q.tier)].map((s, i) => (
                <div key={s}>
                  <small>{["Проживание", "Транспорт", "Впечатления"][i]}</small>
                  <b>{s}</b>
                </div>
              ))}
            </div>
          </section>
          <Gallery key={p.id} p={p} />
          <Climate p={p} q={q} />
          <section className="article-part">
            <h2>Кухня и местные привычки</h2>
            <p>{p.food}</p>
            <p>{p.tip}</p>
            <a
              className="under"
              href={p.countryGuide}
              target="_blank"
              rel="noreferrer"
            >
              Путеводитель по стране ↗
            </a>
          </section>
          <Offers p={p} q={q} />
          <section className="article-part">
            <h2>Перед поездкой</h2>
            <dl>
              <dt>Валюта</dt>
              <dd>{p.currency || "Уточните у принимающей стороны"}</dd>
              {p.best && (
                <>
                  <dt>Сезон</dt>
                  <dd>{p.best}</dd>
                </>
              )}
              <dt>Въезд и документы</dt>
              <dd>
                <b>{p.visa}</b>
                <p className="sub">
                  Сводка для граждан РФ · {p.visaDate}. Допуск зависит от цели,
                  срока и документов.{" "}
                  <a href={p.visaSource} target="_blank" rel="noreferrer">
                    Справочник ↗
                  </a>
                </p>
                <a
                  href="https://www.kdmid.ru/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Консульский департамент МИД России ↗
                </a>
              </dd>
              <dt>Оплата</dt>
              <dd>
                Уточните поддержку карты у банка-эмитента и конкретного продавца
                до оплаты.
              </dd>
            </dl>
            <LocalMoney p={p} />
            <a
              className="under"
              href={p.source}
              target="_blank"
              rel="noreferrer"
            >
              Источник о направлении ↗
            </a>
            {p.credit && (
              <p className="sub">
                Фото:{" "}
                <a href={p.photoSource} target="_blank" rel="noreferrer">
                  {p.credit} · {p.license} ↗
                </a>
              </p>
            )}
          </section>
        </div>
        <aside className="sticky">
          <span className="eyebrow">ВАША ПОЕЗДКА</span>
          <details className="trip-settings">
            <summary>Изменить условия</summary>
            <Conditions q={q} setQ={setQ} />
          </details>
          <h3>{p.name}</h3>
          <p>
            {q.origin} · {q.guests} чел. · {q.nights} ноч.
          </p>
          <a className="primary" href={"#budget/" + p.id}>
            Рассчитать бюджет <Icon name="arrow" />
          </a>
          <a className="listlink" href={"#plan/" + p.id}>
            План поездки →
          </a>
          <button onClick={fav}>
            <Icon name={favorite ? "check" : "heart"} />
            {favorite ? "В избранном" : "В избранное"}
          </button>
          <button onClick={compare}>
            <Icon name={compared ? "check" : "compare"} />
            {compared ? "В сравнении" : "Добавить к сравнению"}
          </button>
          <CountryWish key={p.id} p={p} />
          <a className="under" href={"#map/" + p.id}>
            На глобусе ↗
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
      <h1>Бюджет поездки</h1>
      <p className="sub">
        Личный расчёт в рублях. Введите полные суммы за всех путешественников и
        весь период.
      </p>
      <Conditions q={q} setQ={setQ} />
      <ClassTabs q={q} setQ={setQ} />
      <RatesInput q={q} apply={edit} />
      <div className="budget-layout">
        <div>
          <div className="chips">
            {["Минимальный", "Средний", "Максимальный"].map((v) => (
              <button
                key={v}
                className={v === variant ? "active" : ""}
                onClick={() => setVariant(v)}
              >
                {v}
              </button>
            ))}
          </div>
          {expenseNames.map((n, i) => (
            <label key={n} className="expense">
              <span>
                <i style={{ background: cssColors[i] }} />
                {n}
              </span>
              <input
                aria-label={n}
                type="number"
                min="0"
                placeholder="Не указано"
                value={vals[i] ?? ""}
                onChange={(e) => edit(i, e.target.value)}
              />
              <small>₽</small>
            </label>
          ))}
        </div>
        <aside className="budget-box">
          <span className="eyebrow">УЧТЕНО В РАСЧЁТЕ</span>
          <h2>{rub(sum)}</h2>
          <div
            className="donut"
            style={{
              background: sum ? "conic-gradient(" + grad + ")" : "#66766d",
            }}
          >
            <b>
              {vals.length - missing}/{vals.length}
            </b>
          </div>
          <p>
            {missing
              ? "Незаполненных статей: " + missing
              : "Все статьи заполнены"}
          </p>
          <dl>
            <dt>На человека</dt>
            <dd>{rub(sum / q.guests)}</dd>
            <dt>В день за всех</dt>
            <dd>{rub(sum / (q.nights + 1))}</dd>
          </dl>
          {vals.map((n, i) =>
            n && sum ? (
              <small key={i}>
                {expenseNames[i]} · {Math.round((n / sum) * 100)}%<br />
              </small>
            ) : null,
          )}
          <button onClick={() => window.print()}>Печать / PDF</button>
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
    const s = new URLSearchParams(location.hash.split("?")[1]);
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
      origin: s.get("from") || defaults.origin,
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
            .slice(0, 6),
        );
        setSnapshot({ conditions: conditions(query), budgets: valid });
      }
    } catch {
      setSnapshot(null);
    }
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
      toast("Ссылка на подборку скопирована");
    } catch {
      prompt("Ссылка на подборку", url);
    }
  }
  return (
    <div className="wrap interior">
      <span className="eyebrow">
        <i />
        ПЛАНИРОВАНИЕ
      </span>
      <h1>Сравнение направлений</h1>
      <p>До шести мест при одинаковых условиях поездки.</p>
      {shared && (
        <p className="sub">
          Показаны расчёты, переданные в ссылке.{" "}
          <button onClick={() => setSnapshot(null)}>
            Использовать мои расчёты
          </button>
        </p>
      )}
      <Conditions q={q} setQ={setQ} />
      <ClassTabs q={q} setQ={setQ} />
      <div className="toolbar">
        <select
          aria-label="Добавить к сравнению"
          disabled={ids.length >= 6}
          value=""
          onChange={(e) => setIds([...ids, e.target.value])}
        >
          <option value="">Добавить направление</option>
          {places
            .filter((p) => !ids.includes(p.id))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.country}
              </option>
            ))}
        </select>
        {selected.length > 0 && (
          <button onClick={share}>Поделиться сравнением и расчётами ↗</button>
        )}
      </div>
      {selected.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Направление</th>
                {selected.map((p) => (
                  <th key={p.id}>
                    {p.image && <img src={photo(p)} alt="" />}
                    <h3>{p.name}</h3>
                    <button
                      onClick={() => setIds(ids.filter((id) => id !== p.id))}
                    >
                      Убрать
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                "Страна",
                "Тип отдыха",
                "Достопримечательности",
                "Въезд для россиян",
                "Местная валюта",
                "Транспорт туда-обратно",
                "Проживание",
                "Питание",
                "Общий бюджет",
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
                          c[0] !== null ? rub(c[0]) : "",
                          c[2] !== null ? rub(c[2]) : "",
                          c[3] !== null ? rub(c[3]) : "",
                          c.every((v) => v !== null) ? rub(total(c)) : null,
                        ][i] ||
                          (i === 8 ? (
                            <a href={"#budget/" + p.id}>Заполнить расчёт →</a>
                          ) : (
                            "Данные недоступны"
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
        <p className="empty">Выберите первое направление в списке выше.</p>
      )}
    </div>
  );
}
type Plan = { date: string; days: string[] };
export function Planner({ p, q }: Common) {
  const initial = (): Plan =>
    read("plan/" + p.id, {
      date: q.date,
      days: Array.from({ length: q.nights + 1 }, (_, i) => p.sights[i] || ""),
    });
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
      <h1>План поездки</h1>
      <p className="lead">
        {p.name} · {p.country}
      </p>
      <label className="field">
        День приезда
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
                  "ru-RU",
                  { weekday: "short", day: "numeric", month: "long" },
                )
              : "День " + (i + 1)}
          </strong>
          <input
            id={"plan-day-" + i}
            aria-label={"Маршрут дня " + (i + 1)}
            value={d}
            placeholder="Добавьте место или занятие"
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
          Добавить день
        </button>
        <button
          className="primary"
          onClick={() => {
            save("plan/" + p.id, v);
            status("Маршрут сохранён в «Моих поездках»");
          }}
        >
          Сохранить маршрут
        </button>
        <button onClick={() => window.print()}>Печать / PDF</button>
      </div>
      <p role="status">{msg}</p>
    </div>
  );
}
