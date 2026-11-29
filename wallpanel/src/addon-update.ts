import fs from "fs";
import path from "path";

/**
 * Update dieses Add-ons über den Home-Assistant-Supervisor, mit Zustand über den Neustart hinweg.
 * Beim Update ersetzt der Supervisor den laufenden Container: Der alte Prozess wird beendet, der neue liest
 * danach die Datei und weiß, dass die Installation fertig ist.
 */
export type UpdateRecord = { status: "installing" | "done" | "failed"; from: string; to: string; startedAt: number; finishedAt?: number; message?: string };
export type SupervisorInfo = { version: string; latest: string; available: boolean; slug: string };
export type AddonUpdateStatus = {
  version: string; latest: string; available: boolean;
  state: "idle" | "installing" | "done" | "failed";
  from?: string; to?: string; startedAt?: number; finishedAt?: number; message?: string;
};
/** Fehler, die der Supervisor wirklich gemeldet hat (nicht: Verbindung weg, weil der Container neu startet). */
export class SupervisorRejected extends Error {}

export const INSTALL_TIMEOUT_MS = 20 * 60 * 1000;
const INFO_CACHE_MS = 30 * 1000;
const STORE_RELOAD_MS = 30 * 60 * 1000;
const DONE_VISIBLE_MS = 60 * 60 * 1000;

export function createAddonUpdater(deps: {
  info(): Promise<SupervisorInfo | null>;
  reloadStore(): Promise<void>;
  install(slug: string): Promise<void>;
  file: string;
  now?(): number;
}) {
  const now = deps.now || Date.now;
  let record: UpdateRecord | null = null;
  try { record = JSON.parse(fs.readFileSync(deps.file, "utf8")) as UpdateRecord; } catch { record = null; }
  let cached: { at: number; info: SupervisorInfo | null } | null = null;
  let lastStoreReload = 0;

  function save(): void {
    try {
      fs.mkdirSync(path.dirname(deps.file), { recursive: true });
      if (!record) { fs.rmSync(deps.file, { force: true }); return; }
      fs.writeFileSync(deps.file + ".tmp", JSON.stringify(record), { mode: 0o600 });
      fs.renameSync(deps.file + ".tmp", deps.file);
    } catch { /* Zustand nur im Speicher */ }
  }

  async function current(force = false): Promise<SupervisorInfo | null> {
    if (!force && cached && now() - cached.at < INFO_CACHE_MS) { return cached.info; }
    if (now() - lastStoreReload > STORE_RELOAD_MS) {
      lastStoreReload = now();
      try { await deps.reloadStore(); } catch { /* Nur der Hinweis kommt später */ }
    }
    let info: SupervisorInfo | null = null;
    try { info = await deps.info(); } catch { info = null; }
    cached = { at: now(), info };
    return info;
  }

  async function status(): Promise<AddonUpdateStatus> {
    const info = await current();
    if (record?.status === "installing") {
      if (info && info.version === record.to) { record = { ...record, status: "done", finishedAt: now() }; save(); }
      else if (now() - record.startedAt > INSTALL_TIMEOUT_MS) { record = { ...record, status: "failed", finishedAt: now(), message: "Die Installation hat zu lange gedauert." }; save(); }
    }
    if (record && record.status !== "installing" && record.finishedAt && now() - record.finishedAt > DONE_VISIBLE_MS) { record = null; save(); }
    const version = info?.version || "", latest = info?.latest || version;
    return {
      version, latest, available: !!info?.available && record?.status !== "installing",
      state: record ? record.status : "idle",
      ...(record ? { from: record.from, to: record.to, startedAt: record.startedAt, finishedAt: record.finishedAt, message: record.message } : {})
    };
  }

  async function install(): Promise<{ ok: boolean; message?: string }> {
    if (record?.status === "installing") { return { ok: true }; }
    const info = await current(true);
    if (!info) { return { ok: false, message: "Supervisor nicht erreichbar." }; }
    if (!info.available) { return { ok: false, message: "Kein Update verfügbar." }; }
    record = { status: "installing", from: info.version, to: info.latest, startedAt: now() };
    save();
    // Nicht abwarten: Der Aufruf endet erst mit dem Neustart dieses Prozesses.
    deps.install(info.slug).catch((error: unknown) => {
      if (error instanceof SupervisorRejected && record?.status === "installing") {
        record = { ...record, status: "failed", finishedAt: now(), message: error.message || "Update abgelehnt." }; save();
      }
    });
    return { ok: true };
  }

  function dismiss(): void { if (record && record.status !== "installing") { record = null; save(); } }

  return { status, install, dismiss };
}
