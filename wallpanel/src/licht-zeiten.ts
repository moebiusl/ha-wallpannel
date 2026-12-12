// Licht-Zeiten: Nachlaufzeit (nach Tor/Tür zu) und Dauer-Schalter für Hof- und Kellerlicht. Die Werte liegen als Hilfswerte in Home Assistant,
// die Automationen dort lesen sie. Das Wallpanel zeigt und ändert nur diese Hilfswerte (feste Liste, nichts anderes ist schreibbar).
import type { HaState } from "./entity-filter";

export interface ZeitFeld { id: "auf" | "zu"; label: string; entity: string }
export interface Bereich { id: string; name: string; felder: ZeitFeld[]; dauer: string; timer: string | null }

export const BEREICHE: Bereich[] = [
  { id: "hof", name: "Hoflicht", dauer: "input_boolean.hoflicht_dauer", timer: "timer.licht_hof_timer", felder: [
    { id: "zu", label: "Nachlauf nach Tor/Tür zu", entity: "input_number.hoflicht_minuten_nach_tor_zu" }] },
  { id: "keller", name: "Kellerlicht", dauer: "input_boolean.kellerlicht_dauer", timer: null, felder: [
    { id: "zu", label: "Nachlauf nach Tür zu", entity: "input_number.kellerlicht_minuten_nach_tur_zu" }] }
];

/** Laufende Timer, die als Mitteilung auf der Startseite erscheinen. */
export const MITTEILUNG_TIMER: Array<{ entity: string; name: string }> = [
  { entity: "timer.licht_hof_timer", name: "Hoflicht" },
  { entity: "timer.boiler_timer_10min", name: "Boiler" },
  { entity: "timer.hoftor_motion", name: "Hoftor" }
];

type Lookup = (entityId: string) => HaState | undefined;

const num = (value: unknown): number | null => { const n = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN; return Number.isFinite(n) ? n : null; };
const usable = (state: HaState | undefined): state is HaState => Boolean(state) && state!.state !== "unavailable" && state!.state !== "unknown";

/** Ende eines aktiven Timers in ms (Serverzeit); null, wenn er nicht läuft. */
export function timerEnde(state: HaState | undefined): number | null {
  if (!state || state.state !== "active") { return null; }
  const ende = Date.parse(String((state.attributes || {}).finishes_at || ""));
  return Number.isFinite(ende) ? ende : null;
}

export function snapshot(get: Lookup, now: number) {
  const bereiche = BEREICHE.map((b) => {
    const dauer = get(b.dauer);
    const felder = b.felder.map((f) => {
      const s = get(f.entity), a = (s && s.attributes) || {};
      const wert = usable(s) ? num(s.state) : null;
      return { id: f.id, label: f.label, wert, min: num(a.min) ?? 0.5, max: num(a.max) ?? 30, step: num(a.step) ?? 0.5 };
    });
    return { id: b.id, name: b.name, erreichbar: usable(dauer) && felder.every((f) => f.wert !== null), dauer: usable(dauer) && dauer.state === "on", felder,
      ende: b.timer ? timerEnde(get(b.timer)) : null };
  });
  const laufend = MITTEILUNG_TIMER.map((t) => ({ name: t.name, ende: timerEnde(get(t.entity)) })).filter((t) => t.ende !== null && (t.ende as number) > now) as Array<{ name: string; ende: number }>;
  return { now, bereiche, laufend, dauerAn: bereiche.filter((b) => b.dauer).map((b) => b.name) };
}

export type Aenderung = { domain: string; service: string; data: Record<string, unknown> };

/** Prüft eine Änderung gegen die feste Liste; auf Schrittweite gerundet, innerhalb min/max. Fehler → Text. */
export function pruefeAenderung(bereichId: unknown, feld: unknown, wert: unknown, get: Lookup): Aenderung | string {
  const b = BEREICHE.find((x) => x.id === bereichId);
  if (!b) { return "Unbekannter Bereich."; }
  if (feld === "dauer") {
    if (typeof wert !== "boolean") { return "Ungültiger Wert."; }
    return { domain: "input_boolean", service: wert ? "turn_on" : "turn_off", data: { entity_id: b.dauer } };
  }
  const f = b.felder.find((x) => x.id === feld);
  if (!f) { return "Unbekanntes Feld."; }
  if (typeof wert !== "number" || !Number.isFinite(wert)) { return "Ungültiger Wert."; }
  const a = ((get(f.entity) || {}) as HaState).attributes || {};
  const min = num(a.min) ?? 0.5, max = num(a.max) ?? 30, step = num(a.step) ?? 0.5;
  const gerundet = Math.round(wert / step) * step;
  if (gerundet < min || gerundet > max) { return `Der Wert muss zwischen ${min} und ${max} Minuten liegen.`; }
  return { domain: "input_number", service: "set_value", data: { entity_id: f.entity, value: Math.round(gerundet * 100) / 100 } };
}
