import { useState } from "react";
import { costs, rub, tiers, type Query, type Place, type Costs } from "./model";
const sum = (v: Costs) => v.reduce<number>((s, n) => s + (n || 0), 0);
export function RatesInput({
  q,
  apply,
}: {
  q: Query;
  apply: (key: number, value: string) => void;
}) {
  const [room, setRoom] = useState(""),
    [rooms, setRooms] = useState(1),
    [meal, setMeal] = useState("");
  return (
    <details className="rate-tools">
      <summary>Рассчитать проживание и питание по ставке</summary>
      <p>
        Введите найденную цену за номер и свой дневной бюджет на питание. Расчёт
        заменит соответствующую статью.
      </p>
      <div className="fields">
        <label>
          Номер за ночь, ₽
          <input
            type="number"
            min="0"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
          />
        </label>
        <label>
          Число номеров
          <input
            type="number"
            min="1"
            max={q.guests}
            value={rooms}
            onChange={(e) =>
              setRooms(
                Math.max(1, Math.min(q.guests, Math.trunc(+e.target.value))),
              )
            }
          />
        </label>
      </div>
      <button
        disabled={room === "" || +room < 0}
        onClick={() => apply(2, String(+room * rooms * q.nights))}
      >
        Применить к проживанию · {rub((+room || 0) * rooms * q.nights)}
      </button>
      <label className="field">
        Питание за день на человека, ₽
        <input
          type="number"
          min="0"
          value={meal}
          onChange={(e) => setMeal(e.target.value)}
        />
      </label>
      <button
        disabled={meal === "" || +meal < 0}
        onClick={() => apply(3, String(+meal * q.guests * (q.nights + 1)))}
      >
        Применить к питанию · {rub((+meal || 0) * q.guests * (q.nights + 1))}
      </button>
    </details>
  );
}
export function Scenarios({ p, q }: { p: Place; q: Query }) {
  const variants = ["Минимальный", "Средний", "Максимальный"];
  const stats = variants.map((v) =>
    costs(p.id, q.tier + (v === "Средний" ? "" : "/" + v), q),
  );
  return (
    <section className="article-part">
      <h2>Сценарии бюджета</h2>
      <div className="facts">
        {stats.map((c, i) => (
          <div key={i}>
            <small>{variants[i]}</small>
            <b>{c.some((v) => v !== null) ? rub(sum(c)) : "Не заполнен"}</b>
            <small>
              {c.filter((v) => v !== null).length} из {c.length} статей
            </small>
          </div>
        ))}
      </div>
      <h3>Четыре класса в одном направлении</h3>
      <div className="table-scroll">
        <table>
          <tbody>
            {tiers.map((t) => {
              const c = costs(p.id, t, q);
              return (
                <tr key={t}>
                  <th>{t}</th>
                  <td>
                    {c.some((v) => v !== null) ? rub(sum(c)) : "Не заполнен"}
                  </td>
                  <td>
                    {c.every((v) => v !== null)
                      ? "Полный расчёт"
                      : "Учтено статей: " + c.filter((v) => v !== null).length}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function Monthly({ p, q }: { p: Place; q: Query }) {
  const values: { date: string; total: number }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      const prefix =
        "atlas:budget/" + p.id + "/" + q.tier + "/" + q.origin + "/";
      if (!k.startsWith(prefix)) continue;
      const [date, n, g] = k.slice(prefix.length).split("/");
      if (!date || +n !== q.nights || +g !== q.guests) continue;
      const a = JSON.parse(localStorage.getItem(k) || "null");
      if (
        Array.isArray(a) &&
        a.length === 12 &&
        a.every((v) => typeof v === "number")
      )
        values.push({ date, total: sum(a) });
    }
  } catch {}
  values.sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section className="article-part">
      <h3>Бюджет на разные даты</h3>
      {values.length ? (
        values.map((v) => (
          <div className="barrow" key={v.date}>
            <span>{v.date}</span>
            <div>
              <i
                style={{
                  width:
                    (100 * v.total) /
                      Math.max(1, ...values.map((x) => x.total)) +
                    "%",
                }}
              />
            </div>
            <b>{rub(v.total)}</b>
          </div>
        ))
      ) : (
        <p>
          Заполните все статьи среднего сценария и укажите дату. Здесь появятся
          ваши расчёты при том же классе, числе гостей и ночей.
        </p>
      )}
    </section>
  );
}
