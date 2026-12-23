/**
 * Automatische Tor-Verlängerung (läuft unsichtbar im Server, ohne Bedienelement):
 * Öffnet sich das Tor (egal ob Fernbedienung, Tablet oder HA), wird die Wartezeit mit "+60 s" verlängert, solange auf
 * dem Hof noch eine Person erkannt wird (Kameras) – höchstens 5 Minuten ab dem Öffnen. Löst die Lichtschranke aus
 * (Durchfahrt) oder schließt das Tor, endet es. Ohne Personen auf dem Hof gilt die normale Schließzeit des Tors.
 * Alles kommt über `deps`, damit die Logik ohne Tor testbar ist.
 */

export const HOLD_MAX_MS = 5 * 60_000;
/** Eine Person gilt noch so lange als auf dem Hof, nachdem die Kamera sie zuletzt gemeldet hat (Stillstehen beim Kratzen). */
export const YARD_GRACE_MS = 60_000;

/** Restzeit bis zum Schließen: Zahl in Sekunden oder "m:ss" / "h:mm:ss". Alles andere → null. */
export function parseCountdownSeconds(state: string | undefined | null): number | null {
  if (state === undefined || state === null) { return null; }
  const text = String(state).trim();
  if (!text || /^(unavailable|unknown|none)$/i.test(text)) { return null; }
  if (/^-?\d+(\.\d+)?$/.test(text)) { return Math.round(Number(text)); }
  const parts = text.split(":");
  if (parts.length >= 2 && parts.length <= 3 && parts.every((p) => /^\d+$/.test(p))) {
    return parts.map(Number).reduce((sum, p) => sum * 60 + p, 0);
  }
  return null;
}

export type GatePhase = "opening" | "open" | "closing" | "closed" | "unknown";

/** Werte des ESP-Sensors esp_tor_tor_status: ZU, FAEHRT_AUF, AUF, FAEHRT_ZU (zusätzlich die deutschen Wörter der Anzeige). */
export function gatePhase(raw: string | undefined | null): GatePhase {
  const s = String(raw ?? "").toLowerCase();
  if (s === "faehrt_auf" || s === "öffnet" || s === "oeffnet" || s === "opening") { return "opening"; }
  if (s === "auf" || s === "offen" || s === "open") { return "open"; }
  if (s === "faehrt_zu" || s === "schließt" || s === "schliesst" || s === "closing") { return "closing"; }
  if (s === "zu" || s === "geschlossen" || s === "closed") { return "closed"; }
  return "unknown";
}

export type HoldDeps = {
  wait60: () => Promise<void>;
  /** true, wenn eine Hof-Kamera gerade eine Person erkennt. */
  readYardActive: () => boolean | Promise<boolean>;
  readCountdown: () => string | undefined | Promise<string | undefined>;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  log: (action: string, ok: boolean, detail?: string) => void;
  enabled?: boolean;
};

export type HoldStatus = { startedAt: number; endsAt: number; presses: number } | null;

const TICK_MS = 2000;
/** Bei höchstens so viel Restzeit (s) wird "+60 s" nachgedrückt. */
const REFILL_BELOW_S = 25;
/** Ohne lesbaren Countdown: alle so viele Sekunden "+60 s". */
const BLIND_INTERVAL_S = 45;
const MIN_GAP_S = 5;
const MAX_FAILURES = 3;

type Job = { lastYard: number; startedAt: number; endsAt: number; presses: number; stop: "" | "cancelled" | "passed" | "closed"; phase: GatePhase };

export class GateHold {
  private job: Job | null = null;
  private lastPhase: GatePhase = "unknown";

  constructor(private readonly deps: HoldDeps) {}

  status(): HoldStatus {
    return this.job ? { startedAt: this.job.startedAt, endsAt: this.job.endsAt, presses: this.job.presses } : null;
  }

  cancel(): boolean {
    if (!this.job) { return false; }
    this.job.stop = "cancelled";
    return true;
  }

  /** Meldung des Torstatus (Sensor esp_tor_tor_status). */
  onGateState(raw: string | undefined): void {
    const phase = gatePhase(raw);
    const previous = this.lastPhase;
    this.lastPhase = phase;
    if (this.job) {
      this.job.phase = phase;
      if (phase === "closing" || phase === "closed") { this.job.stop = this.job.stop || "closed"; }
      return;
    }
    if (this.deps.enabled === false) { return; }
    if (phase !== "opening" && !(phase === "open" && (previous === "closed" || previous === "closing"))) { return; }
    const startedAt = this.deps.now();
    const job: Job = { lastYard: startedAt, startedAt, endsAt: startedAt + HOLD_MAX_MS, presses: 0, stop: "", phase };
    this.job = job;
    this.deps.log("Tor wird länger offen gehalten", true, "solange Personen auf dem Hof sind, höchstens 5 min");
    void this.run(job);
  }

  /** Meldung der Lichtschranke: unterbrochen = Durchfahrt/Durchgang, dann nicht mehr verlängern. */
  onBarrier(state: string | undefined): void {
    if (this.job && state === "on") { this.job.stop = this.job.stop || "passed"; }
  }

  private async run(job: Job): Promise<void> {
    let failures = 0;
    let lastPress = job.startedAt;
    try {
      while (!job.stop && this.deps.now() < job.endsAt) {
        await this.deps.sleep(TICK_MS);
        if (job.stop || this.deps.now() >= job.endsAt) { break; }
        if (job.phase !== "open") { continue; }
        const left = parseCountdownSeconds(await Promise.resolve(this.deps.readCountdown()).catch(() => undefined));
        if (left !== null && left < 0) { continue; }
        if (await Promise.resolve(this.deps.readYardActive()).catch(() => false)) { job.lastYard = this.deps.now(); }
        if (this.deps.now() - job.lastYard > YARD_GRACE_MS) { continue; }
        const sinceLast = (this.deps.now() - lastPress) / 1000;
        const remainingHold = (job.endsAt - this.deps.now()) / 1000;
        const due = left !== null
          ? left <= REFILL_BELOW_S && left < remainingHold && sinceLast >= MIN_GAP_S
          : sinceLast >= BLIND_INTERVAL_S;
        if (!due || job.stop) { continue; }
        try {
          await this.deps.wait60();
          job.presses += 1;
          lastPress = this.deps.now();
          failures = 0;
        } catch (error) {
          failures += 1;
          this.deps.log("Offenhalten: +60 s fehlgeschlagen", false, error instanceof Error ? error.message : String(error));
          if (failures >= MAX_FAILURES) { break; }
        }
      }
    } finally {
      const why = job.stop === "passed" ? "Durchfahrt erkannt" : job.stop === "cancelled" ? "abgebrochen" : job.stop === "closed" ? "Tor schließt" : "Zeit erreicht";
      this.deps.log(`Offenhalten beendet (${why})`, true, `${job.presses}× +60 s`);
      if (this.job === job) { this.job = null; }
    }
  }
}
