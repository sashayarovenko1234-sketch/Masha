import { useEffect, useRef, useState } from "react";
import { rub, type Place, type Query } from "./model";
type Fare = {
  price: number;
  airline: string;
  url: string;
  origin_airport: string;
  arrival_airport: string;
  departure: string;
  return_at?: string;
  stops: number | null;
  return_stops: number | null;
  minutes: number | null;
  return_minutes: number | null;
};
type Result = { status: string; checked_at?: string; offers: Fare[] };
export function AirfareLookup({ p, q }: { p: Place; q: Query }) {
  const [result, set] = useState<Result | null>(null),
    [busy, loading] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function check() {
    const controller = new AbortController();
    pending.current = controller;
    loading(true);
    try {
      const response = await fetch(
        "/api/airfares?" +
          new URLSearchParams({
            id: p.id,
            origin: q.origin,
            date: q.date,
            nights: String(q.nights),
          }),
        { signal: controller.signal },
      );
      if (!response.ok) throw Error();
      const value = await response.json();
      set(value);
    } catch {
      if (!controller.signal.aborted)
        set({ status: "unavailable", offers: [] });
    } finally {
      if (!controller.signal.aborted) loading(false);
    }
  }
  return (
    <section className="fare-lookup">
      <button disabled={busy || !q.date} onClick={check}>
        {busy ? "Проверяем…" : "Проверить кэш цен Aviasales"}
      </button>
      {!q.date && <small>Выберите дату выезда в параметрах поездки.</small>}
      {result && (
        <div role="status">
          <p>
            {
              {
                parameters:
                  "Для поиска нужны будущие даты и разные аэропорты отправления и прибытия.",
                unconfigured:
                  "Автоматический поиск цен не подключён. Вы можете проверить билеты по ссылке выше.",
                unavailable: "Сервис цен временно недоступен.",
                stale:
                  "Последние сохранённые результаты. Сервис сейчас недоступен.",
                cached: result.offers.length
                  ? "Цены из кэша поставщика за один билет."
                  : "Для этих дат в кэше поставщика нет предложений.",
              }[result.status]
            }
          </p>
          {result.checked_at && (
            <small>
              Проверка кэша:{" "}
              {new Date(result.checked_at).toLocaleString("ru-RU")}.
            </small>
          )}
          {result.offers.map((o) => (
            <div className="offer" key={o.url}>
              <strong>
                {rub(o.price)} ·{" "}
                {o.return_at ? "туда и обратно" : "в одну сторону"}
              </strong>
              <p>
                {o.origin_airport} → {o.arrival_airport} · {o.airline} ·{" "}
                {o.departure.slice(0, 10)}
                {o.return_at ? " — " + o.return_at.slice(0, 10) : ""}
              </p>
              <small>
                Туда: {o.minutes ?? "—"} мин, пересадки: {o.stops ?? "—"}.{" "}
                {o.return_at
                  ? "Обратно: " +
                    (o.return_minutes ?? "—") +
                    " мин, пересадки: " +
                    (o.return_stops ?? "—") +
                    ". "
                  : ""}
                Багаж и класс уточняются у продавца.
              </small>{" "}
              <a
                className="under"
                href={o.url}
                target="_blank"
                rel="noreferrer"
              >
                Проверить предложение ↗
              </a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
