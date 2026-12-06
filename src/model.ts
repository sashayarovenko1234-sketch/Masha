export type Place = {
  id: string;
  name: string;
  country: string;
  iso: string;
  lat: number;
  lon: number;
  tags: string[];
  description: string;
  sights: string[];
  source: string;
  image: string;
  credit: string;
  license: string;
  best?: string;
  currency?: string;
  stays?: {
    name: string;
    url: string;
    source: string;
    address: string;
    tier: string;
  }[];
  photoSource?: string;
  gallery?: {
    image: string;
    credit: string;
    license: string;
    photoSource: string;
  }[];
  food?: string;
  tip?: string;
  countryGuide?: string;
  climate?: { months: number[]; period: string; source: string; date: string };
  visa?: string;
  visaSource?: string;
  visaDate?: string;
  rate?: number;
  rateDate?: string;
};
export type Query = {
  origin: string;
  where: string;
  date: string;
  nights: number;
  guests: number;
  budget: string;
  tier: string;
  type: string;
  temp?: string;
  visaFree?: boolean;
  maxHours?: string;
  maxStops?: string;
};
export const tiers = ["Эконом", "Стандарт", "Комфорт", "Премиум"];
const tierLabels: Record<string, string> = {
  Эконом: "Economy",
  Стандарт: "Standard",
  Комфорт: "Comfort",
  Премиум: "Premium",
};
export const tierLabel = (tier: string) => tierLabels[tier] ?? tier;
export const budgetScenarios = [
  { key: "Минимальный", label: "Low" },
  { key: "Средний", label: "Mid-range" },
  { key: "Максимальный", label: "High" },
] as const;
export const defaults: Query = {
  origin: "Владивосток",
  where: "",
  date: "",
  nights: 7,
  guests: 2,
  budget: "",
  tier: "Стандарт",
  type: "",
};
export const rub = (n: number) => Math.round(n).toLocaleString("en-GB") + " ₽";
export function read<T>(key: string, fallback: T): T {
  try {
    return (
      JSON.parse(localStorage.getItem("atlas:" + key) || "null") ?? fallback
    );
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem("atlas:" + key, JSON.stringify(value));
  } catch {}
}
export function nav(path: string) {
  location.hash = path;
}
export function endDate(start: string, n: number) {
  if (!validDate(start)) return "";
  const date = new Date(start + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}
// Keep legacy indices stable for existing budgets and comparison links.
// The first two slots once held international tickets and flight baggage.
export const expenseNames = [
  "Airfare",
  "Flight baggage",
  "Accommodation",
  "Food",
  "Local transport",
  "Excursions",
  "Entertainment",
  "Visas",
  "Insurance",
  "Visitor taxes",
  "Other local expenses",
  "Reserve",
];
export const localExpenseCount = expenseNames.length - 2;
export type Costs = (number | null)[];
export function inCountryCosts(value: unknown): Costs {
  const local = validCosts(value)
    ? value.slice(2)
    : Array(localExpenseCount).fill(null);
  return [0, 0, ...local];
}
export function costs(id: string, tier: string, q: Query): Costs {
  const stored: unknown = read(
    "budget/" + [id, tier, q.origin, q.date, q.nights, q.guests].join("/"),
    null,
  );
  return inCountryCosts(stored);
}
export function storeCosts(id: string, tier: string, q: Query, c: Costs) {
  save(
    "budget/" + [id, tier, q.origin, q.date, q.nights, q.guests].join("/"),
    inCountryCosts(c),
  );
}
export const tierInfo = [
  ["Hostel or guesthouse", "Public transport", "Self-guided walks"],
  ["Three-star hotel", "Rail and local transit", "Small-group excursion"],
  ["Four-star hotel", "Taxis and transfers", "Local guide"],
  ["Suite or private villa", "Private transfers", "Private guided visits"],
];
export { cities } from "./airports";
export const photo = (p: Place) => p.image;
export function countLabel(n: number, a: string, b: string, c: string) {
  return (
    n +
    " " +
    (n % 100 >= 11 && n % 100 <= 14
      ? c
      : n % 10 === 1
        ? a
        : n % 10 >= 2 && n % 10 <= 4
          ? b
          : c)
  );
}

export const monthFor = (q: Query) =>
  q.date ? Number(q.date.slice(5, 7)) - 1 : new Date().getMonth();

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T12:00:00Z");
  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
  );
}
export function validCosts(value: unknown): value is Costs {
  return (
    Array.isArray(value) &&
    value.length === expenseNames.length &&
    value.every(
      (n) =>
        n === null ||
        (typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1e12),
    )
  );
}
