/**
 * Szenen-Paare: „Hof Kompl.“ + „Hof Kompl. ENDE“ werden zu einem Schalter (starten / beenden).
 * Ob die Szene aktiv ist, wird aus den echten Zuständen abgeleitet – auch wenn sie anders beendet wurde.
 */
type State = { entity_id: string; state: string; attributes?: Record<string, unknown> };

/** Sollzustände einer Szene (aus /api/config/scene/config/<id>). */
export type SceneTargets = Record<string, string>;

export type ScenePair = { base: string; end: string };

const END_SUFFIX = /(?:\s*ENDE|[\s_-]+[Ee]nde)\s*$/;
/** Zustände, die sich sinnvoll vergleichen lassen (Zeitstempel- und Zahlenzustände nicht). */
const COMPARABLE = new Set(["on", "off", "open", "closed", "locked", "unlocked", "heat", "cool", "auto", "heat_cool"]);
const ON_LIKE = new Set(["on", "open", "unlocked", "heat", "cool", "auto", "heat_cool"]);

function sceneName(state: State): string {
  return String(state.attributes?.friendly_name || state.entity_id.slice("scene.".length)).replace(/^\s*#\s*/, "").trim();
}
const key = (name: string) => name.toLowerCase().replace(/[\s_.\-]+/g, "");

/** Paare anhand der Namen: Eine Szene „X ENDE“ gehört zur Szene „X“. */
export function findScenePairs(states: State[]): ScenePair[] {
  const scenes = states.filter((state) => state.entity_id.startsWith("scene."));
  const byName = new Map<string, string>();
  for (const scene of scenes) { if (!END_SUFFIX.test(sceneName(scene))) { byName.set(key(sceneName(scene)), scene.entity_id); } }
  const pairs: ScenePair[] = [];
  for (const scene of scenes) {
    const name = sceneName(scene);
    if (!END_SUFFIX.test(name)) { continue; }
    const base = byName.get(key(name.replace(END_SUFFIX, "")));
    if (base) { pairs.push({ base, end: scene.entity_id }); }
  }
  return pairs;
}

/** Antwort von Home Assistant → Sollzustände; Einträge dürfen "on" oder { state: "on" } sein. */
export function parseSceneTargets(config: unknown): SceneTargets | null {
  const entities = config && typeof config === "object" ? (config as { entities?: unknown }).entities : null;
  if (!entities || typeof entities !== "object") { return null; }
  const targets: SceneTargets = {};
  for (const [entityId, value] of Object.entries(entities as Record<string, unknown>)) {
    const raw = value && typeof value === "object" ? (value as { state?: unknown }).state : value;
    // YAML kann on/off als Wahrheitswert liefern.
    const state = raw === true ? "on" : raw === false ? "off" : typeof raw === "string" ? raw : "";
    if (state) { targets[entityId] = state; }
  }
  return targets;
}

function activatedAt(state: State | undefined): number {
  const time = Date.parse(state?.state || "");
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Aktiv, wenn alle unterscheidenden Sollzustände erfüllt sind – oder die Szene zuletzt gestartet (nicht beendet)
 * wurde und noch mindestens eines ihrer Geräte an ist. Ist alles aus (egal wodurch), gilt sie als beendet.
 */
export function isSceneActive(pair: ScenePair, states: Map<string, State>, base: SceneTargets | null, end: SceneTargets | null): boolean {
  const startedLast = activatedAt(states.get(pair.base)) > activatedAt(states.get(pair.end));
  if (!base) {
    // Ohne lesbare Konfiguration: Mitglieder der Szene und die Reihenfolge der Aktivierungen.
    const members = states.get(pair.base)?.attributes?.entity_id;
    return startedLast && Array.isArray(members) && members.some((id) => ON_LIKE.has(states.get(String(id))?.state || ""));
  }
  const relevant = Object.keys(base).filter((id) => {
    const current = states.get(id)?.state;
    return COMPARABLE.has(base[id]) && current !== undefined && current !== "unavailable" && current !== "unknown" && (!end || end[id] !== base[id]);
  });
  if (!relevant.length) { return false; }
  if (relevant.every((id) => states.get(id)!.state === base[id])) { return true; }
  return startedLast && relevant.some((id) => ON_LIKE.has(base[id]) && states.get(id)!.state === base[id]);
}
