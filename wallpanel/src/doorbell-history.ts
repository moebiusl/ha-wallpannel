// Klingel-Verlauf: Zeitpunkt und ein Bild je Klingeln. Alles bleibt im Add-on und wird nach 7 Tagen gelöscht.
import fs from "fs";
import path from "path";

export const DOORBELL_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
export const DOORBELL_MAX = 60;
export type DoorbellEntry = { id: string; at: number; image: boolean };
const ID = /^\d{10,16}$/;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png" };

export function createDoorbellHistory(directory: string, clock: () => number = Date.now) {
  const file = (name: string) => path.join(directory, name);
  const imageName = (id: string): string => ["jpg", "png"].map((ext) => `${id}.${ext}`).find((name) => fs.existsSync(file(name))) || "";
  function ids(): string[] {
    try { return fs.readdirSync(directory).filter((name) => name.endsWith(".ring")).map((name) => name.slice(0, -5)).filter((id) => ID.test(id)).sort().reverse(); }
    catch { return []; }
  }
  function remove(id: string): boolean {
    if (!ID.test(id)) { return false; }
    let found = false;
    for (const ext of ["ring", "jpg", "png"]) { try { fs.unlinkSync(file(`${id}.${ext}`)); found = true; } catch { /* gab es nicht */ } }
    return found;
  }
  function prune(): void {
    ids().forEach((id, index) => { if (index >= DOORBELL_MAX || clock() - Number(id) > DOORBELL_KEEP_MS) { remove(id); } });
  }
  return {
    add(): string {
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      const id = String(clock());
      fs.writeFileSync(file(`${id}.ring`), "", { mode: 0o600 });
      prune();
      return id;
    },
    /** Ersetzt das Bild eines Eintrags; unbekannte Bildarten und gelöschte Einträge werden ignoriert. */
    setImage(id: string, data: Buffer, contentType: string): boolean {
      const ext = TYPES[contentType.split(";")[0].trim().toLowerCase()];
      if (!ID.test(id) || !ext || !data.length || data.length > 5_000_000 || !fs.existsSync(file(`${id}.ring`))) { return false; }
      const old = imageName(id);
      if (old) { fs.unlinkSync(file(old)); }
      fs.writeFileSync(file(`${id}.${ext}`), data, { mode: 0o600 });
      return true;
    },
    list(): DoorbellEntry[] { prune(); return ids().map((id) => ({ id, at: Number(id), image: Boolean(imageName(id)) })); },
    image(id: string): { path: string; contentType: string } | null {
      const name = ID.test(id) ? imageName(id) : "";
      return name ? { path: file(name), contentType: name.endsWith(".png") ? "image/png" : "image/jpeg" } : null;
    },
    remove,
    clear(): number { const all = ids(); all.forEach(remove); return all.length; },
    prune
  };
}
