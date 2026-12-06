import { rub, type Place, type Costs } from "./model";
const labels = [
  "Local transport",
  "Accommodation",
  "Food",
  "Activities",
  "Other",
];
const colors = [
  "#aa4931",
  "#4b8279",
  "#6467a0",
  "#916d34",
  "#904d75",
  "#385f8a",
];
export function CostComparison({
  places,
  budgetFor,
}: {
  places: Place[];
  budgetFor: (id: string) => Costs;
}) {
  const rows = places
    .map((p) => {
      const c = budgetFor(p.id);
      return {
        p,
        complete: c.every((v) => v !== null),
        values: [[4], [2], [3], [5, 6], [7, 8, 9, 10, 11]].map((group) =>
          group.reduce((s, i) => s + (c[i] || 0), 0),
        ),
        total: c.reduce<number>((s, n) => s + (n || 0), 0),
      };
    })
    .filter((r) => r.complete)
    .sort((a, b) => a.total - b.total);
  if (rows.length < 2)
    return (
      <p className="sub">
        Complete all local expenses for two destinations to compare the cost
        breakdown.
      </p>
    );
  const [low, next] = rows,
    delta = next.values.map((n, i) => n - low.values[i]),
    reason = delta.indexOf(Math.max(...delta));
  const pt = (i: number, r: number) => [
    170 + Math.cos((i * 2 * Math.PI) / 5 - Math.PI / 2) * r,
    115 + Math.sin((i * 2 * Math.PI) / 5 - Math.PI / 2) * r,
  ];
  return (
    <section className="article-part">
      <h2>What drives the difference</h2>
      <p>
        {next.total === low.total
          ? "The two lowest-cost options have equal in-country totals."
          : low.p.name +
            " costs less than " +
            next.p.name +
            ", by " +
            rub(next.total - low.total) +
            ". The largest saving is on " +
            labels[reason] +
            " — " +
            rub(delta[reason]) +
            "."}
      </p>
      <div className="radar">
        <svg
          viewBox="0 0 340 240"
          role="img"
          aria-label="Share of five groups of in-country expenses"
        >
          {[0.25, 0.5, 0.75, 1].map((r) => (
            <polygon
              key={r}
              fill="none"
              stroke="var(--line)"
              points={labels.map((_, i) => pt(i, 82 * r).join(",")).join(" ")}
            />
          ))}
          {labels.map((l, i) => {
            const [x, y] = pt(i, 106);
            return (
              <text
                key={l}
                x={x}
                y={y}
                textAnchor="middle"
                fill="currentColor"
                fontSize="10"
              >
                {l}
              </text>
            );
          })}
          {rows.map((r, j) => (
            <polygon
              key={r.p.id}
              fill={colors[j]}
              fillOpacity=".08"
              stroke={colors[j]}
              strokeWidth="2"
              points={r.values
                .map((v, i) => pt(i, (82 * v) / Math.max(1, r.total)).join(","))
                .join(" ")}
            />
          ))}
        </svg>
        <div>
          {rows.map((r, j) => (
            <p key={r.p.id}>
              <b style={{ color: colors[j] }}>● </b>
              {r.p.name} · {rub(r.total)}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
