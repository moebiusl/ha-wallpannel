// Verbrauchs-Timer: Start und Stopp merken sich die Zählerstände von Wasser, Strom (Netzbezug) und Gas.
// Die Differenz ist ein grobes Abbild des Verbrauchs in dieser Zeit (das ganze Haus wird gemessen).
// Der Timer läuft auf dem Server, damit er Bildschirmschoner, Seitenwechsel und Neustarts der Seite übersteht.
// Reine Logik und eine kleine Datei zum Speichern; ohne Netzwerk, damit sie prüfbar bleibt.
import fs from "fs";
import path from "path";
import crypto from "crypto";

/** Zählerstände: Wasser in Litern, Strom in kWh, Gas in `gasUnit` (m³ oder kWh). null = nicht verfügbar. */
export type Reading = { water: number | null; power: number | null; gas: number | null; gasUnit: string };
export type TimerEntry = { id: string; startedAt: number; endedAt: number; seconds: number; water: number | null; power: number | null; gas: number | null; gasUnit: string; label: string };
export type RunningTimer = { startedAt: number; start: Reading; label: string };
/** counter: wie oft schon ein Timer ohne Person gestartet wurde (für „Timer 7“). */
export type TimerState = { running: RunningTimer | null; history: TimerEntry[]; counter: number };
export type Usage = { seconds: number; water: number | null; power: number | null; gas: number | null; gasUnit: string };

export const MAX_ENTRIES = 200;
export const MAX_PEOPLE = 8;
export const LABEL_MAX = 24;
/** Kürzer als das zählt als versehentliches Tippen und wird nicht gespeichert. */
export const MIN_SECONDS = 5;
const MAX_SECONDS = 7 * 24 * 3600;

type StateLike = { state?: string; attributes?: Record<string, unknown> } | undefined;
type Source = { kind: string; statIds: string[] };

const num = (state: StateLike): number | null => {
  const value = Number(state?.state);
  return state && state.state !== "" && Number.isFinite(value) ? value : null;
};
const unitOf = (state: StateLike): string => String(state?.attributes?.unit_of_measurement || "");

export function toLitres(value: number, unit: string): number | null {
  if (unit === "m³") { return value * 1000; }
  return unit === "L" || unit === "l" ? value : null;
}
export function toKwh(value: number, unit: string): number | null {
  if (unit === "kWh") { return value; }
  if (unit === "Wh") { return value / 1000; }
  return unit === "MWh" ? value * 1000 : null;
}

/** Aktuelle Zählerstände aus den Quellen der Energie-Einstellungen. Fehlt ein Wert oder ist er unlesbar, bleibt er null. */
export function readTotals(sources: Source[], get: (id: string) => StateLike): Reading {
  const reading: Reading = { water: null, power: null, gas: null, gasUnit: "m³" };
  const first = (kind: string) => sources.find((source) => source.kind === kind);
  const water = first("water");
  if (water) { const s = get(water.statIds[0]), v = num(s); reading.water = v === null ? null : toLitres(v, unitOf(s)); }
  const gas = first("gas");
  if (gas) {
    const s = get(gas.statIds[0]), v = num(s), unit = unitOf(s);
    if (v !== null && (unit === "m³" || unit === "kWh")) { reading.gas = v; reading.gasUnit = unit; }
  }
  const grid = first("grid");
  if (grid && grid.statIds.length) {
    let sum = 0;                                                   // mehrere Zähler (z. B. Tarife) werden addiert; fehlt einer, gilt der Strom als unbekannt
    for (const id of grid.statIds) { const s = get(id), v = num(s), k = v === null ? null : toKwh(v, unitOf(s)); if (k === null) { sum = NaN; break; } sum += k; }
    reading.power = Number.isFinite(sum) ? sum : null;
  }
  return reading;
}

const round = (value: number, digits: number): number => { const f = Math.pow(10, digits); return Math.round(value * f) / f; };
/** Verbrauch zwischen zwei Ständen; null bei fehlendem Wert oder Zählerrücksetzung (neuer Stand kleiner als der alte). */
function delta(from: number | null, to: number | null, digits: number): number | null {
  if (from === null || to === null || to < from - 1e-9) { return null; }
  return round(Math.max(0, to - from), digits);
}

export function usageSince(start: RunningTimer, reading: Reading, now: number): Usage {
  const sameGas = start.start.gasUnit === reading.gasUnit;
  return {
    seconds: Math.max(0, Math.round((now - start.startedAt) / 1000)),
    water: delta(start.start.water, reading.water, 1),
    power: delta(start.start.power, reading.power, 3),
    gas: sameGas ? delta(start.start.gas, reading.gas, 3) : null,
    gasUnit: start.start.gasUnit
  };
}

export const cleanLabel = (value: unknown): string => String(typeof value === "string" ? value : "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, LABEL_MAX);

/** Personenliste prüfen: höchstens MAX_PEOPLE Namen, gekürzt, ohne Doppelte (Groß-/Kleinschreibung egal), ohne leere. */
export function cleanPeople(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) { return fallback; }
  const result: string[] = [];
  for (const item of value) {
    const name = cleanLabel(item);
    if (name && !result.some((other) => other.toLowerCase() === name.toLowerCase())) { result.push(name); }
    if (result.length >= MAX_PEOPLE) { break; }
  }
  return result;
}

/** Neuen Timer starten; läuft schon einer, bleibt er unverändert. Ohne Person heißt er „Timer N“ und zählt hoch. */
export function startTimer(state: TimerState, now: number, reading: Reading, label = ""): TimerState {
  if (state.running) { return state; }
  const name = cleanLabel(label), counter = name ? state.counter : state.counter + 1;
  return { ...state, counter, running: { startedAt: now, start: reading, label: name || `Timer ${counter}` } };
}

/** Timer anhalten und den Eintrag speichern. entry ist null, wenn nichts lief oder die Zeit unter MIN_SECONDS lag. */
export function stopTimer(state: TimerState, now: number, reading: Reading): { state: TimerState; entry: TimerEntry | null } {
  const run = state.running;
  if (!run) { return { state, entry: null }; }
  const used = usageSince(run, reading, now);
  if (used.seconds < MIN_SECONDS) { return { state: { ...state, running: null }, entry: null }; }
  const entry: TimerEntry = { id: crypto.randomBytes(6).toString("hex"), startedAt: run.startedAt, endedAt: now, seconds: Math.min(used.seconds, MAX_SECONDS), water: used.water, power: used.power, gas: used.gas, gasUnit: used.gasUnit, label: run.label };
  return { state: { ...state, running: null, history: [entry, ...state.history].slice(0, MAX_ENTRIES) }, entry };
}

export function relabel(state: TimerState, id: string, label: unknown): TimerState {
  return { ...state, history: state.history.map((entry) => (entry.id === id ? { ...entry, label: cleanLabel(label) } : entry)) };
}
export function removeEntry(state: TimerState, id: string): TimerState {
  return { ...state, history: state.history.filter((entry) => entry.id !== id) };
}

const finite = (value: unknown, min: number, max: number): number | null => (typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null);
function cleanReading(value: unknown): Reading | null {
  if (!value || typeof value !== "object") { return null; }
  const r = value as Record<string, unknown>;
  return { water: finite(r.water, 0, 1e12), power: finite(r.power, 0, 1e12), gas: finite(r.gas, 0, 1e12), gasUnit: r.gasUnit === "kWh" ? "kWh" : "m³" };
}
/** Gespeicherten Zustand prüfen: unbrauchbare Teile entfallen, nie ein Absturz beim Start. */
export function cleanState(value: unknown): TimerState {
  const raw = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  let running: RunningTimer | null = null;
  const run = raw.running as Record<string, unknown> | null | undefined;
  const start = cleanReading(run?.start);
  if (run && start && finite(run.startedAt, 1e12, 4e12) !== null) { running = { startedAt: Number(run.startedAt), start, label: cleanLabel(run.label) }; }
  const history: TimerEntry[] = [];
  for (const item of Array.isArray(raw.history) ? raw.history : []) {
    const e = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const startedAt = finite(e.startedAt, 1e12, 4e12), endedAt = finite(e.endedAt, 1e12, 4e12), seconds = finite(e.seconds, 0, MAX_SECONDS);
    if (typeof e.id !== "string" || !/^[a-f0-9]{6,32}$/.test(e.id) || startedAt === null || endedAt === null || seconds === null) { continue; }
    history.push({ id: e.id, startedAt, endedAt, seconds, water: finite(e.water, 0, 1e12), power: finite(e.power, 0, 1e12), gas: finite(e.gas, 0, 1e12), gasUnit: e.gasUnit === "kWh" ? "kWh" : "m³", label: cleanLabel(e.label) });
    if (history.length >= MAX_ENTRIES) { break; }
  }
  const counter = typeof raw.counter === "number" && Number.isInteger(raw.counter) && raw.counter >= 0 && raw.counter <= 1e9 ? raw.counter : 0;
  return { running, history, counter };
}

/** Zustand in einer Datei (neben den anderen Einstellungen), atomar geschrieben. */
export function createUsageTimerStore(file: string) {
  let current: TimerState = { running: null, history: [], counter: 0 };
  try { current = cleanState(JSON.parse(fs.readFileSync(file, "utf8"))); } catch { /* noch keine Datei */ }
  const save = (next: TimerState): TimerState => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + ".tmp", JSON.stringify(next), { mode: 0o600 });
    fs.renameSync(file + ".tmp", file);
    current = next;
    return current;
  };
  return {
    get: (): TimerState => current,
    start: (now: number, reading: Reading, label = "") => save(startTimer(current, now, reading, label)),
    stop(now: number, reading: Reading) { const result = stopTimer(current, now, reading); save(result.state); return result; },
    relabel: (id: string, label: unknown) => save(relabel(current, id, label)),
    remove: (id: string) => save(removeEntry(current, id))
  };
}
