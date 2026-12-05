import { useMemo, useState } from "react";
import { costs, monthFor, tiers, type Query, type Place, rub } from "./model";
const options = [
  "Популярные",
  "Доступные",
  "Цена и впечатления",
  "Премиум",
  "Без визы",
  "Пляжи",
  "Горные лыжи",
  "Активный отдых",
  "Необычные места",
  "По России",
  "По сезону",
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
  const fromCosts = kind === "Доступные" || kind === "Цена и впечатления";
  const results = useMemo(() => {
    let a = places.map((p) => {
      const c = costs(p.id, q.tier, q);
      return {
        p,
        amount: c.every((x) => x !== null)
          ? c.reduce<number>((s, n) => s + (n || 0), 0)
          : null,
      };
    });
    switch (kind) {
      case "Популярные":
        return popular
          .map((id) => a.find((v) => v.p.id === id))
          .filter((v): v is (typeof a)[number] => !!v);
      case "Доступные":
      case "Цена и впечатления":
        return a
          .filter((v) => v.amount !== null && v.amount > 0)
          .sort((x, y) =>
            kind === "Доступные"
              ? x.amount! - y.amount!
              : x.amount! / Math.max(1, x.p.sights.length) -
                y.amount! / Math.max(1, y.p.sights.length),
          );
      case "Премиум":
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
      case "Без визы":
        return a.filter((v) => v.p.visa === "Без визы");
      case "Пляжи":
        return a.filter((v) => /пляж/i.test(v.p.tags.join(" ")));
      case "Горные лыжи":
        return a.filter((v) => /горные лыжи/i.test(v.p.tags.join(" ")));
      case "Активный отдых":
        return a.filter((v) => v.p.tags.includes("Активный отдых"));
      case "Необычные места":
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
      case "По России":
        return a.filter((v) => v.p.iso === "RU");
      default:
        return a
          .filter(
            (v) =>
              v.p.climate && Math.abs(v.p.climate.months[monthFor(q)] - 22) < 5,
          )
          .sort(
            (a, b) =>
              Math.abs(a.p.climate!.months[monthFor(q)] - 22) -
              Math.abs(b.p.climate!.months[monthFor(q)] - 22),
          );
    }
  }, [places, q, kind]);
  return (
    <section className="collections">
      <span className="eyebrow">
        <i />
        ПОДБОРКИ
      </span>
      <h2>Куда поехать</h2>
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
      {kind === "Популярные" && (
        <small>
          Выбор редакции из направлений, популярных у путешественников из
          России.
        </small>
      )}
      {kind === "Цена и впечатления" && (
        <small>
          Сортировка по вашему полному бюджету в расчёте на одну
          достопримечательность из путеводителя.
        </small>
      )}
      {!results.length ? (
        <p className="empty">
          Для этой подборки нужны личные расчёты. Заполните все статьи бюджета в
          путеводителе.
        </p>
      ) : (
        <div className="collection-grid">
          {results.slice(0, 6).map(({ p, amount }) => (
            <button
              key={p.id}
              onClick={() =>
                open(p.id, kind === "Премиум" ? tiers[3] : undefined)
              }
            >
              <img src={p.image} alt="" loading="lazy" />
              <span>
                <small>{p.country}</small>
                <b>{p.name}</b>
                <em>
                  {fromCosts
                    ? rub(amount!)
                    : kind === "По сезону"
                      ? p.climate!.months[monthFor(q)].toFixed(0) +
                        " °C в выбранном месяце"
                      : kind === "Без визы"
                        ? "Справочник въезда для россиян"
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
