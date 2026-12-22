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
  /** "number" zeigt den Ziffernblock, "hold" ist die Aufgabe mit zwei Geräten.
   *  "pick" (mehrere auswählen), "sort" (Reihenfolge legen) und "words" (eines antippen) arbeiten mit `items`.
   *  "abc" ist die Buchstabentastatur für Geheimschriften (Legekärtchen würden die Lösung verraten).
   *  "puzzle", "memory", "sequence" und "nonogram" sind kleine Spiele; geprüft wird immer hier.
   *  "wipe" ist ein Bild unter Schnee zum Freiwischen, "lock" schiebt Fundkarten in Fächer. */
  input?: "number" | "text" | "abc" | "hold" | "pick" | "sort" | "words" | "puzzle" | "memory" | "sequence" | "nonogram" | "wipe" | "lock" | "spell" | "choice" | "match"
    | "pairs" | "sudoku" | "circuit" | "maze" | "stars" | "spots" | "lens" | "flash" | "code" | "piano" | "arcade";
  items?: Array<{ id: string; label: string; image?: string; icons?: string[]; break?: boolean; note?: string; sound?: string; pair?: string }>;
  /** "memory": zwei Namen spielen abwechselnd gegeneinander. */
  duel?: string[];
  /** Symbole in Reihen, die zur Frage gehören. */
  grid?: string[][];
  puzzle?: { image: string; rows: number; cols: number; shuffle: number[] };
  rounds?: string[][];
  nonogram?: { rows: number[][]; cols: number[][] };
  emoji?: string[]; images?: string[]; audio?: string[];
  /** Nach der Lösung rechnet eine Animation die Quersumme der Antwort vor. */
  digitSum?: boolean;
  /** Erklärt nach der richtigen Antwort, was die große Zahl bedeutet. */
  praise?: string;
  /** "spell": Buchstabenkästchen; `pool` sind die angebotenen Buchstaben, sonst genau die der Lösung. */
  pool?: string;
  /** Tipp, den man auf Wunsch aufklappt. */
  help?: string;
  /** Nach der Lösung zählt eine Animation die Buchstaben. */
  countLetters?: boolean;
  /** Zahlenfeld mit Doppelpunkt. */
  mask?: "time" | "code4";
  /** "match": Schattenumrisse in Viererreihen; `want` ist die passende Karte, ohne `want` bleibt der Platz leer. */
  shadows?: Array<{ image: string; want?: string }>;
  /** Beschriftungen unter den Symbolen aus `grid`. */
  gridText?: string[][];
  /** Beschriftungen der Hörknöpfe aus `audio`; ohne sie heißen sie „Lied 1“ usw. */
  audioLabels?: string[];
  /** "sudoku": 4×4 mit Vorgaben, 0 ist frei. */
  sudoku?: number[][];
  /** "circuit": Leitungsstücke zum Drehen; Strom von links oben nach rechts unten. */
  circuit?: { cols: number; tiles: Array<{ shape: "straight" | "corner"; rotation: number }> };
  /** "maze": Zeilen mit S (Start), Z (Ziel), # (Wand) und Punkten. */
  maze?: string[];
  /** "stars": Punkte in Prozent, in Reihenfolge zu verbinden. */
  stars?: number[][];
  /** "spots": Stellen in den Bildern aus `images`, in Prozent der Breite und Höhe. */
  spots?: Array<{ id: string; x: number; y: number; r: number }>;
  /** "lens": Zeichen, die nur unter der Lupe erscheinen: [x, y, Zeichen]. */
  lens?: { image: string; letters: Array<[number, number, string]> };
  /** "flash": Bilder, die man sich kurz merkt, bevor die Auswahl erscheint. */
  flash?: { seconds: number; images: string[] };
  /** "piano": Tasten mit Tönen. */
  keys?: Array<{ label: string; sound: string }>;
  /** "spell" mit mehreren Wörtern: jedes Wort bekommt nur seine eigenen Buchstaben. */
  split?: boolean;
  /** "arcade": ein Spiel aus der Spielhalle mit festem Ziel; gespielt wird auf dem iPad, die Lösung heißt „geschafft“. */
  arcade?: { game: string; goal: number; together?: boolean };
  /** "lock": Funde, die in einem früheren Schritt schon eingesetzt wurden. */
  spent?: string[];
  /** "pick": Die Sachen werden in ein gezeichnetes Ziel gezogen. */
  into?: "boot";
  /** "lock": Die Fächer liegen unter dem Bild, damit nichts verdeckt wird. */
  below?: boolean;
}
export interface AdventDay {
  day: number; date: string; release: string; popup?: boolean;
  /** "digits": Ziffernsumme (Rechenweg in `explain`); "reveal": nach vier Lösungen steht der Hinweis fest. */
  type: "sum" | "association" | "exclude" | "digits" | "reveal";
  numbers?: number[];
  tasks: Record<string, AdventTask>;
  team: { question?: string; answers?: string[]; hint: string; explain?: string; input?: "abc"; symbol?: string; note?: string; series?: { key: string; at: number } };
}
/** Story-Kapitel: Schritte nacheinander, erst wenn die nötigen Tage geschafft sind. */
export interface AdventChapter {
  id: string; day: number; date: string; release: string; title: string;
  requires: number[]; intro: string; image?: string; steps: AdventTask[];
  outro: string; outroImage?: string;
  /** Kleines Bild für die Station in der Übersicht; `coverDone` erst, wenn das Kapitel geschafft ist. */
  cover?: string; coverDone?: string;
  call?: { caller: string; text: string; ring?: string; voice?: string };
  /** Ein Spiel, das erst das geschaffte Kapitel für „Games“ freischaltet. */
  game?: string;
}
/** Das letzte Türchen: Spalten einsetzen, gemeinsam lesen, Kartenflug, Film, Gutschein. */
export interface FinaleConfig {
  date: string; release: string;
  /** Je Profil eine Spalte der Karte: eine Zahl für die Nord-, eine für die Ost-Reihe. */
  columns: Record<string, { nord: string; ost: string }>;
  /** Zeichen der Plätze in beiden Reihen. */
  symbols: { nord: string[]; ost: string[] };
  clues: Array<{ symbol: string; label: string }>;
  message: string[];
  result: { lat: string; lon: string; pin: { lat: number; lon: number } };
  /** Kartenbilder von weit nach nah; x, y: Stelle des Ziels im Bild (0–1). */
  stages: Array<{ asset: string; zoom: number; x: number; y: number }>;
  film: string; poster: string; music?: { hints: string; rush: string; unlock: string };
  /** Die Attraktionen, die nach dem Film als Liste erscheinen. */
  attractions?: Array<{ title: string; image: string }>;
  voucher: { title: string; subtitle: string; text: string; valid: string };
}
export interface AdventBundle {
  profiles: Array<{ id: string; name: string }>;
  /** Namen zur Auswahl in der Bestenliste der Games; sonst die Profile. */
  players?: string[];
  /** Letzter Tag, an dem die Karte noch gezeigt wird (JJJJ-MM-TT). */
  until: string;
  days: AdventDay[];
  chapters?: AdventChapter[];
  finale?: FinaleConfig;
  assets: Record<string, { type: string; data: string }>;
}

export const HOLD_MS = 3000;
/** Beim Finale halten fünf Hände den Schlüssel: Oscar, Lotte, Jannik, Mama und Papa. */
export const FINALE_HANDS = 5;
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

/** Stromweg: Seiten 0 oben, 1 rechts, 2 unten, 3 links; die Quelle liegt links vom ersten Stück, die Lampe rechts vom letzten. */
export function circuitLit(circuit: NonNullable<AdventTask["circuit"]>, turns: number[]): boolean {
  const { cols, tiles } = circuit, rows = tiles.length / cols;
  const ports = (i: number) => (tiles[i].shape === "straight" ? [1, 3] : [1, 2]).map((side) => (side + turns[i]) % 4);
  let at = 0, entry = 3;
  for (let step = 0; step <= tiles.length * 4; step++) {
    const open = ports(at);
    if (!open.includes(entry)) { return false; }
    const out = open.find((side) => side !== entry)!;
    if (at === tiles.length - 1 && out === 1) { return true; }
    const row = Math.floor(at / cols) + [-1, 0, 1, 0][out], col = at % cols + [0, 1, 0, -1][out];
    if (row < 0 || row >= rows || col < 0 || col >= cols) { return false; }
    at = row * cols + col; entry = (out + 2) % 4;
  }
  return false;
}
/** Der Weg aus Pfeilen (U, R, D, L) muss ohne Wandberührung auf dem Ziel enden. */
export function mazeSolved(maze: string[], moves: string): boolean {
  let row = maze.findIndex((line) => line.includes("S")), col = maze[row]?.indexOf("S") ?? -1;
  if (col < 0 || moves.length > 40) { return false; }
  for (const move of moves) {
    const step = ({ U: [-1, 0], R: [0, 1], D: [1, 0], L: [0, -1] } as Record<string, number[]>)[move];
    if (!step) { return false; }
    row += step[0]; col += step[1];
    if (!maze[row]?.[col] || maze[row][col] === "#") { return false; }
  }
  return maze[row][col] === "Z";
}
/** Symbolcode: wie viele Zeichen kommen vor, wie viele stehen schon richtig. */
export function codeFeedback(task: AdventTask, given: string): { symbols: number; places: number } {
  const wanted = (task.answers?.[0] || "").split(","), parts = given.split(","), tried = parts.length === wanted.length && new Set(parts).size === wanted.length ? parts : [];
  return { symbols: tried.filter((id) => wanted.includes(id)).length, places: tried.filter((id, i) => wanted[i] === id).length };
}

/** Antworten der Antipp-Rätsel sind Kennungen: "pick", "spots", Paare ohne, alles andere mit Reihenfolge. */
function solves(task: AdventTask, given: unknown): boolean {
  const input = task.input, value = String(given ?? "");
  if (!input || input === "number" || input === "text" || input === "abc" || input === "spell") { return matches(task.answers, given); }
  if (input === "circuit") { const turns = value.split(",").map(Number); return !!task.circuit && turns.length === task.circuit.tiles.length && turns.every((turn) => turn >= 0 && turn < 4 && Number.isInteger(turn)) && circuitLit(task.circuit, turns); }
  if (input === "maze") { return !!task.maze && mazeSolved(task.maze, value); }
  const flat = (text: string) => input === "pick" || input === "spots" ? text.split(",").sort().join(",")
    : input === "memory" ? text.split(",").map((pair) => pair.split("+").sort().join("+")).sort().join(",")
    : input === "pairs" ? text.split(",").sort().join(",") : text;
  return value !== "" && (task.answers || []).some((answer) => flat(answer) === flat(value));
}
/** Für Protokoll und Verwaltung: Kennungen wieder als Wörter. */
function readable(task: AdventTask | undefined, value: string): string {
  if (task?.input === "puzzle") { return "Bild zusammensetzen"; }
  if (task?.input === "memory") { return "alle Paare"; }
  if (task?.input === "nonogram") { return value.replace(/(.{5})(?=.)/g, "$1 "); }
  if (task?.input === "sudoku") { return value.replace(/(.{4})(?=.)/g, "$1 "); }
  if (task?.input === "circuit") { return "Leitung gedreht"; }
  if (task?.input === "arcade") { return "Spielziel erreicht"; }
  if (task?.input === "maze") { return value.replace(/U/g, "↑").replace(/R/g, "→").replace(/D/g, "↓").replace(/L/g, "←"); }
  if (!task?.items) { return value; }
  return value.split(",").map((part) => part.split("+").map((id) => task.items!.find((item) => item.id === id)?.label || id).join(" + ")).join(", ");
}

interface Progress { startedAt?: number; solvedAt?: number; fails: number; streak: number; lockedUntil?: number }
interface State {
  progress: Record<string, Progress>;
  chapters: Record<string, Progress & { step: number }>;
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
  /** Finale: wer seine Spalte eingesetzt hat, wann gemeinsam gelesen wurde und die Zeile unter dem Gutschein. */
  finale?: { cols: Record<string, boolean>; read?: number; note?: string };
  /** Was passiert ist, neueste zuerst. */
  log: Array<{ at: number; text: string }>;
  /** Nur im Testmodus: verschobene Uhr und Durchlauf, damit das Popup nach dem Zurücksetzen wiederkommt. */
  offset?: number;
  run?: number;
}
const emptyState = (): State => ({ progress: {}, chapters: {}, team: {}, releases: {}, popup: null, cards: [], partners: [], dismissed: [], opened: {}, log: [] });

export class AdventError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Zusätzliche Lieder der Spielhalle, frei zusammen mit dem Rhythmusspiel. */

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
  const chapters = () => bundle.chapters || [];
  /** Die Anrufstimme liegt dabei, darf aber in der Verwaltung durch eine eigene Aufnahme ersetzt werden. */
  const voices = () => chapters().flatMap((c) => c.call?.voice ? [c.call.voice] : []);
  const slots = () => [...bundle.days.flatMap((day) => Object.values(day.tasks).flatMap((t) => (t.audio || []).flatMap((name) => [name, `${name}_lang`]))), ...voices()];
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
  function judge(progress: Progress, task: AdventTask, given: unknown, who: string) {
    if (lockedFor(progress)) { return { correct: false, lockedFor: lockedFor(progress) }; }
    if (solves(task, given)) { progress.solvedAt = clock(); progress.streak = 0; note(`${who}: richtig gelöst`); save(); return { correct: true, lockedFor: 0 }; }
    progress.fails++; progress.streak++; note(`${who}: falsch („${readable(task, String(given)).slice(0, 60)}“)`);
    // Beim Symbolcode gehört das Ausprobieren dazu: keine Pause, dafür eine Rückmeldung.
    if (progress.streak >= 3 && task.input !== "code") { progress.streak = 0; progress.lockedUntil = clock() + LOCK_MS; }
    save();
    return { correct: false, lockedFor: lockedFor(progress), ...(task.input === "code" ? { feedback: codeFeedback(task, String(given)) } : {}) };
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
    return { day: day.day, profile: who, ...taskContent(content, progress, `${day.day}:${who}`) };
  }
  const digits = (content: AdventTask, progress?: Progress) => content.digitSum && progress?.solvedAt ? content.answers?.[0] || "" : "";
  const praise = (content: AdventTask, progress?: Progress) => progress?.solvedAt ? content.praise || "" : "";
  const counted = (content: AdventTask, progress?: Progress) => content.countLetters && progress?.solvedAt ? content.answers?.[0] || "" : "";
  /** Was das iPad von einer Aufgabe sehen darf: nie die Lösung. */
  function taskContent(content: AdventTask, progress: Progress, seed: string) {
    const known = (name?: string) => name && bundle.assets[name] ? name : "";
    return {
      solved: !!progress.solvedAt, reveal: progress.solvedAt ? content.reveal || "" : "", lockedFor: lockedFor(progress), digits: digits(content, progress), praise: praise(content, progress),
      title: content.title, text: content.text, input: content.input || "text", emoji: content.emoji || [],
      letters: ((content.input || "text") === "text" || content.input === "spell") && !progress.solvedAt && !content.split ? scramble(content.input === "spell" && content.pool || content.answers?.[0] || "", seed) : [],
      groups: content.input === "spell" && content.split && !progress.solvedAt ? (content.answers?.[0] || "").split(" ").map((word, i) => scramble(word, `${seed}:${i}`)) : [],
      boxes: content.input === "spell" ? (content.answers?.[0] || "").split(" ").map((word) => word.length) : [],
      shadows: (content.shadows || []).map((slot) => ({ image: known(slot.image), want: slot.want || "" })),
      help: content.help || "", below: !!content.below, into: content.into === "boot" ? "boot" : "", spent: content.spent || [], mask: content.mask === "time" || content.mask === "code4" ? content.mask : "", gridText: content.gridText || [], counted: counted(content, progress),
      items: (content.items || []).map((item) => ({ id: item.id, label: item.label, image: known(item.image), icons: (item.icons || []).filter((name) => !!known(name)), break: !!item.break, note: item.note || "", ...(item.sound ? { sound: item.sound } : {}), ...(item.pair ? { pair: item.pair } : {}) })),
      duel: content.duel || null,
      wanted: content.input === "pick" || content.input === "lock" || content.input === "code" || content.input === "piano" ? (content.answers?.[0] || "").split(",").length : 0,
      sudoku: content.sudoku || null, circuit: content.circuit || null, maze: content.maze || null, stars: content.stars || null,
      arcade: content.arcade || null, spots: content.spots || null, lens: content.lens || null, flash: content.flash || null,
      keys: (content.keys || []).map((entry) => ({ label: entry.label, sound: entry.sound })),
      grid: content.grid || [], puzzle: content.puzzle || null, rounds: content.rounds || [], nonogram: content.nonogram || null,
      images: (content.images || []).filter((name) => !!bundle.assets[name]), missingImages: (content.images || []).some((name) => !bundle.assets[name]),
      audio: (content.audio || []).map((name, i) => ({ short: name, long: hasMedia(`${name}_lang`) ? `${name}_lang` : "", ...(content.audioLabels?.[i] ? { label: content.audioLabels[i] } : {}) })).filter((entry) => hasMedia(entry.short)),
      missingAudio: (content.audio || []).some((name) => !hasMedia(name))
    };
  }

  /* ── Story-Kapitel ── */
  /** Ein Kapitel folgt dem Türchen, an dem es hängt: Wird das Türchen früher geöffnet oder verschoben, gilt das auch für sein Kapitel. */
  const chapterReleaseAt = (c: AdventChapter) => state.releases[c.id] ?? state.releases[c.day] ?? berlinTime(c.date, c.release);
  const chapterDone = (c: AdventChapter) => !!state.chapters[c.id]?.solvedAt;
  const missingDays = (c: AdventChapter) => c.requires.filter((number) => { const day = bundle.days.find((entry) => entry.day === number); return !day || !released(day) || !teamDone(day); });
  /** Kapitel bauen aufeinander auf. */
  const waitingChapter = (c: AdventChapter) => chapters().slice(0, chapters().indexOf(c)).find((earlier) => !chapterDone(earlier));
  function chapterSummary(c: AdventChapter) {
    const isReleased = clock() >= chapterReleaseAt(c), done = chapterDone(c);
    const missing = isReleased && !done ? missingDays(c) : [], waits = isReleased && !done ? waitingChapter(c) : undefined;
    return { id: c.id, day: c.day, releaseAt: chapterReleaseAt(c), released: isReleased, title: isReleased ? c.title : "", cover: isReleased ? done && c.coverDone || c.cover || "" : "", done, missing, waitsFor: waits?.title || "", ready: isReleased && !done && !missing.length && !waits, call: done && !!c.call };
  }
  function openChapter(id: unknown): AdventChapter {
    const found = chapters().find((c) => c.id === String(id));
    if (!found || clock() < chapterReleaseAt(found)) { throw new AdventError(404, "Dieses Kapitel ist noch zu."); }
    if (!chapterDone(found) && (missingDays(found).length || waitingChapter(found))) { throw new AdventError(400, "Dafür fehlt euch noch etwas."); }
    return found;
  }
  /** Was ein Kapitel geordnet hat, bleibt am Ende sichtbar. */
  function orderedRows(c: AdventChapter) {
    const step = [...c.steps].reverse().find((entry) => entry.shadows);
    return (step?.shadows || []).map((slot) => { const item = step!.items?.find((entry) => entry.id === slot.want); return { image: slot.image, label: item?.label || "" }; });
  }
  function chapter(id: unknown) {
    const c = openChapter(id), progress = state.chapters[c.id] || (state.chapters[c.id] = { fails: 0, streak: 0, step: 0 }), done = !!progress.solvedAt;
    const step = done ? null : c.steps[progress.step];
    return {
      id: c.id, title: c.title, done, intro: c.intro, image: c.image || "", step: done ? c.steps.length : progress.step, steps: c.steps.length,
      task: step ? taskContent(step, { fails: progress.fails, streak: progress.streak, lockedUntil: progress.lockedUntil }, `${c.id}:${progress.step}`) : null,
      outro: done ? c.outro : "", outroImage: done ? c.outroImage || "" : "", rows: done ? orderedRows(c) : [],
      call: done && c.call ? { caller: c.call.caller, text: c.call.text, ring: c.call.ring || "", voice: c.call.voice || "" } : null
    };
  }
  function chapterAnswer(id: unknown, number: unknown, given: unknown) {
    const c = openChapter(id), progress = state.chapters[c.id] || (state.chapters[c.id] = { fails: 0, streak: 0, step: 0 });
    // Ein zweites iPad, das noch beim vorigen Schritt steht, rückt nur nach.
    if (progress.solvedAt || Number(number) !== progress.step) { return { correct: true, lockedFor: 0, chapter: chapter(c.id) }; }
    const attempt: Progress = { fails: progress.fails, streak: progress.streak, lockedUntil: progress.lockedUntil };
    const result = judge(attempt, c.steps[progress.step], given, `${c.title}, Schritt ${progress.step + 1}`);
    progress.fails = attempt.fails; progress.streak = attempt.streak; progress.lockedUntil = attempt.lockedUntil;
    if (result.correct) {
      progress.step++; progress.lockedUntil = 0;
      if (progress.step >= c.steps.length) { progress.solvedAt = clock(); note(`${c.title}: Kapitel geschafft`); }
    }
    save();
    return { ...result, chapter: chapter(c.id) };
  }
  function answer(name: unknown, number: unknown, given: unknown) {
    const who = person(name), day = openDay(number), content = day.tasks[who];
    if (!content || content.input === "hold") { throw new AdventError(400, "Diese Aufgabe wird anders gelöst."); }
    const progress = entry(state.progress, key(day.day, who));
    if (progress.solvedAt) { return { correct: true, lockedFor: 0, reveal: content.reveal || "", digits: digits(content, progress), praise: praise(content, progress), counted: counted(content, progress), dayDone: teamDone(day) }; }
    const result = judge(progress, content, given, `${profile(who)!.name}, Türchen ${day.day}`);
    if (result.correct && teamDone(day)) { note(`Türchen ${day.day}: gemeinsames Ergebnis freigeschaltet`); save(); }
    return { ...result, reveal: result.correct ? content.reveal || "" : "", digits: digits(content, progress), praise: praise(content, progress), counted: counted(content, progress), dayDone: result.correct && teamDone(day) };
  }
  /** Die gemeinsame Frage darf an jedem Tablet beantwortet werden, sobald alle vier gelöst haben. */
  function teamAnswer(number: unknown, given: unknown) {
    const day = openDay(number);
    if (!day.team.question || !complete(day)) { throw new AdventError(400, "Erst müssen alle vier Aufgaben gelöst sein."); }
    const progress = entry(state.team, day.day);
    if (progress.solvedAt) { return { correct: true, lockedFor: 0 }; }
    const result = judge(progress, { title: "", text: "", answers: day.team.answers }, given, `Gemeinsame Frage, Türchen ${day.day}`);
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
    if (all && day.team.question) { result.teamInput = day.team.input || ""; if (day.team.input === "abc") { delete result.letters; } }
    if (done) { result.hint = day.team.hint; result.explain = day.team.explain || ""; result.symbol = day.team.symbol || ""; result.note = day.team.note || ""; }
    // Wort in Teilen über mehrere Tage: gezeigt wird nur, was schon erspielt ist.
    if (done && day.team.series) {
      const parts = bundle.days.filter((other) => other.team.series?.key === day.team.series!.key);
      result.series = Array.from({ length: parts.length }, (_, at) => { const found = parts.find((other) => other.team.series!.at === at); return found && released(found) && teamDone(found) ? found.team.hint : ""; });
      result.seriesAt = day.team.series.at;
    }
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
      const at = number === 24 && bundle.finale ? finaleAt() : berlinTime(`${last.date.slice(0, 8)}${String(number).padStart(2, "0")}`, "00:00");
      if (at > clock()) { return { day: number, releaseAt: at }; }
    }
    return null;
  }
  /* ── Finale ── */
  const bigAssets = new Map<string, Buffer>();
  const finaleAt = () => state.releases[24] ?? (bundle.finale ? berlinTime(bundle.finale.date, bundle.finale.release) : Infinity);
  const finaleReleased = () => !!bundle.finale && clock() >= finaleAt();
  const finaleHolders = new Map<string, { at: number; fingers: number }>();
  const finaleHold = { since: 0 };
  const finaleDone = () => !!state.finale && bundle.profiles.length > 0 && bundle.profiles.every((p) => state.finale!.cols[p.id]);
  /** Wie viele Hände gerade halten (alle iPads zusammen, höchstens vier Finger je iPad). */
  function finaleHolding() {
    const at = realClock(), need = FINALE_HANDS;
    for (const [id, entry] of finaleHolders) { if (at - entry.at > 2500) { finaleHolders.delete(id); } }
    let have = 0;
    for (const entry of finaleHolders.values()) { have += entry.fingers; }
    have = Math.min(need, have);
    if (have < need) { finaleHold.since = 0; } else if (!finaleHold.since) { finaleHold.since = at; }
    return { have, need, heldMs: finaleHold.since ? at - finaleHold.since : 0, holdMs: HOLD_MS };
  }
  /** Kartenstufen, die schon gezeigt werden dürfen: je gelöstem Zahlenpaar eine Stufe tiefer, den Ort selbst erst nach dem gemeinsamen Lesen. */
  function finaleStages() {
    const f = bundle.finale;
    if (!f) { return []; }
    if (state.finale?.read) { return f.stages; }
    let done = 0;
    for (const p of bundle.profiles) { if (state.finale?.cols[p.id]) { done += 1; } else { break; } }
    return f.stages.slice(0, [0, 1, 3, 3, 3][Math.min(done, 4)] + 1);
  }
  function finaleView() {
    const f = bundle.finale;
    if (!f) { return null; }
    const released = finaleReleased(), st = state.finale || { cols: {} };
    return {
      released, releaseAt: finaleAt(), now: clock(),
      ...(released ? {
        people: bundle.profiles.map((p) => ({ id: p.id, name: p.name, nord: f.columns[p.id]?.nord || "", ost: f.columns[p.id]?.ost || "", done: !!st.cols[p.id] })),
        all: finaleDone(), message: f.message, clues: f.clues, symbols: f.symbols, hold: finaleHolding(), read: st.read || 0, stages: finaleStages()
      } : {}),
      ...(released && st.read ? { result: f.result, film: f.film, poster: f.poster, music: f.music, attractions: f.attractions || [], stats: finaleStats(), voucher: { ...f.voucher, note: st.note || "" } } : {})
    };
  }
  /** Zahlen für den Schluss: nur was wirklich gezählt wurde. */
  function finaleStats() {
    const entries = Object.entries(state.progress), teamSolved = Object.values(state.team).filter((entry) => entry.solvedAt).length;
    const riddles = entries.filter(([, entry]) => entry.solvedAt).length + teamSolved + Object.values(state.chapters).reduce((sum, entry) => sum + (entry.step || 0), 0);
    const fails = [...entries.map(([, entry]) => entry), ...Object.values(state.team), ...Object.values(state.chapters)].reduce((sum, entry) => sum + (entry.fails || 0), 0);
    // Rätselzeit: vom Start bis zur Lösung, ein einzelnes Rätsel zählt höchstens 20 Minuten (liegen gelassene Rätsel verfälschen sonst die Summe).
    const minutes = Math.round(entries.reduce((sum, [, entry]) => sum + (entry.startedAt && entry.solvedAt && entry.solvedAt > entry.startedAt ? Math.min(entry.solvedAt - entry.startedAt, 20 * 60000) : 0), 0) / 60000);
    const per = bundle.profiles.map((p) => ({ name: p.name, count: entries.filter(([k, entry]) => entry.solvedAt && k.endsWith(`:${p.id}`)).length })).sort((a, b) => b.count - a.count);
    return {
      days: bundle.days.filter((day) => released(day) && teamDone(day)).length, riddles, team: teamSolved, fails, minutes,
      games: arcadeGames().filter((game) => game.unlocked).length, clues: bundle.finale?.clues.length || 0, span: 22,
      top: per[0] && per[0].count > 0 ? per[0] : null
    };
  }
  function finaleColumn(id: unknown, nord: unknown, ost: unknown) {
    const f = bundle.finale, who = profile(String(id));
    if (!f || !finaleReleased()) { throw new AdventError(404, "Das letzte Türchen ist noch zu."); }
    if (!who || !f.columns[who.id]) { throw new AdventError(404, "Unbekanntes Profil."); }
    if (String(nord) !== f.columns[who.id].nord || String(ost) !== f.columns[who.id].ost) { throw new AdventError(400, "Das passt noch nicht. Probier es noch einmal."); }
    state.finale = { ...(state.finale || { cols: {} }), cols: { ...(state.finale?.cols || {}), [who.id]: true } };
    note(`Finale: ${who.name} hat die Spalte eingesetzt`);
    save();
    return finaleView();
  }
  function finalePress(tablet: string, fingers: unknown) {
    if (!bundle.finale || !finaleReleased()) { throw new AdventError(404, "Das letzte Türchen ist noch zu."); }
    const count = Math.max(0, Math.min(FINALE_HANDS, Math.floor(Number(fingers)) || 0)), id = tablet || "?";
    if (count > 0) { finaleHolders.set(id, { at: realClock(), fingers: count }); } else { finaleHolders.delete(id); }
    const status = finaleHolding();
    if (status.heldMs >= HOLD_MS && !state.finale?.read) {
      /* Die Zahlen setzt die Animation selbst ein; mit dem gemeinsamen Halten gelten alle Spalten als gelegt. */
      const cols: Record<string, boolean> = {};
      for (const p of bundle.profiles) { cols[p.id] = true; }
      state.finale = { ...(state.finale || { cols: {} }), cols, read: clock() };
      note("Finale: Alle haben gemeinsam gelesen"); save();
    }
    return finaleView();
  }
  /** Spielhalle: Ein Spiel gehört ab dem Lösen seines Türchens allen; nach dem Kalender sind alle frei. */
  function arcadeGames() {
    const over = clock() >= berlinTime(bundle.until, "00:00") + 86400000, found = new Map<string, { game: string; day: number; unlocked: boolean }>();
    for (const day of [...bundle.days].sort((a, b) => a.day - b.day)) {
      for (const [who, t] of Object.entries(day.tasks)) {
        if (!t.arcade) { continue; }
        const unlocked = over || released(day) && solved(day, who), known = found.get(t.arcade.game);
        if (!known || unlocked && !known.unlocked) { // Namen verraten erst erspielte Spiele.
        found.set(t.arcade.game, { game: unlocked ? t.arcade.game : "", day: day.day, unlocked }); }
      }
    }
    // Das Labyrinth der Games (immer ein neues) gehört zum Wichtel-Weg-Türchen.
    for (const day of bundle.days) {
      for (const [who, t] of Object.entries(day.tasks)) {
        if (t.input !== "maze") { continue; }
        const unlocked = over || released(day) && solved(day, who), known = found.get("labyrinth");
        if (!known || unlocked && !known.unlocked) { found.set("labyrinth", { game: unlocked ? "labyrinth" : "", day: day.day, unlocked }); }
      }
    }
    for (const c of chapters()) {
      if (!c.game) { continue; }
      const unlocked = over || chapterDone(c);
      found.set(c.game, { game: unlocked ? c.game : "", day: c.day, unlocked });
    }
    return [...found.values()];
  }
  function publicState(tablet: string) {
    const now = clock(), days = [...bundle.days].sort((a, b) => a.day - b.day);
    return {
      enabled: now < berlinTime(bundle.until, "00:00") + 86400000, now, card: hasCard(tablet),
      profiles: bundle.profiles.map((p) => ({ id: p.id, name: p.name })),
      players: bundle.players || bundle.profiles.map((p) => p.name),
      days: days.filter(released).map(summary),
      next: nextDoor(days),
      popup: popupFor(tablet), hold: holdState(tablet),
      // Solange eine Teamaufgabe offen ist, fragen die iPads häufiger nach, damit der zweite Knopf sofort erscheint.
      teamOpen: days.some((day) => released(day) && Object.keys(day.tasks).some((who) => day.tasks[who].input === "hold" && !solved(day, who))),
      sounds: { success: !!bundle.assets.successSound, popup: !!bundle.assets.popupSound, door: !!bundle.assets.doorSound, team: !!bundle.assets.teamSound },
      // Alle Türchen für die Hinweis-Seite; ein Hinweis steht erst drin, wenn der Tag geschafft ist.
      hints: days.map((day) => ({ day: day.day, hint: released(day) && teamDone(day) ? day.team.hint : "", symbol: released(day) && teamDone(day) ? day.team.symbol || "" : "" })),
      chapters: chapters().map(chapterSummary),
      games: arcadeGames(),
      finale: finaleView()
    };
  }
  const uses = (t: AdventTask, name: string) => (t.shadows || []).some((slot) => slot.image === name) || (t.images || []).includes(name) || (t.emoji || []).includes(`@${name}`) || t.puzzle?.image === name ||
    t.lens?.image === name || (t.flash?.images || []).includes(name) || (t.keys || []).some((entry) => entry.sound === name) ||
    (t.items || []).some((item) => item.image === name || item.sound === name || (item.icons || []).includes(name)) || (t.grid || []).some((row) => row.includes(name));
  /** Bild und Töne der Karte sind immer abrufbar, Medien einer Aufgabe erst nach der Freischaltung. */
  function asset(name: string) {
    const base = name.replace(/_lang$/, "");
    const f = bundle.finale, finaleOpen = !!f && finaleReleased() && (
      f.clues.some((c) => c.symbol === name) || [...f.symbols.nord, ...f.symbols.ost].includes(name) ||
      (!!state.finale?.read && (name === f.film || name === f.poster || (!!f.music && Object.values(f.music).includes(name)) || (f.attractions || []).some((a) => a.image === name))) || finaleStages().some((stage) => stage.asset === name));
    const open = finaleOpen || ["card", "popupSound", "doorSound", "successSound", "teamSound"].includes(name) ||
      bundle.days.some((day) => released(day) && (Object.values(day.tasks).some((t) => uses(t, name) || (t.audio || []).includes(base)) || teamDone(day) && day.team.symbol === name)) ||
      chapters().some((c) => {
        if (clock() < chapterReleaseAt(c)) { return false; }
        if (c.cover === name || c.coverDone === name && chapterDone(c)) { return true; }
        if (!chapterDone(c) && (missingDays(c).length || waitingChapter(c))) { return false; }
        const done = chapterDone(c), reached = state.chapters[c.id]?.step || 0;
        // Bilder späterer Schritte, Schlussbild und Anruf erst, wenn man dort ist.
        return c.image === name || c.cover === name || c.steps.slice(0, reached + 1).some((step) => uses(step, name)) || done && (c.outroImage === name || c.call?.ring === name || c.call?.voice === name);
      });
    if (!open || !hasMedia(name)) { return null; }
    const own = voices().includes(name) && fs.existsSync(mediaFile(name));
    const found = !own && Object.prototype.hasOwnProperty.call(bundle.assets, name) ? bundle.assets[name] : null;
    if (found && found.data.length > 500000) { // Große Dateien (Film) nur einmal entschlüsseln: iPads holen sie in vielen Teilstücken.
      let body = bigAssets.get(name);
      if (!body) { body = Buffer.from(found.data, "base64"); bigAssets.set(name, body); }
      return { type: found.type, body };
    }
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
      now: clock(), testMode, finale: bundle.finale ? { ...finaleView(), note: state.finale?.note || "" } : null, log: state.log.slice(0, 150), media: slots().map((name) => ({ name, present: hasMedia(name) })), profiles: bundle.profiles.map((p) => ({ id: p.id, name: p.name })),
      chapters: chapters().map((c) => ({ ...chapterSummary(c), title: c.title, date: c.date, step: state.chapters[c.id]?.step || 0, steps: c.steps.length, doneAt: state.chapters[c.id]?.solvedAt || 0 })),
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
      tasks: bundle.profiles.filter((p) => day.tasks[p.id]).map((p) => { const t = day.tasks[p.id]; return { name: p.name, title: t.title, text: t.text, emoji: (t.emoji || []).filter((e) => !e.startsWith("@")), input: t.input || "text", answers: (t.answers || []).map((a) => readable(t, a)), reveal: t.reveal || "", images: [...(t.emoji || []).filter((e) => e.startsWith("@")).map((e) => e.slice(1)), ...(t.images || []), ...(t.items || []).map((item) => item.image || "").filter(Boolean)].map(url).filter(Boolean) }; })
    };
  }
  const cleanTargets = (targets: unknown) => Array.isArray(targets) ? targets.filter((t): t is string => typeof t === "string" && /^[\w-]{1,64}$/.test(t)).slice(0, 30) : [];
  function adminAction(action: string, body: Record<string, unknown>) {
    const day = bundle.days.find((entry) => entry.day === Number(body.day));
    const who = String(body.profile || "");
    if (action.startsWith("finale-")) {
      if (!bundle.finale) { throw new AdventError(404, "Es gibt kein Finale."); }
      const target = bundle.finale.date;
      if (action === "finale-open") { state.releases[24] = Math.min(clock(), berlinTime(target, bundle.finale.release)); note("Verwaltung: Finale geöffnet"); }
      else if (action === "finale-time") {
        if (typeof body.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)) { throw new AdventError(400, "Uhrzeit bitte als HH:MM."); }
        state.releases[24] = berlinTime(target, body.time); note(`Verwaltung: Finale auf ${body.time} Uhr gestellt`);
      } else if (action === "finale-solve") {
        const who = profile(String(body.profile || ""));
        if (!who) { throw new AdventError(404, "Unbekanntes Profil."); }
        state.finale = { ...(state.finale || { cols: {} }), cols: { ...(state.finale?.cols || {}), [who.id]: true } }; note(`Verwaltung: Finale, ${who.name} eingesetzt`);
      } else if (action === "finale-note") {
        const text = typeof body.note === "string" ? body.note.replace(/[<>]/g, "").trim().slice(0, 80) : "";
        state.finale = { ...(state.finale || { cols: {} }), note: text }; note("Verwaltung: Gutschein-Zeile geändert");
      } else if (action === "finale-read") {
        state.finale = { ...(state.finale || { cols: {} }), read: clock() };
        for (const p of bundle.profiles) { state.finale.cols[p.id] = true; }
        note("Verwaltung: Finale als gelesen markiert");
      } else if (action === "finale-reset") { delete state.finale; delete state.releases[24]; finaleHolders.clear(); finaleHold.since = 0; note("Verwaltung: Finale zurückgesetzt"); }
      else { throw new AdventError(404, "Unbekannte Aktion."); }
      save();
      return overview();
    }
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
    } else if (action === "chapter-open" || action === "chapter-reset" || action === "chapter-solve") {
      const c = chapters().find((entry) => entry.id === String(body.chapter || ""));
      if (!c) { throw new AdventError(404, "Unbekanntes Kapitel."); }
      if (action === "chapter-open") { state.releases[c.id] = Math.min(clock(), chapterReleaseAt(c)); }
      else if (action === "chapter-reset") { delete state.chapters[c.id]; delete state.releases[c.id]; }
      else { state.chapters[c.id] = { fails: 0, streak: 0, step: c.steps.length, solvedAt: clock() }; }
      note(`Verwaltung: ${c.title} ${action === "chapter-open" ? "geöffnet" : action === "chapter-reset" ? "zurückgesetzt" : "als geschafft markiert"}`);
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

  return { publicState, task, answer, teamAnswer, chapter, chapterAnswer, press, holdState, asset, adminLogin, requireAdmin, overview, preview, adminAction, dismiss, hasCard, finaleView, finaleColumn, finalePress, isPartner: (tablet: string) => state.partners.includes(tablet) };
}
export type Advent = ReturnType<typeof createAdvent>;
