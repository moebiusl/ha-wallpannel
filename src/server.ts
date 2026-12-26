import { projectPanelEntities, selectDashboardWeather, activeSibling } from "./panel-state";
import { GateHold } from "./tor-hold";
import { findMeterActions, MeterKind, parseMeterValue } from "./meters";
import { findScenePairs, isSceneActive, parseSceneTargets, SceneTargets } from "./scene-pairs";
import { createPanelFeatures, planClimateSync, roomReadings } from "./panel-features";
import { isEntityId, validateEntityService } from "./entity-service";
import { createHostGuard } from "./host-guard";
import { registerAdventRoutes } from "./advent-routes";
import { discoverHaEntities, discoverHaCameras, resolveHaRoom, selectHaRoomEntities, isWallpanelAreaVisible } from "./ha-discovery";
import { createLightPresets, validateLightColor } from "./light-presets";
import { applyLightGroups, createLightGroupStore, isLightGroupId, lightGroupEntity, planLightGroups } from "./light-groups";
import { RADIO_STATIONS, validPlaylistUri } from "./media";
import { createSettingsAuth } from "./settings-auth";
import express, { Request, Response } from "express";
import compression from "compression";
import axios from "axios";
import dotenv from "dotenv";
import fs from "fs";
import crypto from "crypto";
import path from "path";
import { getHaRegistries, HaRegistries, runAssist, runHaCommand, runTts, subscribeToHaEvents, subscribeToStateChanges } from "./ha-websocket";
import { levelForSound, computeAssetVersion, createTabletRegistry, normalizeSound } from "./tablets";
import { buildCars, buildPrinters } from "./geraete";
import { createCameraLive, LiveSource, MjpegThrottle } from "./camera-live";
import { buildAppliances, describeApplianceKeys, resolveApplianceAction } from "./appliances";
import { createWeatherRadar, RadarError } from "./weather-radar";
import { createElbePegel } from "./elbe-pegel";
import { wasteDaysUntil, berlinToday, berlinDayStartMs, berlinClock } from "./waste";
import { createAddonUpdater, SupervisorRejected } from "./addon-update";
import { createHouseSettings, Delivery, WATER_MINUTES } from "./house-settings";
import { createUsageTimerStore, readTotals, usageSince, Reading } from "./usage-timer";
import { createApplianceWatch, createWaterWatch, isQuiet, toCubicMetresPerHour } from "./watchers";
import { createDoorbellHistory } from "./doorbell-history";
import { buildHouseOverview, parseHouseTemperature, planHouseHeating } from "./house-overview";
import { addCosts, buildUtilityGroups, findFlowSensor, findWaterMeter, parseDailyBuckets, pickUtilitySources, UTILITY_HISTORY_DAYS, UtilitySource, DailyBucket } from "./energy-utilities";
import { snapshot as lichtSnapshot, pruefeAenderung as lichtPruefe } from "./licht-zeiten";
import { BOILER_TIMER, BoilerEntity, boilerCandidates, chooseBoilerEntity, lastOnFromHistory, lastOnFromState, latestTime } from "./boiler";
import { readPanelConfig, writePanelConfig, getConfigPath } from "./panel-config";
import { getDomain } from "./entity-filter";

dotenv.config();

const app = express();

function readFirstExistingFile(paths: string[]): string {
  for (const filePath of paths) {
    try {
      if (fs.existsSync(filePath)) {
        const value = fs.readFileSync(filePath, "utf8").trim();
        if (value) {
          return value;
        }
      }
    } catch (_error) {
      // Ignore unreadable environment files and continue with the next source.
    }
  }
  return "";
}

const PORT = Number(process.env.PORT || 3000);
const HA_URL = process.env.HA_URL || "http://supervisor/core";

// SUPERVISOR_TOKEN is injected by HA into the add-on container (hassio_api: true).
// It authenticates both http://supervisor/... AND the /api/hassio/... passthrough.
// Keep this separate from the user-configured HA_TOKEN (long-lived access token).
const SUPERVISOR_TOKEN = process.env.SUPERVISOR_TOKEN || process.env.HASSIO_TOKEN || readFirstExistingFile([
  "/var/run/s6/container_environment/SUPERVISOR_TOKEN",
  "/var/run/s6/container_environment/HASSIO_TOKEN",
  "/run/s6/container_environment/SUPERVISOR_TOKEN",
  "/run/s6/container_environment/HASSIO_TOKEN"
]);

// HA_TOKEN for the regular HA Core REST API.
const HA_TOKEN = process.env.HA_TOKEN || SUPERVISOR_TOKEN || readFirstExistingFile([
  "/var/run/s6/container_environment/HA_TOKEN",
  "/run/s6/container_environment/HA_TOKEN"
]);
const SETTINGS_PIN = process.env.SETTINGS_PIN || "1111";
const GO2RTC_PUBLIC_URL = process.env.GO2RTC_PUBLIC_URL || "";
const HA_TIMEOUT_MS = Number(process.env.HA_TIMEOUT_MS || 15000);
const HA_STATES_CACHE_MS = Number(process.env.HA_STATES_CACHE_MS || 2000);
const HA_STRUCTURE_CACHE_MS = Number(process.env.HA_STRUCTURE_CACHE_MS || 15000);
const WEATHER_FORECAST_CACHE_MS = Number(process.env.WEATHER_FORECAST_CACHE_MS || 30 * 60 * 1000);

function formatGermanDateTime(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "unavailable";
  }

  const parts = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date).reduce<Record<string, string>>((acc, part) => {
    if (part.type !== "literal") {
      acc[part.type] = part.value;
    }
    return acc;
  }, {});

  return `${parts.day}.${parts.month}.${parts.year} ${parts.hour}:${parts.minute} Uhr`;
}

function envValue(name: string, fallback: string): string {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : fallback;
}

if (!HA_TOKEN) {
  throw new Error("HA_TOKEN fehlt. Im Home-Assistant-Add-on muss homeassistant_api aktiviert sein, damit der Supervisor-Token bereitsteht.");
}

const ha = axios.create({
  baseURL: HA_URL,
  headers: {
    Authorization: `Bearer ${HA_TOKEN}`,
    "Content-Type": "application/json"
  },
  timeout: HA_TIMEOUT_MS
});

const supervisor = axios.create({
  baseURL: "http://supervisor",
  headers: {
    Authorization: `Bearer ${SUPERVISOR_TOKEN}`,
    "Content-Type": "application/json"
  },
  timeout: 6000
});


function readLocalVersion(): string {
  try {
    const content = fs.readFileSync(path.join(__dirname, "../wallpanel/config.yaml"), "utf8");
    const match = content.match(/^version:\s*["']?([^"'\n\r]+)["']?/m);
    return match ? match[1].trim() : "unbekannt";
  } catch {
    return "unbekannt";
  }
}

type HaStructure = {
  structureRevision: string;
  floors: unknown[];
  areas: Array<Record<string, unknown> & { area_id?: string; name?: string }>;
  devices: unknown[];
  entityRegistry: unknown[];
  states: HaState[];
  entities: Array<Record<string, unknown>>;
  tree: Array<Record<string, unknown>>;
};

let haCacheGeneration = 0;
let statesCache: { at: number; data: HaState[] } | null = null;
let statesRequest: Promise<HaState[]> | null = null;
let structureCache: { at: number; data: HaStructure } | null = null;
let structureRequest: Promise<HaStructure> | null = null;
let weatherForecastCache: { entityId: string; at: number; data: WeatherForecastDay[] } | null = null;

type ActivityEntry = {
  ts: string;
  category: "gate" | "timer" | "system";
  /** "action" = manual/panel trigger, "state" = HA entity state change, "sensor" = numeric sensor reading */
  kind?: "action" | "state" | "sensor";
  action: string;
  ok: boolean;
  detail?: string;
  /** For actions: current torStatus. For state changes: previous state value. */
  context?: string;
  /** Who triggered the action: "Nutzer", "Automatisierung", "API" etc. */
  trigger?: string;
};
const activityLog: ActivityEntry[] = [];

function logActivity(
  category: ActivityEntry["category"],
  action: string,
  ok: boolean,
  detail?: string,
  context?: string,
  kind?: ActivityEntry["kind"],
  trigger?: string
): void {
  activityLog.unshift({ ts: new Date().toISOString(), category, action, ok, detail, context, kind, trigger });
  if (activityLog.length > 500) { activityLog.length = 500; }
}

function cachedState(entityId: string): string | undefined {
  return statesCache?.data.find((e) => e.entity_id === entityId)?.state;
}

/** Tor-Verlängerung: läuft unsichtbar im Hintergrund; mit GATE_HOLD=off abschaltbar. */
const gateHold = new GateHold({
  wait60: () => pressButton(ENTITIES.buttons.wait60),
  readYardActive: async () => {
    const states = await getStateMap();
    return ENTITIES.yardPersonSensors.some((id) => states.get(id)?.state === "on");
  },
  readCountdown: async () => (await getStateMap()).get(ENTITIES.sensors.schliessZeit)?.state,
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log: (action, ok, detail) => logActivity("gate", action, ok, detail, readCachedGateState()),
  enabled: envValue("GATE_HOLD", "on").toLowerCase() !== "off"
});

function readCachedGateState(): string {
  if (!statesCache) { return "unbekannt"; }
  const s = statesCache.data.find((e) => e.entity_id === ENTITIES.sensors.torStatus);
  return s?.state || "unbekannt";
}

export type HaState = {
  entity_id: string;
  state: string;
  attributes?: Record<string, unknown>;
  last_changed?: string;
  last_updated?: string;
};

function describeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status ? `HTTP ${error.response.status}` : error.code || "AxiosError";
    return `${status}${error.message ? `: ${error.message}` : ""}`;
  }
  return error instanceof Error ? error.message : String(error);
}

type WeatherSummary = {
  state: string;
  stateLabel: string;
  temperature: string;
  dewPoint: string;
  humidity: string;
  cloudCoverage: string;
  uvIndex: string;
  pressure: string;
  windSpeed: string;
  windBearing: string;
  visibility: string;
  forecast: WeatherForecastDay[];
};

type WeatherForecastDay = {
  datetime: string;
  weekday: string;
  condition: string;
  conditionLabel: string;
  temperature: string;
  templow: string;
  precipitation: string;
};

type LightSummary = {
  entity_id: string;
  name: string;
  state: string;
  brightness: number | null;
  colorMode: string | null;
};

type CameraSummary = {
  background?: boolean;
  entity_id: string;
  liveCameraEntityId: string;
  name: string;
  state: string;
  imageUrl: string;
  liveUrl: string;
  streamUrl: string;
  webrtcUrl: string;
  webrtcFallbackUrl: string;
  mjpegUrl: string;
  mjpegFallbackUrl: string;
  eventUpdatedAt: string;
  eventTimestamp: string;
};

type CameraConfig = {
  name: string;
  eventImageEntityId: string;
  liveCameraEntityId: string;
  /** Kamera-Entity in HA (für Livestream-Start und HA-Fallback). */
  haCameraEntityId: string;
  /** Optional explizit gesetzter go2rtc-Streamname. */
  streamOverride: string;
};

const ENTITIES = {
  weather: {
    summary: "weather.forecast_home_2"
  },
  sensors: {
    livingTemp: "sensor.smart_thermostat_valve_03008db6_temperature",
    livingHumidity: "sensor.luftbefeuchter_humidity",
    torStatus: "sensor.esp_tor_tor_status",
    schliessZeit: "sensor.esp_tor_countdown_bis_schliessung",
    fahrZeit: "sensor.esp_tor_fahrzeit_tor",
    gelbeTonneNaechsteLeerung: "sensor.gelbe_tonne",
    blaueTonneNaechsteLeerung: "sensor.papier_tonne",
    restmuellNaechsteLeerung: "sensor.restmuell"
  },
  lights: {
    main: envValue("ENTITY_LIGHT_MAIN", "light.hof"),
    stehlampe: envValue("ENTITY_LIGHT_SECONDARY", "light.stehlampe"),
    bulb: envValue("ENTITY_LIGHT_THIRD", "")
  },
  lightGroups: {
    esstischKueche: "light.esstischk",
    esstischWohnzimmer: "light.esstischwz"
  },
  cameras: {
    einfahrtEventImage: envValue("CAMERA_EINFAHRT_EVENT_IMAGE", "image.einfahrt_event_image"),
    hofEventImage: envValue("CAMERA_HOF_EVENT_IMAGE", "image.hof_event_image"),
    hofVonGarageEventImage: envValue("CAMERA_HOF_VON_GARAGE_EVENT_IMAGE", "image.hof_von_garage_event_image"),
    werkstattRichtungGartenEventImage: envValue("CAMERA_WERKSTATT_GARTEN_EVENT_IMAGE", "image.werkstatt_richtung_garten_event_image"),
    klingelEventImage: envValue("CAMERA_KLINGEL_EVENT_IMAGE", "image.klingel_event_image")
  },
  cameraFeeds: {
    einfahrt: envValue("CAMERA_EINFAHRT_LIVE", "camera.einfahrt"),
    hof: envValue("CAMERA_HOF_LIVE", "camera.hof"),
    hofVonGarage: envValue("CAMERA_HOF_VON_GARAGE_LIVE", "camera.hof_von_garage"),
    werkstattRichtungGarten: envValue("CAMERA_WERKSTATT_GARTEN_LIVE", "camera.werkstatt_richtung_garten"),
    klingel: envValue("CAMERA_KLINGEL_LIVE", "camera.klingel")
  },
  switches: {
    smartControl: "switch.esp_tor_smarte_steuerung",
    torAutomatik: "switch.esp_tor_tor_automatik",
    torDauerAuf: "switch.esp_tor_tor_dauer_auf"
  },
  buttons: {
    wait60: "button.esp_tor_60s_warten",
    autoOpen: "button.esp_tor_automatik_offnen",
    impulse: "button.esp_tor_tor_impuls"
  },
  /** Personen-Erkennung der Hof-Kameras (Home Assistant): solange eine "on" ist, wird das Tor offen gehalten. */
  yardPersonSensors: [
    "binary_sensor.hof_person_detected",
    "binary_sensor.einfahrt_person_detected",
    "binary_sensor.hof_von_garage_person_detected",
    "binary_sensor.werkstatt_richtung_garten_person_detected"
  ],
  binarySensors: {
    endschalterAuf: "binary_sensor.esp_tor_endschalter_tor_auf",
    endschalterZu:  "binary_sensor.esp_tor_endschalter_tor_zu",
    lichtschranke:  "binary_sensor.esp_tor_lichtschranke_tor"
  },
  weatherStation: {
    outdoorTemp: "sensor.gw3000a_outdoor_temperature",
    outdoorHumidity: "sensor.gw3000a_humidity",
    dailyRain: "sensor.gw3000a_daily_rain",
    rainRate: "sensor.gw3000a_rain_rate",
    monthlyRain: "sensor.gw3000a_monthly_rain",
    yearlyRain: "sensor.gw3000a_yearly_rain",
    pressure: "sensor.gw3000a_relative_pressure",
    pressureChange3h: "sensor.luftdruck_anderung_3h",
    barometerForecast: "sensor.barometer_wetterlage",
    windSpeed: "sensor.gw3000a_wind_speed",
    windDirection: "sensor.gw3000a_wind_direction",
    uvIndex: "sensor.gw3000a_uv_index",
    radarCamera: "camera.dwd_weather_maps_precipitation",
    forecastEntity: "weather.status_strehla"
  },
  waterTank: {
    fillLevel: "sensor.hof_wasserstand_test_tank_fullstand",
    liter: "sensor.hof_wasserstand_test_tank_liter",
    height: "sensor.hof_wasserstand_test_tank_hohe",
    ledPanel: "light.hof_wasserstand_test_fullstand_anzeigepanel",
    maxLiter: "number.hof_wasserstand_test_max_tank_liter",
    fullDistance: "number.hof_wasserstand_test_tank_full_distance",
    emptyDistance: "number.hof_wasserstand_test_tank_empty_distance"
  }
} as const;

const CAMERA_CONFIGS: CameraConfig[] = [
  {
    name: envValue("CAMERA_EINFAHRT_NAME", "Einfahrt"),
    eventImageEntityId: ENTITIES.cameras.einfahrtEventImage,
    liveCameraEntityId: envValue("CAMERA_EINFAHRT_STREAM", ENTITIES.cameraFeeds.einfahrt),
    haCameraEntityId: ENTITIES.cameraFeeds.einfahrt,
    streamOverride: envValue("CAMERA_EINFAHRT_STREAM", "")
  },
  {
    name: envValue("CAMERA_HOF_NAME", "Hof"),
    eventImageEntityId: ENTITIES.cameras.hofEventImage,
    liveCameraEntityId: envValue("CAMERA_HOF_STREAM", ENTITIES.cameraFeeds.hof),
    haCameraEntityId: ENTITIES.cameraFeeds.hof,
    streamOverride: envValue("CAMERA_HOF_STREAM", "")
  },
  {
    name: envValue("CAMERA_HOF_VON_GARAGE_NAME", "Hof von Garage"),
    eventImageEntityId: ENTITIES.cameras.hofVonGarageEventImage,
    liveCameraEntityId: envValue("CAMERA_HOF_VON_GARAGE_STREAM", ENTITIES.cameraFeeds.hofVonGarage),
    haCameraEntityId: ENTITIES.cameraFeeds.hofVonGarage,
    streamOverride: envValue("CAMERA_HOF_VON_GARAGE_STREAM", "")
  },
  {
    name: envValue("CAMERA_WERKSTATT_GARTEN_NAME", "Werkstatt Richtung Garten"),
    eventImageEntityId: ENTITIES.cameras.werkstattRichtungGartenEventImage,
    liveCameraEntityId: envValue("CAMERA_WERKSTATT_GARTEN_STREAM", ENTITIES.cameraFeeds.werkstattRichtungGarten),
    haCameraEntityId: ENTITIES.cameraFeeds.werkstattRichtungGarten,
    streamOverride: envValue("CAMERA_WERKSTATT_GARTEN_STREAM", "")
  },
  {
    name: envValue("CAMERA_KLINGEL_NAME", "Klingel"),
    eventImageEntityId: ENTITIES.cameras.klingelEventImage,
    liveCameraEntityId: envValue("CAMERA_KLINGEL_STREAM", ENTITIES.cameraFeeds.klingel),
    haCameraEntityId: ENTITIES.cameraFeeds.klingel,
    streamOverride: envValue("CAMERA_KLINGEL_STREAM", "")
  }
];

const ENERGY_ENTITIES = {
  delta2: {
    battery: "sensor.delta2_battery_level",
    mainBattery: "sensor.delta2_main_battery_level",
    status: "sensor.delta2_status",
    chargingState: "sensor.delta2_battery_charging_state",
    totalInPower: "sensor.delta2_total_in_power",
    totalOutPower: "sensor.delta2_total_out_power",
    solarInPower: "sensor.delta2_solar_in_power",
    acInPower: "sensor.delta2_ac_in_power",
    acOutPower: "sensor.delta2_ac_out_power",
    remainingTime: "sensor.delta2_remaining_time",
    batteryTemperature: "sensor.delta2_battery_temperature",
    cycles: "sensor.delta2_cycles"
  },
  powerstream: {
    solar1: "sensor.powerstream_8801_solar_1_watts_2",
    solar2: "sensor.powerstream_8801_solar_2_watts_2",
    solar1Fallback: "sensor.powerstream_8801_solar_1_watts",
    solar2Fallback: "sensor.powerstream_8801_solar_2_watts",
    batteryCharge: "sensor.powerstream_8801_battery_charge_2",
    batteryInputWatts: "sensor.powerstream_8801_battery_input_watts_2",
    inverterOutputWatts: "sensor.powerstream_8801_inverter_output_watts_2",
    smartPlugLoads: "sensor.powerstream_8801_smart_plug_loads_2",
    otherLoads: "sensor.powerstream_8801_other_loads_2",
    status: "sensor.powerstream_8801_status",
    batteryStatus: "sensor.powerstream_8801_battery_status",
    batteryTemperature: "sensor.powerstream_8801_battery_temperature_2",
    inverterTemperature: "sensor.powerstream_8801_inverter_temperature_2",
    chargeTime: "sensor.powerstream_8801_charge_time_2",
    dischargeTime: "sensor.powerstream_8801_discharge_time_2",
    fromBatteryToday: "sensor.powerstream_8801_from_battery_today_energy_total",
    toBatteryToday: "sensor.powerstream_8801_to_battery_today_energy_total",
    pv1Today: "sensor.powerstream_8801_pv1_today_energy_total",
    pv2Today: "sensor.powerstream_8801_pv2_today_energy_total"
  },
  grid: {
    power: "sensor.tibber_pulse_reussner_str_13_leistung",
    feedIn: "sensor.tibber_pulse_reussner_str_13_einspeiseleistung",
    consumption: "sensor.tibber_pulse_reussner_str_13_zahlerstand_verbrauch",
    feedInTotal: "sensor.tibber_pulse_reussner_str_13_zahlerstand_einspeisung"
  }
} as const;

async function getEntity(entityId: string, silent = false): Promise<HaState | null> {
  if (!isEntityId(entityId)) { return null; }
  try {
    const response = await ha.get(`/api/states/${entityId}`);
    return response.data;
  } catch (error) {
    if (!silent) {
      console.error(`Fehler beim Holen von ${entityId}: ${describeError(error)}`);
    }
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object") {
    return value as Record<string, unknown>;
  }
  return {};
}

function readStringAttribute(
  entity: HaState | null,
  keys: string[],
  fallback = "unavailable"
): string {
  if (!entity?.attributes) {
    return fallback;
  }

  const attributes = asRecord(entity.attributes);
  for (const key of keys) {
    const value = attributes[key];
    if (value !== undefined && value !== null && value !== "") {
      return String(value);
    }
  }

  return fallback;
}

function readNumberAttribute(entity: HaState | null, keys: string[]): number | null {
  if (!entity?.attributes) {
    return null;
  }

  const attributes = asRecord(entity.attributes);
  for (const key of keys) {
    const value = attributes[key];
    if (typeof value === "number") {
      return value;
    }
    if (typeof value === "string") {
      const parsed = Number(value);
      if (!Number.isNaN(parsed)) {
        return parsed;
      }
    }
  }

  return null;
}

function mapLight(entity: HaState | null, fallbackName: string): LightSummary {
  const brightness = readNumberAttribute(entity, ["brightness"]);
  const colorMode = readStringAttribute(entity, ["color_mode"], "unknown");
  const friendlyName = readStringAttribute(entity, ["friendly_name"], fallbackName);

  return {
    entity_id: entity?.entity_id ?? fallbackName,
    name: friendlyName,
    state: entity?.state ?? "unavailable",
    brightness,
    colorMode
  };
}

function mapCamera(imageEntity: HaState | null, config: CameraConfig, cameraEntity: HaState | null = null): CameraSummary {
  const fallbackName = config.name;
  const liveCameraEntityId = config.liveCameraEntityId;
  // Ohne Ereignisbild (z. B. seit dem Start noch keine Bewegung) zählt die Kamera selbst: sie bleibt sichtbar, Vorschau kommt von ihr.
  const imageUsable = Boolean(imageEntity) && !["unknown", "unavailable"].includes(imageEntity!.state);
  const entity = imageUsable || !cameraEntity ? imageEntity : cameraEntity;
  const entityId = entity?.entity_id ?? fallbackName;
  const eventDate = imageUsable && imageEntity?.state && Number.isFinite(Date.parse(imageEntity.state))
    ? imageEntity.state
    : imageUsable ? (imageEntity?.last_updated || imageEntity?.last_changed) : undefined;
  // Live läuft über den eigenen Proxy (/api/camera-stream), der go2rtc nutzt und Eufy-Streams startet.
  // WebRTC direkt zu go2rtc nur, wenn die Quelle ohne Startbefehl läuft (keine Eufy-Kamera).
  const liveSource = liveSourceCache.get(config.haCameraEntityId);
  const webrtcUrl = liveSource && !liveSource.isEufy ? getGo2RtcWebUrl(liveSource.streamName) : "";
  const webrtcFallbackUrl = "";
  const mjpegUrl = "";
  const mjpegFallbackUrl = "";
  const streamPath = `/api/camera-stream/${encodeURIComponent(config.haCameraEntityId)}?fallbackImage=${encodeURIComponent(entityId)}`;

  return {
    entity_id: entityId,
    liveCameraEntityId,
    name: fallbackName,
    // Druckerkameras sehen ständig Bewegung; sie sollen die Sicherheitskameras nicht aus dem großen Bild verdrängen.
    background: /drucker|printer/i.test(`${fallbackName} ${config.haCameraEntityId}`),
    state: entity?.state ?? "unavailable",
    imageUrl: entityId.startsWith("camera.") ? `/api/camera-snapshot/${encodeURIComponent(entityId)}` : `/api/camera-image/${encodeURIComponent(entityId)}`,
    liveUrl: streamPath,
    streamUrl: streamPath,
    webrtcUrl,
    webrtcFallbackUrl,
    mjpegUrl,
    mjpegFallbackUrl,
    eventUpdatedAt: eventDate ? formatGermanDateTime(eventDate) : "unavailable",
    eventTimestamp: eventDate || ""
  };
}

let supervisorHostIp: { at: number; ip: string } | null = null;

async function getSupervisorHostIp(): Promise<string> {
  if (!SUPERVISOR_TOKEN) { return ""; }
  if (supervisorHostIp && Date.now() - supervisorHostIp.at < 10 * 60 * 1000) { return supervisorHostIp.ip; }
  try {
    const response = await supervisor.get("/network/info");
    const interfaces: any[] = response.data?.data?.interfaces || [];
    const primary = interfaces.find((entry) => entry.primary) || interfaces[0];
    const address = String(primary?.ipv4?.address?.[0] || "").split("/")[0];
    supervisorHostIp = { at: Date.now(), ip: address };
    return address;
  } catch (error) {
    console.warn(`Host-IP über Supervisor nicht ermittelbar: ${describeError(error)}`);
    supervisorHostIp = { at: Date.now(), ip: "" };
    return "";
  }
}

/** go2rtc-Adresse, die der Server selbst erreicht (im Add-on: Host-IP, da go2rtc im Host-Netz läuft). */
async function getServerGo2RtcBase(): Promise<string> {
  const configured = (GO2RTC_PUBLIC_URL || inferGo2RtcUrlFromHaUrl()).replace(/\/$/, "");
  if (configured) { return configured; }
  const hostIp = await getSupervisorHostIp();
  return hostIp ? `http://${hostIp}:${process.env.GO2RTC_PORT || "1984"}` : "";
}

let registriesCache: { at: number; value: HaRegistries } | null = null;
let registriesRequest: Promise<HaRegistries> | null = null;
let registryGeneration = 0;
const HA_REGISTRY_CACHE_MS = Math.max(15000, Number(process.env.HA_REGISTRY_CACHE_MS) || 60000);

async function getCachedRegistries(): Promise<HaRegistries> {
  if (registriesCache && Date.now() - registriesCache.at < HA_REGISTRY_CACHE_MS) { return registriesCache.value; }
  if (registriesRequest) { return registriesRequest; }
  const generation = registryGeneration;
  registriesRequest = getHaRegistries(HA_URL, HA_TOKEN).then((value) => {
    if (generation === registryGeneration) { registriesCache = { at: Date.now(), value }; }
    return value;
  }).finally(() => { registriesRequest = null; });
  return registriesRequest;
}

async function getDiscoveredCameraConfigs(structure?: HaStructure): Promise<CameraConfig[]> {
  const current = structure || await buildHaStructure();
  const registries = await getCachedRegistries();
  return discoverHaCameras(current.states, registries).map((camera) => {
    const override = CAMERA_CONFIGS.find((entry) => entry.haCameraEntityId === camera.haCameraEntityId);
    return { ...camera, streamOverride: override?.streamOverride || "" };
  });
}

const cameraLive = createCameraLive({
  ha,
  http: axios.create(),
  getGo2RtcBase: getServerGo2RtcBase,
  getRegistries: getCachedRegistries,
  describeError
});

const liveSourceCache = new Map<string, LiveSource>();
let liveSourceRefreshAt = 0;

function refreshLiveSourceCache(configs: CameraConfig[]): void {
  if (Date.now() - liveSourceRefreshAt < 60000) { return; }
  liveSourceRefreshAt = Date.now();
  for (const config of configs) {
    cameraLive.getSourceInfo(config.haCameraEntityId, config.streamOverride).then((source) => {
      if (source) { liveSourceCache.set(config.haCameraEntityId, source); }
      else { liveSourceCache.delete(config.haCameraEntityId); }
    });
  }
}

function getGo2RtcWebUrl(cameraEntityId: string): string {
  const base = GO2RTC_PUBLIC_URL || inferGo2RtcUrlFromHaUrl();
  if (!base) { return ""; }
  const normalized = base.replace(/\/$/, "");
  return `${normalized}/stream.html?src=${encodeURIComponent(cameraEntityId)}`;
}

function inferGo2RtcUrlFromHaUrl(): string {
  if (!HA_URL) { return ""; }
  try {
    const parsed = new URL(HA_URL);
    if (parsed.hostname === "supervisor") { return ""; }
    parsed.port = process.env.GO2RTC_PORT || "1984";
    parsed.pathname = "";
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString().replace(/\/$/, "");
  } catch (_error) {
    return "";
  }
}

function extractWeatherSummary(entity: HaState | null, forecast: WeatherForecastDay[] = []): WeatherSummary {
  return {
    state: entity?.state ?? "unavailable",
    stateLabel: translateWeatherState(entity?.state),
    temperature: readStringAttribute(entity, ["temperature"], "unavailable"),
    dewPoint: readStringAttribute(entity, ["dew_point"], "unavailable"),
    humidity: readStringAttribute(entity, ["humidity"], "unavailable"),
    cloudCoverage: readStringAttribute(entity, ["cloud_coverage"], "unavailable"),
    uvIndex: readStringAttribute(entity, ["uv_index"], "unavailable"),
    pressure: readStringAttribute(entity, ["pressure"], "unavailable"),
    windSpeed: readStringAttribute(entity, ["wind_speed"], "unavailable"),
    windBearing: readStringAttribute(entity, ["wind_bearing"], "unavailable"),
    visibility: readStringAttribute(entity, ["visibility"], "unavailable"),
    forecast
  };
}

async function getWeatherForecast(entityId: string): Promise<WeatherForecastDay[]> {
  const now = Date.now();
  if (weatherForecastCache && weatherForecastCache.entityId === entityId && now - weatherForecastCache.at < WEATHER_FORECAST_CACHE_MS) {
    return weatherForecastCache.data;
  }
  try {
    const response = await ha.post("/api/services/weather/get_forecasts?return_response", {
      entity_id: entityId,
      type: "daily"
    });
    const forecast = normalizeWeatherForecastResponse(response.data, entityId);
    weatherForecastCache = { entityId, at: Date.now(), data: forecast };
    return forecast;
  } catch (error) {
    console.warn(`Wettervorhersage nicht verfügbar: ${describeError(error)}`);
    weatherForecastCache = { entityId, at: Date.now(), data: [] };
    return [];
  }
}

function normalizeWeatherForecastResponse(payload: unknown, entityId: string): WeatherForecastDay[] {
  const data = payload as any;
  const byEntity = data?.service_response?.[entityId] || data?.response?.[entityId] || data?.[entityId] || data;
  const forecast = Array.isArray(byEntity?.forecast) ? byEntity.forecast : Array.isArray(byEntity) ? byEntity : [];
  return forecast.slice(0, 5).map(normalizeWeatherForecastDay);
}

function normalizeWeatherForecastDay(entry: any): WeatherForecastDay {
  const datetime = String(entry?.datetime || "");
  return {
    datetime,
    weekday: formatForecastWeekday(datetime),
    condition: String(entry?.condition || "unavailable"),
    conditionLabel: translateWeatherState(String(entry?.condition || "")),
    temperature: formatForecastNumber(entry?.temperature),
    templow: formatForecastNumber(entry?.templow),
    precipitation: formatForecastNumber(entry?.precipitation)
  };
}

const HOURLY_FORECAST_CACHE_MS = 15 * 60 * 1000;
let hourlyForecastCache: { entityId: string; at: number; data: any[] } | null = null;

async function getHourlyForecast(entityId: string): Promise<any[]> {
  const now = Date.now();
  if (hourlyForecastCache && hourlyForecastCache.entityId === entityId && now - hourlyForecastCache.at < HOURLY_FORECAST_CACHE_MS) {
    return hourlyForecastCache.data;
  }
  try {
    const response = await ha.post("/api/services/weather/get_forecasts?return_response", {
      entity_id: entityId,
      type: "hourly"
    });
    const data = response.data as any;
    const byEntity = data?.service_response?.[entityId] || data?.response?.[entityId] || data?.[entityId] || data;
    const forecast = Array.isArray(byEntity?.forecast) ? byEntity.forecast.slice(0, 12) : [];
    hourlyForecastCache = { entityId, at: Date.now(), data: forecast };
    return forecast;
  } catch (error) {
    console.warn(`Stündliche Vorhersage nicht verfügbar: ${describeError(error)}`);
    hourlyForecastCache = { entityId, at: Date.now(), data: [] };
    return [];
  }
}

type PrecipitationOutlook = { text: string; state: "raining" | "upcoming" | "none" };

function buildPrecipitationOutlook(rainRateEntity: HaState | null, hourlyForecast: any[]): PrecipitationOutlook {
  const rainRate = numericState(rainRateEntity);
  if (rainRate !== null && rainRate > 0) {
    return { text: "Regen jetzt", state: "raining" };
  }

  const now = Date.now();
  for (const entry of hourlyForecast) {
    const precipitation = Number(entry?.precipitation);
    const probability = Number(entry?.precipitation_probability);
    const hasRain = (Number.isFinite(precipitation) && precipitation > 0) || (Number.isFinite(probability) && probability >= 50);
    if (!hasRain) { continue; }

    const entryTime = new Date(String(entry?.datetime || "")).getTime();
    if (!Number.isFinite(entryTime)) { continue; }

    const diffMinutes = Math.round((entryTime - now) / 60000);
    if (diffMinutes <= 0) {
      return { text: "Regen möglich", state: "upcoming" };
    }
    if (diffMinutes < 60) {
      return { text: `Regen in ${diffMinutes} Min.`, state: "upcoming" };
    }
    return { text: `Regen in ${Math.round(diffMinutes / 60)} Std.`, state: "upcoming" };
  }

  return { text: "Kein Niederschlag in Sicht", state: "none" };
}

function formatForecastNumber(value: unknown): string {
  if (value === undefined || value === null || value === "") {
    return "unavailable";
  }
  return String(value);
}

/** Das Add-on-Image kennt nur englische Sprachdaten, deshalb wird selbst übersetzt. */
function germanWeekday(date: Date): string {
  const english = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", weekday: "short" }).format(date);
  return ({ Mon: "Mo", Tue: "Di", Wed: "Mi", Thu: "Do", Fri: "Fr", Sat: "Sa", Sun: "So" } as Record<string, string>)[english] || english;
}

function formatForecastWeekday(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "--";
  }
  return germanWeekday(date);
}

function translateWeatherState(state: string | undefined): string {
  const labels: Record<string, string> = {
    clear: "Klar",
    "clear-night": "Klar",
    cloudy: "Bewölkt",
    fog: "Nebel",
    hail: "Hagel",
    lightning: "Gewitter",
    "lightning-rainy": "Gewitter mit Regen",
    partlycloudy: "Teilweise bewölkt",
    pouring: "Starkregen",
    rainy: "Regen",
    snowy: "Schnee",
    "snowy-rainy": "Schneeregen",
    sunny: "Sonnig",
    windy: "Windig",
    "windy-variant": "Windig"
  };
  return labels[state || ""] || state || "unavailable";
}

function readStateFromMap(states: Map<string, HaState>, entityId: string): HaState | null {
  return states.get(entityId) || null;
}

function numericState(entity: HaState | null): number | null {
  if (!entity || entity.state === "unknown" || entity.state === "unavailable") {
    return null;
  }
  const parsed = Number(String(entity.state).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function metricFromState(states: Map<string, HaState>, entityId: string, label: string) {
  const entity = readStateFromMap(states, entityId);
  const unit = entity?.attributes?.unit_of_measurement ? String(entity.attributes.unit_of_measurement) : "";
  return {
    id: entityId,
    label,
    value: entity?.state ?? "unavailable",
    unit,
    display: entity ? formatMetricDisplay(entity.state, unit) : "unavailable"
  };
}

/**
 * „Heute“-Zähler beginnen täglich um Mitternacht bei 0. Hat sich ein solcher Wert seit gestern nicht mehr geändert
 * und steht nicht auf 0, ist die Quelle eingefroren: dann „–“ statt einer alten Zahl als „heute“ anzuzeigen.
 */
function todayMetricFromState(states: Map<string, HaState>, entityId: string, label: string) {
  const metric = metricFromState(states, entityId, label);
  const entity = readStateFromMap(states, entityId);
  const changed = Date.parse(String(entity?.last_changed || ""));
  const value = Number(entity?.state);
  if (entity && Number.isFinite(changed) && Number.isFinite(value) && value > 0 && changed < berlinDayStartMs(Date.now())) {
    return { ...metric, value: "unavailable", display: "unavailable", stale: true };
  }
  return metric;
}

function formatMetricDisplay(value: string, unit: string): string {
  if (!value || value === "unknown" || value === "unavailable") {
    return "unavailable";
  }
  const numeric = Number(value);
  const formattedValue = Number.isFinite(numeric) && !Number.isInteger(numeric)
    ? String(Math.round(numeric * 10) / 10)
    : value;
  return `${formattedValue}${unit ? ` ${unit}` : ""}`;
}

function sumMetrics(states: Map<string, HaState>, entityIds: string[]): number | null {
  let sum = 0;
  let hasValue = false;
  for (const entityId of entityIds) {
    const value = numericState(readStateFromMap(states, entityId));
    if (value !== null) {
      sum += value;
      hasValue = true;
    }
  }
  return hasValue ? sum : null;
}

// Gas und Wasser kommen aus den Energie-Einstellungen von Home Assistant (keine festen Sensor-Namen).
let utilityCache: { at: number; sources: UtilitySource[]; buckets: Record<string, DailyBucket[]>; hourly: Record<string, DailyBucket[]> } | null = null;
const UTILITY_CACHE_MS = 60000;
async function loadUtilityData(): Promise<{ sources: UtilitySource[]; buckets: Record<string, DailyBucket[]>; hourly: Record<string, DailyBucket[]> }> {
  if (utilityCache && Date.now() - utilityCache.at < UTILITY_CACHE_MS) { return utilityCache; }
  try {
    const sources = pickUtilitySources(await runHaCommand(HA_URL, HA_TOKEN, "energy/get_prefs", {}));
    // Solar und Akku (EcoFlow) stehen oft nicht in den Energie-Einstellungen: dann die bekannten Sensoren nehmen.
    // Das sind „heute“-Zähler, die täglich bei 0 beginnen; ihre Änderungen je Tag liefern die Tageswerte.
    const eco = ENERGY_ENTITIES.powerstream;
    if (!sources.some((source) => source.kind === "solar")) { sources.push({ kind: "solar", statIds: [eco.pv1Today, eco.pv2Today], meter: false }); }
    if (!sources.some((source) => source.kind === "battery_in")) { sources.push({ kind: "battery_in", statIds: [eco.toBatteryToday], meter: false }); }
    if (!sources.some((source) => source.kind === "battery_out")) { sources.push({ kind: "battery_out", statIds: [eco.fromBatteryToday], meter: false }); }
    if (!sources.some((source) => source.kind === "water")) {
      const water = findWaterMeter(await getAllStates());
      if (water) { sources.push({ kind: "water", statIds: [water] }); }
    }
    const ids = Array.from(new Set(sources.flatMap((source) => source.statIds)));
    const buckets: Record<string, DailyBucket[]> = {};
    if (ids.length) {
      const day = berlinToday(Date.now());
      const raw = await runHaCommand(HA_URL, HA_TOKEN, "recorder/statistics_during_period", {
        start_time: new Date(day - UTILITY_HISTORY_DAYS * 24 * 60 * 60 * 1000).toISOString(),
        statistic_ids: ids, period: "day", types: ["change"]
      });
      for (const id of ids) { buckets[id] = parseDailyBuckets(raw, id); }
    }
    // Stundenwerte für „Heute“ und „Gestern“; ohne sie bleiben die Tagesdiagramme erhalten.
    const hourly: Record<string, DailyBucket[]> = {};
    if (ids.length) {
      try {
        const raw = await runHaCommand(HA_URL, HA_TOKEN, "recorder/statistics_during_period", {
          start_time: new Date(berlinToday(Date.now()) - 27 * 60 * 60 * 1000).toISOString(),
          statistic_ids: ids, period: "hour", types: ["change"]
        });
        for (const id of ids) { hourly[id] = parseDailyBuckets(raw, id); }
      } catch (error) { console.warn(`Stundenwerte für Energie nicht lesbar: ${describeError(error)}`); }
    }
    utilityCache = { at: Date.now(), sources, buckets, hourly };
  } catch (error) {
    // Home Assistant hat die Energie-Daten (noch) nicht: nichts anzeigen, nach 30 s erneut versuchen.
    console.warn(`Strom, Gas und Wasser aus den Energie-Einstellungen nicht lesbar: ${describeError(error)}`);
    utilityCache = { at: Date.now() - UTILITY_CACHE_MS + 30000, sources: utilityCache?.sources || [], buckets: utilityCache?.buckets || {}, hourly: utilityCache?.hourly || {} };
  }
  return utilityCache;
}
async function buildUtilities(stateMap: Map<string, HaState>) {
  const { sources, buckets, hourly } = await loadUtilityData();
  const groups = buildUtilityGroups(sources, buckets, (id) => stateMap.get(id), berlinToday(Date.now()), hourly);
  for (const kind of ["gas", "water"] as const) {
    const group = groups.find((entry) => entry.kind === kind);
    const flow = group ? findFlowSensor(Array.from(stateMap.values()), kind) : null;
    const value = flow ? Number(flow.state) : NaN;
    if (group && flow && Number.isFinite(value)) {
      group.metrics.push({ id: `${group.id}:flow`, label: "Durchfluss", display: `${value.toFixed(3).replace(".", ",")} ${String(flow.attributes?.unit_of_measurement || "")}` });
    }
  }
  return addCosts(groups, houseSettings.get().prices);
}

// ── Zählerstände setzen (ESPHome-Aktionen) ─────────────────────────────
let meterActionCache: { at: number; value: ReturnType<typeof findMeterActions> } | null = null;
async function getMeterActions(): Promise<ReturnType<typeof findMeterActions>> {
  if (meterActionCache && Date.now() - meterActionCache.at < 60000) { return meterActionCache.value; }
  const response = await ha.get("/api/services");
  meterActionCache = { at: Date.now(), value: findMeterActions(response.data) };
  return meterActionCache.value;
}
/** Je Zählerart mit vorhandener Aktion: aktueller Stand und Einheit für den Eingabe-Dialog. */
async function describeMeters(stateMap: Map<string, HaState>): Promise<Record<string, { current: number | null; unit: string }>> {
  const result: Record<string, { current: number | null; unit: string }> = {};
  const actions = await getMeterActions();
  const { sources } = await loadUtilityData();
  for (const kind of Object.keys(actions) as MeterKind[]) {
    const source = sources.find((entry) => entry.kind === kind);
    const state = source ? stateMap.get(source.statIds[0]) : undefined;
    const current = state ? Number(state.state) : NaN;
    result[kind] = { current: Number.isFinite(current) ? current : null, unit: String(state?.attributes?.unit_of_measurement || "m³") };
  }
  return result;
}

async function buildEnergySummary(stateMap?: Map<string, HaState>) {
  stateMap = stateMap || await getStateMap();
  const deltaSolar = numericState(readStateFromMap(stateMap, ENERGY_ENTITIES.delta2.solarInPower));
  const powerstreamSolar = sumMetrics(stateMap, [
    ENERGY_ENTITIES.powerstream.solar1,
    ENERGY_ENTITIES.powerstream.solar2
  ]) ?? sumMetrics(stateMap, [
    ENERGY_ENTITIES.powerstream.solar1Fallback,
    ENERGY_ENTITIES.powerstream.solar2Fallback
  ]);
  const totalSolar = (deltaSolar || 0) + (powerstreamSolar || 0);
  const hasSolar = deltaSolar !== null || powerstreamSolar !== null;
  const gridPower = numericState(readStateFromMap(stateMap, ENERGY_ENTITIES.grid.power));
  const feedInPower = numericState(readStateFromMap(stateMap, ENERGY_ENTITIES.grid.feedIn));
  const currentConsumption = gridPower !== null || hasSolar || feedInPower !== null
    ? Math.max(0, (gridPower || 0) + (hasSolar ? totalSolar : 0) - (feedInPower || 0))
    : null;

  return {
    summary: {
      solarPower: hasSolar ? Math.round(totalSolar) : null,
      solarPowerDisplay: hasSolar ? `${Math.round(totalSolar)} W` : "unavailable",
      powerstreamBatteryDisplay: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.batteryCharge, "Powerstream Akku").display,
      gridPowerDisplay: metricFromState(stateMap, ENERGY_ENTITIES.grid.power, "Netz").display,
      feedInDisplay: metricFromState(stateMap, ENERGY_ENTITIES.grid.feedIn, "Einspeisung").display,
      chargeTimeDisplay: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.chargeTime, "Bis voll").display,
      dischargeTimeDisplay: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.dischargeTime, "Bis leer").display,
      fromBatteryTodayDisplay: todayMetricFromState(stateMap, ENERGY_ENTITIES.powerstream.fromBatteryToday, "Akku heute").display,
      toBatteryTodayDisplay: todayMetricFromState(stateMap, ENERGY_ENTITIES.powerstream.toBatteryToday, "In Akku heute").display,
      consumptionDisplay: currentConsumption === null ? "unavailable" : `${Math.round(currentConsumption)} W`
    },
    delta2: {
      title: "Delta2",
      status: metricFromState(stateMap, ENERGY_ENTITIES.delta2.status, "Status"),
      chargingState: metricFromState(stateMap, ENERGY_ENTITIES.delta2.chargingState, "Ladezustand"),
      mainBattery: metricFromState(stateMap, ENERGY_ENTITIES.delta2.mainBattery, "Hauptakku"),
      totalInPower: metricFromState(stateMap, ENERGY_ENTITIES.delta2.totalInPower, "Eingang"),
      totalOutPower: metricFromState(stateMap, ENERGY_ENTITIES.delta2.totalOutPower, "Ausgang"),
      solarInPower: metricFromState(stateMap, ENERGY_ENTITIES.delta2.solarInPower, "Solar"),
      acInPower: metricFromState(stateMap, ENERGY_ENTITIES.delta2.acInPower, "AC rein"),
      acOutPower: metricFromState(stateMap, ENERGY_ENTITIES.delta2.acOutPower, "AC raus"),
      remainingTime: metricFromState(stateMap, ENERGY_ENTITIES.delta2.remainingTime, "Restzeit"),
      batteryTemperature: metricFromState(stateMap, ENERGY_ENTITIES.delta2.batteryTemperature, "Batterie"),
      cycles: metricFromState(stateMap, ENERGY_ENTITIES.delta2.cycles, "Zyklen")
    },
    powerstream: {
      title: "Powerstream",
      status: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.status, "Status"),
      batteryStatus: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.batteryStatus, "Batterie Status"),
      batteryCharge: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.batteryCharge, "Akku"),
      solarPower: {
        id: "powerstream_solar_sum",
        label: "Solar gesamt",
        value: powerstreamSolar === null ? "unavailable" : String(Math.round(powerstreamSolar)),
        unit: "W",
        display: powerstreamSolar === null ? "unavailable" : `${Math.round(powerstreamSolar)} W`
      },
      batteryInputWatts: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.batteryInputWatts, "Batterie Eingang"),
      chargeTime: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.chargeTime, "Bis voll"),
      dischargeTime: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.dischargeTime, "Bis leer"),
      fromBatteryToday: todayMetricFromState(stateMap, ENERGY_ENTITIES.powerstream.fromBatteryToday, "Akku genutzt heute"),
      toBatteryToday: todayMetricFromState(stateMap, ENERGY_ENTITIES.powerstream.toBatteryToday, "In Akku heute"),
      pv1Today: todayMetricFromState(stateMap, ENERGY_ENTITIES.powerstream.pv1Today, "PV1 heute"),
      pv2Today: todayMetricFromState(stateMap, ENERGY_ENTITIES.powerstream.pv2Today, "PV2 heute"),
      inverterOutputWatts: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.inverterOutputWatts, "Inverter"),
      smartPlugLoads: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.smartPlugLoads, "Smart Plugs"),
      otherLoads: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.otherLoads, "Andere Lasten"),
      batteryTemperature: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.batteryTemperature, "Batterie"),
      inverterTemperature: metricFromState(stateMap, ENERGY_ENTITIES.powerstream.inverterTemperature, "Inverter")
    },
    grid: {
      title: "Haus / Netz",
      power: metricFromState(stateMap, ENERGY_ENTITIES.grid.power, "Netzleistung"),
      consumption: metricFromState(stateMap, ENERGY_ENTITIES.grid.consumption, "Zähler Verbrauch")
    },
    updatedAt: formatGermanDateTime(new Date())
  };
}

async function buildWeatherStationSummary(stateMap: Map<string, HaState>) {
  const forecastState = readStateFromMap(stateMap, ENTITIES.weatherStation.forecastEntity);
  const forecastDays = await getWeatherForecast(ENTITIES.weatherStation.forecastEntity);
  const forecast = extractWeatherSummary(forecastState, forecastDays);

  return {
    outdoorTemp: metricFromState(stateMap, ENTITIES.weatherStation.outdoorTemp, "Außentemperatur"),
    outdoorHumidity: metricFromState(stateMap, ENTITIES.weatherStation.outdoorHumidity, "Außenfeuchte"),
    dailyRain: metricFromState(stateMap, ENTITIES.weatherStation.dailyRain, "Regen heute"),
    rainRate: metricFromState(stateMap, ENTITIES.weatherStation.rainRate, "Regenrate"),
    monthlyRain: metricFromState(stateMap, ENTITIES.weatherStation.monthlyRain, "Regen Monat"),
    yearlyRain: metricFromState(stateMap, ENTITIES.weatherStation.yearlyRain, "Regen Jahr"),
    pressure: metricFromState(stateMap, ENTITIES.weatherStation.pressure, "Luftdruck"),
    pressureChange3h: metricFromState(stateMap, ENTITIES.weatherStation.pressureChange3h, "Änderung 3 h"),
    barometerForecast: metricFromState(stateMap, ENTITIES.weatherStation.barometerForecast, "Wetterlage"),
    windSpeed: metricFromState(stateMap, ENTITIES.weatherStation.windSpeed, "Wind"),
    windDirection: metricFromState(stateMap, ENTITIES.weatherStation.windDirection, "Windrichtung"),
    uvIndex: metricFromState(stateMap, ENTITIES.weatherStation.uvIndex, "UV-Index"),
    radarImageUrl: `/api/camera-snapshot/${encodeURIComponent(ENTITIES.weatherStation.radarCamera)}`,
    forecast,
    updatedAt: formatGermanDateTime(new Date())
  };
}

function buildWaterTankSummary(stateMap: Map<string, HaState>) {
  const fillEntity = readStateFromMap(stateMap, ENTITIES.waterTank.fillLevel);
  const ledEntity = readStateFromMap(stateMap, ENTITIES.waterTank.ledPanel);

  return {
    fillLevel: metricFromState(stateMap, ENTITIES.waterTank.fillLevel, "Füllstand"),
    liter: metricFromState(stateMap, ENTITIES.waterTank.liter, "Inhalt"),
    height: metricFromState(stateMap, ENTITIES.waterTank.height, "Wasserhöhe"),
    fillLevelPercent: numericState(fillEntity),
    led: {
      entity_id: ENTITIES.waterTank.ledPanel,
      state: ledEntity?.state ?? "unavailable",
      brightness: readNumberAttribute(ledEntity, ["brightness"])
    },
    calibration: {
      maxLiter: metricFromState(stateMap, ENTITIES.waterTank.maxLiter, "Max. Tankvolumen"),
      fullDistance: metricFromState(stateMap, ENTITIES.waterTank.fullDistance, "Abstand bei Voll"),
      emptyDistance: metricFromState(stateMap, ENTITIES.waterTank.emptyDistance, "Abstand bei Leer")
    },
    updatedAt: formatGermanDateTime(new Date())
  };
}

async function callService(
  domain: string,
  service: string,
  data: Record<string, unknown>
): Promise<void> {
  await ha.post(`/api/services/${domain}/${service}`, data);
  invalidateHaCaches();
}

async function getAllStates(options: { force?: boolean } = {}): Promise<HaState[]> {
  const now = Date.now();
  if (!options.force && statesCache && now - statesCache.at < HA_STATES_CACHE_MS) {
    return statesCache.data;
  }
  if (!options.force && statesRequest) {
    return statesRequest;
  }

  statesRequest = ha.get("/api/states")
    .then((response) => {
      const data = Array.isArray(response.data) ? response.data as HaState[] : [];
      statesCache = { at: Date.now(), data };
      return data;
    })
    .finally(() => {
      statesRequest = null;
    });

  return statesRequest;
}

async function getStateMap(options: { force?: boolean } = {}): Promise<Map<string, HaState>> {
  return new Map((await getAllStates(options)).map((state) => [state.entity_id, state]));
}

function invalidateHaCaches(): void {
  haCacheGeneration++;
  statesCache = null;
  structureCache = null;
}


function sortByName<T extends { name?: string | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "de"));
}

function sortFloors<T extends { name?: string | null; level?: number | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aLevel = typeof a.level === "number" ? a.level : Number.MAX_SAFE_INTEGER;
    const bLevel = typeof b.level === "number" ? b.level : Number.MAX_SAFE_INTEGER;
    if (aLevel !== bLevel) {
      return aLevel - bLevel;
    }
    return String(a.name || "").localeCompare(String(b.name || ""), "de");
  });
}

async function buildHaStructureFresh(): Promise<HaStructure> {
  const [states, registries] = await Promise.all([
    getAllStates(),
    getCachedRegistries()
  ]);

  const floorById = new Map(registries.floors.map((floor) => [floor.floor_id, floor]));
  const entityCountByArea = new Map<string, number>();
  const mergedEntities = discoverHaEntities(states, registries);

  for (const entity of mergedEntities) {
    if (entity.haHidden) { continue; }
    if (entity.areaId) {
      entityCountByArea.set(entity.areaId, (entityCountByArea.get(entity.areaId) || 0) + 1);
    }
  }

  const floors = sortFloors(registries.floors).map((floor) => ({
    ...floor,
    areaCount: registries.areas.filter((area) => area.floor_id === floor.floor_id && isWallpanelAreaVisible(area)).length
  }));

  const areas = sortByName(registries.areas.filter(isWallpanelAreaVisible).map((area) => {
    const floor = area.floor_id ? floorById.get(area.floor_id) : undefined;
    return {
      ...area,
      floorName: floor?.name || "Ohne Etage",
      floorLevel: typeof floor?.level === "number" ? floor.level : null,
      entityCount: entityCountByArea.get(area.area_id) || 0
    };
  })).sort((a, b) => {
    const aLevel = typeof a.floorLevel === "number" ? a.floorLevel : Number.MAX_SAFE_INTEGER;
    const bLevel = typeof b.floorLevel === "number" ? b.floorLevel : Number.MAX_SAFE_INTEGER;
    if (aLevel !== bLevel) {
      return aLevel - bLevel;
    }
    const floorNameCompare = String(a.floorName || "").localeCompare(String(b.floorName || ""), "de");
    if (floorNameCompare !== 0) {
      return floorNameCompare;
    }
    return a.name.localeCompare(b.name, "de");
  });

  const treeMap = new Map<string, any>();
  for (const floor of floors) {
    const floorKey = floor.floor_id || "__no_floor";
    treeMap.set(floorKey, {
      floorId: floor.floor_id,
      floorName: floor.name,
      level: typeof floor.level === "number" ? floor.level : null,
      areas: new Map<string, any>()
    });
  }

  for (const area of areas) {
    const floorKey = area.floor_id || "__no_floor";
    if (!treeMap.has(floorKey)) {
      treeMap.set(floorKey, {
        floorId: area.floor_id || null,
        floorName: area.floorName || "Ohne Etage",
        level: typeof area.floorLevel === "number" ? area.floorLevel : null,
        areas: new Map<string, any>()
      });
    }

    treeMap.get(floorKey).areas.set(area.area_id, {
      areaId: area.area_id,
      name: area.name,
      entityCount: area.entityCount,
      devices: new Map<string, any>(),
      entitiesWithoutDevice: []
    });
  }

  for (const entity of mergedEntities) {
    if (entity.haHidden) { continue; }
    const floorKey = entity.floorId || "__no_floor";
    const areaKey = entity.areaId || "__no_area";
    const deviceKey = entity.deviceId || "__no_device_" + entity.domain;

    if (!treeMap.has(floorKey)) {
      treeMap.set(floorKey, {
        floorId: entity.floorId,
        floorName: entity.floorName,
        level: null,
        areas: new Map<string, any>()
      });
    }

    const floorNode = treeMap.get(floorKey);
    if (!floorNode.areas.has(areaKey)) {
      floorNode.areas.set(areaKey, {
        areaId: entity.areaId,
        name: entity.areaName,
        entityCount: entity.areaId ? entityCountByArea.get(entity.areaId) || 0 : 0,
        devices: new Map<string, any>(),
        entitiesWithoutDevice: []
      });
    }

    const areaNode = floorNode.areas.get(areaKey);
    if (entity.deviceId) {
      if (!areaNode.devices.has(deviceKey)) {
        areaNode.devices.set(deviceKey, {
          deviceId: entity.deviceId,
          name: entity.deviceName,
          entities: []
        });
      }
      areaNode.devices.get(deviceKey).entities.push(entity);
    } else {
      areaNode.entitiesWithoutDevice.push(entity);
    }
  }

  const tree = Array.from(treeMap.values()).map((floor: any) => ({
    floorId: floor.floorId,
    floorName: floor.floorName,
    level: floor.level,
    areas: Array.from(floor.areas.values()).map((area: any) => ({
      areaId: area.areaId,
      name: area.name,
      entityCount: area.entityCount || 0,
      devices: Array.from(area.devices.values()),
      entitiesWithoutDevice: area.entitiesWithoutDevice
    })).sort((a: any, b: any) => a.name.localeCompare(b.name, "de"))
  }));

  return {
    structureRevision: crypto.createHash("sha256").update(JSON.stringify([registries, mergedEntities.map((entity) => [entity.entityId, entity.name, entity.areaId, entity.visibleByDefault])])).digest("hex").slice(0, 16),
    floors,
    areas,
    devices: registries.devices,
    entityRegistry: registries.entities,
    states,
    entities: mergedEntities,
    tree
  };
}

async function buildHaStructure(): Promise<HaStructure> {
  const now = Date.now();
  if (structureCache && now - structureCache.at < HA_STRUCTURE_CACHE_MS) {
    return structureCache.data;
  }
  if (structureRequest) {
    return structureRequest;
  }

  const generation = haCacheGeneration;
  structureRequest = buildHaStructureFresh()
    .then((data) => {
      if (generation === haCacheGeneration) { structureCache = { at: Date.now(), data }; }
      return data;
    })
    .finally(() => {
      structureRequest = null;
    });

  return structureRequest;
}

function getServiceForToggle(entityId: string, currentState?: string): { domain: string; service: string } | null {
  const domain = getDomain(entityId);
  if (["light", "switch", "fan", "input_boolean"].includes(domain)) {
    return { domain, service: currentState === "on" ? "turn_off" : "turn_on" };
  }
  if (domain === "cover") {
    return { domain, service: currentState === "open" ? "close_cover" : "open_cover" };
  }
  if (domain === "lock") {
    return { domain, service: currentState === "locked" ? "unlock" : "lock" };
  }
  if (domain === "button") {
    return { domain, service: "press" };
  }
  if (domain === "scene" || domain === "script") {
    return { domain, service: "turn_on" };
  }
  return null;
}

function buildPagePayload(panelId: string, pageId: string, structure: Awaited<ReturnType<typeof buildHaStructure>>) {
  const config = readPanelConfig();
  const panel = config.panels[panelId] || config.panels.default;
  let page = panel?.pages[pageId];

  if (!panel) {
    return { panelId, pageId, page: null, cards: [], entities: [] };
  }

  const requestedArea = structure.areas.find((entry) => entry.area_id === pageId);
  if (!page && requestedArea) {
    page = { id: pageId, title: requestedArea.name || pageId, areaId: pageId, enabledCards: [], enabledDevices: [], enabledEntities: [], hiddenEntities: [] };
  }
  // An obsolete room must never silently show the devices of a different room.
  if (!page) {
    return { panelId, pageId, panelName: panel.name, page: { id: pageId, title: "Raum nicht mehr verfügbar" }, cards: [], entities: [], roomAvailable: false };
  }
  const room = resolveHaRoom(structure.areas, pageId, page);
  if (page.areaId || requestedArea || (pageId === panel.defaultPage && !page.enabledEntities.length && !page.enabledDevices.length)) {
    if (!room.available) {
      return { panelId, pageId, panelName: panel.name, page: { ...page, title: room.title }, cards: [], entities: [], roomAvailable: false };
    }
    page = { ...page, title: room.title, areaId: room.areaId };
  }

  const entities = selectHaRoomEntities(structure.entities as Array<Record<string, any> & { entityId: string }>, page);

  return {
    panelId,
    pageId,
    panelName: panel.name,
    page,
    cards: page.enabledCards || [],
    entities,
    roomAvailable: true
  };
}

async function pressButton(entityId: string): Promise<void> {
  await callService("button", "press", { entity_id: entityId });
}

async function setSwitch(entityId: string, enabled: boolean): Promise<void> {
  await callService("switch", enabled ? "turn_on" : "turn_off", {
    entity_id: entityId
  });
}

async function getImageEntityBytes(entityId: string): Promise<{ contentType: string; data: Buffer } | null> {
  if (!isEntityId(entityId)) { return null; }
  try {
    const response = await ha.get(`/api/image_proxy/${entityId}`, {
      responseType: "arraybuffer",
      headers: {
        Accept: "image/*"
      }
    });

    const contentTypeHeader = response.headers["content-type"];
    const contentType = typeof contentTypeHeader === "string" ? contentTypeHeader : "image/jpeg";

    return {
      contentType,
      data: Buffer.from(response.data)
    };
  } catch (error) {
    console.error(`Fehler beim Holen des Bildes von ${entityId}: ${describeError(error)}`);
    return null;
  }
}

async function getCameraProxyBytes(
  cameraEntityId: string
): Promise<{ contentType: string; data: Buffer } | null> {
  if (!isEntityId(cameraEntityId)) { return null; }
  try {
    const response = await ha.get(`/api/camera_proxy/${cameraEntityId}`, {
      responseType: "arraybuffer",
      headers: {
        Accept: "image/*"
      }
    });

    const contentTypeHeader = response.headers["content-type"];
    const contentType = typeof contentTypeHeader === "string" ? contentTypeHeader : "image/jpeg";

    return {
      contentType,
      data: Buffer.from(response.data)
    };
  } catch (error) {
    return null;
  }
}

function isOn(state: string | undefined): boolean {
  return state === "on";
}

function getTorVisual(rawState: string | undefined): { mode: string; text: string } {
  if (!rawState) {
    return { mode: "unknown", text: "Status unbekannt" };
  }

  const state = rawState.toLowerCase();

  if (state === "zu" || state === "closed") {
    return { mode: "closed", text: "Tor geschlossen" };
  }

  if (state === "offen" || state === "open") {
    return { mode: "open", text: "Tor offen" };
  }

  if (
    state === "öffnet" ||
    state === "oeffnet" ||
    state === "fahrt auf" ||
    state === "fährt auf" ||
    state === "opening"
  ) {
    return { mode: "opening", text: "Tor öffnet" };
  }

  if (
    state === "schließt" ||
    state === "schliesst" ||
    state === "fahrt zu" ||
    state === "fährt zu" ||
    state === "closing"
  ) {
    return { mode: "closing", text: "Tor schließt" };
  }

  if (state === "teiloffen") {
    return { mode: "partial", text: "Tor teiloffen" };
  }

  if (state === "stopp" || state === "gestoppt" || state === "stopped") {
    return { mode: "stopped", text: "Tor gestoppt" };
  }

  return { mode: "unknown", text: rawState };
}


app.use(createHostGuard((process.env.ALLOWED_HOSTS || "").split(",")));
app.use(compression());
// Hörproben für den Adventskalender sind größer als die übliche Grenze.
app.use("/api/advent/admin/media", express.json({ limit: "1mb" }));
app.use(express.json());
const settingsAuth = createSettingsAuth(SETTINGS_PIN);
const panelFeatures = createPanelFeatures(path.join(path.dirname(getConfigPath()), "panel-features.json"));
const climateSyncBusy = new Set<string>();
const lightPresets=createLightPresets(path.join(path.dirname(getConfigPath()),"light-presets.json"));
const lightGroups=createLightGroupStore(path.join(path.dirname(getConfigPath()),"light-groups.json"));
type PanelEntityList=ReturnType<typeof projectPanelEntities>;
function currentLightGroups(projected:PanelEntityList){return planLightGroups(projected.filter(e=>e.domain==="light"),lightGroups.get());}
function withLightGroups(projected:PanelEntityList):PanelEntityList{return applyLightGroups(projected as any,currentLightGroups(projected)) as any;}
/** Sichtbare Lampen und Gruppen, wie das Panel sie sieht. */
async function panelLightContext(){
  const [structure,states]=await Promise.all([buildHaStructure(),getAllStates()]);
  const projected=projectPanelEntities(structure.entities,states),groups=currentLightGroups(projected);
  const lights=projected.filter(e=>e.domain==="light");
  function group(id:string){const g=groups.find(entry=>entry.id===id);if(!g){return null;}const members=lights.filter(e=>g.members.includes(e.entityId));return members.length?{group:g,members,entity:lightGroupEntity(g,members as any)}:null;}
  return {structure,lights,groups,group};
}
/** Nach Änderungen an der HA-Registry alles neu lesen (Namen, Räume). */
function invalidateRegistries(){registryGeneration++;registriesCache=null;invalidateHaCaches();}
async function updateHaEntityRegistry(entityId:string,changes:{name?:string|null;area_id?:string|null}){
  const registries=await getCachedRegistries();
  if(!registries.entities.some(e=>e.entity_id===entityId)){throw Object.assign(new Error("Diese Lampe hat in Home Assistant keine eindeutige ID und kann nur dort geändert werden."),{status:409});}
  await runHaCommand(HA_URL,HA_TOKEN,"config/entity_registry/update",{entity_id:entityId,...changes});
}
function lightAdminError(res:Response,error:unknown){const status=(error as any)?.status || 400;res.status(status).json({ok:false,message:error instanceof Error?error.message:"Änderung fehlgeschlagen."});}
app.use(settingsAuth.guard);
// Die iPad-Liste wird erst bei einer Anfrage gelesen; die Tablet-Verwaltung entsteht weiter unten.
registerAdventRoutes(app, path.dirname(getConfigPath()), process.env, () => tabletRegistry.list()
  .map((record) => ({ id: record.id, name: record.config.name || "Tablet", room: record.config.room || "", online: Date.now() - record.lastSeen < 90000,
    tile: !!record.config.home?.tiles.includes("advent"),
    sound: String((record as { panelStatus?: { sound?: string } }).panelStatus?.sound || "") })));
app.get(["/panel/", "/panel/index.html"], (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  let html = fs.readFileSync(path.join(__dirname, "../public/panel/index.html"), "utf8").replace("<head>", `<head><script>window.WallpanelBuild=${JSON.stringify(ASSET_VERSION)};</script>`);
  // Eigener Name für das Homescreen-Symbol der Verwaltung.
  if (req.query.verwaltung !== undefined) { html = html.replace('content="Zuhause"', 'content="Verwaltung"').replace("<title>Zuhause · Wallpanel</title>", "<title>Verwaltung · Wallpanel</title>"); }
  res.type("html").send(html);
});
// Eigene Verwaltungsansicht (PIN): meldet sich nicht als Wand-iPad an und bekommt keine Klingel.
app.get(["/verwaltung", "/optionen.html"], (_req, res) => { res.setHeader("Cache-Control", "no-store"); res.redirect(302, "/panel/?verwaltung=1"); });
// Die früheren Designs (Klassisch, Apple) gibt es nicht mehr: alte Adressen, Lesezeichen und Homescreen-Symbole führen zum Panel.
app.get(["/", "/index.html", "/start.html", "/raum.html", "/energie.html", "/klima.html", "/sicherheit.html", "/wetter.html"], (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.redirect(302, "/panel/");
});
// Dateien mit Versions-Parameter (?_build=<Hash>) ändern sich unter dieser Adresse nie: ein Update bringt neue Adressen.
// Der Browser behält sie dauerhaft und fragt gar nicht mehr nach, auch nicht für einen 304.
app.use((req: Request, res: Response, next: () => void) => {
  if (/^[0-9a-f]{12}$/.test(String(req.query._build || "")) && /\.(?:js|css)$/.test(req.path)) {
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  }
  next();
});
app.use(express.static(path.join(__dirname, "../public"), {
  cacheControl: false,
  setHeaders: (res) => {
    // Alles andere: no-cache statt no-store. Der Browser behält die Datei und fragt nur per ETag nach (304).
    if (!res.getHeader("Cache-Control")) { res.setHeader("Cache-Control", "no-cache"); }
  }
}));


app.get("/api/ha/states", async (_req: Request, res: Response) => {
  try {
    res.json(await getAllStates());
  } catch (error) {
    console.error(`Fehler beim Laden der HA-States: ${describeError(error)}`);
    res.status(500).json({ ok: false, message: "states unavailable" });
  }
});

app.get("/api/ha/structure", async (_req: Request, res: Response) => {
  try {
    res.json(await buildHaStructure());
  } catch (error) {
    console.error(`Fehler beim Laden der HA-Struktur: ${describeError(error)}`);
    res.status(500).json({ ok: false, message: "structure unavailable" });
  }
});

// Sollzustände der Szenen (ändern sich selten): eine Minute zwischenspeichern.
const sceneTargetCache = new Map<string, { at: number; targets: SceneTargets | null }>();
async function sceneTargets(entityId: string, states: Map<string, HaState>): Promise<SceneTargets | null> {
  const cached = sceneTargetCache.get(entityId);
  if (cached && Date.now() - cached.at < 60000) { return cached.targets; }
  const id = String(states.get(entityId)?.attributes?.id || "");
  let targets: SceneTargets | null = null;
  if (id) {
    try { targets = parseSceneTargets((await ha.get(`/api/config/scene/config/${encodeURIComponent(id)}`, { timeout: 5000 })).data); }
    catch (error) { console.warn(`Szene ${entityId}: Konfiguration nicht lesbar: ${describeError(error)}`); }
  }
  sceneTargetCache.set(entityId, { at: Date.now(), targets });
  return targets;
}
/** Je Paar „X“ / „X ENDE“: Kennung der Ende-Szene und ob X gerade aktiv ist. */
async function resolveScenePairs(states: HaState[]): Promise<Map<string, { end: string; active: boolean }>> {
  const map = new Map(states.map((state) => [state.entity_id, state]));
  const result = new Map<string, { end: string; active: boolean }>();
  await Promise.all(findScenePairs(states).map(async (pair) => {
    const [base, end] = await Promise.all([sceneTargets(pair.base, map), sceneTargets(pair.end, map)]);
    result.set(pair.base, { end: pair.end, active: isSceneActive(pair, map, base, end) });
  }));
  return result;
}

app.get("/api/panel/state", async (req, res) => {
  try {
    const [structure, states] = await Promise.all([buildHaStructure(), getAllStates()]);
    res.setHeader("Cache-Control", "no-store");
    panelFeatures.observe(structure.entities);
    const pairs = await resolveScenePairs(states);
    const endScenes = new Set(Array.from(pairs.values(), (pair) => pair.end));
    const payload = { revision: structure.structureRevision, areas: structure.areas, floors: structure.floors,
      entities: withLightGroups(projectPanelEntities(structure.entities, states)).filter(entity => req.query.compact !== "1" || ["light","climate","media_player","switch","input_boolean","scene"].includes(entity.domain) || entity.deviceClass === "battery" || req.query.view === "security" && entity.domain === "binary_sensor" && ["motion","occupancy","presence","door","window","opening","garage_door","smoke","gas","carbon_monoxide","moisture","safety"].includes(entity.deviceClass)).filter(entity => !endScenes.has(entity.entityId)).map(entity => pairs.has(entity.entityId) ? { ...entity, scenePair: pairs.get(entity.entityId) } : entity), roomReadings: roomReadings(structure.entities), inbox: panelFeatures.list(), heating: houseSettings.get().heating };
    // Unverändert seit der letzten Abfrage des Tablets (?since=<Kennung>): nur eine Zeile statt der ganzen Liste senden.
    const body = JSON.stringify(payload);
    const etag = crypto.createHash("sha1").update(body).digest("hex").slice(0, 16);
    if (req.query.since === etag) { res.json({ unchanged: true }); return; }
    res.type("json").send(`${body.slice(0, -1)},"etag":"${etag}"}`);
  } catch { res.status(502).json({ ok: false, message: "Home Assistant nicht erreichbar" }); }
});

app.get("/api/panel/energy", async (_req,res) => {
  try {
    const [structure,states]=await Promise.all([buildHaStructure(),getAllStates()]);
    const devices=projectPanelEntities(structure.entities,states).filter(entity => ["sensor","binary_sensor"].includes(entity.domain) && ["battery","power","energy","voltage","current"].includes(entity.deviceClass));
    const energy=await buildEnergySummary(new Map(states.map(state=>[state.entity_id,state])));
    const utilities=await buildUtilities(new Map(states.map(state=>[state.entity_id,state])));
    const meters=await describeMeters(new Map(states.map(state=>[state.entity_id,state]))).catch(error=>{console.warn(`Zähler-Aktionen nicht lesbar: ${describeError(error)}`);return {};});
    res.setHeader("Cache-Control","no-store");res.json({energy:{...energy,utilities},devices,meters});
  } catch { res.status(502).json({ok:false,message:"Energiedaten aus Home Assistant nicht erreichbar."}); }
});

/** Zählerstand von Hand setzen: ruft die passende ESPHome-Aktion mit dem eingegebenen Wert auf. */
app.post("/api/meters/:kind", async (req: Request, res: Response) => {
  const kind = String(req.params.kind) as MeterKind;
  const value = parseMeterValue(req.body?.value);
  if ((kind !== "gas" && kind !== "water") || value === null) { res.status(400).json({ ok: false, message: "Ungültiger Zählerstand." }); return; }
  const label = kind === "gas" ? "Gaszähler" : "Wasserzähler";
  try {
    const action = (await getMeterActions())[kind];
    if (!action) { res.status(409).json({ ok: false, message: "Dafür gibt es keine Aktion in Home Assistant." }); return; }
    if (kind === "water") { waterWatch.manualChange(Date.now()); }
    await callService(action.domain, action.service, { [action.field]: value });
    utilityCache = null;
    logActivity("system", `${label} auf ${value} gesetzt`, true);
    res.json({ ok: true });
  } catch (error) {
    console.error(`${label} konnte nicht gesetzt werden: ${describeError(error)}`);
    logActivity("system", `${label} setzen`, false, describeError(error));
    res.status(500).json({ ok: false, message: "Der Zählerstand wurde nicht übernommen." });
  }
});

app.get("/api/panel/inbox", (_req, res) => { res.setHeader("Cache-Control","no-store"); res.json({ items:panelFeatures.list() }); });
app.post("/api/panel/inbox/action", (req,res) => {
  try { panelFeatures.action(String(req.body?.id),String(req.body?.action)); res.json({ok:true,items:panelFeatures.list()}); }
  catch { res.status(400).json({ok:false,message:"Hinweis konnte nicht geändert werden."}); }
});
/** Hausübersicht: alles, was in den sichtbaren Räumen gerade an oder offen ist. */
async function loadHouseOverview() {
  const [structure, states] = await Promise.all([buildHaStructure(), getAllStates()]);
  const water = houseSettings.get().water, now = Date.now();
  return {
    ...buildHouseOverview(projectPanelEntities(structure.entities, states), structure.areas),
    water: { available: Boolean(findFlowSensor(states, "water") || findWaterMeter(states)), enabled: water.enabled, limitMinutes: water.minutes, ...waterWatch.status(now) }
  };
}
app.get("/api/panel/house", async (_req, res) => {
  try { res.setHeader("Cache-Control", "no-store"); res.json(await loadHouseOverview()); }
  catch (error) { console.warn(`Hausübersicht nicht lesbar: ${describeError(error)}`); res.status(502).json({ ok: false, message: "Home Assistant nicht erreichbar." }); }
});

/** Sammelaktionen. Das Tablet nennt nur die Aktion (und die Temperatur); die Geräte bestimmt der Server. */
let houseBusy = false;
app.post("/api/panel/house", async (req: Request, res: Response) => {
  const action = String(req.body?.action || "");
  const temperature = parseHouseTemperature(req.body?.temperature);
  // „Wir gehen“ fasst die drei Aktionen zusammen; welche Teile gewünscht sind, wählt das Tablet.
  const parts: string[] = action === "leave" ? (Array.isArray(req.body?.parts) ? ["lights-off", "media-pause", "heating"].filter((part) => req.body.parts.includes(part)) : [])
    : ["lights-off", "heating", "media-pause"].includes(action) ? [action] : [];
  if (!parts.length || parts.includes("heating") && temperature === null) {
    res.status(400).json({ ok: false, message: "Ungültige Aktion." }); return;
  }
  if (houseBusy) { res.status(409).json({ ok: false, message: "Eine Sammelaktion läuft bereits." }); return; }
  houseBusy = true;
  try {
    invalidateHaCaches();
    const overview = await loadHouseOverview();
    const calls = parts.flatMap((part) => part === "lights-off" ? [{ domain: "light", service: "turn_off", ids: overview.lights.map((entry) => entry.id), data: {} }]
      : part === "media-pause" ? [{ domain: "media_player", service: "media_pause", ids: overview.playing.map((entry) => entry.id), data: {} }]
      // „Wir gehen“ senkt nur ab: Was schon kühler eingestellt ist, bleibt so.
      : planHouseHeating(overview.climates.filter((entry) => !climateSyncBusy.has(entry.id)), temperature as number, action === "leave")
        .map((plan) => ({ domain: "climate", service: "set_temperature", ids: plan.ids, data: { temperature: plan.temperature } })));
    let count = 0, failed = 0;
    for (const call of calls) {
      if (!call.ids.length) { continue; }
      // Scheitert der Sammelaufruf, einzeln versuchen: ein totes Gerät soll die anderen nicht blockieren.
      try { await callService(call.domain, call.service, { ...call.data, entity_id: call.ids }); count += call.ids.length; }
      catch {
        for (const id of call.ids) {
          try { await callService(call.domain, call.service, { ...call.data, entity_id: id }); count++; }
          catch (error) { failed++; console.warn(`Sammelaktion ${action}: ${id} ohne Antwort (${describeError(error)})`); }
        }
      }
    }
    invalidateHaCaches();
    const label = action === "leave" ? "Wir gehen" : action === "lights-off" ? "Alle Lampen aus" : action === "media-pause" ? "Musik überall pausiert" : `Alle Heizungen auf ${temperature} °C`;
    logActivity("system", `${label} (${count} Geräte)`, !failed, failed ? `${failed} ohne Antwort` : undefined);
    res.json({ ok: true, count, failed });
  } catch (error) {
    console.error(`Sammelaktion fehlgeschlagen (${action}): ${describeError(error)}`);
    res.status(502).json({ ok: false, message: "Die Aktion konnte nicht ausgeführt werden." });
  } finally { houseBusy = false; }
});

/** „Ich gieße gerade“: Wasser-Wächter für eine Weile still stellen. */
app.post("/api/panel/water-pause", (req: Request, res: Response) => {
  const minutes = Number(req.body?.minutes);
  if (![0, 120].includes(minutes)) { res.status(400).json({ ok: false, message: "Ungültige Dauer." }); return; }
  waterWatch.pause(minutes ? Date.now() + minutes * 60000 : 0);
  logActivity("system", minutes ? "Wasser-Wächter 2 Stunden still" : "Wasser-Wächter wieder aktiv", true);
  res.json({ ok: true });
});

// ── Verbrauchs-Timer: Start/Stopp merkt die Zählerstände (Wasser, Strom, Gas), der Verlauf bleibt auf dem Server ──
const usageTimer = createUsageTimerStore(path.join(path.dirname(getConfigPath()), "usage-timer.json"));
let usageBusy = false;
/** Nur Namen aus der Personenliste (Verwaltung) sind erlaubt; alles andere wird zum automatischen „Timer N“. */
const personName = (value: unknown): string => { const name = typeof value === "string" ? value : ""; return houseSettings.get().timer.people.includes(name) ? name : ""; };
async function readUsageTotals(): Promise<Reading> {
  const [{ sources }, stateMap] = await Promise.all([loadUtilityData(), getStateMap()]);
  return readTotals(sources, (id) => stateMap.get(id));
}
async function usageSnapshot() {
  const reading = await readUsageTotals(), state = usageTimer.get(), now = Date.now();
  return {
    now,
    available: { water: reading.water !== null, power: reading.power !== null, gas: reading.gas !== null },
    gasUnit: reading.gasUnit,
    running: state.running ? { startedAt: state.running.startedAt, label: state.running.label, ...usageSince(state.running, reading, now) } : null,
    people: houseSettings.get().timer.people,
    nextNumber: state.counter + 1,
    history: state.history
  };
}
const usageFail = (res: Response, error: unknown) => { console.warn(`Verbrauchs-Timer: ${describeError(error)}`); res.status(502).json({ ok: false, message: "Die Zählerstände sind gerade nicht lesbar." }); };
app.get("/api/panel/usage-timer", async (_req: Request, res: Response) => {
  try { res.setHeader("Cache-Control", "no-store"); res.json(await usageSnapshot()); } catch (error) { usageFail(res, error); }
});
app.post("/api/panel/usage-timer/:action", async (req: Request, res: Response) => {
  const action = String(req.params.action), id = typeof req.body?.id === "string" ? req.body.id : "";
  if (!["start", "stop", "label", "delete"].includes(action) || (["label", "delete"].includes(action) && !/^[a-f0-9]{6,32}$/.test(id))) { res.status(400).json({ ok: false, message: "Ungültige Anfrage." }); return; }
  if (usageBusy) { res.status(429).json({ ok: false, message: "Einen Moment bitte." }); return; }
  usageBusy = true;
  try {
    if (action === "start" || action === "stop") {
      const reading = await readUsageTotals(), now = Date.now();
      if (action === "start") { usageTimer.start(now, reading, personName(req.body?.label)); logActivity("system", "Verbrauchs-Timer gestartet", true); }
      else { const result = usageTimer.stop(now, reading); logActivity("system", result.entry ? "Verbrauchs-Timer gestoppt" : "Verbrauchs-Timer verworfen (zu kurz)", true); }
    } else if (action === "label") { usageTimer.relabel(id, personName(req.body?.label)); }
    else { usageTimer.remove(id); }
    res.setHeader("Cache-Control", "no-store"); res.json({ ok: true, ...(await usageSnapshot()) });
  } catch (error) { usageFail(res, error); }
  finally { usageBusy = false; }
});

/** Licht-Zeiten: Hilfswerte aus HA lesen und ändern (feste Liste, siehe licht-zeiten.ts). */
let lichtBusy = false;
app.get("/api/panel/licht-zeiten", async (_req: Request, res: Response) => {
  try {
    const map = await getStateMap();
    res.setHeader("Cache-Control", "no-store");
    res.json(lichtSnapshot((id) => map.get(id), Date.now()));
  } catch (error) {
    console.warn(`Licht-Zeiten: ${describeError(error)}`);
    res.status(502).json({ ok: false, message: "Home Assistant ist gerade nicht erreichbar." });
  }
});
app.post("/api/panel/licht-zeiten/:bereich", async (req: Request, res: Response) => {
  if (lichtBusy) { res.status(429).json({ ok: false, message: "Einen Moment bitte." }); return; }
  lichtBusy = true;
  try {
    const map = await getStateMap({ force: true });
    const get = (id: string) => map.get(id);
    const change = lichtPruefe(req.params.bereich, req.body?.feld, req.body?.wert, get);
    if (typeof change === "string") { res.status(400).json({ ok: false, message: change }); return; }
    await callService(change.domain, change.service, change.data);
    logActivity("system", `Licht-Zeiten: ${String(req.params.bereich)} ${String(req.body?.feld)} geändert`, true);
    res.setHeader("Cache-Control", "no-store");
    const neu = await getStateMap({ force: true });
    res.json({ ok: true, ...lichtSnapshot((id) => neu.get(id), Date.now()) });
  } catch (error) {
    console.warn(`Licht-Zeiten: ${describeError(error)}`);
    res.status(502).json({ ok: false, message: "Die Änderung konnte nicht gespeichert werden." });
  } finally { lichtBusy = false; }
});

app.get("/api/house-settings", async (_req: Request, res: Response) => {
  let appliances: Array<{ id: string; name: string }> = [];
  try {
    const [states, registries] = await Promise.all([getAllStates(), getCachedRegistries()]);
    appliances = buildAppliances(states, registries.devices, registries.entities).map((entry) => ({ id: entry.id, name: entry.name }));
  } catch (error) { console.warn(`Hausgeräte für die Einstellungen nicht lesbar: ${describeError(error)}`); }
  res.setHeader("Cache-Control", "no-store");
  res.json({ settings: houseSettings.get(), appliances, waterMinutes: WATER_MINUTES,
    tablets: tabletRegistry.list().map((record) => ({ id: record.id, name: record.config.name || "Tablet" })) });
});
app.post("/api/house-settings", (req: Request, res: Response) => {
  try { res.json({ ok: true, settings: houseSettings.update(req.body) }); }
  catch (error) { console.error(`Haus-Einstellungen nicht gespeichert: ${describeError(error)}`); res.status(500).json({ ok: false, message: "Speichern fehlgeschlagen." }); }
});

app.get("/api/doorbell/history", (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ rings: doorbellHistory.list() });
});
app.get("/api/doorbell/history/:id/image", (req: Request, res: Response) => {
  const image = doorbellHistory.image(String(req.params.id));
  if (!image) { res.status(404).json({ ok: false, message: "Kein Bild." }); return; }
  res.setHeader("Content-Type", image.contentType);
  res.setHeader("Cache-Control", "private, max-age=30");
  res.send(fs.readFileSync(image.path));
});
app.delete("/api/doorbell/history/:id", (req: Request, res: Response) => {
  if (!doorbellHistory.remove(String(req.params.id))) { res.status(404).json({ ok: false, message: "Eintrag nicht gefunden." }); return; }
  res.json({ ok: true });
});
app.delete("/api/doorbell/history", (_req: Request, res: Response) => { res.json({ ok: true, removed: doorbellHistory.clear() }); });

app.post("/api/panel/climate-sync", async (req,res) => {
  const source=String(req.body?.source || "");
  let locked:string[]=[];
  try {
    invalidateHaCaches();
    const structure=await buildHaStructure();
    const {plans,skipped}=planClimateSync(structure.entities,source);
    const candidates=[source,...plans.map(p=>p.id)];
    if(candidates.some(id=>climateSyncBusy.has(id))) { res.status(409).json({ok:false,message:"Heizungen werden bereits synchronisiert."});return; }
    locked=candidates;
    locked.forEach(id=>climateSyncBusy.add(id));
    const results=[];
    for(const plan of plans) {
      try {
        await callService("climate","set_hvac_mode",{entity_id:plan.id,hvac_mode:plan.mode});
        if(plan.temperature !== undefined) { await callService("climate","set_temperature",{entity_id:plan.id,temperature:plan.temperature}); }
        results.push({...plan,ok:true});
      } catch { results.push({...plan,ok:false}); }
    }
    invalidateHaCaches();
    res.json({ok:true,results,skipped});
  } catch(error) { res.status(400).json({ok:false,message:error instanceof Error?error.message:"Synchronisieren fehlgeschlagen."}); }
  finally { locked.forEach(id=>climateSyncBusy.delete(id)); }
});

app.get("/api/panel-config", (_req: Request, res: Response) => {
  res.json({ configPath: getConfigPath(), config: readPanelConfig() });
});

app.post("/api/panel-config", (req: Request, res: Response) => {
  try {
    writePanelConfig(req.body);
    invalidateHaCaches();
    res.json({ ok: true, configPath: getConfigPath() });
  } catch (error) {
    console.error("Fehler beim Speichern der Panel-Konfiguration:", error);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/settings/unlock", settingsAuth.unlock);
app.get("/api/settings/session", settingsAuth.status);

app.get("/api/page/:panelId/:pageId", async (req: Request, res: Response) => {
  try {
    const structure = await buildHaStructure();
    res.json(buildPagePayload(String(req.params.panelId), String(req.params.pageId), structure));
  } catch (error) {
    console.error(`Fehler beim Laden der dynamischen Seite: ${describeError(error)}`);
    res.status(500).json({ ok: false });
  }
});

app.get("/api/energy", async (_req: Request, res: Response) => {
  try {
    const stateMap = await getStateMap();
    res.json({ ...(await buildEnergySummary(stateMap)), utilities: await buildUtilities(stateMap) });
  } catch (error) {
    console.error(`Fehler beim Laden der Energiedaten: ${describeError(error)}`);
    res.status(500).json({ ok: false, message: "energy unavailable" });
  }
});

app.get("/api/wetterstation", async (_req: Request, res: Response) => {
  try {
    res.json(await buildWeatherStationSummary(await getStateMap()));
  } catch (error) {
    console.error(`Fehler beim Laden der Wetterstationsdaten: ${describeError(error)}`);
    res.status(500).json({ ok: false, message: "weather station unavailable" });
  }
});

app.get("/api/wassertank", async (_req: Request, res: Response) => {
  try {
    res.json(buildWaterTankSummary(await getStateMap()));
  } catch (error) {
    console.error(`Fehler beim Laden der Wassertankdaten: ${describeError(error)}`);
    res.status(500).json({ ok: false, message: "water tank unavailable" });
  }
});

app.get("/api/camera-snapshot/:entityId", async (req: Request, res: Response) => {
  const entityId = decodeURIComponent(String(req.params.entityId || ""));
  const image = await getCameraProxyBytes(entityId);
  if (!image) {
    res.status(404).json({ ok: false, message: "snapshot not found" });
    return;
  }
  res.setHeader("Content-Type", image.contentType);
  res.setHeader("Cache-Control", "no-store");
  res.send(image.data);
});

app.post("/api/entity/:entityId/toggle", async (req: Request, res: Response) => {
  try {
    const entityId = decodeURIComponent(String(req.params.entityId || ""));
    const state = await getEntity(entityId);
    const action = getServiceForToggle(entityId, state?.state);
    if (!action) {
      res.status(400).json({ ok: false, message: "entity not toggleable" });
      return;
    }
    await callService(action.domain, action.service, { entity_id: entityId });
    res.json({ ok: true, domain: action.domain, service: action.service });
  } catch (error) {
    console.error(`Fehler beim Toggeln der Entität: ${describeError(error)}`);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/entity/:entityId/service", async (req: Request, res: Response) => {
  try {
    const entityId = decodeURIComponent(String(req.params.entityId || ""));
    const domain = getDomain(entityId);
    const service = String(req.body?.service || "");
    if (climateSyncBusy.has(entityId)) { res.status(409).json({ok:false,message:"Heizung wird synchronisiert."}); return; }
    const data = req.body?.data && typeof req.body.data === "object" ? req.body.data : {};
    if (isLightGroupId(entityId)) {
      const group = (await panelLightContext()).group(entityId);
      if (!group) { res.status(404).json({ ok: false, message: "Gruppe nicht gefunden." }); return; }
      let groupData: Record<string, unknown>;
      try { groupData = validateEntityService(group.members[0].entityId, service, data); }
      catch (error) { res.status(400).json({ ok: false, message: String(error) }); return; }
      const colored = ["hs_color","rgb_color","color_temp_kelvin"].some(key => groupData[key] !== undefined);
      const fits = group.members.filter(m => { if (!colored) { return true; } try { validateLightColor(groupData, (m.attributes || {}) as Record<string,any>); return true; } catch { return false; } }).map(m => m.entityId);
      if (!fits.length) { res.status(400).json({ ok: false, message: "Keine Lampe der Gruppe unterstützt diese Farbe." }); return; }
      await callService("light", service, { ...groupData, entity_id: fits });
      const rest = group.members.map(m => m.entityId).filter(id => !fits.includes(id));
      if (rest.length && service === "turn_on") { await callService("light", "turn_on", { entity_id: rest }); }
      res.json({ ok: true });
      return;
    }
    if (!service) {
      res.status(400).json({ ok: false, message: "service missing" });
      return;
    }
    let validated: Record<string, unknown>;
    try { validated = validateEntityService(entityId, service, data); }
    catch (error) { res.status(400).json({ ok: false, message: String(error) }); return; }
    if(domain === "light" && ["hs_color","rgb_color","color_temp_kelvin"].some(key=>validated[key]!==undefined)){
      const structure=await buildHaStructure();const light=structure.entities.find(e=>e.entityId===entityId&&e.visibleByDefault&&!e.haHidden);if(!light){throw new Error("Lampe nicht verfügbar.");}validateLightColor(validated,(light.attributes || {}) as Record<string,any>);
    }
    if(domain === "climate") { climateSyncBusy.add(entityId); }
    let target: string = entityId;
    if (domain === "media_player") {
      // Läuft die Musik direkt über AirPlay, geht der Befehl an diesen Eintrag statt an Music Assistant.
      const structure = await buildHaStructure();
      const player: any = structure.entities.find(e => e.entityId === entityId);
      const states = new Map<string, { entity_id: string; state: string; attributes?: Record<string, any> }>(
        structure.entities.map((e: any) => [String(e.entityId), { entity_id: String(e.entityId), state: String(e.state), attributes: e.attributes }]));
      const own = states.get(entityId);
      const sibling = player && own ? activeSibling(player, own, states) : null;
      if (sibling) { target = sibling.entity_id; }
    }
    try { await callService(domain, service, { ...validated, entity_id: target }); }
    finally { if(domain === "climate") { climateSyncBusy.delete(entityId); } }
    res.json({ ok: true });
  } catch (error) {
    const reason = axios.isAxiosError(error) ? String((error.response?.data as { message?: unknown } | undefined)?.message || "").slice(0, 200) : "";
    console.error(`Fehler beim Service-Aufruf: ${describeError(error)}${reason ? ` (${reason})` : ""}`);
    // Nicht jeder Lautsprecher kann spulen: klare Meldung statt „500“.
    if (req.body?.service === "media_seek") { res.status(502).json({ ok: false, message: "Dieses Gerät kann gerade nicht spulen." }); return; }
    res.status(500).json({ ok: false });
  }
});

// Read Music Assistant playlists using the same integration instance as the player.
app.get("/api/music/:entityId/playlists", async (req: Request, res: Response) => {
  try {
    const entityId = String(req.params.entityId);
    const query = String(req.query.q || "").trim();
    const offset = Number(req.query.offset || 0);
    if (!/^media_player\.[a-z0-9_]+$/.test(entityId) || query.length > 200 || !Number.isInteger(offset) || offset < 0 || offset > 10000) {
      res.status(400).json({ ok: false }); return;
    }
    const registry = await getCachedRegistries();
    const player = registry.entities.find((entry) => entry.entity_id === entityId && entry.platform === "music_assistant" && !entry.disabled_by && !entry.hidden_by);
    if (!player?.config_entry_id) { res.status(409).json({ ok: false, message: "Für dieses Gerät ist keine Music-Assistant-Bibliothek verfügbar." }); return; }
    const response = await ha.post(`/api/services/music_assistant/${query ? "search" : "get_library"}?return_response`, query
      ? { config_entry_id: player.config_entry_id, name: query, media_type: ["playlist"], limit: 20 }
      : { config_entry_id: player.config_entry_id, media_type: "playlist", limit: 20, offset });
    const result = response.data?.service_response;
    const items = query ? result?.playlists : result?.items;
    if (!Array.isArray(items)) { throw new Error("Keine Playlist-Antwort von Music Assistant"); }
    res.json({ nextOffset:offset+items.length, items: items.filter((item: any) => validPlaylistUri(item.uri)).slice(0, 20).map((item: any) => ({ uri: item.uri, name: String(item.name || "Ohne Titel").slice(0, 240), source: /apple_music/i.test(String(item.uri)+String(item.provider)+JSON.stringify(item.provider_mappings || []))?"Apple Music":"Bibliothek" })), more: !query && items.length === 20 });
  } catch (error) {
    console.error(`Musikbibliothek nicht verfügbar: ${describeError(error)}`);
    res.status(502).json({ ok: false, message: "Musikbibliothek nicht verfügbar." });
  }
});

app.post("/api/music/:entityId/play", async (req: Request, res: Response) => {
  try {
    const entityId = String(req.params.entityId);
    if (!/^media_player\.[a-z0-9_]+$/.test(entityId) || !validPlaylistUri(req.body?.uri)) { res.status(400).json({ ok: false }); return; }
    const structure = await buildHaStructure();
    const player = structure.entities.find((entry: any) => entry.entityId === entityId && entry.musicAssistant && entry.visibleByDefault);
    if (!player) { res.status(404).json({ ok: false }); return; }
    await callService("music_assistant", "play_media", { entity_id: entityId, media_id: req.body.uri, media_type: "playlist", enqueue: "replace" });
    res.json({ ok: true });
  } catch (error) {
    console.error(`Musikwiedergabe fehlgeschlagen: ${describeError(error)}`);
    res.status(502).json({ ok: false });
  }
});

app.post("/api/music/:entityId/radio",async(req,res)=>{
  try {
    const id=String(req.params.entityId),station=RADIO_STATIONS.find(s=>s.id===req.body?.station);
    if(!/^media_player\.[a-z0-9_]+$/.test(id)||!station){res.status(400).json({ok:false,message:"Ungültiger Sender."});return;}
    const structure=await buildHaStructure(),player=structure.entities.find(e=>e.entityId===id&&e.musicAssistant&&e.visibleByDefault&&!e.haHidden);
    if(!player||["unknown","unavailable"].includes(String(player.state))){res.status(409).json({ok:false,message:"Kein erreichbarer Music-Assistant-Lautsprecher."});return;}
    await callService("music_assistant","play_media",{entity_id:id,media_id:station.url,media_type:"radio",enqueue:"replace"});res.json({ok:true});
  }catch{res.status(502).json({ok:false,message:"Radio konnte nicht gestartet werden."});}
});
async function presetLight(id:string):Promise<{attributes:Record<string,any>}|null>{
  if(isLightGroupId(id)){const g=(await panelLightContext()).group(id);return g?{attributes:g.entity.attributes}:null;}
  const structure=await buildHaStructure();const light=structure.entities.find(e=>e.entityId===id&&e.domain==="light"&&e.visibleByDefault&&!e.haHidden);return light?{attributes:(light.attributes || {}) as Record<string,any>}:null;
}
// Lampe umbenennen/verschieben wirkt direkt in Home Assistant (Entity-Registry); Gruppen nur im Wallpanel.
app.post("/api/lights/:id/rename",async(req,res)=>{
  try{
    const id=String(req.params.id),name=String(req.body?.name ?? "").replace(/\s+/g," ").trim().slice(0,60),ctx=await panelLightContext();
    if(!name){throw new Error("Bitte einen Namen eingeben.");}
    if(isLightGroupId(id)){
      const g=ctx.group(id);if(!g){res.status(404).json({ok:false,message:"Gruppe nicht gefunden."});return;}
      const saved=lightGroups.save({id:g.group.auto?undefined:g.group.id,name,room:g.group.room,members:g.group.members,replaces:g.group.auto?g.group.id:undefined},new Set(ctx.lights.map(l=>l.entityId)));
      res.json({ok:true,id:saved.id});return;
    }
    if(!ctx.lights.some(l=>l.entityId===id)){res.status(404).json({ok:false,message:"Lampe nicht gefunden."});return;}
    await updateHaEntityRegistry(id,{name});
    invalidateRegistries();res.json({ok:true,id});
  }catch(error){lightAdminError(res,error);}
});
app.post("/api/lights/:id/room",async(req,res)=>{
  try{
    const id=String(req.params.id),areaId=String(req.body?.areaId || ""),registries=await getCachedRegistries(),area=registries.areas.find(a=>a.area_id===areaId);
    if(!area || !isWallpanelAreaVisible(area)){throw new Error("Unbekannter Raum.");}
    const ctx=await panelLightContext(),group=isLightGroupId(id)?ctx.group(id):null;
    const targets=group?group.group.members:ctx.lights.some(l=>l.entityId===id)?[id]:[];
    if(!targets.length){res.status(404).json({ok:false,message:"Lampe nicht gefunden."});return;}
    for(const target of targets){await updateHaEntityRegistry(target,{area_id:areaId});}
    if(group&&!group.group.auto){lightGroups.setRoom(id,areaId);}
    invalidateRegistries();res.json({ok:true});
  }catch(error){invalidateRegistries();lightAdminError(res,error);}
});
app.get("/api/light-groups",(_req,res)=>{res.setHeader("Cache-Control","no-store");res.json({autoGroup:lightGroups.get().autoGroup});});
app.post("/api/light-groups",async(req,res)=>{
  try{
    const type=String(req.body?.type || "");
    if(type==="auto"){lightGroups.setAutoGroup(req.body?.enabled===true);res.json({ok:true});return;}
    if(type==="remove"){lightGroups.remove(String(req.body?.id || ""));res.json({ok:true});return;}
    if(type!=="save"){throw new Error("Ungültige Aktion.");}
    const ctx=await panelLightContext(),members=Array.isArray(req.body?.members)?req.body.members.map(String):[];
    const existing=req.body?.id?ctx.group(String(req.body.id)):null;
    const first=ctx.lights.find(l=>l.entityId===members[0]);
    const saved=lightGroups.save({id:existing&&!existing.group.auto?existing.group.id:undefined,replaces:existing&&existing.group.auto?existing.group.id:undefined,name:req.body?.name || existing?.group.name,room:existing?existing.group.room:first?.areaId || null,members},new Set(ctx.lights.map(l=>l.entityId)));
    res.json({ok:true,id:saved.id});
  }catch(error){lightAdminError(res,error);}
});
app.get("/api/light-presets/:entityId",async(req,res)=>{
  try{const id=String(req.params.entityId),light=await presetLight(id);if(!light){res.status(404).json({ok:false});return;}res.setHeader("Cache-Control","no-store");res.json({presets:lightPresets.list(id,(light.attributes || {}) as Record<string,any>)});}catch{res.status(502).json({ok:false,message:"Vorauswahlen nicht verfügbar."});}
});
app.post("/api/light-presets/:entityId",async(req,res)=>{
  try{const id=String(req.params.entityId),light=await presetLight(id);if(!light){res.status(404).json({ok:false});return;}res.json({ok:true,presets:lightPresets.change(id,req.body,(light.attributes || {}) as Record<string,any>)});}catch(e){res.status(400).json({ok:false,message:e instanceof Error?e.message:"Vorauswahl konnte nicht gespeichert werden."});}
});

const ARTWORK_CACHE_MAX_BYTES = 32 * 1024 * 1024;
let artworkCacheBytes = 0;
const artworkCache = new Map<string, { at: number; key: string; type: string; bytes: Buffer }>();
app.get("/api/media-artwork/:entityId", async (req: Request, res: Response) => {
  const id = String(req.params.entityId);
  if (!/^media_player\.[a-z0-9_]+$/.test(id)) { res.status(400).end(); return; }
  try {
    const state = (await getStateMap()).get(id);
    if (!state?.attributes?.entity_picture) { res.status(404).end(); return; }
    const key = String(state.attributes.entity_picture) + String(state.attributes.media_title || "");
    let cached = artworkCache.get(id);
    if (!cached || cached.key !== key || Date.now() - cached.at > 60000) {
      const response = await ha.get(`/api/media_player_proxy/${id}`, { responseType: "arraybuffer", timeout: 6000, maxContentLength: 8 * 1024 * 1024 });
      const type = String(response.headers["content-type"] || "image/jpeg");
      if (!type.startsWith("image/")) { res.status(502).end(); return; }
      cached = { at: Date.now(), key, type, bytes: Buffer.from(response.data) };
      const previous = artworkCache.get(id);
      if (previous) { artworkCacheBytes -= previous.bytes.length; artworkCache.delete(id); }
      while (artworkCache.size && (artworkCache.size >= 40 || artworkCacheBytes + cached.bytes.length > ARTWORK_CACHE_MAX_BYTES)) {
        const oldest = artworkCache.keys().next().value!;
        artworkCacheBytes -= artworkCache.get(oldest)!.bytes.length;
        artworkCache.delete(oldest);
      }
      artworkCache.set(id, cached); artworkCacheBytes += cached.bytes.length;
    }
    artworkCache.delete(id); artworkCache.set(id, cached);
    res.setHeader("Content-Type", cached.type); res.setHeader("Cache-Control", "private, max-age=60"); res.send(cached.bytes);
  } catch { res.status(404).end(); }
});

app.get("/api/camera-image/:entityId", async (req: Request, res: Response) => {
  const rawEntityId = req.params.entityId;
  const entityId = Array.isArray(rawEntityId)
    ? decodeURIComponent(rawEntityId[0])
    : decodeURIComponent(rawEntityId ?? "");
  const image = await getImageEntityBytes(entityId);

  if (!image) {
    res.status(404).json({ ok: false, message: "image not found" });
    return;
  }

  res.setHeader("Content-Type", image.contentType);
  // Mit ?v=<Event-Zeitstempel> ist die URL pro Event eindeutig und darf gecacht werden.
  res.setHeader("Cache-Control", req.query.v ? "private, max-age=86400" : "no-store");
  res.send(image.data);
});

app.get("/api/camera-live/:entityId", (req: Request, res: Response) => {
  const rawEntityId = req.params.entityId;
  const entityId = Array.isArray(rawEntityId)
    ? decodeURIComponent(rawEntityId[0])
    : decodeURIComponent(rawEntityId ?? "");
  const fallbackImageParam = req.query.fallbackImage;
  const fallbackImageEntityId =
    typeof fallbackImageParam === "string" && fallbackImageParam.length > 0
      ? decodeURIComponent(fallbackImageParam)
      : "";
  const target = `/api/camera-stream/${encodeURIComponent(entityId)}${fallbackImageEntityId ? `?fallbackImage=${encodeURIComponent(fallbackImageEntityId)}` : ""}`;
  res.redirect(302, target);
});

app.get("/api/camera-stream/:entityId", async (req: Request, res: Response) => {
  let abandoned = false;
  const streamAbort = new AbortController();
  res.on("close", () => { abandoned = true; streamAbort.abort(); });
  const strictLive = req.query.liveOnly === "1";
  const rawEntityId = req.params.entityId;
  const entityId = Array.isArray(rawEntityId)
    ? decodeURIComponent(rawEntityId[0])
    : decodeURIComponent(rawEntityId ?? "");
  const fallbackImageParam = req.query.fallbackImage;
  const fallbackImageEntityId =
    typeof fallbackImageParam === "string" && fallbackImageParam.length > 0
      ? decodeURIComponent(fallbackImageParam)
      : "";
  if (!isEntityId(entityId) || (fallbackImageEntityId && !isEntityId(fallbackImageEntityId))) {
    res.status(400).json({ ok: false, message: "invalid entity" });
    return;
  }

  const cameraConfig = CAMERA_CONFIGS.find((config) =>
    config.haCameraEntityId === entityId || config.liveCameraEntityId === entityId
  );
  const live = await cameraLive.openMjpeg(
    cameraConfig?.haCameraEntityId || entityId,
    cameraConfig?.streamOverride || "",
    streamAbort.signal
  );
  if (abandoned || res.destroyed) { if (live) { live.stream.destroy(); live.release(); } return; }
  // Eufy-Kameras liefern über Home Assistants eigenen Stream nie ein Bild. Hat der P2P-Start über go2rtc
  // nichts gebracht, sofort melden statt weitere 30 s auf den Ersatzweg zu warten.
  if (!live && strictLive) {
    const source = await cameraLive.getSourceInfo(cameraConfig?.haCameraEntityId || entityId, cameraConfig?.streamOverride || "");
    if (source?.isEufy) { if (!res.destroyed) { res.status(503).json({ ok: false, message: "Die Kamera liefert kein Bild" }); } return; }
  }
  if (live) {
    res.setHeader("Content-Type", live.contentType);
    res.setHeader("Cache-Control", "no-store");
    res.on("close", () => {
      live.stream.destroy();
      live.release();
    });
    live.stream.on("error", () => { live.release(); res.destroy(); });
    live.stream.on("end", () => live.release());
    live.stream.pipe(res);
    return;
  }

  try {
    const response = await ha.get(`/api/camera_proxy_stream/${entityId}`, {
      responseType: "stream",
      signal: streamAbort.signal,
      headers: {
        Accept: "multipart/x-mixed-replace,image/*"
      },
      timeout: 30000
    });
    if (abandoned || res.destroyed) { response.data.destroy(); return; }
    const contentTypeHeader = response.headers["content-type"];
    if (strictLive && !String(contentTypeHeader).toLowerCase().startsWith("multipart/x-mixed-replace")) { response.data.destroy(); res.status(503).json({ ok: false, message: "Kein Livestream verfügbar" }); return; }
    const isMjpeg = String(contentTypeHeader).toLowerCase().startsWith("multipart/x-mixed-replace");
    res.setHeader("Content-Type", isMjpeg ? "multipart/x-mixed-replace; boundary=frame" : String(contentTypeHeader || "image/jpeg"));
    res.setHeader("Cache-Control", "no-store");
    // Schließt das Tablet den Stream (Event-Modus, Seitenwechsel), auch die Verbindung zu HA beenden.
    res.on("close", () => response.data.destroy());
    response.data.on("error", () => res.destroy());
    if (isMjpeg) {
      const throttled = new MjpegThrottle();
      res.on("close", () => throttled.destroy());
      throttled.on("error", () => res.destroy());
      throttled.on("close", () => response.data.destroy());
      response.data.pipe(throttled).pipe(res);
    } else { response.data.pipe(res); }
    return;
  } catch (error) {
    console.warn(`Kamera-Stream nicht verfügbar (${entityId}), nutze Eventbild: ${describeError(error)}`);
  }

  if (abandoned || res.destroyed) { return; }
  if (strictLive) { res.status(503).json({ ok: false, message: "Kein Livestream verfügbar" }); return; }
  if (fallbackImageEntityId) {
    const fallbackImage = await getImageEntityBytes(fallbackImageEntityId);
    if (fallbackImage) {
      res.setHeader("Content-Type", fallbackImage.contentType);
      res.setHeader("Cache-Control", "no-store");
      res.send(fallbackImage.data);
      return;
    }
  }

  res.status(404).json({ ok: false, message: "camera stream not found" });
});

app.post("/api/assist", async (req: Request, res: Response) => {
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const conversationId = typeof req.body?.conversationId === "string" ? req.body.conversationId : null;
  if (!text) {
    res.status(400).json({ ok: false, message: "text fehlt" });
    return;
  }

  try {
    const result = await runAssist(HA_URL, HA_TOKEN, text, conversationId);
    let audioUrl = "";
    if (result.ttsUrl) {
      // HA liefert den TTS-Link relativ oder absolut; das Tablet holt die Datei über unseren Proxy.
      const ttsPath = result.ttsUrl.replace(/^https?:\/\/[^/]+/, "");
      audioUrl = `api/assist/audio?path=${encodeURIComponent(ttsPath)}`;
    }
    res.json({ ok: true, speech: result.speech, conversationId: result.conversationId, audioUrl });
  } catch (error) {
    console.error(`Assist fehlgeschlagen: ${describeError(error)}`);
    res.status(500).json({ ok: false, message: "Assist nicht erreichbar" });
  }
});

// Erzeugte Sprachdateien kurz behalten: Mehrere Tablets (und die Range-Abfragen von iOS) holen dieselbe Datei.
const speechCache = new Map<string, Promise<{ data: Buffer; type: string }>>();
function loadSpeech(ttsPath: string): Promise<{ data: Buffer; type: string }> {
  let entry = speechCache.get(ttsPath);
  if (!entry) {
    entry = ha.get(ttsPath, { responseType: "arraybuffer", timeout: 45000 }).then((response) => {
      const contentType = response.headers["content-type"];
      return { data: Buffer.from(response.data), type: typeof contentType === "string" ? contentType : "audio/mpeg" };
    });
    speechCache.set(ttsPath, entry);
    entry.catch(() => speechCache.delete(ttsPath));
    while (speechCache.size > 8) { speechCache.delete(speechCache.keys().next().value as string); }
    setTimeout(() => speechCache.delete(ttsPath), 5 * 60 * 1000).unref();
  }
  return entry;
}

app.get("/api/assist/audio", async (req: Request, res: Response) => {
  const ttsPath = typeof req.query.path === "string" ? req.query.path : "";
  if (!/^\/api\/tts_proxy\/[\w.-]+$/.test(ttsPath)) {
    console.warn(`Assist-Audio: Pfad der Sprachausgabe nicht erlaubt (${ttsPath.slice(0, 60)})`);
    res.status(400).json({ ok: false, message: "ungültiger Pfad" });
    return;
  }

  try {
    const { data, type } = await loadSpeech(ttsPath);
    if (!req.headers.range) { console.log(`Assist-Audio ausgeliefert: ${type}, ${data.length} Bytes`); }
    res.setHeader("Content-Type", type);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Accept-Ranges", "bytes");

    // iOS-Safari spielt Audio nur ab, wenn Range-Requests (206) beantwortet werden.
    const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
    if (range && data.length > 0) {
      const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2] || 0));
      const end = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
      if (start > end || start >= data.length) {
        res.status(416).setHeader("Content-Range", `bytes */${data.length}`);
        res.end();
        return;
      }
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${data.length}`);
      res.send(data.subarray(start, end + 1));
      return;
    }
    res.send(data);
  } catch (error) {
    console.error(`Assist-Audio nicht verfügbar: ${describeError(error)}`);
    res.status(404).end();
  }
});

// ── Regenradar mit Zeitleiste (DWD) ─────────────────────────────────
let haLocationCache: { at: number; value: { lat: number; lon: number } | null } | null = null;

async function getHaLocation(): Promise<{ lat: number; lon: number } | null> {
  if (haLocationCache && Date.now() - haLocationCache.at < 60 * 60 * 1000) { return haLocationCache.value; }
  const envLat = Number(process.env.RADAR_LAT);
  const envLon = Number(process.env.RADAR_LON);
  if (Number.isFinite(envLat) && Number.isFinite(envLon) && process.env.RADAR_LAT && process.env.RADAR_LON) {
    haLocationCache = { at: Date.now(), value: { lat: envLat, lon: envLon } };
    return haLocationCache.value;
  }
  try {
    const response = await ha.get("/api/config");
    const lat = Number(response.data?.latitude);
    const lon = Number(response.data?.longitude);
    const value = Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
    haLocationCache = { at: Date.now(), value };
    return value;
  } catch (error) {
    console.warn(`Standort aus HA nicht lesbar: ${describeError(error)}`);
    return null;
  }
}

const weatherRadar = createWeatherRadar({
  http: axios.create(),
  getLocation: getHaLocation,
  describeError,
  cacheDir: path.join(path.dirname(getConfigPath()), "weather-tiles"),
  userAgent: `HA-Wallpanel/${readLocalVersion()} (private home dashboard)`
});

const elbePegel = createElbePegel({ http: axios.create(), userAgent: `HA-Wallpanel/${readLocalVersion()} (private home dashboard)` });

app.get("/api/elbe-pegel", async (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(await elbePegel.get());
});

app.get("/api/radar", async (_req: Request, res: Response) => {
  const info = await weatherRadar.getSummary();
  res.setHeader("Cache-Control", "no-store");
  if (!info || !info.frames.length) {
    res.status(503).json({ ok: false, message: info ? "Keine Radarbilder verfügbar" : "Regenradar nicht verfügbar", summary: info?.summary || "" });
    return;
  }
  res.json({
    ok: true, status: info.status, summary: info.summary, shortSummary: info.shortSummary, level: info.level, series: info.series, view: info.view,
    frames: info.frames.map((frame) => ({ time: new Date(frame.time * 1000).toISOString(), epoch: frame.time, forecast: false }))
  });
});

// Kacheln: Karte (OpenStreetMap, lokal zwischengespeichert) und Radar (RainViewer, je Aufnahmezeit)
app.get(/^\/api\/radar\/tile\/(map|radar)\/(\d+)\/(\d+)\/(\d+)\/(\d+)\.png$/, async (req: Request, res: Response) => {
  const params = req.params as unknown as string[];
  try {
    const data = await weatherRadar.getTile(params[0], Number(params[1]), Number(params[2]), Number(params[3]), Number(params[4]));
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", params[0] === "map" ? "public, max-age=604800" : "private, max-age=3600");
    res.send(data);
  } catch (error) {
    const status = error instanceof RadarError ? error.status : 502;
    if (status >= 500) { console.warn(`Radarkachel nicht verfügbar: ${describeError(error)}`); }
    res.status(status).end();
  }
});

app.get("/api/geraete", async (_req: Request, res: Response) => {
  try {
    const [states, registries] = await Promise.all([getAllStates(), getCachedRegistries()]);
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, serverTime: Date.now(), printers: buildPrinters(states, registries.devices, registries.entities), cars: buildCars(states, registries.devices, registries.entities) });
  } catch (error) {
    console.warn(`Drucker/Auto nicht lesbar: ${describeError(error)}`);
    res.status(502).json({ ok: false, message: "Geräte derzeit nicht erreichbar" });
  }
});

const applianceLog = new Map<string, string>();
app.get("/api/appliances", async (_req: Request, res: Response) => {
  try {
    const [states, registries] = await Promise.all([getAllStates(), getCachedRegistries()]);
    res.setHeader("Cache-Control", "no-store");
    const appliances = buildAppliances(states, registries.devices, registries.entities);
    for (const appliance of appliances) {
      // Einmal je Zustandswechsel protokollieren – damit sich fehlende Timer aus dem Log klären lassen.
      const note = `${appliance.status}/${appliance.endsAt ? "mit Ende" : "ohne Ende"}`;
      if (applianceLog.get(appliance.id) === note) { continue; }
      applianceLog.set(appliance.id, note);
      console.log(`Hausgerät ${appliance.name}: ${note}`);
      if (appliance.since && !appliance.endsAt) { console.log(`Hausgerät ${appliance.name}, Werte: ${describeApplianceKeys(states, registries.entities, appliance.id)}`); }
    }
    res.json({ ok: true, serverTime: Date.now(), appliances });
  } catch (error) {
    console.warn(`Hausgeräte nicht lesbar: ${describeError(error)}`);
    res.status(502).json({ ok: false, message: "Hausgeräte derzeit nicht erreichbar" });
  }
});

/** Gerät anhalten oder ein-/ausschalten (nur diese Aktionen; Prüfung gegen den aktuellen Zustand auf dem Server). */
app.post("/api/appliances/:id/:action", async (req: Request, res: Response) => {
  const id = String(req.params.id || "");
  const action = String(req.params.action || "");
  try {
    const [states, registries] = await Promise.all([getAllStates(), getCachedRegistries()]);
    const target = resolveApplianceAction(states, registries.devices, registries.entities, id, action);
    if (!target) {
      res.status(409).json({ ok: false, message: "Aktion ist gerade nicht möglich" });
      return;
    }
    await callService(target.domain, target.service, { entity_id: target.entityId });
    logActivity("system", `${target.label}: ${action}`, true);
    res.json({ ok: true });
  } catch (error) {
    console.error(`Gerätesteuerung fehlgeschlagen (${action}): ${describeError(error)}`);
    logActivity("system", `Gerät: ${action}`, false, describeError(error));
    res.status(500).json({ ok: false, message: "Das Gerät hat nicht reagiert." });
  }
});

app.get("/api/dashboard", async (req: Request, res: Response) => {
  const [stateMap, structure] = await Promise.all([getStateMap(), buildHaStructure()]);
  const requestedRoom = typeof req.query.room === "string" ? req.query.room : "";
  const weatherEntityId = selectDashboardWeather(structure.entities, stateMap);
  const weatherSummary = weatherEntityId ? readStateFromMap(stateMap, weatherEntityId) : null;
  const livingTemp = readStateFromMap(stateMap, ENTITIES.sensors.livingTemp);
  const livingHumidity = readStateFromMap(stateMap, ENTITIES.sensors.livingHumidity);
  const torStatus = readStateFromMap(stateMap, ENTITIES.sensors.torStatus);
  const smartControl = readStateFromMap(stateMap, ENTITIES.switches.smartControl);
  const torAutomatik = readStateFromMap(stateMap, ENTITIES.switches.torAutomatik);
  const torDauerAuf = readStateFromMap(stateMap, ENTITIES.switches.torDauerAuf);
  const schliessZeit = readStateFromMap(stateMap, ENTITIES.sensors.schliessZeit);
  const fahrZeit = readStateFromMap(stateMap, ENTITIES.sensors.fahrZeit);
  const gelbeTonneNaechsteLeerung = readStateFromMap(stateMap, ENTITIES.sensors.gelbeTonneNaechsteLeerung);
  const blaueTonneNaechsteLeerung = readStateFromMap(stateMap, ENTITIES.sensors.blaueTonneNaechsteLeerung);
  const restmuellNaechsteLeerung = readStateFromMap(stateMap, ENTITIES.sensors.restmuellNaechsteLeerung);

  const rainRateEntity = readStateFromMap(stateMap, ENTITIES.weatherStation.rainRate);

  const torVisual = getTorVisual(torStatus?.state);
  const [weatherForecast, homeHourlyForecast] = await Promise.all([
    weatherEntityId ? getWeatherForecast(weatherEntityId) : Promise.resolve([]),
    weatherEntityId ? getHourlyForecast(weatherEntityId) : Promise.resolve([])
  ]);
  const weather = extractWeatherSummary(weatherSummary, weatherForecast);
  // Wetterkachel: minutengenauer Satz aus dem Regenradar, sonst die Tagesvorhersage.
  const radarInfo = weatherRadar.getCachedSummary();
  const forecastOutlook = buildPrecipitationOutlook(rainRateEntity, homeHourlyForecast);
  const precipitationOutlook = radarInfo && radarInfo.shortSummary
    ? { ...forecastOutlook, text: radarInfo.shortSummary, source: "radar" }
    : forecastOutlook;
  const lights = structure.entities.filter((entity: any) => entity.domain === "light" && entity.visibleByDefault && (!requestedRoom || entity.areaId === requestedRoom))
    .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name), "de"))
    .map((entity: any) => mapLight(readStateFromMap(stateMap, entity.entityId), entity.name));
  const cameraConfigs = await getDiscoveredCameraConfigs(structure);
  refreshLiveSourceCache(cameraConfigs);
  const cameras = cameraConfigs.map((config) => mapCamera(readStateFromMap(stateMap, config.eventImageEntityId), config, readStateFromMap(stateMap, config.haCameraEntityId)));
  const energy = await buildEnergySummary(stateMap);
  const waterTank = buildWaterTankSummary(stateMap);

  res.json({
    livingTemp: livingTemp?.state ?? "unavailable",
    livingHumidity: livingHumidity?.state ?? "unavailable",
    weather,
    precipitationOutlook,
    energy,
    waterTank,
    kitchenLight: lights[0]?.state ?? "unavailable",
    lights,
    light1Name: lights[0]?.name ?? "Licht",
    light1State: lights[0]?.state ?? "unavailable",
    light1On: isOn(lights[0]?.state),
    light2Name: lights[1]?.name ?? "Licht",
    light2State: lights[1]?.state ?? "unavailable",
    light2On: isOn(lights[1]?.state),
    light3Name: lights[2]?.name ?? "Lampe",
    light3State: lights[2]?.state ?? "unavailable",
    light3On: isOn(lights[2]?.state),
    cameras,

    torStatus: torStatus?.state ?? "unavailable",
    torVisualMode: torVisual.mode,
    torVisualText: torVisual.text,

    smartControl: isOn(smartControl?.state),
    torAutomatik: isOn(torAutomatik?.state),
    torDauerAuf: isOn(torDauerAuf?.state),
    torHold: gateHold.status(),
    schliessZeit: schliessZeit?.state ?? "unavailable",
    fahrZeit: fahrZeit?.state ?? "unavailable",
    gelbeTonneNaechsteLeerung: gelbeTonneNaechsteLeerung?.state ?? "unavailable",
    blaueTonneNaechsteLeerung: blaueTonneNaechsteLeerung?.state ?? "unavailable",
    restmuellNaechsteLeerung: restmuellNaechsteLeerung?.state ?? "unavailable",
    // Tage bis zur Leerung je Tonne – zum Sortieren, damit die wirklich nächste Leerung vorne steht.
    wasteDays: {
      yellow: wasteDaysUntil(gelbeTonneNaechsteLeerung),
      blue: wasteDaysUntil(blaueTonneNaechsteLeerung),
      dark: wasteDaysUntil(restmuellNaechsteLeerung)
    },

    updatedAt: formatGermanDateTime(new Date())
  });
});

app.post("/api/light/main/on", async (_req: Request, res: Response) => {
  try {
    await callService("light", "turn_on", {
      entity_id: ENTITIES.lights.main
    });
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler beim Einschalten des Lichts:", error);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/light/main/off", async (_req: Request, res: Response) => {
  try {
    await callService("light", "turn_off", {
      entity_id: ENTITIES.lights.main
    });
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler beim Ausschalten des Lichts:", error);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/light/stehlampe/on", async (_req: Request, res: Response) => {
  try {
    await callService("light", "turn_on", {
      entity_id: ENTITIES.lights.stehlampe
    });
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler beim Einschalten der Stehlampe:", error);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/light/stehlampe/off", async (_req: Request, res: Response) => {
  try {
    await callService("light", "turn_off", {
      entity_id: ENTITIES.lights.stehlampe
    });
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler beim Ausschalten der Stehlampe:", error);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/light/bulb/on", async (_req: Request, res: Response) => {
  if (!ENTITIES.lights.bulb) {
    res.status(404).json({ ok: false, message: "third light is not configured" });
    return;
  }

  try {
    await callService("light", "turn_on", {
      entity_id: ENTITIES.lights.bulb
    });
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler beim Einschalten der Lampe:", error);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/light/bulb/off", async (_req: Request, res: Response) => {
  if (!ENTITIES.lights.bulb) {
    res.status(404).json({ ok: false, message: "third light is not configured" });
    return;
  }

  try {
    await callService("light", "turn_off", {
      entity_id: ENTITIES.lights.bulb
    });
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler beim Ausschalten der Lampe:", error);
    res.status(500).json({ ok: false });
  }
});

// BUTTONS
app.post("/api/tor/wait60", async (_req: Request, res: Response) => {
  const ctx = readCachedGateState();
  try {
    await pressButton(ENTITIES.buttons.wait60);
    logActivity("gate", "+60s warten", true, undefined, ctx);
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler bei +60s warten:", error);
    logActivity("gate", "+60s warten", false, describeError(error), ctx);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/tor/auto-open", async (_req: Request, res: Response) => {
  const ctx = readCachedGateState();
  try {
    await pressButton(ENTITIES.buttons.autoOpen);
    logActivity("gate", "Auto-Öffnen", true, undefined, ctx);
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler bei Automatik Öffnen:", error);
    logActivity("gate", "Auto-Öffnen", false, describeError(error), ctx);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/tor/hold/cancel", (_req: Request, res: Response) => {
  res.json({ ok: true, cancelled: gateHold.cancel() });
});

app.post("/api/tor/impulse", async (_req: Request, res: Response) => {
  const ctx = readCachedGateState();
  try {
    await pressButton(ENTITIES.buttons.impulse);
    logActivity("gate", "Impuls", true, undefined, ctx);
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler bei Tor Impuls:", error);
    logActivity("gate", "Impuls", false, describeError(error), ctx);
    res.status(500).json({ ok: false });
  }
});

// SWITCHES
app.post("/api/tor/smart-control/on", async (_req: Request, res: Response) => {
  const ctx = readCachedGateState();
  try {
    await setSwitch(ENTITIES.switches.smartControl, true);
    logActivity("gate", "Smarte Steuerung EIN", true, undefined, ctx);
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler bei Smarte Steuerung EIN:", error);
    logActivity("gate", "Smarte Steuerung EIN", false, describeError(error), ctx);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/tor/smart-control/off", async (_req: Request, res: Response) => {
  const ctx = readCachedGateState();
  try {
    await setSwitch(ENTITIES.switches.smartControl, false);
    logActivity("gate", "Smarte Steuerung AUS", true, undefined, ctx);
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler bei Smarte Steuerung AUS:", error);
    logActivity("gate", "Smarte Steuerung AUS", false, describeError(error), ctx);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/tor/automatik/on", async (_req: Request, res: Response) => {
  const ctx = readCachedGateState();
  try {
    await setSwitch(ENTITIES.switches.torAutomatik, true);
    logActivity("gate", "Automatik EIN", true, undefined, ctx);
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler bei Tor Automatik EIN:", error);
    logActivity("gate", "Automatik EIN", false, describeError(error), ctx);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/tor/automatik/off", async (_req: Request, res: Response) => {
  const ctx = readCachedGateState();
  try {
    await setSwitch(ENTITIES.switches.torAutomatik, false);
    logActivity("gate", "Automatik AUS", true, undefined, ctx);
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler bei Tor Automatik AUS:", error);
    logActivity("gate", "Automatik AUS", false, describeError(error), ctx);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/tor/dauer-auf/on", async (_req: Request, res: Response) => {
  const ctx = readCachedGateState();
  try {
    await setSwitch(ENTITIES.switches.torDauerAuf, true);
    logActivity("gate", "Dauerauf EIN", true, undefined, ctx);
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler bei Tor Dauer Auf EIN:", error);
    logActivity("gate", "Dauerauf EIN", false, describeError(error), ctx);
    res.status(500).json({ ok: false });
  }
});

app.post("/api/tor/dauer-auf/off", async (_req: Request, res: Response) => {
  const ctx = readCachedGateState();
  try {
    await setSwitch(ENTITIES.switches.torDauerAuf, false);
    logActivity("gate", "Dauerauf AUS", true, undefined, ctx);
    res.json({ ok: true });
  } catch (error) {
    console.error("Fehler bei Tor Dauer Auf AUS:", error);
    logActivity("gate", "Dauerauf AUS", false, describeError(error), ctx);
    res.status(500).json({ ok: false });
  }
});

app.get("/api/automations", async (_req: Request, res: Response) => {
  try {
    const states = await getAllStates();
    const automations = states
      .filter((s) => s.entity_id.startsWith("automation."))
      .sort((a, b) => {
        const nameA = String(a.attributes?.friendly_name || a.entity_id).toLowerCase();
        const nameB = String(b.attributes?.friendly_name || b.entity_id).toLowerCase();
        return nameA.localeCompare(nameB, "de");
      });
    res.json(automations);
  } catch (error) {
    console.error("Fehler beim Laden der Automationen:", describeError(error));
    res.status(500).json([]);
  }
});

let lastBoilerTimerState = "";
let boilerRoomCache: { at: number; roomId: string | null } | null = null;
const BOILER_ROOM_CACHE_MS = 60000;

function normalizeRoomName(value: unknown): string {
  return String(value || "").trim().toLowerCase().replace(/ü/g, "ue").replace(/[^a-z0-9]/g, "");
}

/** The boiler timer belongs to its HA area; without one, it falls back to the kitchen. */
async function resolveBoilerRoomId(): Promise<string | null> {
  if (boilerRoomCache && Date.now() - boilerRoomCache.at < BOILER_ROOM_CACHE_MS) { return boilerRoomCache.roomId; }
  let roomId: string | null = null;
  try {
    const structure = await buildHaStructure();
    const timer = structure.entities.find((entry) => entry.entityId === "timer.boiler_timer_10min");
    const assigned = timer && typeof timer.areaId === "string" ? timer.areaId : "";
    if (assigned && structure.areas.some((area) => area.area_id === assigned)) {
      roomId = assigned;
    } else {
      const kitchen = structure.areas.find((area) => ["kuche", "kueche", "kitchen"].includes(String(area.area_id || ""))) ||
        structure.areas.find((area) => ["kueche", "kuche"].includes(normalizeRoomName(area.name)));
      roomId = kitchen && kitchen.area_id ? String(kitchen.area_id) : null;
    }
  } catch (error) {
    console.error("Boiler-Raum konnte nicht ermittelt werden:", describeError(error));
    return null;
  }
  boilerRoomCache = { at: Date.now(), roomId };
  return roomId;
}

// ── Boiler: Entität zum Einschalten und „zuletzt an“ ──────────────────
let boilerLastOnCache: { at: number; key: string; value: string | null } | null = null;

async function resolveBoiler(): Promise<{ entity: BoilerEntity | null; states: HaState[] }> {
  const states = await getAllStates();
  return { entity: chooseBoilerEntity(states as any, tabletRegistry.getSettings().boilerEntity || ""), states };
}

async function historyLastOn(entityId: string): Promise<string | null> {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  // Ohne end_time liefert Home Assistant nur den ersten Tag ab `since` – dann fehlt „zuletzt an“.
  const response = await ha.get(`/api/history/period/${encodeURIComponent(since)}`, {
    params: { filter_entity_id: entityId, end_time: new Date().toISOString(), minimal_response: "", no_attributes: "" }
  });
  const list = Array.isArray(response.data) && Array.isArray(response.data[0]) ? response.data[0] : [];
  return lastOnFromHistory(list);
}

/** Wann war der Boiler zuletzt an? Kurz zwischengespeichert, damit nicht jede Abfrage den Verlauf liest. */
async function boilerLastOn(entity: BoilerEntity | null, states: HaState[]): Promise<string | null> {
  const key = entity ? entity.entityId : BOILER_TIMER;
  if (boilerLastOnCache && boilerLastOnCache.key === key && Date.now() - boilerLastOnCache.at < 60000) { return boilerLastOnCache.value; }
  let value: string | null = null;
  try {
    const current = entity ? states.find((state) => state.entity_id === entity.entityId) : null;
    // Der neueste Zeitpunkt aus allen Quellen: Szene/Skript, Verlauf des Schalters und Verlauf des 10-Minuten-Timers
    // (der Timer läuft auch, wenn der Boiler an der Entität vorbei eingeschaltet wurde).
    const sources = [BOILER_TIMER];
    if (entity && ["switch", "input_boolean", "light"].includes(entity.domain)) { sources.push(entity.entityId); }
    const history = await Promise.all(sources.map((id) => historyLastOn(id).catch((error) => {
      console.warn(`„Zuletzt an“: Verlauf von ${id} nicht lesbar: ${describeError(error)}`);
      return null;
    })));
    value = latestTime(lastOnFromState(current as any), ...history);
    // Was einmal bekannt war, bleibt stehen, auch wenn HA den Verlauf inzwischen gelöscht hat.
    if (boilerLastOnCache && boilerLastOnCache.key === key) { value = latestTime(value, boilerLastOnCache.value); }
  } catch (error) {
    console.warn(`„Zuletzt an“ für den Boiler nicht ermittelbar: ${describeError(error)}`);
  }
  boilerLastOnCache = { at: Date.now(), key, value };
  return value;
}

app.get("/api/timer/boiler", async (_req: Request, res: Response) => {
  const entity = await getEntity(BOILER_TIMER);
  const currentState = entity ? entity.state : "not found";
  if (currentState !== lastBoilerTimerState) {
    lastBoilerTimerState = currentState;
  }
  let roomId: string | null = null;
  try { roomId = await resolveBoilerRoomId(); } catch { roomId = null; }
  let boiler: BoilerEntity | null = null;
  let lastOnAt: string | null = null;
  try {
    const resolved = await resolveBoiler();
    boiler = resolved.entity;
    lastOnAt = await boilerLastOn(boiler, resolved.states);
  } catch (error) {
    console.warn(`Boiler-Entität nicht ermittelbar: ${describeError(error)}`);
  }
  // serverTime: Tablets gleichen damit eine falsch gehende iPad-Uhr für den Countdown aus.
  res.json({
    ...(entity || { entity_id: BOILER_TIMER, state: "idle", attributes: {} }),
    roomId,
    serverTime: Date.now(),
    boiler,
    lastOnAt
  });
});

/** Boiler einschalten (Szene/Skript/Schalter) und den 10-Minuten-Timer starten. */
app.post("/api/timer/boiler/reset", async (_req: Request, res: Response) => {
  let boiler: BoilerEntity | null = null;
  try { boiler = (await resolveBoiler()).entity; } catch { boiler = null; }
  try {
    if (boiler) {
      await callService(boiler.domain, "turn_on", { entity_id: boiler.entityId });
    }
    await callService("timer", "start", {
      entity_id: BOILER_TIMER,
      duration: "0:10:00"
    });
    boilerLastOnCache = null;
    logActivity("timer", boiler ? `Boiler eingeschaltet (${boiler.name}), Timer 10 min` : "Boiler-Timer auf 10 min gesetzt", true);
    res.json({ ok: true, switched: Boolean(boiler) });
  } catch (error) {
    console.error("Fehler beim Einschalten des Boilers:", describeError(error));
    logActivity("timer", boiler ? `Boiler eingeschaltet (${boiler.name}), Timer 10 min` : "Boiler-Timer auf 10 min gesetzt", false, describeError(error));
    res.status(500).json({ ok: false, message: "Boiler konnte nicht eingeschaltet werden." });
  }
});

app.get("/api/activity-log", (_req: Request, res: Response) => {
  const category = String(_req.query.category || "");
  const entries = category
    ? activityLog.filter((e) => e.category === category)
    : activityLog;
  res.json(entries.slice(0, 300));
});

app.get("/api/ha-logbook", async (_req: Request, res: Response) => {
  try {
    const hours = Math.min(Number(_req.query.hours) || 24, 72);
    const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
    const response = await ha.get(`/api/logbook/${since}`);
    const entries = Array.isArray(response.data) ? response.data : [];
    const filtered = entries.filter((e: Record<string, unknown>) => e.domain === "automation");
    res.json(filtered);
  } catch (error) {
    console.error("Fehler beim Laden des HA-Logbuchs:", describeError(error));
    res.status(500).json([]);
  }
});

app.get("/api/system-sensors", async (_req: Request, res: Response) => {
  try {
    const states = await getAllStates();
    const sensors = states
      .filter((s) => s.entity_id.startsWith("sensor.system_monitor_") &&
        s.state !== "unavailable" && s.state !== "unknown")
      .sort((a, b) => {
        const nameA = String(a.attributes?.friendly_name || a.entity_id).toLowerCase();
        const nameB = String(b.attributes?.friendly_name || b.entity_id).toLowerCase();
        return nameA.localeCompare(nameB, "de");
      });
    res.json(sensors);
  } catch (error) {
    console.error("Fehler beim Laden der System-Sensoren:", describeError(error));
    res.status(500).json([]);
  }
});

async function fetchAddons(): Promise<unknown[]> {
  try {
    const response = await supervisor.get("/addons");
    return response.data?.data?.addons ?? [];
  } catch (directErr) {
    console.warn(`[addons] Supervisor nicht erreichbar (${describeError(directErr)}), versuche HA Core Proxy...`);
    try {
      const response = await ha.get("/api/hassio/addons");
      return response.data?.data?.addons ?? [];
    } catch (fallbackErr) {
      console.warn(`[addons] HA Core Proxy fehlgeschlagen (${describeError(fallbackErr)})`);
      return [];
    }
  }
}

app.get("/api/addons", async (_req: Request, res: Response) => {
  try {
    const addons = await fetchAddons();
    res.json(addons);
  } catch (error) {
    console.error("Fehler beim Laden der Add-ons:", describeError(error));
    res.json([]);
  }
});

app.post("/api/addons/:slug/update", async (req: Request, res: Response) => {
  const slug = String(req.params.slug);
  try {
    try {
      await supervisor.post(`/addons/${encodeURIComponent(slug)}/update`);
    } catch (_directErr) {
      await ha.post(`/api/hassio/addons/${encodeURIComponent(slug)}/update`);
    }
    logActivity("system", `Add-on Update: ${slug}`, true);
    res.json({ ok: true });
  } catch (error) {
    console.error(`Fehler beim Update von Add-on ${slug}:`, describeError(error));
    logActivity("system", `Add-on Update: ${slug}`, false, describeError(error));
    res.status(500).json({ ok: false, error: describeError(error) });
  }
});

app.get("/api/addon-info", async (_req: Request, res: Response) => {
  const version = readLocalVersion();
  try {
    let data: Record<string, unknown> = {};
    try {
      const r = await supervisor.get("/addons/self/info");
      data = r.data?.data ?? {};
    } catch (_directErr) {
      const r = await ha.get("/api/hassio/addons/self/info");
      data = r.data?.data ?? {};
    }
    res.json({
      version,
      version_latest: String(data.version_latest ?? version),
      update_available: !!data.update_available,
      name: String(data.name ?? "HA Wallpanel"),
      slug: String(data.slug ?? "wallpanel")
    });
  } catch {
    res.json({ version, version_latest: version, update_available: false, name: "HA Wallpanel", slug: "wallpanel" });
  }
});

const addonUpdater = createAddonUpdater({
  file: path.join(path.dirname(getConfigPath()), "addon-update.json"),
  async info() {
    const r = await supervisor.get("/addons/self/info"), d = r.data?.data ?? {};
    return { version: String(d.version ?? ""), latest: String(d.version_latest ?? d.version ?? ""), available: !!d.update_available, slug: String(d.slug ?? "self") };
  },
  async reloadStore() { await supervisor.post("/store/reload", {}, { timeout: 20000 }); },
  async install(slug: string) {
    try { await supervisor.post(`/addons/${encodeURIComponent(slug)}/update`, { backup: false }, { timeout: 0 }); }
    catch (error: any) {
      const message = error?.response?.data?.message;
      if (error?.response) { throw new SupervisorRejected(typeof message === "string" ? message.slice(0, 200) : "Update abgelehnt."); }
      throw error;
    }
  }
});
app.get("/api/addon-update", async (_req: Request, res: Response) => { res.setHeader("Cache-Control", "no-store"); res.json(await addonUpdater.status()); });
app.post("/api/addon-update/install", async (_req: Request, res: Response) => {
  const result = await addonUpdater.install();
  logActivity("system", "Add-on Update (Panel)", result.ok, result.message);
  res.status(result.ok ? 200 : 409).json(result);
});
app.post("/api/addon-update/dismiss", (_req: Request, res: Response) => { addonUpdater.dismiss(); res.json({ ok: true }); });

app.get("/api/changelog", (_req: Request, res: Response) => {
  try {
    const content = fs.readFileSync(path.join(__dirname, "../wallpanel/CHANGELOG.md"), "utf8");
    res.type("text/plain").send(content);
  } catch {
    res.status(404).send("");
  }
});

// ---------------------------------------------------------------------------
// Tablets: Erkennung, Fernkonfiguration, Mitteilungen, Klingel, Auto-Neuladen
// ---------------------------------------------------------------------------

const ASSET_VERSION = computeAssetVersion(path.join(__dirname, "../public"));
const TABLET_ONLINE_MS = 20000;
const houseSettings = createHouseSettings(path.join(path.dirname(getConfigPath()), "house-settings.json"));
const doorbellHistory = createDoorbellHistory(path.join(path.dirname(getConfigPath()), "doorbell"));
const applianceWatch = createApplianceWatch();
const waterWatch = createWaterWatch();
const tabletRegistry = createTabletRegistry(path.join(path.dirname(getConfigPath()), "tablets.json"), {
  doorbellEntity: envValue("DOORBELL_ENTITY", ""),
  doorbellCamera: ENTITIES.cameraFeeds.klingel,
  doorbellLights: [],
  doorbellSound: "gong",
  noticeSound: "gong",
  ttsEngine: "",
  ttsVoice: "",
  announcementPresets: ["Essen ist fertig!", "Bitte mal runterkommen.", "Telefon für dich!", "Gute Nacht!"],
  boilerEntity: ""
});

type NoticeRequest = {
  target?: string;
  /** Kennung des sendenden Tablets – bekommt die eigene Durchsage nicht. */
  from?: string;
  title?: unknown;
  message: string;
  duration?: unknown;
  sound?: unknown;
  speak?: unknown;
  level?: string;
};

/** Fallback, wenn der Standard-Assistent nicht sprechen kann (z. B. entfernte Sprachausgabe): alle tts-Entitäten durchprobieren. */
async function speakWithAnyEngine(text: string): Promise<string> {
  let engines: string[] = [];
  try {
    const states = await getAllStates();
    engines = states.filter((state) => state.entity_id.startsWith("tts.") && !["unavailable", "unknown"].includes(state.state)).map((state) => state.entity_id);
  } catch (error) { console.warn(`Durchsage: Sprachausgaben nicht ermittelbar: ${describeError(error)}`); return ""; }
  // Lokale/stabile zuerst (Piper, HA Cloud), Cloud-KI zuletzt.
  const rank = (id: string) => /piper|cloud/.test(id) ? 0 : /google_translate|google_ai/.test(id) ? 2 : 1;
  engines.sort((a, b) => rank(a) - rank(b));
  for (const engine of engines.slice(0, 4)) {
    try {
      const response = await ha.post("/api/tts_get_url", { engine_id: engine, message: text, language: "de" }, { timeout: 20000 });
      const url = String(response.data?.path || response.data?.url || "");
      const path = url.replace(/^https?:\/\/[^/]+/, "");
      if (/^\/api\/tts_proxy\/[\w.-]+$/.test(path)) { console.log(`Durchsage: Sprachausgabe über ${engine}`); return path; }
    } catch (error) { console.warn(`Durchsage: ${engine} funktioniert nicht: ${describeError(error)}`); }
  }
  return "";
}

/** Meldung einer Regel ausliefern; in der Ruhezeit nur anzeigen. */
async function deliverRule(rule: Delivery, title: string, message: string, level: string, duration: number): Promise<void> {
  const mode = isQuiet(rule.quiet, Number(berlinClock(Date.now()).slice(0, 2))) ? "silent" : rule.mode;
  const chosen = tabletRegistry.getSettings().noticeSound;
  const sound = mode === "silent" ? "none" : chosen && chosen !== "none" ? chosen : "gong";
  for (const target of rule.tablets.includes("all") ? ["all"] : rule.tablets) {
    await sendNotice({ target, title, message, duration, sound, speak: mode === "speak", level });
  }
  console.log(`Meldung „${title}“: ${message}`);
}

let watching = false;
async function watchHouse(): Promise<void> {
  if (watching) { return; }
  watching = true;
  try {
    const [states, registries] = await Promise.all([getAllStates(), getCachedRegistries()]);
    const settings = houseSettings.get(), now = Date.now();
    for (const appliance of applianceWatch(buildAppliances(states, registries.devices, registries.entities), now)) {
      if (settings.appliances.enabled && !settings.appliances.excluded.includes(appliance.id)) {
        await deliverRule(settings.appliances, "Fertig", `${appliance.name} ist fertig.`, "info", 60);
      }
    }
    const flow = findFlowSensor(states, "water"), meterId = findWaterMeter(states), meter = states.find((state) => state.entity_id === meterId);
    const flowValue = flow && Number.isFinite(Number(flow.state)) ? toCubicMetresPerHour(Number(flow.state), String(flow.attributes?.unit_of_measurement || "")) : null;
    const meterValue = meter && Number.isFinite(Number(meter.state)) ? Number(meter.state) / (String(meter.attributes?.unit_of_measurement).toLowerCase() === "l" ? 1000 : 1) : null;
    const minutes = waterWatch.sample(now, flowValue, meterValue, settings.water.minutes);
    if (minutes !== null && settings.water.enabled) {
      await deliverRule(settings.water, "Wasser-Wächter", `Wasser läuft seit ${minutes} Minuten. Beim Gießen in der Hausübersicht stumm stellen.`, "warning", 600);
    }
  } catch (error) {
    console.warn(`Meldungen konnten nicht geprüft werden: ${describeError(error)}`);
  } finally { watching = false; }
}

/** Schnellantworten unter einer Durchsage. Der Server kennt nur diese Texte: Tablets senden nur die Nummer. */
const NOTICE_REPLIES = ["Ja, ich komme", "Okay", "Gleich", "Nein, gerade nicht"];
const REPLY_TTL_MS = 30 * 60 * 1000;
type PendingNotice = { from: string; speak: boolean; recipients: Set<string>; replied: Set<string>; createdAt: number };
const pendingNotices = new Map<string, PendingNotice>();
function prunePendingNotices(): void {
  const now = Date.now();
  for (const [id, entry] of pendingNotices) { if (now - entry.createdAt > REPLY_TTL_MS) { pendingNotices.delete(id); } }
}
function tabletLabel(id: string): string {
  const record = tabletRegistry.list().find((entry) => entry.id === id);
  return (record?.config.name || "").trim() || "Ein iPad";
}

/** Mitteilung an Tablets senden; mit speak wird sie über die HA-Sprachausgabe vorgelesen. */
async function sendNotice(request: NoticeRequest): Promise<number> {
  const title = typeof request.title === "string" ? request.title.trim().slice(0, 80) : "";
  const message = request.message.trim().slice(0, 500);
  const ids = tabletRegistry.resolveTargets(request.target).filter((id) => id !== request.from);
  const speak = request.speak === true || request.speak === "true";
  const sound = normalizeSound(request.sound, tabletRegistry.getSettings().noticeSound);
  // Die Nachricht erscheint sofort. Mit Vorlesen kommt der Ton erst zusammen mit der fertigen Sprache,
  // damit nach dem Gong ohne Pause die Nachricht folgt (Home Assistant braucht dafür ein paar Sekunden).
  // Durchsagen von einem Tablet können beantwortet werden; die Antwort geht an genau dieses Tablet zurück.
  let noticeId: string | undefined;
  if (request.from && ids.length) {
    prunePendingNotices();
    noticeId = crypto.randomBytes(8).toString("hex");
    pendingNotices.set(noticeId, { from: request.from, speak, recipients: new Set(ids), replied: new Set(), createdAt: Date.now() });
  }
  const delivered = tabletRegistry.enqueue(ids, {
    type: "notify",
    title,
    message,
    duration: Math.min(600, Math.max(5, Number(request.duration) || 30)),
    sound: speak ? "none" : sound,
    level: request.level || levelForSound(sound),
    ...(noticeId ? { noticeId, replies: NOTICE_REPLIES } : {})
  });
  if (speak) {
    // Vorgelesen wird nur die Nachricht, nicht der Absender.
    void speakNotice(message).then((speechUrl) => {
      tabletRegistry.enqueue(ids, { type: "sound", sound, speechUrl });
    });
  }
  return delivered;
}

/** Sprachdatei mit der in den Optionen gewählten Sprachausgabe und Stimme; leer, wenn das nicht klappt. */
async function speakWithChosenVoice(text: string, engine: string, voice: string): Promise<string> {
  try {
    const providers = await listTtsEngines();
    const language = providers.find((entry) => entry.id === engine)?.language || "de";
    // MP3 anfordern: Gemini u. a. liefern sonst große WAV-Dateien (Home Assistant wandelt um).
    const response = await ha.post("/api/tts_get_url", { engine_id: engine, message: text, language, options: { preferred_format: "mp3", ...(voice ? { voice } : {}) } }, { timeout: 20000 });
    const path = String(response.data?.path || response.data?.url || "").replace(/^https?:\/\/[^/]+/, "");
    if (/^\/api\/tts_proxy\/[\w.-]+$/.test(path)) { return path; }
  } catch (error) { console.warn(`Durchsage: gewählte Stimme (${engine}) funktioniert nicht: ${describeError(error)}`); }
  return "";
}

/** Deutschsprachige Sprachausgaben aus Home Assistant. */
async function listTtsEngines(): Promise<Array<{ id: string; name: string; language: string }>> {
  const result = await runHaCommand(HA_URL, HA_TOKEN, "tts/engine/list", {}) as { providers?: Array<{ engine_id?: string; name?: string; supported_languages?: string[] }> };
  const list: Array<{ id: string; name: string; language: string }> = [];
  for (const provider of result?.providers || []) {
    const languages = provider.supported_languages || [];
    const language = languages.find((entry) => /^de[-_]DE$/i.test(entry)) || languages.find((entry) => /^de([-_]|$)/i.test(entry));
    if (provider.engine_id && language) { list.push({ id: provider.engine_id, name: provider.name || provider.engine_id, language }); }
  }
  return list;
}

app.get("/api/tts/voices", async (req: Request, res: Response) => {
  try {
    const engines = await listTtsEngines();
    const engine = engines.find((entry) => entry.id === req.query.engine);
    let voices: Array<{ id: string; name: string }> = [];
    if (engine) {
      const result = await runHaCommand(HA_URL, HA_TOKEN, "tts/engine/voices", { engine_id: engine.id, language: engine.language }) as { voices?: Array<{ voice_id?: string; name?: string }> | null };
      voices = (result?.voices || []).filter((voice) => voice.voice_id).map((voice) => ({ id: String(voice.voice_id), name: String(voice.name || voice.voice_id) }));
    }
    res.json({ ok: true, engines, voices });
  } catch (error) {
    console.warn(`Sprachausgaben nicht lesbar: ${describeError(error)}`);
    res.status(502).json({ ok: false, message: "Sprachausgaben nicht erreichbar." });
  }
});

/** Hörprobe für die Optionen (spielt nur auf dem anfragenden Tablet). */
app.post("/api/tts/preview", async (req: Request, res: Response) => {
  const engine = typeof req.body?.engine === "string" ? req.body.engine : "";
  const voice = typeof req.body?.voice === "string" ? req.body.voice.slice(0, 120) : "";
  const text = "Das Essen ist fertig. Bitte kommt in die Küche.";
  const speechUrl = /^[a-z0-9_.]{1,120}$/i.test(engine)
    ? await speakWithChosenVoice(text, engine, voice).then((path) => path ? `api/assist/audio?path=${encodeURIComponent(path)}` : "")
    : await speakNotice(text);
  if (!speechUrl) { res.status(502).json({ ok: false, message: "Diese Stimme liefert gerade nichts." }); return; }
  res.json({ ok: true, speechUrl });
});

/** Sprachdatei für eine Durchsage erzeugen; leer, wenn Home Assistant nicht sprechen kann. */
async function speakNotice(text: string): Promise<string | undefined> {
  let ttsPath = "";
  const { ttsEngine, ttsVoice } = tabletRegistry.getSettings();
  if (ttsEngine) { ttsPath = await speakWithChosenVoice(text, ttsEngine, ttsVoice); }
  if (!ttsPath) { try {
    const ttsUrl = await runTts(HA_URL, HA_TOKEN, text);
    if (ttsUrl) { ttsPath = ttsUrl.replace(/^https?:\/\/[^/]+/, ""); }
    else { console.warn("Durchsage: Standard-Assistent lieferte keine Sprachausgabe – versuche andere Sprachausgaben"); }
  } catch (error) {
    console.warn(`Durchsage: Standard-Assistent kann nicht sprechen (${describeError(error)}) – versuche andere Sprachausgaben`);
  } }
  if (!ttsPath) { ttsPath = await speakWithAnyEngine(text); }
  if (!ttsPath) {
    console.warn("Durchsage: keine funktionierende Sprachausgabe in Home Assistant – sende ohne Sprache");
    return undefined;
  }
  // Erst vollständig erzeugen lassen, dann senden: Cloud-Stimmen brauchen einige Sekunden, sonst entsteht nach dem Gong eine Pause.
  try { await loadSpeech(ttsPath); }
  catch (error) { console.warn(`Durchsage: Sprachdatei nicht abrufbar: ${describeError(error)}`); return undefined; }
  console.log("Durchsage: Sprachausgabe von Home Assistant erzeugt");
  return `api/assist/audio?path=${encodeURIComponent(ttsPath)}`;
}

function isValidTabletId(id: unknown): id is string {
  return typeof id === "string" && /^[a-z0-9]{8,40}$/i.test(id);
}

function describeDevice(userAgent: string): string {
  const ios = /OS (\d+)_(\d+)/.exec(userAgent);
  if (/iPad/.test(userAgent)) { return `iPad${ios ? ` (iOS ${ios[1]}.${ios[2]})` : ""}`; }
  if (/iPhone/.test(userAgent)) { return `iPhone${ios ? ` (iOS ${ios[1]}.${ios[2]})` : ""}`; }
  if (/Android/.test(userAgent)) { return "Android"; }
  if (/Macintosh/.test(userAgent)) { return "Mac"; }
  return userAgent ? userAgent.slice(0, 40) : "unbekannt";
}

let autoDoorbellEntity = "";
let autoDoorbellLights: string[] = [];
let doorbellAutoDetectAt = 0;

async function refreshDoorbellAutoDetect(): Promise<void> {
  if (Date.now() - doorbellAutoDetectAt < 5 * 60 * 1000) { return; }
  doorbellAutoDetectAt = Date.now();
  try {
    const states = await getAllStates();
    const ids = states.map((state) => state.entity_id);
    // Klingel-Signal: bevorzugt binary_sensor mit "ring", sonst event-Entities.
    const doorbellCandidates = ids.filter((id) =>
      /^(binary_sensor|event)\./.test(id) && /(ring|klingel|doorbell)/i.test(id) && !/(motion|person|battery|bewegung)/i.test(id)
    ).sort((a, b) => Number(/ring/i.test(b)) - Number(/ring/i.test(a)) || a.length - b.length);
    autoDoorbellEntity = doorbellCandidates[0] || "";

    // Licht-Buttons: je ein Licht für Hof, Garage und Terrasse.
    const lights = ids.filter((id) => /^light\./.test(id) && !/(wasserstand|panel|test|led)/i.test(id));
    const friendly = (id: string) => String(states.find((state) => state.entity_id === id)?.attributes?.friendly_name || "");
    autoDoorbellLights = [/^light\.hof$|hof/i, /garage/i, /terr?ass/i]
      .map((pattern) => lights
        .filter((id) => pattern.test(id) || pattern.test(friendly(id)))
        .sort((a, b) => a.length - b.length)[0])
      .filter((id): id is string => !!id);
  } catch (error) {
    console.warn(`Klingel-Erkennung fehlgeschlagen: ${describeError(error)}`);
  }
}

function getDoorbellEntity(): string {
  return tabletRegistry.getSettings().doorbellEntity || autoDoorbellEntity;
}

function getDoorbellLights(): string[] {
  const configured = tabletRegistry.getSettings().doorbellLights;
  return configured.length ? configured : autoDoorbellLights;
}

let lastDoorbellAt = 0;

/** Klingeln merken: Das Ereignisbild der Kamera kommt erst Sekunden später, deshalb zweimal nachfassen. */
let lastRecordedRing = 0;
function recordRing(camera: string): void {
  if (Date.now() - lastRecordedRing < 8000) { return; }
  lastRecordedRing = Date.now();
  let id = "";
  try { id = doorbellHistory.add(); }
  catch (error) { console.warn(`Klingel-Verlauf nicht schreibbar: ${describeError(error)}`); return; }
  for (const delay of [6000, 20000]) {
    setTimeout(() => {
      void (async () => {
        const config = (await getDiscoveredCameraConfigs()).find((entry) => entry.haCameraEntityId === camera);
        const image = (config?.eventImageEntityId ? await getImageEntityBytes(config.eventImageEntityId) : null) || (camera ? await getCameraProxyBytes(camera) : null);
        if (image) { doorbellHistory.setImage(id, image.data, image.contentType); }
      })().catch((error) => console.warn(`Klingel-Bild nicht gespeichert: ${describeError(error)}`));
    }, delay).unref();
  }
}

function triggerDoorbell(source: string, target?: string): number {
  // Mehrfach-Signale (an/aus, mehrere Entities) innerhalb weniger Sekunden nur einmal melden.
  if (Date.now() - lastDoorbellAt < 8000 && !target) { return 0; }
  lastDoorbellAt = Date.now();
  const ids = tabletRegistry.resolveTargets(target).filter((id) =>
    tabletRegistry.list().find((record) => record.id === id)?.config.doorbellWake !== false
  );
  console.log(`Klingel (${source}) -> ${ids.length} Tablet(s)`);
  const settings = tabletRegistry.getSettings();
  if (source !== "Test") { recordRing(settings.doorbellCamera); }
  // Livestream sofort anstoßen (Eufy-Akkuklingeln brauchen etwas), damit er bereitsteht,
  // wenn die Tablets das Popup öffnen. Läuft im Hintergrund, verzögert die Meldung nicht.
  if (settings.doorbellCamera && isEntityId(settings.doorbellCamera)) {
    const override = CAMERA_CONFIGS.find((config) => config.haCameraEntityId === settings.doorbellCamera)?.streamOverride || "";
    void cameraLive.prewarm(settings.doorbellCamera, override)
      .then((ready) => console.log(`Klingel-Livestream ${ready ? "bereit" : "konnte nicht vorab gestartet werden"} (${settings.doorbellCamera})`))
      .catch(() => undefined);
  }
  return tabletRegistry.enqueue(ids, { type: "doorbell", camera: settings.doorbellCamera, sound: settings.doorbellSound });
}

app.post("/api/tablet/sync", async (req: Request, res: Response) => {
  const id = req.body?.id;
  if (!isValidTabletId(id)) {
    res.status(400).json({ ok: false, message: "ungültige Tablet-ID" });
    return;
  }
  // Long-Poll: Wer schon bekannt ist und „wait“ sendet, bekommt Klingel und Durchsagen sofort statt erst bei der nächsten Abfrage.
  if (req.body?.wait === true && tabletRegistry.list().some((record) => record.id === id)) {
    await tabletRegistry.waitForCommands(id, 2500);
  }
  const result = tabletRegistry.sync(id, {
    page: String(req.body?.page || "").slice(0, 40),
    userAgent: String(req.headers["user-agent"] || ""),
    ip: String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").replace(/^::ffff:/, ""),
    localConfig: req.body?.local
  });
  const reload = panelFeatures.sync(id,{ack:req.body?.reloadAck,version:req.body?.version,sound:req.body?.sound});
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, assetVersion: ASSET_VERSION, reload, config: result.config, commands: result.commands });
});

app.post("/api/panel/reload", (req,res) => {
  const target=String(req.body?.target || "");
  const ids=target === "all" ? tabletRegistry.resolveTargets("all") : tabletRegistry.resolveTargets(target);
  if(!target || !ids.length) { res.status(404).json({ok:false,message:"Tablet nicht gefunden."});return; }
  res.json({ok:true,delivered:panelFeatures.requestReload(ids)});
});

app.post("/api/tablet/report", (req: Request, res: Response) => {
  // Änderungen, die direkt am Tablet gemacht wurden, an die zentrale Konfiguration melden.
  const id = req.body?.id;
  if (!isValidTabletId(id) || !tabletRegistry.updateConfig(id, req.body?.config)) {
    res.status(404).json({ ok: false });
    return;
  }
  res.json({ ok: true });
});

app.get("/api/tablets", async (_req: Request, res: Response) => {
  await refreshDoorbellAutoDetect();
  const now = Date.now();
  let haConnected = true;
  const states = await getAllStates().catch(() => { haConnected=false; return [] as HaState[]; });
  // Mit „#“ beginnende Namen sind in Home Assistant zum Ausblenden gedacht und werden hier nicht angeboten.
  const pick = (pattern: RegExp) => states
    .filter((state) => pattern.test(state.entity_id) && !String(state.attributes?.friendly_name || "").trim().startsWith("#"))
    .map((state) => ({ entityId: state.entity_id, name: String(state.attributes?.friendly_name || state.entity_id) }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    assetVersion: ASSET_VERSION,
    health: { haConnected, uptimeSeconds: Math.floor(process.uptime()) },
    inbox: panelFeatures.list(),
    tablets: tabletRegistry.list().map((record) => ({
      id: record.id,
      config: record.config,
      online: now - record.lastSeen < TABLET_ONLINE_MS,
      lastSeen: record.lastSeen,
      page: record.page,
      panelStatus: panelFeatures.status(record.id),
      device: describeDevice(record.userAgent),
      ip: record.ip
    })),
    settings: tabletRegistry.getSettings(),
    doorbell: { entity: getDoorbellEntity(), lights: getDoorbellLights(), autoEntity: autoDoorbellEntity, autoLights: autoDoorbellLights },
    boiler: {
      entity: chooseBoilerEntity(states as any, tabletRegistry.getSettings().boilerEntity || ""),
      auto: boilerCandidates(states as any)[0] || null
    },
    candidates: {
      boiler: boilerCandidates(states as any),
      doorbell: pick(/^(binary_sensor|event)\./),
      lights: pick(/^(light|switch)\./),
      cameras: (await getDiscoveredCameraConfigs()).map((config) => ({ entityId: config.haCameraEntityId, name: config.name }))
    }
  });
});

app.post("/api/tablets/settings", (req: Request, res: Response) => {
  const settings = tabletRegistry.updateSettings(req.body || {});
  doorbellAutoDetectAt = 0;
  res.json({ ok: true, settings });
});

app.post("/api/tablets/notify", async (req: Request, res: Response) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message) {
    res.status(400).json({ ok: false, message: "message fehlt" });
    return;
  }
  const from = isValidTabletId(req.body?.from) ? req.body.from : undefined;
  const count = await sendNotice({
    target: req.body?.tablet,
    from,
    title: req.body?.title,
    message,
    duration: req.body?.duration,
    sound: req.body?.sound,
    speak: req.body?.speak
  });
  res.json({ ok: true, delivered: count });
});

/** Antwort eines Tablets auf eine Durchsage: kommt als kurze Mitteilung (und Ansage) beim Absender an. */
app.post("/api/tablets/reply", async (req: Request, res: Response) => {
  const entry = typeof req.body?.noticeId === "string" ? pendingNotices.get(req.body.noticeId) : undefined;
  const replier = req.body?.id, index = req.body?.reply;
  if (!entry || !isValidTabletId(replier) || !entry.recipients.has(replier) || !Number.isInteger(index) || index < 0 || index >= NOTICE_REPLIES.length || Date.now() - entry.createdAt > REPLY_TTL_MS) {
    res.status(404).json({ ok: false, message: "Antwort nicht mehr möglich." });
    return;
  }
  if (!entry.replied.has(replier)) {
    entry.replied.add(replier);
    await sendNotice({ target: entry.from, title: "Antwort", message: `${tabletLabel(replier)}: ${NOTICE_REPLIES[index]}`, duration: 20, sound: "gong", speak: entry.speak });
  }
  res.json({ ok: true });
});

app.get("/api/tablets/directory", (_req: Request, res: Response) => {
  // Leichtgewichtige Liste für das Durchsage-Fenster der Tablets.
  const now = Date.now();
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    presets: tabletRegistry.getSettings().announcementPresets,
    tablets: tabletRegistry.list().map((record) => ({
      id: record.id,
      name: record.config.name || "",
      online: now - record.lastSeen < TABLET_ONLINE_MS
    }))
  });
});

app.post("/api/tablets/doorbell-close", (req: Request, res: Response) => {
  // Klingel-Popup wurde auf einem Tablet geschlossen: auf allen anderen ebenfalls schließen.
  const sourceId = req.body?.id;
  const ids = tabletRegistry.resolveTargets("all").filter((id) => id !== sourceId);
  res.json({ ok: true, delivered: tabletRegistry.enqueue(ids, { type: "doorbell-close" }) });
});

app.post("/api/tablets/doorbell-test", (req: Request, res: Response) => {
  res.json({ ok: true, delivered: triggerDoorbell("Test", req.body?.tablet || "all") });
});

app.post("/api/tablets/:id", (req: Request, res: Response) => {
  const id = String(req.params.id);
  const record = isValidTabletId(id) ? tabletRegistry.updateConfig(id, req.body?.config) : null;
  if (!record) {
    res.status(404).json({ ok: false });
    return;
  }
  res.json({ ok: true, config: record.config });
});

app.post("/api/tablets/:id/command", (req: Request, res: Response) => {
  const id = String(req.params.id);
  const type = req.body?.type;
  if (!isValidTabletId(id) || (type !== "identify" && type !== "reload" && type !== "sound")) {
    res.status(400).json({ ok: false });
    return;
  }
  const sound = type === "sound" ? normalizeSound(req.body?.sound, "ping") : undefined;
  res.json({ ok: true, delivered: type === "reload" ? panelFeatures.requestReload(tabletRegistry.resolveTargets(id)) : tabletRegistry.enqueue([id], { type, sound }) });
});

app.delete("/api/tablets/:id", (req: Request, res: Response) => {
  const id = String(req.params.id);
  // Ein noch laufendes Tablet meldet sich beim nächsten Sync (wenige Sekunden) neu an – das zurückmelden.
  const record = tabletRegistry.list().find((entry) => entry.id === id);
  const wasOnline = Boolean(record && Date.now() - record.lastSeen < TABLET_ONLINE_MS);
  const removed = tabletRegistry.remove(id);
  res.status(removed ? 200 : 404).json({ ok: removed, wasOnline, message: removed ? undefined : "Tablet nicht gefunden." });
});

app.get("/api/doorbell", async (_req: Request, res: Response) => {
  await refreshDoorbellAutoDetect();
  let stateMap: Map<string, HaState>;
  try {
    stateMap = await getStateMap();
  } catch (error) {
    console.warn(`Klingel-Daten nicht verfügbar: ${describeError(error)}`);
    res.status(503).json({ ok: false, message: "Home Assistant ist gerade nicht erreichbar." });
    return;
  }
  const camera = tabletRegistry.getSettings().doorbellCamera;
  const cameraConfig = (await getDiscoveredCameraConfigs()).find((config) => config.haCameraEntityId === camera);
  // Zweite Kamera im Klingel-Popup: die Einfahrt (falls vorhanden und nicht die Klingelkamera selbst).
  const extraConfig = (await getDiscoveredCameraConfigs()).find((config) => config.haCameraEntityId === ENTITIES.cameraFeeds.einfahrt && config.haCameraEntityId !== camera);
  // Statt einzelner Lampen: die Szene „Hof Kompl.“ (mit „… ENDE“ zum Beenden), falls vorhanden.
  const allStates = Array.from(stateMap.values());
  const sceneState = allStates.find((state) => state.entity_id.startsWith("scene.") && /^\s*#?\s*hof[\s_-]*kompl(ett|\.)?\s*$/i.test(String(state.attributes?.friendly_name || "")));
  const pair = sceneState ? (await resolveScenePairs(allStates)).get(sceneState.entity_id) : undefined;
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    camera,
    scene: sceneState ? { entityId: sceneState.entity_id, name: String(sceneState.attributes?.friendly_name).replace(/^\s*#\s*/, ""), end: pair?.end || "", active: Boolean(pair?.active) } : null,
    extra: extraConfig ? { camera: extraConfig.haCameraEntityId, name: extraConfig.name, streamUrl: `api/camera-stream/${encodeURIComponent(extraConfig.haCameraEntityId)}?fallbackImage=${encodeURIComponent(extraConfig.eventImageEntityId)}` } : null,
    cameraName: cameraConfig?.name || "Klingel",
    streamUrl: `api/camera-stream/${encodeURIComponent(camera)}${cameraConfig ? `?fallbackImage=${encodeURIComponent(cameraConfig.eventImageEntityId)}` : ""}`,
    // Letztes Event-Bild der Klingel: sofort sichtbar, solange Live startet oder falls Live ausfällt.
    imageUrl: cameraConfig?.eventImageEntityId && isEntityId(cameraConfig.eventImageEntityId)
      ? `api/camera-image/${encodeURIComponent(cameraConfig.eventImageEntityId)}?v=${encodeURIComponent(readStateFromMap(stateMap, cameraConfig.eventImageEntityId)?.state || String(Date.now()))}`
      : "",
    lights: getDoorbellLights().map((entityId) => {
      const state = readStateFromMap(stateMap, entityId);
      return {
        entityId,
        name: String(state?.attributes?.friendly_name || entityId),
        state: state?.state || "unavailable"
      };
    })
  });
});

const HA_STRUCTURE_EVENTS = ["area_registry_updated", "device_registry_updated", "entity_registry_updated", "floor_registry_updated"];
function handleHaEvent(eventType: string, data: any): void {
  if (HA_STRUCTURE_EVENTS.includes(eventType) || (eventType === "state_changed" && (!data?.new_state || !data?.old_state))) {
    invalidateHaCaches();
    registriesCache = null;
    registryGeneration++;
    liveSourceRefreshAt = 0;
    doorbellAutoDetectAt = 0;
    if (eventType !== "state_changed") { return; }
  }
  if (eventType === "wallpanel_notify") {
    // Aus HA-Automationen: event wallpanel_notify mit tablet, title, message, duration (oder command: doorbell/reload)
    const target = typeof data?.tablet === "string" ? data.tablet : "all";
    if (data?.command === "doorbell") { triggerDoorbell("HA-Event", target); return; }
    if (data?.command === "reload" || data?.command === "identify") {
      if(data.command === "reload") { panelFeatures.requestReload(tabletRegistry.resolveTargets(target)); }
      else { tabletRegistry.enqueue(tabletRegistry.resolveTargets(target), { type: "identify" }); }
      return;
    }
    if (data?.command === "sound" || (data?.sound && !data?.message)) {
      // Nur einen Ton abspielen, ohne Mitteilung.
      tabletRegistry.enqueue(tabletRegistry.resolveTargets(target), { type: "sound", sound: normalizeSound(data.sound, "ping") });
      return;
    }
    if (typeof data?.message === "string" && data.message.trim()) {
      sendNotice({ target, title: data.title, message: data.message, duration: data.duration, sound: data.sound, speak: data.speak })
        .catch((error) => console.warn(`Mitteilung aus HA fehlgeschlagen: ${describeError(error)}`));
    }
    return;
  }

  if (eventType === "state_changed") {
    const doorbellEntity = getDoorbellEntity();
    if (!doorbellEntity || data?.entity_id !== doorbellEntity) { return; }
    const newState = data?.new_state?.state;
    const oldState = data?.old_state?.state;
    if (!newState || newState === oldState || newState === "unavailable" || newState === "unknown") { return; }
    // binary_sensor/input_boolean: nur beim Einschalten; event-Entities: jeder neue Zeitstempel.
    if (/^event\./.test(doorbellEntity) ? !!oldState : newState === "on") {
      triggerDoorbell(doorbellEntity);
    }
  }
}

app.use((req: Request, res: Response) => {
  if (req.path.startsWith("/api/")) { res.status(404).json({ ok: false, message: "Unbekannter Endpunkt." }); return; }
  res.redirect(302, "/panel/");
});

// ---------------------------------------------------------------------------
// Gate entity state-change tracking via HA WebSocket
// ---------------------------------------------------------------------------

type GateWatchEntry = {
  label: string;
  kind: ActivityEntry["kind"];
};

const GATE_WATCH: Readonly<Record<string, GateWatchEntry>> = {
  [ENTITIES.sensors.torStatus]:          { label: "Torstatus",         kind: "state"  },
  [ENTITIES.switches.smartControl]:      { label: "Smarte Steuerung",  kind: "state"  },
  [ENTITIES.switches.torAutomatik]:      { label: "Automatik",         kind: "state"  },
  [ENTITIES.switches.torDauerAuf]:       { label: "Dauerauf",          kind: "state"  },
  [ENTITIES.buttons.autoOpen]:           { label: "Automatik-Öffnen",  kind: "action" },
  [ENTITIES.binarySensors.endschalterAuf]: { label: "Endschalter Auf", kind: "state"  },
  [ENTITIES.binarySensors.endschalterZu]: { label: "Endschalter Zu",  kind: "state"  },
  [ENTITIES.binarySensors.lichtschranke]: { label: "Lichtschranke",   kind: "state"  },
  [ENTITIES.sensors.schliessZeit]:       { label: "Schließzeit",       kind: "sensor" },
  [ENTITIES.sensors.fahrZeit]:           { label: "Fahrzeit",          kind: "sensor" },
};

/** Last numeric value logged per sensor — to avoid logging every-second updates. */
const numericLastLogged: Record<string, number | null> = {};

function shouldLogNumeric(entityId: string, rawState: string): boolean {
  const val = parseFloat(rawState);
  if (!Number.isFinite(val)) return false;           // unavailable / unknown

  const last = numericLastLogged[entityId] ?? null;
  numericLastLogged[entityId] = val;

  if (last === null) return val > 0;                  // Startup: only log if already counting
  if (val === 0 && last !== 0) return true;           // Countdown reached zero
  if (val > 0 && last === 0) return true;             // Countdown started
  return Math.abs(val - last) >= 10;                  // Changed by 10+ (steps / seconds)
}

function formatTrigger(userId: string | null, origin: string): string | undefined {
  if (userId) return "Nutzer";
  if (origin === "REMOTE") return "API";
  if (origin === "LOCAL") return "Automatisierung";
  return undefined;
}

function formatGateAction(entityId: string, newState: string, label: string): string {
  // torStatus: ESP state as-is ("offen", "geschlossen", "öffnet", "schließt", …)
  if (entityId === ENTITIES.sensors.torStatus) return `${label}: ${newState}`;

  // Switches
  if (entityId === ENTITIES.switches.smartControl ||
      entityId === ENTITIES.switches.torAutomatik  ||
      entityId === ENTITIES.switches.torDauerAuf) {
    return `${label}: ${newState === "on" ? "EIN" : newState === "off" ? "AUS" : newState}`;
  }

  // Button press (autoOpen) — state is an ISO timestamp on press
  if (entityId === ENTITIES.buttons.autoOpen) return `${label}: ausgelöst`;

  // Binary sensors
  if (entityId === ENTITIES.binarySensors.endschalterAuf) {
    return newState === "on" ? "Endschalter Auf: ausgelöst" : "Endschalter Auf: freigegeben";
  }
  if (entityId === ENTITIES.binarySensors.endschalterZu) {
    return newState === "on" ? "Endschalter Zu: ausgelöst" : "Endschalter Zu: freigegeben";
  }
  if (entityId === ENTITIES.binarySensors.lichtschranke) {
    return newState === "on" ? "Lichtschranke: unterbrochen" : "Lichtschranke: frei";
  }

  // Numeric sensors
  if (entityId === ENTITIES.sensors.schliessZeit) return `${label}: ${newState} s`;
  if (entityId === ENTITIES.sensors.fahrZeit)     return `${label}: ${newState} s`;

  return `${label}: ${newState}`;
}


app.listen(PORT, "0.0.0.0", () => {
  let observing = false;
  const observePanel = async () => {
    if (observing) { return; } observing=true;
    try { const structure=await buildHaStructure(); panelFeatures.observe(structure.entities); }
    catch { /* A connection failure must never resolve existing device problems. */ }
    finally { observing=false; }
  };
  void observePanel(); setInterval(observePanel,15000);
  void watchHouse(); setInterval(() => { void watchHouse(); }, 30000);
  console.log(`Wallpanel läuft auf Port ${PORT}`);

  refreshDoorbellAutoDetect().then(() => {
    console.log(`Klingel-Signal: ${getDoorbellEntity() || "nicht gefunden (in den Optionen unter Tablets einstellen)"}`);
  });
  subscribeToHaEvents(HA_URL, HA_TOKEN, ["state_changed", "wallpanel_notify", ...HA_STRUCTURE_EVENTS], handleHaEvent);

  subscribeToStateChanges(
    HA_URL,
    HA_TOKEN,
    Object.keys(GATE_WATCH),
    (entityId, newState, oldState, evtCtx) => {
      const entry = GATE_WATCH[entityId];
      if (!entry) return;
      if (entityId === ENTITIES.sensors.torStatus) gateHold.onGateState(newState);
      if (entityId === ENTITIES.binarySensors.lichtschranke) gateHold.onBarrier(newState);

      // Numeric sensors: only log on significant change
      if (entry.kind === "sensor") {
        if (!shouldLogNumeric(entityId, newState)) return;
      }

      const action  = formatGateAction(entityId, newState, entry.label);
      const trigger = formatTrigger(evtCtx.userId, evtCtx.origin);
      // context = previous state (for state entries) or current torStatus (for actions/sensors)
      const ctx = (entry.kind === "state" || entry.kind === "sensor")
        ? (oldState ?? undefined)
        : readCachedGateState();

      console.log(`[gate-watch] ${action}${trigger ? ` (${trigger})` : ""}${oldState ? ` | vorher: ${oldState}` : ""}`);
      logActivity("gate", action, true, undefined, ctx, entry.kind, trigger);
    }
  );
});
