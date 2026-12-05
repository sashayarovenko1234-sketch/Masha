import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { tiers, type Place, type Query } from "./model";
export function SearchDialog({
  initial,
  places,
  close,
  apply,
}: {
  initial: Query;
  places: Place[];
  close: () => void;
  apply: (q: Query) => void;
}) {
  const [query, setQuery] = useState(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const change = <K extends keyof Query>(k: K, v: Query[K]) =>
    setQuery((q) => ({ ...q, [k]: v }));
  return (
    <dialog ref={dialog} onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply({ ...query, origin: query.origin.trim() });
        }}
      >
        <div className="section-title">
          <h3>Параметры поездки</h3>
          <button type="button" aria-label="Закрыть" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <div className="fields">
          {(
            ["origin", "where", "date", "nights", "guests", "budget"] as const
          ).map((k, i) => (
            <label key={k}>
              {
                [
                  "Город отправления",
                  "Направление",
                  "Дата выезда",
                  "Ночей",
                  "Путешественники",
                  "Бюджет на всех, ₽",
                ][i]
              }
              <input
                required={["origin", "guests", "nights"].includes(k)}
                list={k === "origin" ? "origins" : undefined}
                type={i < 2 ? "text" : i === 2 ? "date" : "number"}
                min={i === 5 ? 0 : 1}
                max={k === "guests" ? 99 : k === "nights" ? 365 : undefined}
                value={query[k]}
                onChange={(e) =>
                  change(
                    k,
                    k === "guests" || k === "nights"
                      ? Number(e.target.value)
                      : e.target.value,
                  )
                }
              />
            </label>
          ))}
          <label>
            Класс
            <select
              value={query.tier}
              onChange={(e) => change("tier", e.target.value)}
            >
              {tiers.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Тип отдыха
            <select
              value={query.type}
              onChange={(e) => change("type", e.target.value)}
            >
              <option value="">Любой</option>
              {[...new Set(places.flatMap((p) => p.tags))].sort().map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Температура в месяц поездки, °C (±5)
            <input
              type="number"
              min="-60"
              max="60"
              placeholder="Любая"
              value={query.temp || ""}
              onChange={(e) => change("temp", e.target.value)}
            />
          </label>
          <label>
            Пересадки
            <select
              aria-label="Пересадки"
              value={query.maxStops || ""}
              onChange={(e) => change("maxStops", e.target.value)}
            >
              <option value="">Любое число</option>
              <option value="0">Только прямые</option>
              <option value="1">До одной</option>
              <option value="2">До двух</option>
            </select>
          </label>
          <label>
            Время в пути, до часов
            <input
              type="number"
              min="1"
              max="96"
              value={query.maxHours || ""}
              placeholder="Любое"
              onChange={(e) => change("maxHours", e.target.value)}
            />
          </label>
          <label>
            Условия въезда
            <select
              value={query.visaFree ? "free" : ""}
              onChange={(e) => change("visaFree", !!e.target.value)}
            >
              <option value="">Любые</option>
              <option value="free">Без визы или внутри России</option>
            </select>
          </label>
        </div>
        <button className="primary">
          Показать направления <Icon name="arrow" />
        </button>
      </form>
    </dialog>
  );
}
