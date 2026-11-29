// Hausübersicht („Ich will gehen – was ist noch an?“): Lampen, Heizungen, Musik und offene Fenster/Türen
// aller im Panel sichtbaren Räume. Grundlage der Sammelaktionen; die Ziele bestimmt immer der Server.

import { climateLimits } from "./climate-limits";

type PanelEntity = { entityId: string; name: string; domain: string; areaId?: string | null; state: string; deviceClass?: string | null; attributes: Record<string, any> };
type Area = { area_id?: string; name?: string };

export type HouseLight = { id: string; name: string; room: string };
export type HouseClimate = { id: string; name: string; room: string; mode: string; target: number | null; current: number | null; min: number; max: number; step: number; adjustable: boolean };
export type HousePlayer = { id: string; name: string; room: string; title: string };
export type HouseOpening = { name: string; room: string };
export type HouseOverview = { lights: HouseLight[]; lightCount: number; climates: HouseClimate[]; playing: HousePlayer[]; openings: HouseOpening[] };

/** Sammelaktionen stellen nur Heizungen um, die gerade heizen dürfen; „Aus“ und Kühlen bleiben unberührt. */
const HEATING_MODES = ["heat", "auto"];
export const HOUSE_MIN_TEMPERATURE = 5;
export const HOUSE_MAX_TEMPERATURE = 25;
const OPENINGS = ["door", "window", "opening", "garage_door"];
const GONE = ["unavailable", "unknown"];
const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

export function buildHouseOverview(entities: PanelEntity[], areas: Area[]): HouseOverview {
  const rooms = new Map(areas.filter((area) => area.area_id && !/^\s*#/.test(area.name || "")).map((area) => [String(area.area_id), String(area.name || area.area_id)]));
  const visible = entities.filter((entity) => entity.areaId && rooms.has(entity.areaId) && !GONE.includes(entity.state));
  const room = (entity: PanelEntity) => rooms.get(String(entity.areaId)) || "";
  const sorted = <T extends { room: string; name: string }>(list: T[]) => list.sort((a, b) => a.room.localeCompare(b.room, "de", { numeric: true }) || a.name.localeCompare(b.name, "de", { numeric: true }));
  const lamps = entities.filter((entity) => entity.domain === "light" && entity.areaId && rooms.has(entity.areaId));
  return {
    lightCount: lamps.length,
    lights: sorted(visible.filter((e) => e.domain === "light" && e.state === "on").map((e) => ({ id: e.entityId, name: e.name, room: room(e) }))),
    climates: sorted(visible.filter((e) => e.domain === "climate").map((e) => ({
      id: e.entityId, name: e.name, room: room(e), mode: e.state,
      target: number(e.attributes.temperature), current: number(e.attributes.current_temperature),
      ...climateLimits(e.attributes.min_temp, e.attributes.max_temp),
      step: number(e.attributes.target_temp_step) || 0.5,
      adjustable: HEATING_MODES.includes(e.state) && number(e.attributes.temperature) !== null
    }))),
    playing: sorted(visible.filter((e) => e.domain === "media_player" && e.state === "playing").map((e) => ({ id: e.entityId, name: e.name, room: room(e), title: String(e.attributes.media_title || "") }))),
    openings: sorted(visible.filter((e) => e.domain === "binary_sensor" && OPENINGS.includes(String(e.deviceClass)) && e.state === "on").map((e) => ({ name: e.name, room: room(e) })))
  };
}

/** Gewünschte Temperatur vom Tablet: nur Zahlen im sinnvollen Bereich. */
export function parseHouseTemperature(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= HOUSE_MIN_TEMPERATURE && value <= HOUSE_MAX_TEMPERATURE ? value : null;
}

/** Je Zielwert (an Grenzen und Schrittweite des Geräts angepasst) die betroffenen Heizungen. */
export function planHouseHeating(climates: HouseClimate[], temperature: number, lowerOnly = false): Array<{ temperature: number; ids: string[] }> {
  const groups = new Map<number, string[]>();
  for (const climate of climates) {
    if (!climate.adjustable) { continue; }
    const stepped = Math.round((temperature - climate.min) / climate.step) * climate.step + climate.min;
    const value = Math.round(Math.max(climate.min, Math.min(climate.max, stepped)) * 10) / 10;
    if (Math.abs(Number(climate.target) - value) < 0.05 || lowerOnly && value > Number(climate.target)) { continue; }
    groups.set(value, [...(groups.get(value) || []), climate.id]);
  }
  return Array.from(groups, ([value, ids]) => ({ temperature: value, ids }));
}
