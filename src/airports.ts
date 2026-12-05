import directory from "./data/airports.json";

type Origin = { iata: string; lat: number; lon: number };
type Arrival = { iata: string; name: string; km: number };
const origins: Record<string, Origin> = directory.origins;
export const arrivals: Record<string, Arrival> = directory.destinations;
export const cities = Object.keys(origins).sort((a, b) =>
  a.localeCompare(b, "ru"),
);
const normalize = (s: string) =>
  s.trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
const byName = new Map(
  Object.entries(origins).map(([name, value]) => [normalize(name), value]),
);
export function originFor(name: string) {
  return byName.get(normalize(name));
}
