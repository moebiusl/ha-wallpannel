import fs from "fs";
import path from "path";
import crypto from "crypto";

// Tablet-Verwaltung: Jedes Tablet hat eine eigene Kennung (im Browser gespeichert), meldet sich
// regelmäßig per Sync und bekommt dabei seine zentral gepflegte Konfiguration und offene Befehle
// (Mitteilung, Klingel, Identifizieren, Neu laden). Konfiguriert wird vom Mac aus über die Optionen.

export type TabletConfig = {
  name?: string;
  room?: string;
  panelId?: string;
  rooms?: string[];
  large?: boolean;
  screensaver?: { enabled: boolean; minutes: number };
  nightMode?: {
    enabled: boolean;
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
    brightness: number;
    /** Schwächere Stufe am Abend bis zum Beginn der Nacht. */
    evening?: { enabled: boolean; startHour: number; startMinute: number; brightness: number };
  };
  /** Startseite: große Fläche (Kamera, Meine Räume, Wetter) und die drei Kacheln oben. */
  home?: { main: string; tiles: string[]; side?: string; outside?: string[]; music?: boolean };
  doorbellWake?: boolean;
  /** Verbrauchs-Timer als App auf diesem Tablet anzeigen (Standard: aus). */
  usageTimer?: boolean;
  /** Töne bei Klingel und Mitteilungen abspielen (Standard: an). */
  sounds?: boolean;
  /** Es gibt nur noch ein Design (panel); alte Werte (classic, home, apartment) werden als panel gelesen. */
  theme?: string;
};

export const SOUNDS = ["gong", "glocke", "ping", "hinweis", "alarm"] as const;

/** Gültiger Tonname, "none" für stumm, sonst der Standard. */
export function normalizeSound(value: unknown, fallback: string): string {
  const sound = String(value || "").trim().toLowerCase();
  if (sound === "none" || sound === "aus") { return "none"; }
  return (SOUNDS as readonly string[]).includes(sound) ? sound : fallback;
}

export type TabletRecord = {
  id: string;
  config: TabletConfig;
  createdAt: number;
  lastSeen: number;
  page: string;
  userAgent: string;
  ip: string;
};

export type TabletCommand = {
  type: "notify" | "doorbell" | "doorbell-close" | "identify" | "reload" | "sound";
  createdAt: number;
  title?: string;
  message?: string;
  duration?: number;
  camera?: string;
  sound?: string;
  /** Darstellung der Mitteilung: info, warning, urgent (aus dem Ton abgeleitet, bleibt auch bei Stumm). */
  level?: string;
  /** Vorgelesene Mitteilung (über den Audio-Proxy des Add-ons). */
  speechUrl?: string;
  /** Antwort-Knöpfe unter einer Durchsage und die Kennung, unter der geantwortet wird. */
  noticeId?: string;
  replies?: string[];
};

export function levelForSound(sound: string | undefined): string {
  if (sound === "alarm") { return "urgent"; }
  if (sound === "hinweis" || sound === "glocke") { return "warning"; }
  return "info";
}

export type TabletsSettings = {
  doorbellEntity: string;
  doorbellCamera: string;
  /** Licht-Buttons im Klingel-Popup (leer = automatisch erkennen). */
  doorbellLights: string[];
  doorbellSound: string;
  /** Sprachausgabe (tts-Entität) und Stimme für Durchsagen; leer = Standard-Assistent aus Home Assistant. */
  ttsEngine: string;
  ttsVoice: string;
  noticeSound: string;
  /** Schnell-Durchsagen im Durchsage-Fenster der Tablets. */
  announcementPresets: string[];
  /** Entität, die den Boiler einschaltet (Szene/Skript/Schalter); leer = automatisch erkennen. */
  boilerEntity?: string;
};

type TabletsFile = {
  tablets: Record<string, Omit<TabletRecord, "page" | "userAgent" | "ip"> & Partial<TabletRecord>>;
  settings: TabletsSettings;
};

const COMMAND_MAX_AGE_MS = 60 * 1000;
const COMMAND_QUEUE_LIMIT = 20;
const SCREENSAVER_MINUTES = [1, 2, 5, 10];
const HOME_MAIN = ["camera", "rooms", "weather"];
const HOME_OUTSIDE = ["forecast", "station", "pegel", "radar"];
const HOME_TILES = ["weather", "energy", "gate", "waste", "music", "climate", "house", "notices", "advent"];
const HOME_SIDE = ["show", "hide"];

function sanitizeConfig(input: unknown): TabletConfig {
  const source = (input && typeof input === "object" ? input : {}) as Record<string, any>;
  const config: TabletConfig = {};
  if (typeof source.name === "string") { config.name = source.name.trim().slice(0, 40); }
  if (typeof source.room === "string") { config.room = source.room.slice(0, 80); }
  if (Array.isArray(source.rooms)) { config.rooms = Array.from(new Set(source.rooms.filter((value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 100))).slice(0, 12); }
  if (typeof source.large === "boolean") { config.large = source.large; }
  if (typeof source.panelId === "string" && source.panelId) { config.panelId = source.panelId.slice(0, 80); }
  if (source.screensaver && typeof source.screensaver === "object") {
    const minutes = Number(source.screensaver.minutes);
    config.screensaver = {
      enabled: !!source.screensaver.enabled,
      minutes: SCREENSAVER_MINUTES.includes(minutes) ? minutes : 5
    };
  }
  if (source.nightMode && typeof source.nightMode === "object") {
    const clamp = (value: unknown, min: number, max: number, fallback: number) => {
      const n = Number(value);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
    };
    config.nightMode = {
      enabled: !!source.nightMode.enabled,
      startHour: clamp(source.nightMode.startHour, 0, 23, 22),
      startMinute: clamp(source.nightMode.startMinute, 0, 59, 0),
      endHour: clamp(source.nightMode.endHour, 0, 23, 7),
      endMinute: clamp(source.nightMode.endMinute, 0, 59, 0),
      brightness: clamp(source.nightMode.brightness, 2, 80, 15)
    };
    const evening = source.nightMode.evening;
    if (evening && typeof evening === "object") {
      config.nightMode.evening = {
        enabled: !!evening.enabled,
        startHour: clamp(evening.startHour, 0, 23, 20),
        startMinute: clamp(evening.startMinute, 0, 59, 0),
        brightness: clamp(evening.brightness, 10, 90, 50)
      };
    }
  }
  if (source.home && typeof source.home === "object") {
    const tiles: unknown[] = Array.isArray(source.home.tiles) ? source.home.tiles : [];
    config.home = {
      main: HOME_MAIN.includes(source.home.main) ? source.home.main : "camera",
      tiles: Array.from(new Set(tiles.filter((tile): tile is string => typeof tile === "string" && HOME_TILES.includes(tile)))).slice(0, 3),
      side: HOME_SIDE.includes(source.home.side) ? source.home.side : "show",
      ...(Array.isArray(source.home.outside) ? { outside: HOME_OUTSIDE.filter((block) => source.home.outside.includes(block)) } : {}),
      ...(source.home.music === true ? { music: true } : {})
    };
  }
  if (typeof source.doorbellWake === "boolean") { config.doorbellWake = source.doorbellWake; }
  if (typeof source.sounds === "boolean") { config.sounds = source.sounds; }
  if (typeof source.usageTimer === "boolean") { config.usageTimer = source.usageTimer; }
  if (typeof source.theme === "string") { config.theme = "panel"; }
  return config;
}

/** Der Hauptraum muss zu den zugeordneten Räumen gehören; sonst gilt der erste davon. */
function alignMainRoom(config: TabletConfig): TabletConfig {
  return config.rooms?.length && !config.rooms.includes(config.room || "") ? { ...config, room: config.rooms[0] } : config;
}

/** Hash über alle Dateien in public/ – ändert sich bei jedem Update, Tablets laden dann neu. */
export function computeAssetVersion(publicDir: string): string {
  const hash = crypto.createHash("sha1");
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(full); }
      else { hash.update(entry.name); hash.update(fs.readFileSync(full)); }
    }
  };
  try { walk(publicDir); } catch (_error) { hash.update(String(Date.now())); }
  return hash.digest("hex").slice(0, 12);
}

export function createTabletRegistry(filePath: string, defaults: TabletsSettings) {
  const tablets = new Map<string, TabletRecord>();
  const queues = new Map<string, TabletCommand[]>();
  let settings: TabletsSettings = { ...defaults };

  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as TabletsFile;
    for (const [id, record] of Object.entries(raw.tablets || {})) {
      tablets.set(id, {
        id,
        config: alignMainRoom(sanitizeConfig(record.config)),
        createdAt: record.createdAt || Date.now(),
        lastSeen: record.lastSeen || 0,
        page: record.page || "",
        userAgent: record.userAgent || "",
        ip: record.ip || ""
      });
    }
    settings = { ...settings, ...(raw.settings || {}) };
    if (!Array.isArray(settings.doorbellLights)) { settings.doorbellLights = []; }
  } catch (_error) {
    // Noch keine Datei – startet leer.
  }

  let lastSavedAt = 0;
  let saveTimer: NodeJS.Timeout | null = null;
  function persist(): void {
    const data: TabletsFile = { tablets: Object.fromEntries(tablets), settings };
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath + ".tmp", JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(filePath + ".tmp", filePath);
    lastSavedAt = Date.now();
  }
  function save(immediate = false): void {
    // Profile changes are durable before acknowledging; heartbeat writes stay batched.
    if (immediate) {
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
      persist(); return;
    }
    if (saveTimer) { return; }
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try { persist(); }
      catch (error) { console.error(`Tablet-Daten konnten nicht gespeichert werden: ${String(error)}`); }
    }, 2000);
  }

  function sync(id: string, info: { page: string; userAgent: string; ip: string; localConfig: unknown }) {
    let record = tablets.get(id);
    const isNew = !record;
    if (!record) {
      // Neues Tablet übernimmt seine bisherigen lokalen Einstellungen, damit sich nichts verstellt.
      record = { id, config: sanitizeConfig(info.localConfig), createdAt: Date.now(), lastSeen: 0, page: "", userAgent: "", ip: "" };
      tablets.set(id, record);
      console.log(`Neues Tablet registriert: ${id} (${info.userAgent.slice(0, 60)})`);
    }
    const changedInfo = isNew || record.page !== info.page || record.ip !== info.ip;
    record.lastSeen = Date.now();
    record.page = info.page;
    record.userAgent = info.userAgent;
    record.ip = info.ip;
    if (changedInfo || record.lastSeen - lastSavedAt > 60000) { save(); }

    const now = Date.now();
    const commands = (queues.get(id) || []).filter((command) => now - command.createdAt < COMMAND_MAX_AGE_MS);
    queues.delete(id);
    return { config: record.config, commands };
  }

  function updateConfig(id: string, config: unknown): TabletRecord | null {
    const record = tablets.get(id);
    if (!record) { return null; }
    const previous = record.config;
    const patch = sanitizeConfig(config);
    record.config = alignMainRoom({ ...record.config, ...patch });
    try { save(true); } catch (error) { record.config = previous; throw error; }
    return record;
  }

  function remove(id: string): boolean {
    queues.delete(id);
    const removed = tablets.delete(id);
    if (removed) { save(); }
    return removed;
  }

  /** Ziel: "all", Tablet-ID oder Tablet-Name (ohne Groß-/Kleinschreibung). */
  function resolveTargets(target: string | undefined): string[] {
    const wanted = String(target || "all").trim().toLowerCase();
    if (!wanted || wanted === "all" || wanted === "alle") { return Array.from(tablets.keys()); }
    return Array.from(tablets.values())
      .filter((record) => record.id.toLowerCase() === wanted || (record.config.name || "").toLowerCase() === wanted)
      .map((record) => record.id);
  }

  // Tablets, die gerade auf neue Befehle warten (Long-Poll): Sie werden sofort geweckt, statt bis zur nächsten Abfrage zu warten.
  const waiters = new Map<string, Array<() => void>>();

  /** Wartet höchstens `ms`, bis für das Tablet ein Befehl bereitliegt. */
  function waitForCommands(id: string, ms: number): Promise<void> {
    if ((queues.get(id) || []).length) { return Promise.resolve(); }
    return new Promise((resolve) => {
      const timer = setTimeout(done, ms);
      function done() {
        clearTimeout(timer);
        const list = (waiters.get(id) || []).filter((entry) => entry !== done);
        if (list.length) { waiters.set(id, list); } else { waiters.delete(id); }
        resolve();
      }
      waiters.set(id, [...(waiters.get(id) || []), done]);
    });
  }

  function enqueue(ids: string[], command: Omit<TabletCommand, "createdAt">): number {
    for (const id of ids) {
      const queue = queues.get(id) || [];
      // Tablets mit ausgeschalteten Tönen bekommen den Befehl ohne Ton (Test-Ton ausgenommen).
      const muted = tablets.get(id)?.config.sounds === false && command.type !== "sound";
      const level = command.type === "notify" ? command.level || levelForSound(command.sound) : undefined;
      queue.push({
        ...command,
        level,
        sound: muted ? "none" : command.sound,
        speechUrl: muted ? undefined : command.speechUrl,
        createdAt: Date.now()
      });
      queues.set(id, queue.slice(-COMMAND_QUEUE_LIMIT));
      for (const wake of [...(waiters.get(id) || [])]) { wake(); }
    }
    return ids.length;
  }

  function list(): TabletRecord[] {
    return Array.from(tablets.values()).sort((a, b) => (a.config.name || a.id).localeCompare(b.config.name || b.id, "de"));
  }

  function getSettings(): TabletsSettings {
    return settings;
  }

  function updateSettings(input: Partial<TabletsSettings>): TabletsSettings {
    if (typeof input.boilerEntity === "string") {
      const value = input.boilerEntity.trim();
      settings.boilerEntity = /^(scene|script|switch|input_boolean|light)\.[a-z0-9_]+$/.test(value) ? value : "";
    }
    if (typeof input.doorbellEntity === "string") { settings.doorbellEntity = input.doorbellEntity.trim(); }
    if (typeof input.doorbellCamera === "string") { settings.doorbellCamera = input.doorbellCamera.trim(); }
    if (Array.isArray(input.announcementPresets)) {
      settings.announcementPresets = input.announcementPresets
        .map((text) => String(text).trim().slice(0, 120))
        .filter((text) => text.length > 0)
        .slice(0, 12);
    }
    if (input.doorbellSound !== undefined) { settings.doorbellSound = normalizeSound(input.doorbellSound, "gong"); }
    if (input.noticeSound !== undefined) { settings.noticeSound = normalizeSound(input.noticeSound, "gong"); }
    if (typeof input.ttsEngine === "string") { settings.ttsEngine = /^[a-z0-9_.]{1,120}$/i.test(input.ttsEngine) ? input.ttsEngine : ""; }
    if (typeof input.ttsVoice === "string") { settings.ttsVoice = input.ttsVoice.trim().slice(0, 120); }
    if (Array.isArray(input.doorbellLights)) {
      settings.doorbellLights = input.doorbellLights
        .map((entityId) => String(entityId).trim())
        .filter((entityId) => /^(light|switch)\.[\w]+$/.test(entityId))
        .slice(0, 6);
    }
    save();
    return settings;
  }

  return { sync, waitForCommands, updateConfig, remove, resolveTargets, enqueue, list, getSettings, updateSettings };
}
