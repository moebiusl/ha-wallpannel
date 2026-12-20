import type { DeviceRegistryEntry, EntityRegistryEntry } from "./ha-websocket";

/**
 * 3D-Drucker (Integration „Bambu Lab“) und Auto (Integration „Škoda“) für das Wallpanel.
 * Die Zuordnung läuft über die Plattform und den translation_key der Entität, nicht über Namen. Nur Anzeige.
 */
type StateLike = { entity_id: string; state: string; attributes?: Record<string, unknown> };
type Keys = Map<string, StateLike>;

export type Spool = { slot: number; name: string; color: string; active: boolean; empty: boolean };
export type Printer = {
  id: string; name: string;
  status: "printing" | "preparing" | "paused" | "finished" | "failed" | "idle" | "offline";
  statusText: string; active: boolean;
  job: string | null; stage: string | null; progress: number | null; remainingMin: number | null; endsAt: number | null;
  layer: number | null; layers: number | null; nozzle: number | null; bed: number | null;
  error: boolean; humidity: number | null; spools: Spool[];
  cameraEntityId: string | null; coverEntityId: string | null;
};
export type Car = {
  id: string; name: string;
  locked: boolean | null; doorsOpen: boolean | null; windowsOpen: boolean | null; trunkOpen: boolean | null; bonnetOpen: boolean | null; lightsOn: boolean | null;
  fuel: number | null; battery: number | null; range: number | null; mileage: number | null; atHome: boolean | null;
};

const STATUS: Record<string, [Printer["status"], string]> = {
  running: ["printing", "Druckt"], prepare: ["preparing", "Bereitet vor"], slicing: ["preparing", "Bereitet vor"], init: ["preparing", "Startet"],
  pause: ["paused", "Pausiert"], finish: ["finished", "Fertig"], failed: ["failed", "Abgebrochen"], idle: ["idle", "Bereit"], offline: ["offline", "Aus"]
};

const STAGES: Record<string, string> = {
  auto_bed_leveling: "Bett wird vermessen", heatbed_preheating: "Bett heizt auf", waiting_for_heatbed_temperature: "Bett heizt auf",
  heating_hotend: "Düse heizt auf", cleaning_nozzle_tip: "Düse wird gereinigt", homing_toolhead: "Druckkopf fährt in Position",
  changing_filament: "Filamentwechsel", filament_loading: "Filament wird geladen", filament_unloading: "Filament wird entladen",
  paused_user: "Von Hand pausiert", paused_filament_runout: "Filament ist leer", paused_front_cover_falling: "Frontabdeckung lose",
  paused_nozzle_clog: "Düse verstopft", paused_ams_lost: "AMS nicht erreichbar", sweeping_xy_mech_mode: "Kalibrierung",
  calibrating_extrusion: "Extrusion wird kalibriert", calibrating_motor_noise: "Motoren werden kalibriert"
};

const known = (state: StateLike | undefined): string | null =>
  state && !["unknown", "unavailable", "none", ""].includes(state.state) ? state.state : null;
const number = (state: StateLike | undefined): number | null => {
  const value = known(state);
  return value !== null && Number.isFinite(Number(value)) ? Number(value) : null;
};
const flag = (state: StateLike | undefined): boolean | null => state?.state === "on" ? true : state?.state === "off" ? false : null;

function byPlatform(states: StateLike[], entities: EntityRegistryEntry[], platform: string) {
  const map = new Map(states.map((state) => [state.entity_id, state]));
  return entities.filter((entry) => entry.platform === platform && !entry.disabled_by && map.has(entry.entity_id))
    .map((entry) => ({ entry, state: map.get(entry.entity_id)!, domain: entry.entity_id.split(".")[0] }));
}

/** Entitäten eines Geräts nach „domain.translation_key“. */
function keysOf(list: ReturnType<typeof byPlatform>, deviceId: string): Keys {
  const keys: Keys = new Map();
  for (const item of list) {
    if (item.entry.device_id === deviceId && item.entry.translation_key) { keys.set(`${item.domain}.${item.entry.translation_key}`, item.state); }
  }
  return keys;
}

const deviceName = (devices: DeviceRegistryEntry[], id: string, fallback: string): string => {
  const device = devices.find((entry) => entry.id === id);
  return String(device?.name_by_user || device?.name || fallback);
};

export function buildPrinters(states: StateLike[], devices: DeviceRegistryEntry[], entities: EntityRegistryEntry[], now = Date.now()): Printer[] {
  const all = byPlatform(states, entities, "bambu_lab");
  return all.filter((item) => item.domain === "sensor" && item.entry.translation_key === "print_status" && item.entry.device_id).map((item) => {
    const id = item.entry.device_id!;
    const keys = keysOf(all, id);
    const get = (key: string) => keys.get(key);
    const serial = String(item.entry.unique_id || "").replace(/_print_status$/, "");
    const [status, statusText] = STATUS[item.state.state] || ["offline", "Nicht erreichbar"];
    const active = status === "printing" || status === "preparing" || status === "paused";
    const remaining = get("sensor.remaining_time");
    const amount = number(remaining);
    const unit = String(remaining?.attributes?.unit_of_measurement || "min");
    const remainingMin = active && amount !== null && amount > 0 ? Math.round(amount * (unit === "h" ? 60 : unit === "s" ? 1 / 60 : 1)) : null;
    const end = Date.parse(known(get("sensor.end_time")) || "");
    const stage = known(get("sensor.stage"));
    // Das AMS ist in HA ein eigenes Gerät; es gehört über die Seriennummer in der unique_id zum Drucker.
    const ams = serial ? all.filter((entry) => String(entry.entry.unique_id || "").includes(`_${serial}_AMS_`)) : [];
    const spools = ams.filter((entry) => entry.entry.translation_key === "tray").map((entry) => {
      const attributes = entry.state.attributes || {};
      const color = String(attributes.color || "");
      return {
        slot: Number(attributes.slot) || 0,
        name: attributes.empty ? "Leer" : String(known(entry.state) || "Unbekannt"),
        color: !attributes.empty && /^#[0-9a-f]{6}/i.test(color) ? color.slice(0, 7) : "",
        active: attributes.active === true,
        empty: attributes.empty === true
      };
    }).sort((a, b) => a.slot - b.slot);
    const camera = all.find((entry) => entry.domain === "camera" && entry.entry.device_id === id && !["unavailable", "unknown"].includes(entry.state.state));
    const cover = get("image.cover_image");
    return {
      id, name: deviceName(devices, id, "3D-Drucker").replace(/^[A-Z0-9]+_[0-9A-Z]{12,}$/i, "3D-Drucker"), status, statusText, active,
      job: known(get("sensor.subtask_name")),
      stage: active && stage && stage !== "printing" ? STAGES[stage] || null : null,
      progress: active || status === "finished" ? number(get("sensor.print_progress")) : null,
      remainingMin,
      endsAt: remainingMin === null ? null : Number.isFinite(end) && end > now ? end : now + remainingMin * 60000,
      layer: active ? number(get("sensor.current_layer")) : null,
      layers: active ? number(get("sensor.total_layers")) : null,
      nozzle: number(get("sensor.nozzle_temp")),
      bed: number(get("sensor.bed_temp")),
      error: flag(get("binary_sensor.print_error")) === true || flag(get("binary_sensor.hms_errors")) === true,
      humidity: number(ams.find((entry) => entry.entry.translation_key === "humidity")?.state),
      spools,
      cameraEntityId: camera?.entry.entity_id || null,
      coverEntityId: known(cover) ? cover!.entity_id : null
    };
  });
}

export function buildCars(states: StateLike[], devices: DeviceRegistryEntry[], entities: EntityRegistryEntry[]): Car[] {
  const all = byPlatform(states, entities, "skoda");
  const ids = Array.from(new Set(all.map((item) => item.entry.device_id).filter((id): id is string => Boolean(id))));
  return ids.map((id) => {
    const keys = keysOf(all, id);
    const get = (key: string) => keys.get(key);
    const tracker = known(all.find((item) => item.entry.device_id === id && item.domain === "device_tracker")?.state);
    // Bei HA-Schlössern bedeutet „on“: nicht verriegelt.
    const lock = flag(all.find((item) => item.entry.device_id === id && item.domain === "binary_sensor" && item.state.attributes?.device_class === "lock")?.state);
    return {
      id, name: deviceName(devices, id, "Škoda"),
      locked: lock === null ? null : !lock,
      doorsOpen: flag(get("binary_sensor.doors")),
      windowsOpen: flag(get("binary_sensor.windows")),
      trunkOpen: flag(get("binary_sensor.trunk")),
      bonnetOpen: flag(get("binary_sensor.bonnet")),
      lightsOn: flag(get("binary_sensor.lights")),
      fuel: number(get("sensor.fuel_level")),
      battery: number(get("sensor.battery_level")),
      range: number(get("sensor.total_range")),
      mileage: number(get("sensor.mileage")),
      atHome: tracker === null ? null : tracker === "home"
    };
  });
}
