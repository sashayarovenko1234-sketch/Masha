import { useEffect, useState } from "react";
import { defaults, read, save, tiers, validDate, type Query } from "./model";

const previousTags: Record<string, string> = {
  "Активный отдых": "Active travel",
  "Горные лыжи": "Skiing",
  Города: "Cities",
  Культура: "Culture",
  Море: "Coast",
  Природа: "Nature",
};

function restoreQuery(value: unknown): Query {
  const saved =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};
  const string = (key: string) =>
    typeof saved[key] === "string" ? (saved[key] as string) : "";
  const count = (key: string, fallback: number, max: number) => {
    const n = saved[key];
    return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= max
      ? n
      : fallback;
  };
  return {
    ...defaults,
    where: string("where"),
    origin: string("origin").trim() || defaults.origin,
    date: validDate(string("date")) ? string("date") : "",
    guests: count("guests", defaults.guests, 99),
    nights: count("nights", defaults.nights, 365),
    tier: tiers.includes(string("tier")) ? string("tier") : defaults.tier,
    type: previousTags[string("type")] ?? string("type"),
    visaFree: saved.visaFree === true,
    budget: string("budget"),
    temp: string("temp"),
    maxHours: string("maxHours"),
    maxStops: string("maxStops"),
  };
}

export function useQueryPreference() {
  const [query, setQuery] = useState(() =>
    restoreQuery(read("search", defaults)),
  );
  useEffect(() => save("search", query), [query]);
  return [query, setQuery] as const;
}

export function usePreference<T extends boolean | string[]>(
  key: string,
  initial: T,
) {
  const [value, setValue] = useState<T>(() => {
    const stored: unknown = read(key, initial);
    if (Array.isArray(initial))
      return (
        Array.isArray(stored)
          ? stored.filter((v) => typeof v === "string")
          : initial
      ) as T;
    return typeof stored === "boolean" ? (stored as T) : initial;
  });
  useEffect(() => save(key, value), [key, value]);
  return [value, setValue] as const;
}
