import fs from "fs";
import path from "path";
import { Express, Request, Response } from "express";
import { Advent, AdventError, createAdvent, decryptBundle } from "./advent";
import { createMatches, MatchError } from "./arcade-match";
import { createScores } from "./arcade-scores";

/** Ohne Datei oder Schlüssel bleibt der Kalender unsichtbar; das übrige Panel läuft weiter. */
export function loadAdvent(bundleFile: string, stateFile: string, key: string, adminPin: string, testMode = false, defaultCards: () => string[] = () => [], hasTile: (id: string) => boolean = () => false): { advent: Advent | null; problem: string } {
  if (!key) { return { advent: null, problem: "Kein Schlüssel: In den Add-on-Optionen „advent_key“ setzen." }; }
  try { return { advent: createAdvent(decryptBundle(fs.readFileSync(bundleFile, "utf8"), key), stateFile, adminPin, Date.now, testMode, defaultCards, hasTile), problem: "" }; }
  catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    return { advent: null, problem: missing ? "Kalenderdatei fehlt." : "Der Schlüssel „advent_key“ passt nicht." };
  }
}

/** null: ganze Datei; false: unerfüllbar; sonst erstes und letztes Byte. */
export function byteRange(header: string | undefined, length: number): [number, number] | false | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header || "");
  if (!match || !match[1] && !match[2]) { return null; }
  const start = match[1] ? Number(match[1]) : Math.max(0, length - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), length - 1) : length - 1;
  return start <= end && start < length ? [start, end] : false;
}

export interface AdventTablet { id: string; name: string; online: boolean; room?: string; sound?: string; tile?: boolean }

/** Ohne eigene Auswahl bekommt das Küchen-iPad den Kalender (Name oder Hauptraum) – außer ein iPad hat ihn schon als Kachel. */
export function kitchenTablets(tablets: AdventTablet[]): string[] {
  if (tablets.some((tablet) => tablet.tile)) { return []; }
  return tablets.filter((tablet) => /k(ü|ue|u)che|kitchen/i.test(`${tablet.name} ${tablet.room || ""}`)).map((tablet) => tablet.id);
}

export function registerAdventRoutes(app: Express, dataDir: string, env: NodeJS.ProcessEnv, listTablets: () => AdventTablet[] = () => []): void {
  const { advent, problem } = loadAdvent(path.join(__dirname, "../advent/calendar.enc"), path.join(dataDir, "advent.json"), (env.ADVENT_KEY || "").trim(), (env.ADVENT_PIN || "").trim(), env.ADVENT_TEST === "1", () => kitchenTablets(listTablets()), (id) => listTablets().some((tablet) => tablet.id === id && !!tablet.tile));
  if (!advent && env.ADVENT_KEY) { console.warn(`Adventskalender: ${problem}`); }

  const tabletId = (value: unknown) => typeof value === "string" && /^[\w-]{1,64}$/.test(value) ? value : "";
  const matches = createMatches();
  const scores = createScores(path.join(dataDir, "arcade-scores.json"));
  function game(run: (req: Request, tablet: string) => unknown) {
    return (req: Request, res: Response) => {
      res.setHeader("Cache-Control", "no-store");
      try { res.json({ ok: true, ...(run(req, tabletId(req.method === "GET" ? req.query.tablet : req.body?.tablet)) as object) }); }
      catch (error) {
        if (error instanceof MatchError) { res.status(error.status).json({ ok: false, message: error.message }); return; }
        res.status(500).json({ ok: false, message: "Das hat nicht geklappt." });
      }
    };
  }
  const named = (id: string) => listTablets().find((entry) => entry.id === id);
  app.get("/api/games/tablets", game((_req, tablet) => ({ tablets: listTablets().filter((entry) => entry.online && entry.id !== tablet).map((entry) => ({ id: entry.id, name: entry.name })) })));
  app.post("/api/games/match", game((req, tablet) => {
    const guest = named(tabletId(req.body?.guest)), host = named(tablet);
    if (!guest || !host) { throw new MatchError(400, "Dieses iPad ist nicht angemeldet."); }
    return { match: matches.create(req.body?.game, tablet, guest.id, host.name, req.body?.player) };
  }));
  app.get("/api/games/match/:id", game((req, tablet) => ({ match: matches.state(req.params.id, tablet) })));
  app.post("/api/games/match/:id/join", game((req, tablet) => ({ match: matches.join(req.params.id, tablet, req.body?.player) })));
  app.post("/api/games/match/:id/move", game((req, tablet) => ({ match: matches.move(req.params.id, tablet, req.body?.at) })));
  app.post("/api/games/match/:id/leave", game((req, tablet) => ({ match: matches.leave(req.params.id, tablet) })));
  app.post("/api/games/score", game((req, tablet) => {
    if (!named(tablet)) { throw new MatchError(400, "Dieses iPad ist nicht angemeldet."); }
    return { top: scores.add(req.body?.game, req.body?.name, req.body?.score) };
  }));
  function handle(run: (calendar: Advent, req: Request) => unknown) {
    return (req: Request, res: Response) => {
      res.setHeader("Cache-Control", "no-store");
      if (!advent) { res.status(404).json({ ok: false, message: problem }); return; }
      try { res.json({ ok: true, ...(run(advent, req) as object) }); }
      catch (error) {
        if (error instanceof AdventError) { res.status(error.status).json({ ok: false, message: error.message }); return; }
        console.error(`Adventskalender: ${error instanceof Error ? error.message : error}`);
        res.status(500).json({ ok: false, message: "Das hat nicht geklappt." });
      }
    };
  }

  // In Home Assistant öffnet der Seitenleisten-Eintrag (Ingress) das Webportal; so geht es auch von unterwegs.
  app.get("/", (req, res, next) => {
    if (!req.get("X-Ingress-Path")) { next(); return; }
    res.setHeader("Cache-Control", "no-store"); res.sendFile(path.join(__dirname, "../public/kalender.html"));
  });
  app.get("/kalender", (_req, res) => { res.setHeader("Cache-Control", "no-store"); res.sendFile(path.join(__dirname, "../public/kalender.html")); });
  app.get("/api/advent/state", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (!advent) { res.json({ enabled: false, problem }); return; }
    const tablet = tabletId(req.query.tablet);
    res.json({ ...advent.publicState(tablet), invite: tablet ? matches.invitation(tablet) : null, scores: scores.all() });
  });
  app.get("/api/advent/asset/:name", (req, res) => {
    // Töne haben die Endung „.mp3“ in der Adresse (alte iPads) und werden nie zwischengespeichert.
    const found = advent?.asset(String(req.params.name).replace(/\.(mp3|mp4)$/, ""));
    if (!found) { res.status(404).end(); return; }
    res.setHeader("Cache-Control", found.type.startsWith("audio/") ? "no-store" : "private, max-age=3600");
    res.setHeader("Accept-Ranges", "bytes");
    // Zeichnungen direkt aufgerufen dürfen nichts ausführen.
    res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.type(found.type);
    // Safari auf iOS spielt Töne nur ab, wenn der Server Teilbereiche liefern kann.
    const range = byteRange(req.headers.range, found.body.length);
    if (range === null) { res.send(found.body); return; }
    if (!range) { res.status(416).setHeader("Content-Range", `bytes */${found.body.length}`); res.end(); return; }
    res.status(206).setHeader("Content-Range", `bytes ${range[0]}-${range[1]}/${found.body.length}`);
    res.send(found.body.subarray(range[0], range[1] + 1));
  });
  app.post("/api/advent/task", handle((c, req) => c.task(req.body?.profile, req.body?.day, tabletId(req.body?.tablet))));
  app.post("/api/advent/answer", handle((c, req) => c.answer(req.body?.profile, req.body?.day, String(req.body?.answer ?? "").slice(0, 200))));
  app.post("/api/advent/team-answer", handle((c, req) => c.teamAnswer(req.body?.day, String(req.body?.answer ?? "").slice(0, 80))));
  app.post("/api/advent/chapter", handle((c, req) => c.chapter(req.body?.id)));
  app.post("/api/advent/chapter-answer", handle((c, req) => c.chapterAnswer(req.body?.id, req.body?.step, String(req.body?.answer ?? "").slice(0, 200))));
  app.post("/api/advent/popup/dismiss", handle((c, req) => { c.dismiss(String(req.body?.id || "").slice(0, 80)); return {}; }));
  app.get("/api/advent/finale", handle((c) => ({ finale: c.finaleView() })));
  app.post("/api/advent/finale/column", handle((c, req) => ({ finale: c.finaleColumn(req.body?.profile, req.body?.nord, req.body?.ost) })));
  app.post("/api/advent/finale/hold", handle((c, req) => ({ finale: c.finalePress(tabletId(req.body?.tablet), req.body?.fingers) })));
  app.post("/api/advent/hold", handle((c, req) => ({ hold: c.press(tabletId(req.body?.tablet), req.body?.down === true) })));
  app.post("/api/advent/admin/login", handle((c, req) => ({ token: c.adminLogin(req.body?.pin) })));
  app.post("/api/advent/admin/:action", handle((c, req) => {
    c.requireAdmin(req.body?.token);
    const action = String(req.params.action);
    if (action === "preview") { return c.preview(req.body?.day); }
    const view = action === "overview" ? c.overview() : c.adminAction(action, req.body || {});
    return { ...view, tablets: listTablets().map((tablet) => ({ ...tablet, card: c.hasCard(tablet.id), tile: !!tablet.tile, partner: c.isPartner(tablet.id) })) };
  }));
}
