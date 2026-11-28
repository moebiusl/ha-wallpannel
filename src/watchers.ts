// Beobachter für Meldungen: „Gerät fertig“ und Wasser-Wächter. Reine Logik ohne Netzwerk, damit sie prüfbar bleibt.
import type { Appliance, ApplianceStatus } from "./appliances";

const BUSY: ApplianceStatus[] = ["running", "paused", "delayed", "action"];
const NEARLY_DONE_MS = 3 * 60 * 1000;

/** Meldet jeden Durchlauf genau einmal. Der erste Blick nach dem Start meldet nie etwas. */
export function createApplianceWatch() {
  const runs = new Map<string, { endsAt: number | null }>();
  return function step(appliances: Appliance[], now: number): Appliance[] {
    const finished: Appliance[] = [];
    for (const appliance of appliances) {
      // Kurz nicht erreichbar: den laufenden Durchlauf behalten.
      if (appliance.status === "unavailable" || appliance.status === "unknown") { continue; }
      const run = runs.get(appliance.id);
      if (BUSY.includes(appliance.status)) { runs.set(appliance.id, { endsAt: appliance.endsAt ?? run?.endsAt ?? null }); continue; }
      if (!run) { continue; }
      runs.delete(appliance.id);
      // Ohne „Fertig“-Zustand zählt nur ein Ende zur erwarteten Zeit; ein Abbruch mittendrin bleibt still.
      const onTime = run.endsAt !== null && run.endsAt - now <= NEARLY_DONE_MS;
      if (appliance.status === "finished" || (onTime && (appliance.status === "ready" || appliance.status === "off"))) { finished.push(appliance); }
    }
    return finished;
  };
}

/** Mehr Durchfluss oder ein größerer Sprung ist kein Verbrauch, sondern z. B. ein von Hand gesetzter Zählerstand. */
export const WATER_MAX_FLOW = 5;          // m³/h
export const WATER_MAX_STEP = 1;          // m³ zwischen zwei Messungen
export const WATER_MIN_FLOW = 0.02;       // m³/h
export const WATER_IGNORE_MS = 20 * 60 * 1000;
const WATER_GAP_MS = 3 * 60 * 1000;

export function toCubicMetresPerHour(value: number, unit: string): number {
  return unit === "m³/min" ? value * 60 : unit === "L/min" || unit === "l/min" ? value * 0.06 : unit === "L/h" || unit === "l/h" ? value / 1000 : value;
}

export function createWaterWatch() {
  let since: number | null = null, lastActive = 0, lastTotal: number | null = null, ignoreUntil = 0, pausedUntil = 0, alarmed = false;
  const reset = () => { since = null; alarmed = false; };
  return {
    /** flow in m³/h, total in m³; null = gerade kein Wert. Liefert die Laufzeit in Minuten, sobald gemeldet werden soll. */
    sample(now: number, flow: number | null, total: number | null, limitMinutes: number): number | null {
      const step = total !== null && lastTotal !== null ? total - lastTotal : 0;
      if (total !== null) { lastTotal = total; }
      if (Math.abs(step) > WATER_MAX_STEP || (flow !== null && flow > WATER_MAX_FLOW)) { ignoreUntil = now + WATER_IGNORE_MS; }
      if (now < ignoreUntil) { reset(); return null; }
      if ((flow !== null && flow >= WATER_MIN_FLOW) || step > 0) { lastActive = now; if (since === null) { since = now; } }
      else if (since !== null && now - lastActive > WATER_GAP_MS) { reset(); }
      if (since === null || alarmed || now < pausedUntil) { return null; }
      const minutes = Math.floor((now - since) / 60000);
      if (minutes < limitMinutes) { return null; }
      alarmed = true;
      return minutes;
    },
    /** Zählerstand wurde im Panel von Hand gesetzt. */
    manualChange(now: number): void { ignoreUntil = now + WATER_IGNORE_MS; reset(); },
    /** „Ich gieße gerade“: bis zu diesem Zeitpunkt nichts melden (0 = sofort wieder melden). */
    pause(until: number): void { pausedUntil = until; },
    status(now: number): { runningMinutes: number | null; pausedUntil: number } {
      return { runningMinutes: since === null ? null : Math.floor((now - since) / 60000), pausedUntil: pausedUntil > now ? pausedUntil : 0 };
    }
  };
}

/** Ruhezeit (auch über Mitternacht): dann nur anzeigen, ohne Ton. */
export function isQuiet(quiet: { enabled: boolean; startHour: number; endHour: number }, berlinHour: number): boolean {
  if (!quiet.enabled) { return false; }
  const { startHour: from, endHour: to } = quiet;
  return from <= to ? berlinHour >= from && berlinHour < to : berlinHour >= from || berlinHour < to;
}
