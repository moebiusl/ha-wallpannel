import { AxiosInstance } from "axios";

// Elbe-Pegel für die Wetterseite: Messstelle Riesa (nächste bei Strehla, Elbe-km 108,4).
// Quelle: PEGELONLINE der Wasserstraßen- und Schifffahrtsverwaltung, frei und ohne Konto.

export type ElbePegel =
  | { status: "ok"; name: string; level: number; flow: number | null; at: string; state: "low" | "normal" | "high" | "unknown"; mean: number | null; trend: "rising" | "falling" | "steady" | null }
  | { status: "unavailable"; message: string };

type Deps = { http: AxiosInstance; userAgent: string; now?: () => number };

const BASE = "https://www.pegelonline.wsv.de/webservices/rest-api/v2/stations/RIESA/";
const TTL_MS = 10 * 60 * 1000;
const RETRY_MS = 60 * 1000;

export function createElbePegel(deps: Deps) {
  const now = deps.now || Date.now;
  let cache: { at: number; ttl: number; value: ElbePegel } | null = null;
  let pending: Promise<ElbePegel> | null = null;
  const get = async (path: string) => (await deps.http.get(BASE + path, { timeout: 15000, headers: { "User-Agent": deps.userAgent, Accept: "application/json" } })).data;

  async function load(): Promise<ElbePegel> {
    try {
      const [w, q, m] = await Promise.all([
        get("W.json?includeCurrentMeasurement=true&includeCharacteristicValues=true"),
        get("Q/currentmeasurement.json"),
        get("W/measurements.json?start=PT4H")
      ]);
      const cur = w?.currentMeasurement;
      if (!cur || !Number.isFinite(cur.value)) { throw new Error("kein Messwert"); }
      const mean = (w.characteristicValues || []).find((c: any) => c.shortname === "MW")?.value;
      const list = Array.isArray(m) ? m : [];
      const old = list.length > 2 ? list[Math.max(0, list.length - 13)] : null;
      const diff = old && Number.isFinite(old.value) ? cur.value - old.value : null;
      const state = cur.stateMnwMhw === "low" || cur.stateMnwMhw === "normal" || cur.stateMnwMhw === "high" ? cur.stateMnwMhw : "unknown";
      return {
        status: "ok", name: "Elbe bei Riesa", level: cur.value, flow: Number.isFinite(q?.value) ? q.value : null, at: String(cur.timestamp), state,
        mean: Number.isFinite(mean) ? mean : null, trend: diff === null ? null : Math.abs(diff) < 2 ? "steady" : diff > 0 ? "rising" : "falling"
      };
    } catch {
      return { status: "unavailable", message: "Elbe-Pegel derzeit nicht erreichbar." };
    }
  }

  async function get_(): Promise<ElbePegel> {
    if (cache && now() - cache.at < cache.ttl) { return cache.value; }
    if (pending) { return pending; }
    pending = load().then((value) => { cache = { at: now(), ttl: value.status === "ok" ? TTL_MS : RETRY_MS, value }; return value; }).finally(() => { pending = null; });
    return pending;
  }
  return { get: get_ };
}
