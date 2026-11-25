/**
 * Zählerstände (Gas, Wasser) von Hand setzen: Die ESPHome-Aktionen dafür werden in Home Assistant gesucht
 * (z. B. esphome.keller_luftung_set_gaszaehlerstand mit dem Feld zaehlerstand_m3), nicht fest eingebaut.
 */
export type MeterKind = "gas" | "water";
export type MeterAction = { domain: string; service: string; field: string };

const PATTERNS: Record<MeterKind, RegExp> = {
  gas: /set_?gas_?(zaehler|zähler|meter)?_?(stand|total|value)/i,
  water: /set_?(wasser|water)_?(zaehler|zähler|meter)?_?(stand|total|value)/i
};

/** Antwort von GET /api/services → je Zählerart höchstens eine Aktion. */
export function findMeterActions(services: unknown): Partial<Record<MeterKind, MeterAction>> {
  const result: Partial<Record<MeterKind, MeterAction>> = {};
  if (!Array.isArray(services)) { return result; }
  const esphome = services.find((entry) => entry?.domain === "esphome");
  const list = esphome?.services && typeof esphome.services === "object" ? esphome.services as Record<string, { fields?: Record<string, unknown> }> : {};
  for (const kind of Object.keys(PATTERNS) as MeterKind[]) {
    const service = Object.keys(list).filter((name) => PATTERNS[kind].test(name)).sort()[0];
    if (!service) { continue; }
    const fields = Object.keys(list[service]?.fields || {});
    const field = fields.find((name) => /stand|m3|value|total/i.test(name)) || (fields.length === 1 ? fields[0] : "");
    if (field) { result[kind] = { domain: "esphome", service, field }; }
  }
  return result;
}

/** Eingabe vom Tablet: nur endliche, nicht negative Zählerstände mit höchstens drei Nachkommastellen. */
export function parseMeterValue(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 9999999) { return null; }
  return Math.round(value * 1000) / 1000;
}
