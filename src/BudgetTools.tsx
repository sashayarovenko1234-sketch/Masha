import { useState } from "react";
import {
  costs,
  rub,
  tiers,
  tierLabel,
  budgetScenarios,
  localExpenseCount,
  inCountryCosts,
  validDate,
  read,
  type Query,
  type Place,
  type Costs,
} from "./model";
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
      <summary>Calculate from daily rates</summary>
      <p>
        Use the nightly room rate and the food allowance per traveller. Applying
        a rate replaces the corresponding expense.
      </p>
      <div className="fields">
        <label>
          Nightly room rate, ₽
          <input
            type="number"
            min="0"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
          />
        </label>
        <label>
          Number of rooms
          <input
            type="number"
            min="1"
            max={q.guests}
            value={Math.min(q.guests, rooms)}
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
        onClick={() =>
          apply(2, String(+room * Math.min(q.guests, rooms) * q.nights))
        }
      >
        Apply to accommodation ·{" "}
        {rub((+room || 0) * Math.min(q.guests, rooms) * q.nights)}
      </button>
      <label className="field">
        Food per person per day, ₽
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
        Apply to food · {rub((+meal || 0) * q.guests * (q.nights + 1))}
      </button>
    </details>
  );
}
export function Scenarios({ p, q }: { p: Place; q: Query }) {
  const stats = budgetScenarios.map(({ key: v }) =>
    costs(p.id, q.tier + (v === "Средний" ? "" : "/" + v), q),
  );
  return (
    <section className="article-part">
      <h2>Budget scenarios</h2>
      <div className="facts">
        {stats.map((c, i) => (
          <div key={i}>
            <small>{budgetScenarios[i].label}</small>
            <b>
              {c.slice(2).some((v) => v !== null) ? rub(sum(c)) : "No entries"}
            </b>
            <small>
              {c.slice(2).filter((v) => v !== null).length} of{" "}
              {localExpenseCount} expenses
            </small>
          </div>
        ))}
      </div>
      <h3>Compare travel styles here</h3>
      <div className="table-scroll">
        <table>
          <tbody>
            {tiers.map((t) => {
              const c = costs(p.id, t, q);
              return (
                <tr key={t}>
                  <th>{tierLabel(t)}</th>
                  <td>
                    {c.slice(2).some((v) => v !== null)
                      ? rub(sum(c))
                      : "No entries"}
                  </td>
                  <td>
                    {c.every((v) => v !== null)
                      ? "Complete budget"
                      : "Known expenses: " +
                        c.slice(2).filter((v) => v !== null).length}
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
      if (!validDate(date) || +n !== q.nights || +g !== q.guests) continue;
      const a = inCountryCosts(read(k.slice("atlas:".length), null));
      if (a.every((v) => v !== null)) values.push({ date, total: sum(a) });
    }
  } catch {}
  values.sort((a, b) => a.date.localeCompare(b.date));
  return (
    <section className="article-part">
      <h3>Budget by travel date</h3>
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
          Complete all expenses in the mid-range scenario and choose a date.
          This chart compares your budgets for the same travel style, departure
          city, party size and duration.
        </p>
      )}
    </section>
  );
}
