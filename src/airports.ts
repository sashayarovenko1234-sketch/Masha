import directory from "./data/airports.json";
import englishNames from "./data/origin-names-en.json";

type Origin = { iata: string; lat: number; lon: number };
type Arrival = { iata: string; name: string; km: number };
const origins: Record<string, Origin> = directory.origins;
const names: Record<string, string> = englishNames;
export const arrivals: Record<string, Arrival> = directory.destinations;
export const cities = Object.values(names).sort((a, b) =>
  a.localeCompare(b, "en"),
);
const normalize = (s: string) => s.trim().toLowerCase().replaceAll("ё", "е");
const canonicalNames = new Map<string, string>();
for (const [key, label] of Object.entries(names)) {
  canonicalNames.set(normalize(label), key);
  canonicalNames.set(normalize(key), key);
}

export function originKey(input: string): string {
  return canonicalNames.get(normalize(input)) ?? input;
}
export function originLabel(input: string): string {
  return names[originKey(input)] ?? input;
}
export function originFor(input: string): Origin | undefined {
  return origins[originKey(input)];
}
