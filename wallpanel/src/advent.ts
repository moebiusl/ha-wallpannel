/**
 * Familien-Adventskalender. Aufgaben, Lösungen und Medien liegen verschlüsselt im Add-on
 * (das Repository ist öffentlich); der Schlüssel steht nur in den Add-on-Optionen.
 * Geprüft und freigeschaltet wird ausschließlich hier, nie im Browser.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

export interface AdventTask {
  title: string; text: string; answers?: string[]; reveal?: string;
  /** "number" zeigt den Ziffernblock, "hold" ist die Aufgabe mit zwei Geräten. */
  input?: "number" | "text" | "hold";
  emoji?: string[]; images?: string[]; audio?: string[];
}
export interface AdventDay {
  day: number; date: string; release: string; popup?: boolean;
  type: "sum" | "association" | "exclude";
  numbers?: number[];
  tasks: Record<string, AdventTask>;
  team: { question?: string; answers?: string[]; hint: string; explain?: string };
}
export interface AdventBundle {
  profiles: Array<{ id: string; name: string }>;
  /** Letzter Tag, an dem die Karte noch gezeigt wird (JJJJ-MM-TT). */
  until: string;
  days: AdventDay[];
  assets: Record<string, { type: string; data: string }>;
}

export const HOLD_MS = 3000;
const BEAT_MS = 1600, HOLD_OPEN_MS = 10 * 60000, LOCK_MS = 10000, ADMIN_MS = 60 * 60000;
const POPUP_AUTO_MS = 4 * 3600000, POPUP_MANUAL_MS = 30 * 60000;

export function encryptBundle(bundle: unknown, key: string): string {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", crypto.scryptSync(key, salt, 32), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(bundle), "utf8"), cipher.final()]);
  return JSON.stringify({ v: 1, salt: salt.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") });
}
export function decryptBundle(file: string, key: string): AdventBundle {
  const box = JSON.parse(file), read = (value: string) => Buffer.from(value, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", crypto.scryptSync(key, read(box.salt), 32), read(box.iv), { authTagLength: 16 });
  decipher.setAuthTag(read(box.tag));
  return JSON.parse(Buffer.concat([decipher.update(read(box.data)), decipher.final()]).toString("utf8"));
}

/** Uhrzeit in Deutschland. Im Dezember gilt durchgehend MEZ (UTC+1). */
export function berlinTime(date: string, time: string): number {
  return Date.parse(`${date}T${time}:00+01:00`);
}
export function normalizeAnswer(value: unknown): string {
  return String(value ?? "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim().replace(/^(der|die|das|ein|eine) /, "").replace(/ /g, "");
}
/** Statt Tastatur: die Buchstaben des gesuchten Wortes, immer gleich gemischt und nie schon richtig herum. */
export function scramble(word: string, seed: string): string[] {
  const letters = Array.from(word.toUpperCase()).filter((letter) => /[A-ZÄÖÜ0-9]/.test(letter));
  const rank = (index: number) => crypto.createHash("sha256").update(`${seed}:${index}`).digest("hex");
  const mixed = letters.map((letter, index) => ({ letter, key: rank(index) })).sort((a, b) => a.key.localeCompare(b.key)).map((entry) => entry.letter);
  for (let turn = 1; turn < letters.length && mixed.join("") === letters.join(""); turn++) { mixed.push(mixed.shift()!); }
  return mixed;
}
function matches(answers: string[] | undefined, given: unknown): boolean {
  const value = normalizeAnswer(given);
  return value !== "" && (answers || []).some((answer) => normalizeAnswer(answer) === value);
}

interface Progress { startedAt?: number; solvedAt?: number; fails: number; streak: number; lockedUntil?: number }
interface State {
  progress: Record<string, Progress>;
  team: Record<string, Progress>;
  releases: Record<string, number>;
  popup: { id: string; at: number; day: number; targets: string[] } | null;
  /** iPads mit Weihnachtskarte. Nur dort erscheint die Karte und klingelt das Popup. */
  cards: string[];
  /** Erst nach der ersten Auswahl in der Verwaltung gilt die Liste; vorher das Küchen-iPad. */
  chosen?: boolean;
  /** iPads, die beim Teamknopf klingeln und den zweiten Knopf zeigen. */
  partners: string[];
  /** Weggedrückte Popups: gilt für alle iPads. */
  dismissed: string[];
  /** Von Hand geöffnete Tage: Für sie kommt kein zusätzliches automatisches Popup mehr. */
  opened: Record<string, boolean>;
  /** Was passiert ist, neueste zuerst. */
  log: Array<{ at: number; text: string }>;
  /** Nur im Testmodus: verschobene Uhr und Durchlauf, damit das Popup nach dem Zurücksetzen wiederkommt. */
  offset?: number;
  run?: number;
}
const emptyState = (): State => ({ progress: {}, team: {}, releases: {}, popup: null, cards: [], partners: [], dismissed: [], opened: {}, log: [] });

export class AdventError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function createAdvent(bundle: AdventBundle, stateFile: string, adminPin: string, realClock: () => number = Date.now, testMode = false, defaultCards: () => string[] = () => [], hasTile: (id: string) => boolean = () => false) {
  let state = emptyState();
  const clock = () => realClock() + (testMode ? state.offset || 0 : 0);
  try { state = { ...state, ...JSON.parse(fs.readFileSync(stateFile, "utf8")) }; } catch { /* noch kein Stand */ }
  const admins = new Map<string, number>();
  const attempts = new Map<string, { count: number; until: number }>();
  const hold = { id: 0, day: 0, starter: "", openUntil: 0, since: 0, seen: new Map<string, number>() };

  function save(): void {
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile + ".tmp", JSON.stringify(state));
    fs.renameSync(stateFile + ".tmp", stateFile);
  }
  function note(text: string): void { state.log.unshift({ at: clock(), text }); state.log.length = Math.min(state.log.length, 400); }
  const releaseAt = (day: AdventDay) => state.releases[day.day] ?? berlinTime(day.date, day.release);
  const released = (day: AdventDay) => clock() >= releaseAt(day);
  const profile = (id: string) => bundle.profiles.find((entry) => entry.id === id);
  /* Hörproben: Fremde Musik gehört nicht ins öffentliche Repository. Sie wird in der Verwaltung hochgeladen und liegt nur beim Add-on. */
  const mediaDir = path.join(path.dirname(stateFile), "advent-media");
  const slots = () => bundle.days.flatMap((day) => Object.values(day.tasks).flatMap((t) => (t.audio || []).flatMap((name) => [name, `${name}_lang`])));
  const mediaFile = (name: string) => slots().includes(name) && /^[a-z0-9_-]{1,40}$/i.test(name) ? path.join(mediaDir, `${name}.mp3`) : "";
  const hasMedia = (name: string) => Object.prototype.hasOwnProperty.call(bundle.assets, name) || !!mediaFile(name) && fs.existsSync(mediaFile(name));
  function storeMedia(name: string, data: unknown): void {
    const file = mediaFile(name), body = typeof data === "string" ? Buffer.from(data, "base64") : Buffer.alloc(0);
    if (!file) { throw new AdventError(404, `Kein Rätsel erwartet „${name}“.`); }
    const mp3 = body.length > 100 && (body.subarray(0, 3).toString() === "ID3" || body[0] === 0xff && (body[1] & 0xe0) === 0xe0);
    if (!mp3 || body.length > 600000) { throw new AdventError(400, "Bitte eine kurze MP3 (höchstens 600 kB)."); }
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.writeFileSync(file, body);
    note(`Verwaltung: Hörprobe ${name} hochgeladen`);
  }
  function openDay(number: unknown): AdventDay {
    const day = bundle.days.find((entry) => entry.day === Number(number));
    if (!day || !released(day)) { throw new AdventError(404, "Dieses Türchen ist noch zu."); }
    return day;
  }
  const key = (day: number, who: string) => `${day}:${who}`;
  const solved = (day: AdventDay, who: string) => !!state.progress[key(day.day, who)]?.solvedAt;
  const complete = (day: AdventDay) => Object.keys(day.tasks).every((who) => solved(day, who));
  const teamDone = (day: AdventDay) => complete(day) && (!day.team.question || !!state.team[day.day]?.solvedAt);
  function entry(map: Record<string, Progress>, id: string | number): Progress {
    return map[id] || (map[id] = { fails: 0, streak: 0 });
  }
  const lockedFor = (progress?: Progress) => Math.max(0, Math.ceil(((progress?.lockedUntil || 0) - clock()) / 1000));

  /** Falsche Antworten: beliebig viele, nach drei in Folge zehn Sekunden Pause. */
  function judge(progress: Progress, answers: string[] | undefined, given: unknown, who: string) {
    if (lockedFor(progress)) { return { correct: false, lockedFor: lockedFor(progress) }; }
    if (matches(answers, given)) { progress.solvedAt = clock(); progress.streak = 0; note(`${who}: richtig gelöst`); save(); return { correct: true, lockedFor: 0 }; }
    progress.fails++; progress.streak++; note(`${who}: falsch („${String(given).slice(0, 30)}“)`);
    if (progress.streak >= 3) { progress.streak = 0; progress.lockedUntil = clock() + LOCK_MS; }
    save();
    return { correct: false, lockedFor: lockedFor(progress) };
  }

  // Die Anmeldung der Verwaltung läuft mit der echten Uhr: Das Uhrverstellen im Testmodus meldet niemanden ab.
  function throttle(id: string, ok: boolean): void {
    const now = realClock(), previous = attempts.get(id);
    if (previous && previous.until <= now) { attempts.delete(id); }
    const current = attempts.get(id);
    if (current && current.count >= 5) { throw new AdventError(429, "Zu viele Versuche. Bitte eine Minute warten."); }
    if (!ok) { attempts.set(id, { count: (current?.count || 0) + 1, until: now + 60000 }); throw new AdventError(401, "Die PIN stimmt nicht."); }
    attempts.delete(id);
  }
  /** Ohne PIN: Wer seinen Namen antippt, bekommt seine Aufgabe. */
  function person(who: unknown): string {
    const found = profile(String(who));
    if (!found) { throw new AdventError(404, "Unbekanntes Profil."); }
    return found.id;
  }

  function task(name: unknown, number: unknown, tablet: string) {
    const who = person(name), day = openDay(number), content = day.tasks[who];
    if (!content) { throw new AdventError(404, "Für dich gibt es hier keine Aufgabe."); }
    const progress = entry(state.progress, key(day.day, who));
    if (!progress.startedAt) { progress.startedAt = clock(); note(`${profile(who)!.name}: Türchen ${day.day} begonnen`); save(); }
    if (content.input === "hold" && !progress.solvedAt && tablet) {
      Object.assign(hold, { id: hold.id + 1, day: day.day, starter: tablet, openUntil: clock() + HOLD_OPEN_MS, since: 0 });
      hold.seen.clear();
    }
    return {
      day: day.day, profile: who, solved: !!progress.solvedAt, reveal: progress.solvedAt ? content.reveal || "" : "", lockedFor: lockedFor(progress),
      title: content.title, text: content.text, input: content.input || "text", emoji: content.emoji || [],
      letters: (content.input || "text") === "text" && !progress.solvedAt ? scramble(content.answers?.[0] || "", `${day.day}:${who}`) : [],
      images: (content.images || []).filter((name) => !!bundle.assets[name]), missingImages: (content.images || []).some((name) => !bundle.assets[name]),
      audio: (content.audio || []).filter(hasMedia).map((name) => ({ short: name, long: hasMedia(`${name}_lang`) ? `${name}_lang` : "" })),
      missingAudio: (content.audio || []).some((name) => !hasMedia(name))
    };
  }
  function answer(name: unknown, number: unknown, given: unknown) {
    const who = person(name), day = openDay(number), content = day.tasks[who];
    if (!content || content.input === "hold") { throw new AdventError(400, "Diese Aufgabe wird anders gelöst."); }
    const progress = entry(state.progress, key(day.day, who));
    if (progress.solvedAt) { return { correct: true, lockedFor: 0, reveal: content.reveal || "", dayDone: teamDone(day) }; }
    const result = judge(progress, content.answers, given, `${profile(who)!.name}, Türchen ${day.day}`);
    if (result.correct && teamDone(day)) { note(`Türchen ${day.day}: gemeinsames Ergebnis freigeschaltet`); save(); }
    return { ...result, reveal: result.correct ? content.reveal || "" : "", dayDone: result.correct && teamDone(day) };
  }
  /** Die gemeinsame Frage darf an jedem Tablet beantwortet werden, sobald alle vier gelöst haben. */
  function teamAnswer(number: unknown, given: unknown) {
    const day = openDay(number);
    if (!day.team.question || !complete(day)) { throw new AdventError(400, "Erst müssen alle vier Aufgaben gelöst sein."); }
    const progress = entry(state.team, day.day);
    if (progress.solvedAt) { return { correct: true, lockedFor: 0 }; }
    const result = judge(progress, day.team.answers, given, `Gemeinsame Frage, Türchen ${day.day}`);
    if (result.correct) { note(`Türchen ${day.day}: gemeinsames Ergebnis freigeschaltet`); save(); }
    return result;
  }

  function holdState(tablet: string) {
    const now = clock(), day = bundle.days.find((entry) => entry.day === hold.day);
    const active = !!day && now < hold.openUntil;
    if (!active) { return null; }
    const pressed = [...hold.seen].filter(([, at]) => now - at < BEAT_MS).map(([id]) => id);
    const done = Object.keys(day!.tasks).some((who) => day!.tasks[who].input === "hold" && solved(day!, who));
    // Ausgewählte iPads zeigen den zweiten Knopf mit Ton; ohne Auswahl (oder wenn dort gestartet wurde) alle anderen still.
    const chosen = state.partners.filter((id) => id !== hold.starter), starter = tablet === hold.starter;
    return { id: hold.id, day: hold.day, starter, done, other: pressed.some((id) => id !== tablet),
      invite: !starter && (!chosen.length || chosen.includes(tablet)), ring: !starter && chosen.includes(tablet),
      progress: hold.since ? Math.min(1, (now - hold.since) / HOLD_MS) : 0 };
  }
  /** Beide Knöpfe auf zwei verschiedenen Geräten, gleichzeitig und ununterbrochen drei Sekunden. */
  function press(tablet: string, down: boolean) {
    const now = clock(), day = bundle.days.find((entry) => entry.day === hold.day);
    if (!day || now >= hold.openUntil || !tablet) { return null; }
    if (down) { hold.seen.set(tablet, now); } else { hold.seen.delete(tablet); }
    for (const [id, at] of hold.seen) { if (now - at >= BEAT_MS) { hold.seen.delete(id); } }
    const both = hold.seen.has(hold.starter) && hold.seen.size > 1;
    if (!both) { hold.since = 0; }
    else if (!hold.since) { hold.since = now; }
    else if (now - hold.since >= HOLD_MS) {
      const who = Object.keys(day.tasks).find((id) => day.tasks[id].input === "hold");
      if (who && !solved(day, who)) { entry(state.progress, key(day.day, who)).solvedAt = now; note(`${profile(who)?.name || who}, Türchen ${day.day}: Teamknopf geschafft`); save(); hold.openUntil = now + 20000; }
    }
    return holdState(tablet);
  }

  function summary(day: AdventDay) {
    const isReleased = released(day), all = complete(day), done = teamDone(day);
    const result: Record<string, unknown> = {
      day: day.day, releaseAt: releaseAt(day), released: isReleased, type: day.type,
      solved: bundle.profiles.filter((p) => solved(day, p.id)).map((p) => p.id), complete: all, done
    };
    if (!isReleased) { return result; }
    if (day.type === "exclude") {
      const struck = Object.keys(day.tasks).filter((who) => solved(day, who)).map((who) => Number(day.tasks[who].reveal));
      result.numbers = (day.numbers || []).map((value) => ({ value, struck: struck.includes(value) }));
    }
    // Das gemeinsame Ergebnis erscheint erst, wenn alle vier gelöst haben.
    if (all) {
      // Seit wann: Damit zeigen die iPads den Hinweis auch dann, wenn er anderswo freigeschaltet wurde.
      const completeAt = Math.max(...Object.keys(day.tasks).map((who) => state.progress[key(day.day, who)]?.solvedAt || 0));
      result.completeAt = completeAt;
      if (done) { result.doneAt = Math.max(completeAt, state.team[day.day]?.solvedAt || 0); }
      result.words = Object.keys(day.tasks).map((who) => day.tasks[who].reveal || "");
      // Wer hat was beigesteuert (für die Rechnung im Hinweis-Fenster).
      result.parts = Object.keys(day.tasks).map((who) => ({ name: profile(who)?.name || who, value: day.tasks[who].reveal || "" }));
      if (day.team.question) {
        result.question = day.team.question; result.teamLockedFor = lockedFor(state.team[day.day]);
        if (!done) { result.letters = scramble(day.team.answers?.[0] || "", `${day.day}:team`); }
      }
    }
    if (done) { result.hint = day.team.hint; result.explain = day.team.explain || ""; }
    return result;
  }
  const cardList = () => state.chosen || state.cards.length ? state.cards : defaultCards();
  const hasCard = (tablet: string) => hasTile(tablet) || cardList().includes(tablet);
  /** Von selbst klingelt nur ein Tag mit „popup“, einmal zu seiner Uhrzeit. */
  function autoPopup() {
    const now = clock();
    const day = bundle.days.find((entry) => entry.popup && !state.opened[entry.day] && now >= releaseAt(entry) && now - releaseAt(entry) < POPUP_AUTO_MS);
    return day ? { id: `day${day.day}-${releaseAt(day)}${state.run ? `-${state.run}` : ""}`, day: day.day } : null;
  }
  function popupFor(tablet: string) {
    const manual = state.popup;
    if (manual && clock() - manual.at < POPUP_MANUAL_MS && !state.dismissed.includes(manual.id) && (manual.targets.length ? manual.targets.includes(tablet) : hasCard(tablet))) { return { id: manual.id, day: manual.day }; }
    const auto = hasCard(tablet) ? autoPopup() : null;
    return auto && !state.dismissed.includes(auto.id) ? auto : null;
  }
  /** Auf einem iPad geschlossen heißt: auf allen geschlossen. */
  function dismiss(id: string) {
    const auto = autoPopup(), known = [state.popup?.id, auto?.id];
    if (!known.includes(id)) { return; }
    state.dismissed = [...new Set([...state.dismissed, id, ...(auto ? [auto.id] : [])])].slice(-20);
    save();
  }
  /** Der Countdown läuft bis zum 24. weiter, auch für Tage, deren Aufgaben noch nachkommen. */
  function nextDoor(days: AdventDay[]): { day: number; releaseAt: number } | null {
    const planned = days.filter((day) => !released(day)).sort((a, b) => releaseAt(a) - releaseAt(b))[0];
    if (planned) { return { day: planned.day, releaseAt: releaseAt(planned) }; }
    const last = days[days.length - 1];
    if (!last) { return null; }
    for (let number = last.day + 1; number <= 24; number++) {
      const at = berlinTime(`${last.date.slice(0, 8)}${String(number).padStart(2, "0")}`, "00:00");
      if (at > clock()) { return { day: number, releaseAt: at }; }
    }
    return null;
  }
  function publicState(tablet: string) {
    const now = clock(), days = [...bundle.days].sort((a, b) => a.day - b.day);
    return {
      enabled: now < berlinTime(bundle.until, "00:00") + 86400000, now, card: hasCard(tablet),
      profiles: bundle.profiles.map((p) => ({ id: p.id, name: p.name })),
      days: days.filter(released).map(summary),
      next: nextDoor(days),
      popup: popupFor(tablet), hold: holdState(tablet),
      // Solange eine Teamaufgabe offen ist, fragen die iPads häufiger nach, damit der zweite Knopf sofort erscheint.
      teamOpen: days.some((day) => released(day) && Object.keys(day.tasks).some((who) => day.tasks[who].input === "hold" && !solved(day, who))),
      sounds: { success: !!bundle.assets.successSound, popup: !!bundle.assets.popupSound, door: !!bundle.assets.doorSound, team: !!bundle.assets.teamSound },
      // Alle Türchen für die Hinweis-Seite; ein Hinweis steht erst drin, wenn der Tag geschafft ist.
      hints: days.map((day) => ({ day: day.day, hint: released(day) && teamDone(day) ? day.team.hint : "" }))
    };
  }
  /** Bild und Töne der Karte sind immer abrufbar, Medien einer Aufgabe erst nach der Freischaltung. */
  function asset(name: string) {
    const base = name.replace(/_lang$/, "");
    const open = ["card", "popupSound", "doorSound", "successSound", "teamSound"].includes(name) ||
      bundle.days.some((day) => released(day) && Object.values(day.tasks).some((t) => (t.images || []).includes(name) || (t.audio || []).includes(base) || (t.emoji || []).includes(`@${name}`)));
    if (!open || !hasMedia(name)) { return null; }
    const found = Object.prototype.hasOwnProperty.call(bundle.assets, name) ? bundle.assets[name] : null;
    return found ? { type: found.type, body: Buffer.from(found.data, "base64") } : { type: "audio/mpeg", body: fs.readFileSync(mediaFile(name)) };
  }

  function adminLogin(pin: unknown): string {
    if (!adminPin) { throw new AdventError(403, "Bitte zuerst in den Add-on-Optionen „advent_pin“ setzen."); }
    const given = crypto.createHash("sha256").update(String(pin)).digest(), wanted = crypto.createHash("sha256").update(adminPin).digest();
    throttle("admin", crypto.timingSafeEqual(given, wanted));
    const token = crypto.randomBytes(24).toString("hex");
    admins.set(token, realClock() + ADMIN_MS);
    return token;
  }
  function requireAdmin(token: unknown): void {
    if (!((admins.get(String(token)) || 0) > realClock())) { throw new AdventError(401, "Bitte mit der Kalender-PIN anmelden."); }
  }
  /** Übersicht ohne Lösungen: Auch wer verwaltet, soll mitraten können. */
  function overview() {
    return {
      now: clock(), testMode, log: state.log.slice(0, 150), media: slots().map((name) => ({ name, present: hasMedia(name) })), profiles: bundle.profiles.map((p) => ({ id: p.id, name: p.name })),
      days: [...bundle.days].sort((a, b) => a.day - b.day).map((day) => ({
        day: day.day, date: day.date, releaseAt: releaseAt(day), released: released(day), done: teamDone(day),
        tasks: bundle.profiles.filter((p) => day.tasks[p.id]).map((p) => {
          const progress = state.progress[key(day.day, p.id)];
          return { profile: p.id, name: p.name, title: day.tasks[p.id].title, startedAt: progress?.startedAt || 0, solvedAt: progress?.solvedAt || 0, fails: progress?.fails || 0 };
        })
      }))
    };
  }
  /** Aufgaben samt Lösungen – nur für die Verwaltung und nur auf ausdrücklichen Wunsch. */
  function preview(number: unknown) {
    const day = bundle.days.find((entry) => entry.day === Number(number));
    if (!day) { throw new AdventError(404, "Für diesen Tag gibt es noch keine Aufgaben."); }
    const url = (name: string) => bundle.assets[name] ? `data:${bundle.assets[name].type};base64,${bundle.assets[name].data}` : "";
    return {
      day: day.day, type: day.type, team: day.team,
      tasks: bundle.profiles.filter((p) => day.tasks[p.id]).map((p) => { const t = day.tasks[p.id]; return { name: p.name, title: t.title, text: t.text, emoji: (t.emoji || []).filter((e) => !e.startsWith("@")), input: t.input || "text", answers: t.answers || [], reveal: t.reveal || "", images: [...(t.emoji || []).filter((e) => e.startsWith("@")).map((e) => e.slice(1)), ...(t.images || [])].map(url).filter(Boolean) }; })
    };
  }
  const cleanTargets = (targets: unknown) => Array.isArray(targets) ? targets.filter((t): t is string => typeof t === "string" && /^[\w-]{1,64}$/.test(t)).slice(0, 30) : [];
  function adminAction(action: string, body: Record<string, unknown>) {
    const day = bundle.days.find((entry) => entry.day === Number(body.day));
    const who = String(body.profile || "");
    if (action === "card" || action === "partner") {
      const tablet = cleanTargets([body.tablet])[0], list = action === "card" ? "cards" : "partners";
      if (!tablet) { throw new AdventError(400, "Unbekanntes iPad."); }
      if (list === "cards") { state.cards = cardList(); state.chosen = true; }
      state[list] = state[list].filter((id) => id !== tablet).concat(body.on === true ? [tablet] : []).slice(-30);
      note(`Verwaltung: ${action === "card" ? "Weihnachtskarte" : "Zweiter Knopf mit Ton"} auf einem iPad ${body.on === true ? "eingeschaltet" : "ausgeschaltet"}`);
    } else if (testMode && (action === "test-time" || action === "test-reset")) {
      if (action === "test-reset") { state = { ...emptyState(), cards: state.cards, chosen: state.chosen, partners: state.partners, run: realClock() }; hold.openUntil = 0; }
      else {
        const wanted = body.time ? Date.parse(`${String(body.time)}:00+01:00`) : realClock();
        if (!Number.isFinite(wanted)) { throw new AdventError(400, "Bitte Datum und Uhrzeit angeben."); }
        // Neuer Durchlauf: Das Popup kommt auch auf iPads wieder, die es schon einmal gezeigt haben.
        state.offset = wanted - realClock(); state.popup = null; state.dismissed = []; state.run = realClock();
      }
    } else if (action === "media") {
      storeMedia(String(body.name || ""), body.data);
    } else if (!day) {
      throw new AdventError(404, "Unbekannter Tag.");
    } else if (action === "open") {
      // Öffnen allein bleibt still; geklingelt wird nur, wenn das Popup ausdrücklich mitgeschickt wird.
      state.releases[day.day] = Math.min(clock(), releaseAt(day)); state.opened[day.day] = true;
      note(`Verwaltung: Türchen ${day.day} geöffnet${body.popup === true ? " mit Popup" : ""}`);
      if (body.popup === true) { state.popup = { id: `m${clock()}`, at: clock(), day: day.day, targets: cleanTargets(body.targets) }; }
    } else if (action === "popup") {
      if (!released(day)) { throw new AdventError(400, "Das Türchen ist noch zu."); }
      note(`Verwaltung: Popup für Türchen ${day.day} gesendet`);
      state.popup = { id: `m${clock()}`, at: clock(), day: day.day, targets: cleanTargets(body.targets) };
    } else if (action === "time") {
      if (typeof body.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)) { throw new AdventError(400, "Uhrzeit bitte als HH:MM."); }
      delete state.opened[day.day]; state.releases[day.day] = berlinTime(day.date, body.time); note(`Verwaltung: Türchen ${day.day} auf ${body.time} Uhr gestellt`);
    } else if (action === "solve" || action === "reset") {
      if (!day.tasks[who]) { throw new AdventError(404, "Unbekannte Aufgabe."); }
      if (action === "solve") { entry(state.progress, key(day.day, who)).solvedAt = clock(); }
      else { delete state.progress[key(day.day, who)]; delete state.team[day.day]; }
      note(`Verwaltung: ${profile(who)!.name}, Türchen ${day.day} ${action === "solve" ? "als gelöst markiert" : "zurückgesetzt"}`);
    } else {
      throw new AdventError(404, "Unbekannte Aktion.");
    }
    save();
    return overview();
  }

  return { publicState, task, answer, teamAnswer, press, holdState, asset, adminLogin, requireAdmin, overview, preview, adminAction, dismiss, hasCard, isPartner: (tablet: string) => state.partners.includes(tablet) };
}
export type Advent = ReturnType<typeof createAdvent>;
