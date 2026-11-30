// Haus-Einstellungen des Wallpanels: Meldungen („Fertig“, Wasser-Wächter) und Energiepreise.
// Alles ist anfangs aus; die Datei liegt neben den Tablet-Einstellungen.
import fs from "fs";
import path from "path";
import { CLIMATE_MAX, CLIMATE_MIN } from "./climate-limits";
import { cleanPeople } from "./usage-timer";

export type NoticeMode = "silent" | "gong" | "speak";
export type Delivery = { tablets: string[]; mode: NoticeMode; quiet: { enabled: boolean; startHour: number; endHour: number } };
export type HouseSettings = {
  appliances: Delivery & { enabled: boolean; excluded: string[] };
  water: Delivery & { enabled: boolean; minutes: number };
  /** Preise in Euro: je kWh Strom, je kWh Gas (mit Umrechnung m³ → kWh), je m³ Wasser. 0 = keine Angabe. */
  prices: { grid: number; gas: number; gasFactor: number; water: number };
  /** Heizungsregler auf den Raumseiten: Halbkreis oder Schieberegler, dazu Temperaturen, an denen der Regler einrastet. */
  heating: { style: HeatingStyle; snaps: number[] };
  /** Verbrauchs-Timer: Personen, für die ein Timer gestartet werden kann (höchstens 8). */
  timer: { people: string[] };
};
export type HeatingStyle = "dial" | "slider";
export const HEATING_STYLES: HeatingStyle[] = ["dial", "slider"];
export const MAX_SNAPS = 6;

export const WATER_MINUTES = [20, 30, 45, 60, 90, 120];
const MODES: NoticeMode[] = ["silent", "gong", "speak"];
const delivery = (): Delivery => ({ tablets: ["all"], mode: "gong", quiet: { enabled: true, startHour: 21, endHour: 7 } });
export function defaultHouseSettings(): HouseSettings {
  return {
    appliances: { ...delivery(), enabled: false, excluded: [] },
    water: { ...delivery(), enabled: false, minutes: 45 },
    prices: { grid: 0, gas: 0, gasFactor: 10.5, water: 0 },
    heating: { style: "dial", snaps: [18, 20, 22] },
    timer: { people: [] }
  };
}

const record = (value: unknown): Record<string, any> => (value && typeof value === "object" ? value as Record<string, any> : {});
const strings = (value: unknown): string[] => (Array.isArray(value) ? Array.from(new Set(value.filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 120))).slice(0, 60) : []);
const hour = (value: unknown, fallback: number): number => (Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 23 ? Number(value) : fallback);
const price = (value: unknown, fallback: number, max: number): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max ? Math.round(value * 10000) / 10000 : fallback);

/** Nur Werte zwischen 5 und 30 Grad in halben Graden, ohne Doppelte, sortiert, höchstens MAX_SNAPS. */
export function cleanSnaps(value: unknown, fallback: number[]): number[] {
  if (!Array.isArray(value)) { return fallback; }
  const list = value.filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v >= CLIMATE_MIN && v <= CLIMATE_MAX).map((v) => Math.round(v * 2) / 2);
  return Array.from(new Set(list)).sort((a, b) => a - b).slice(0, MAX_SNAPS);
}

function cleanDelivery(input: Record<string, any>, base: Delivery): Delivery {
  const quiet = record(input.quiet);
  return {
    tablets: input.tablets === undefined ? base.tablets : strings(input.tablets),
    mode: MODES.includes(input.mode) ? input.mode : base.mode,
    quiet: { enabled: quiet.enabled === undefined ? base.quiet.enabled : !!quiet.enabled, startHour: hour(quiet.startHour, base.quiet.startHour), endHour: hour(quiet.endHour, base.quiet.endHour) }
  };
}

/** Übernimmt nur bekannte, gültige Werte; fehlende Abschnitte bleiben wie in `base`. */
export function mergeHouseSettings(base: HouseSettings, input: unknown): HouseSettings {
  const source = record(input), appliances = record(source.appliances), water = record(source.water), prices = record(source.prices), heating = record(source.heating), timer = record(source.timer);
  return {
    appliances: source.appliances === undefined ? base.appliances : {
      ...cleanDelivery(appliances, base.appliances),
      enabled: appliances.enabled === undefined ? base.appliances.enabled : !!appliances.enabled,
      excluded: appliances.excluded === undefined ? base.appliances.excluded : strings(appliances.excluded)
    },
    water: source.water === undefined ? base.water : {
      ...cleanDelivery(water, base.water),
      enabled: water.enabled === undefined ? base.water.enabled : !!water.enabled,
      minutes: WATER_MINUTES.includes(water.minutes) ? water.minutes : base.water.minutes
    },
    prices: source.prices === undefined ? base.prices : {
      grid: price(prices.grid, base.prices.grid, 5), gas: price(prices.gas, base.prices.gas, 5),
      gasFactor: price(prices.gasFactor, base.prices.gasFactor, 20) || base.prices.gasFactor, water: price(prices.water, base.prices.water, 50)
    },
    heating: source.heating === undefined ? base.heating : {
      style: HEATING_STYLES.includes(heating.style) ? heating.style : base.heating.style,
      snaps: cleanSnaps(heating.snaps, base.heating.snaps)
    },
    timer: source.timer === undefined ? base.timer : { people: cleanPeople(timer.people, base.timer.people) }
  };
}

export function createHouseSettings(file: string) {
  let current = defaultHouseSettings();
  try { current = mergeHouseSettings(current, JSON.parse(fs.readFileSync(file, "utf8"))); }
  catch { /* Noch keine Datei – Standardwerte. */ }
  return {
    get: (): HouseSettings => current,
    update(input: unknown): HouseSettings {
      const next = mergeHouseSettings(current, input);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + ".tmp", JSON.stringify(next, null, 2), { mode: 0o600 });
      fs.renameSync(file + ".tmp", file);
      current = next;
      return current;
    }
  };
}
