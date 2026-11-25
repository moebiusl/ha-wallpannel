import { AxiosInstance } from "axios";
import { PassThrough, Readable, Transform, TransformCallback } from "stream";
import { HaRegistries } from "./ha-websocket";

// Live-Ansicht über go2rtc.
// Eufy-Kameras haben in go2rtc nur einen Platzhalter als Quelle (tcp://127.0.0.1:65535), bis die
// Eufy-Integration einen P2P-Livestream startet. Der Server startet ihn deshalb selbst, wartet auf
// das erste Bild und reicht den Stream als MJPEG weiter – das können auch alte iPads (iOS 9) anzeigen.
// go2rtc wandelt H.264 für stream.mjpeg nicht selbst um; dafür legt der Server einen abgeleiteten
// ffmpeg-Stream an (wallpanel_<name>) und drosselt die Bildrate, damit alte iPads mitkommen.

type LiveDeps = {
  ha: AxiosInstance;
  http: AxiosInstance;
  getGo2RtcBase: () => Promise<string>;
  getRegistries: () => Promise<HaRegistries>;
  describeError: (error: unknown) => string;
};

export type LiveSource = {
  streamName: string;
  /** Weitere go2rtc-Streams derselben Kamera (z. B. Seriennummer neben camera.xyz); der erste mit Bild gewinnt. */
  alternates: string[];
  isEufy: boolean;
};

const STREAMS_CACHE_MS = 30000;
const READY_TIMEOUT_MS = 25000;
const STUCK_RESTART_MS = 9000;
const STOP_DELAY_MS = 20000;
const TRANSCODE_PREFIX = "wallpanel_";
const MJPEG_WIDTH = 960;
const MAX_FPS = 4;
// Hängt das Tablet hinterher (langsames WLAN), Bilder verwerfen statt Verzögerung aufzustauen.
const MAX_BUFFERED_BYTES = 256 * 1024;
// Bricht ein laufender Livestream ab oder friert ein, wird er für denselben Zuschauer neu aufgebaut.
const STALL_MS = 12000;
const MAX_RECONNECTS = 8;
const RECONNECT_PAUSE_MS = 2000;

/** Liest einen multipart-MJPEG-Strom und gibt höchstens MAX_FPS Bilder pro Sekunde weiter. */
export class MjpegThrottle extends Transform {
  private buffer: Buffer = Buffer.alloc(0);
  private lastEmit = 0;
  private boundarySent: boolean;

  /** continued: Fortsetzung eines schon begonnenen Stroms (die erste Grenze steht dann bereits davor). */
  constructor(continued = false) {
    super();
    this.boundarySent = continued;
  }

  _transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback): void {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    if (this.buffer.length > 8 * 1024 * 1024) {
      this.buffer = Buffer.alloc(0);
    }

    for (;;) {
      const headerEnd = this.buffer.indexOf("\r\n\r\n");
      if (headerEnd === -1) { break; }
      const header = this.buffer.subarray(0, headerEnd).toString("latin1");
      const match = /content-length:\s*(\d+)/i.exec(header);
      const start = headerEnd + 4;
      let end: number;
      if (match) {
        end = start + Number(match[1]);
        if (this.buffer.length < end) { break; }
      } else {
        const eoi = this.buffer.indexOf(Buffer.from([0xff, 0xd9]), start);
        if (eoi === -1) { break; }
        end = eoi + 2;
      }
      const frame = this.buffer.subarray(start, end);
      this.buffer = this.buffer.subarray(end);
      this.emitFrame(frame);
    }
    callback();
  }

  private emitFrame(frame: Buffer): void {
    const now = Date.now();
    if (frame.length === 0 || now - this.lastEmit < 1000 / MAX_FPS) { return; }
    if (this.readableLength > MAX_BUFFERED_BYTES) { return; }
    this.lastEmit = now;
    this.push(Buffer.concat([
      Buffer.from(`${this.boundarySent ? "" : "--frame\r\n"}Content-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`, "latin1"),
      frame,
      // Safari needs the following boundary to display a still first frame immediately.
      Buffer.from("\r\n--frame\r\n", "latin1")
    ]));
    this.boundarySent = true;
  }
}

export function createCameraLive(deps: LiveDeps) {
  let streamsCache: { at: number; names: string[] } | null = null;
  const viewers = new Map<string, number>();
  const stopTimers = new Map<string, NodeJS.Timeout>();
  const startPromises = new Map<string, Promise<boolean>>();
  // Nur Streams stoppen, die wir selbst gestartet haben. Kameras mit dauerhaftem RTSP (oder von anderer Stelle gestartet) bleiben unberührt.
  const startedByUs = new Set<string>();

  /**
   * Ersatzweg, wenn go2rtc den MJPEG-Strom nicht rechtzeitig liefert (z. B. Klingel mit langsamer Umwandlung):
   * einzelne Bilder abrufen und selbst als MJPEG weiterreichen.
   */
  function frameLoopStream(base: string, streamName: string, continued = false): Readable {
    let stopped = false;
    let first = !continued;
    const stream = new Readable({
      read() { /* Bilder werden von der Schleife eingespeist */ },
      destroy(error, callback) { stopped = true; callback(error); }
    });
    void (async () => {
      let failures = 0;
      while (!stopped) {
        const started = Date.now();
        try {
          const response = await deps.http.get(`${base}/api/frame.jpeg?src=${encodeURIComponent(streamName)}`, { responseType: "arraybuffer", timeout: 8000 });
          const frame = Buffer.from(response.data);
          if (frame.length > 0 && !stopped && stream.readableLength <= MAX_BUFFERED_BYTES) {
            stream.push(Buffer.concat([
              Buffer.from(`${first ? "--frame\r\n" : ""}Content-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`, "latin1"),
              frame,
              Buffer.from("\r\n--frame\r\n", "latin1")
            ]));
            first = false;
          }
          failures = 0;
        } catch (_error) {
          if (++failures >= 5) { stream.destroy(); return; }
        }
        await sleep(Math.max(0, 500 - (Date.now() - started)));
      }
    })();
    return stream;
  }

  async function ensureTranscodeStream(base: string, streamName: string): Promise<string> {
    const name = TRANSCODE_PREFIX + streamName;
    const src = `ffmpeg:${streamName}#video=mjpeg#width=${MJPEG_WIDTH}`;
    // PUT ist idempotent; go2rtc verliert dynamische Streams beim Neustart, daher jedes Mal anlegen.
    await deps.http.put(`${base}/api/streams?name=${encodeURIComponent(name)}&src=${encodeURIComponent(src)}`, null, { timeout: 5000 });
    return name;
  }

  async function getGo2RtcStreamNames(base: string): Promise<string[]> {
    if (streamsCache && Date.now() - streamsCache.at < STREAMS_CACHE_MS) {
      return streamsCache.names;
    }
    const response = await deps.http.get(`${base}/api/streams`, { timeout: 5000 });
    const names = response.data && typeof response.data === "object" ? Object.keys(response.data) : [];
    streamsCache = { at: Date.now(), names };
    return names;
  }

  async function resolveSource(cameraEntityId: string, streamOverride: string): Promise<LiveSource | null> {
    const base = await deps.getGo2RtcBase();
    if (!base) { return null; }

    const names = await getGo2RtcStreamNames(base);
    const registries = await deps.getRegistries().catch(() => null);
    const entity = registries?.entities.find((entry) => entry.entity_id === cameraEntityId);
    const isEufy = entity?.platform === "eufy_security";

    const shortId = cameraEntityId.replace(/^camera\./, "");
    const direct = [streamOverride, cameraEntityId, shortId].find((name) => name && names.includes(name));

    // Eufy benennt die go2rtc-Streams nach der Seriennummer des Geräts.
    const device = entity?.device_id ? registries?.devices.find((entry) => entry.id === entity.device_id) : undefined;
    const candidates = [
      device?.serial_number || "",
      ...(device?.identifiers || []).map((identifier) => identifier[1])
    ];
    const bySerial = candidates.find((name) => name && names.includes(name));
    const found = [direct, bySerial].filter((name, index, all): name is string => Boolean(name) && all.indexOf(name) === index);
    return found.length ? { streamName: found[0], alternates: found.slice(1), isEufy } : null;
  }

  async function hasFrame(base: string, streamName: string): Promise<boolean> {
    try {
      const response = await deps.http.get(`${base}/api/frame.jpeg?src=${encodeURIComponent(streamName)}`, {
        responseType: "arraybuffer",
        timeout: 8000
      });
      return Buffer.from(response.data).length > 0;
    } catch (_error) {
      return false;
    }
  }

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /** Kurzdiagnose für das Log: Kennt go2rtc den Stream, und liefert Eufy überhaupt eine Quelle? (Keine Adressen, nur Zahlen.) */
  async function describeStream(base: string, streamName: string): Promise<string> {
    try {
      const response = await deps.http.get(`${base}/api/streams`, { timeout: 5000 });
      const entry = response.data?.[streamName];
      if (!entry) { return "go2rtc kennt den Stream nicht (Eufy-Integration hat ihn nicht angelegt)"; }
      const producers = Array.isArray(entry.producers) ? entry.producers.length : 0;
      const consumers = Array.isArray(entry.consumers) ? entry.consumers.length : 0;
      return producers ? `go2rtc: Quelle vorhanden (${producers}), Zuschauer ${consumers}, aber noch kein Bild` : `go2rtc: Stream angelegt, aber ohne Quelle – Eufy sendet keine Daten (Zuschauer ${consumers})`;
    } catch (error) {
      return `go2rtc-Status nicht lesbar: ${deps.describeError(error)}`;
    }
  }

  /** Hat go2rtc für den Stream schon eine echte Quelle (z. B. dauerhaftes RTSP) statt des Eufy-Platzhalters? */
  async function hasRealSource(base: string, streamName: string): Promise<boolean> {
    try {
      const response = await deps.http.get(`${base}/api/streams`, { timeout: 5000 });
      const producers = response.data?.[streamName]?.producers;
      return Array.isArray(producers) && producers.some((producer: { url?: unknown }) => typeof producer?.url === "string" && producer.url !== "" && !producer.url.includes(":65535"));
    } catch (_error) {
      return false;
    }
  }

  /** Prüft alle Streams der Kamera; bei Treffer wird der funktionierende als streamName übernommen. */
  async function anyFrame(base: string, source: LiveSource): Promise<boolean> {
    const names = [source.streamName, ...source.alternates];
    const results = await Promise.all(names.map((name) => hasFrame(base, name)));
    const index = results.indexOf(true);
    if (index === -1) { return false; }
    if (index > 0) {
      console.log(`Live: Bild kommt aus go2rtc-Stream ${names[index]} (nicht ${names[0]})`);
      source.alternates = names.filter((_name, i) => i !== index);
      source.streamName = names[index];
    }
    return true;
  }

  async function startAndWait(cameraEntityId: string, source: LiveSource, base: string): Promise<boolean> {
    if (await anyFrame(base, source)) { return true; }
    if (source.isEufy && !startedByUs.has(cameraEntityId) && await hasRealSource(base, source.streamName)) {
      console.log(`Live ${cameraEntityId}: go2rtc hat bereits eine echte Quelle (z. B. RTSP) – kein P2P-Start nötig`);
    } else if (source.isEufy) {
      try {
        console.log(`Starte Eufy-Livestream: ${cameraEntityId} -> go2rtc-Stream ${source.streamName}`);
        startedByUs.add(cameraEntityId);
        await deps.ha.post("/api/services/eufy_security/start_p2p_livestream", { entity_id: cameraEntityId });
        console.log(`Eufy-Livestream angefordert (${cameraEntityId}), warte auf Bild von go2rtc …`);
      } catch (error) {
        console.warn(`Eufy-Livestream konnte nicht gestartet werden (${cameraEntityId}): ${deps.describeError(error)}`);
      }
    } else {
      console.log(`Live ${cameraEntityId} -> go2rtc-Stream ${source.streamName} (keine Eufy-Kamera, kein Startbefehl)`);
    }
    const started = Date.now(), deadline = started + READY_TIMEOUT_MS;
    let restarted = false;
    while (Date.now() < deadline) {
      await sleep(1500);
      if (await anyFrame(base, source)) { return true; }
      // Kommt nach einigen Sekunden nichts: Hängt ein selbst gestarteter Stream, einmal stoppen und neu starten.
      // Wurde nur eine „echte Quelle“ vermutet (z. B. veralteter Eintrag), jetzt doch den P2P-Start anstoßen.
      if (source.isEufy && !restarted && Date.now() - started > STUCK_RESTART_MS) {
        restarted = true;
        const wasOurs = startedByUs.has(cameraEntityId);
        console.warn(`Eufy-Livestream liefert nichts (${cameraEntityId}) – ${wasOurs ? "wird einmal neu gestartet" : "go2rtc-Quelle liefert kein Bild, starte P2P"}`);
        try {
          startedByUs.add(cameraEntityId);
          if (wasOurs) {
            await deps.ha.post("/api/services/eufy_security/stop_p2p_livestream", { entity_id: cameraEntityId }).catch(() => undefined);
            await sleep(1500);
          }
          await deps.ha.post("/api/services/eufy_security/start_p2p_livestream", { entity_id: cameraEntityId });
        } catch (error) {
          console.warn(`Neustart des Eufy-Livestreams fehlgeschlagen (${cameraEntityId}): ${deps.describeError(error)}`);
        }
      }
    }
    for (const name of [source.streamName, ...source.alternates]) {
      console.warn(`Kein Livebild von go2rtc (${name}) innerhalb von ${READY_TIMEOUT_MS / 1000}s – ${await describeStream(base, name)}`);
    }
    return false;
  }

  function addViewer(cameraEntityId: string): void {
    viewers.set(cameraEntityId, (viewers.get(cameraEntityId) || 0) + 1);
    const timer = stopTimers.get(cameraEntityId);
    if (timer) {
      clearTimeout(timer);
      stopTimers.delete(cameraEntityId);
    }
  }

  function removeViewer(cameraEntityId: string, source: LiveSource): void {
    const remaining = Math.max(0, (viewers.get(cameraEntityId) || 0) - 1);
    viewers.set(cameraEntityId, remaining);
    if (remaining > 0 || !source.isEufy || !startedByUs.has(cameraEntityId) || stopTimers.has(cameraEntityId)) { return; }

    // Kurz warten: Beim Kamerawechsel oder Seitenneuladen kommt der Zuschauer oft gleich wieder.
    stopTimers.set(cameraEntityId, setTimeout(() => {
      stopTimers.delete(cameraEntityId);
      if ((viewers.get(cameraEntityId) || 0) > 0) { return; }
      startedByUs.delete(cameraEntityId);
      deps.ha.post("/api/services/eufy_security/stop_p2p_livestream", { entity_id: cameraEntityId })
        .catch((error) => console.warn(`Eufy-Livestream konnte nicht gestoppt werden (${cameraEntityId}): ${deps.describeError(error)}`));
    }, STOP_DELAY_MS));
  }

  /** Ein MJPEG-Strom von go2rtc (umgewandelt) oder ersatzweise Einzelbilder. */
  async function openUpstream(base: string, source: LiveSource, signal: AbortSignal | undefined, continued: boolean): Promise<Readable | null> {
    let upstream: Readable | null = null;
    try {
      const transcodeName = await ensureTranscodeStream(base, source.streamName);
      if (signal?.aborted) { return null; }
      const response = await deps.http.get(`${base}/api/stream.mjpeg?src=${encodeURIComponent(transcodeName)}`, {
        responseType: "stream",
        // Kommt die Umwandlung nicht schnell in Gang, lieber gleich Einzelbilder nehmen (Klingel-Popup soll nicht ewig drehen).
        timeout: 6000
      });
      upstream = response.data as Readable;
      if (!String(response.headers?.["content-type"]).toLowerCase().startsWith("multipart/x-mixed-replace")) { upstream.destroy(); upstream = null; }
    } catch (error) {
      console.warn(`go2rtc-MJPEG nicht verfügbar (${source.streamName}): ${deps.describeError(error)} – nutze Einzelbilder`);
    }
    if (signal?.aborted) { upstream?.destroy(); return null; }
    // Bild war eben noch da: dann lieber ruckelig als gar nicht.
    if (!upstream) { return frameLoopStream(base, source.streamName, continued); }
    const throttled = new MjpegThrottle(continued);
    const raw = upstream;
    raw.on("error", (error) => throttled.destroy(error));
    throttled.on("close", () => raw.destroy());
    raw.pipe(throttled);
    return throttled;
  }

  /**
   * Leitet Bilder an den Zuschauer weiter. Endet oder stockt die Quelle (Eufy beendet P2P-Streams nach einer Weile),
   * wird sie neu gestartet; das Tablet behält solange das letzte Bild, statt auf das Ereignisbild zurückzufallen.
   */
  function keepAlive(cameraEntityId: string, base: string, source: LiveSource, output: PassThrough, first: Readable, signal?: AbortSignal): void {
    let reconnects = 0;
    const gone = () => signal?.aborted || output.destroyed || output.writableEnded;
    const attach = (input: Readable) => {
      let done = false;
      let stall: NodeJS.Timeout | undefined;
      const watch = () => { clearTimeout(stall); stall = setTimeout(lost, STALL_MS); };
      const lost = () => {
        if (done) { return; }
        done = true;
        clearTimeout(stall);
        input.unpipe(output);
        input.destroy();
        void reconnect();
      };
      input.on("data", watch);
      input.on("end", lost);
      input.on("error", lost);
      input.on("close", lost);
      output.once("close", () => { done = true; clearTimeout(stall); input.destroy(); });
      watch();
      input.pipe(output, { end: false });
    };
    const reconnect = async () => {
      while (!gone() && reconnects < MAX_RECONNECTS) {
        reconnects++;
        console.log(`Livestream abgerissen (${cameraEntityId}) – Neuaufbau ${reconnects}/${MAX_RECONNECTS}`);
        await sleep(RECONNECT_PAUSE_MS);
        if (gone()) { return; }
        try {
          let starting = startPromises.get(cameraEntityId);
          if (!starting) {
            starting = startAndWait(cameraEntityId, source, base).finally(() => startPromises.delete(cameraEntityId));
            startPromises.set(cameraEntityId, starting);
          }
          if (!(await starting) || gone()) { continue; }
          const next = await openUpstream(base, source, signal, true);
          if (next && !gone()) { attach(next); return; }
          next?.destroy();
        } catch (error) {
          console.warn(`Neuaufbau fehlgeschlagen (${cameraEntityId}): ${deps.describeError(error)}`);
        }
      }
      if (!gone()) { output.end(); }
    };
    attach(first);
  }

  /**
   * Öffnet den MJPEG-Livestream einer Kamera über go2rtc.
   * Gibt null zurück, wenn go2rtc die Kamera nicht kennt oder kein Bild liefert.
   * `release` muss aufgerufen werden, sobald der Zuschauer weg ist.
   */
  async function openMjpeg(
    cameraEntityId: string,
    streamOverride: string,
    signal?: AbortSignal
  ): Promise<{ stream: Readable; contentType: string; release: () => void } | null> {
    if (signal?.aborted) { return null; }
    const base = await deps.getGo2RtcBase();
    if (!base || signal?.aborted) { return null; }
    let source: LiveSource | null = null;
    try {
      source = await resolveSource(cameraEntityId, streamOverride);
    } catch (error) {
      console.warn(`go2rtc nicht erreichbar (${base}): ${deps.describeError(error)}`);
      return null;
    }
    if (!source) {
      console.warn(`Kein passender go2rtc-Stream für ${cameraEntityId} gefunden (go2rtc: ${base})`);
      return null;
    }

    if (signal?.aborted) { return null; }
    console.log(`Live angefragt: ${cameraEntityId}`);
    addViewer(cameraEntityId);
    let released = false;
    const release = () => {
      if (released) { return; }
      released = true;
      signal?.removeEventListener("abort", release);
      removeViewer(cameraEntityId, source);
    };

    signal?.addEventListener("abort", release, { once: true });
    try {
      // Gleichzeitige Zuschauer (mehrere iPads) teilen sich einen Startvorgang.
      let starting = startPromises.get(cameraEntityId);
      if (!starting) {
        starting = startAndWait(cameraEntityId, source, base).finally(() => startPromises.delete(cameraEntityId));
        startPromises.set(cameraEntityId, starting);
      }
      if (!(await starting) || signal?.aborted) {
        release();
        return null;
      }

      const first = await openUpstream(base, source, signal, false);
      if (!first || signal?.aborted) { first?.destroy(); release(); return null; }

      const output = new PassThrough();
      keepAlive(cameraEntityId, base, source, output, first, signal);
      output.on("close", release);
      output.on("end", release);
      return {
        stream: output,
        contentType: "multipart/x-mixed-replace; boundary=frame",
        release
      };
    } catch (error) {
      console.warn(`go2rtc-Livestream nicht verfügbar (${source.streamName}): ${deps.describeError(error)}`);
      release();
      return null;
    }
  }

  async function getSourceInfo(cameraEntityId: string, streamOverride: string): Promise<LiveSource | null> {
    try {
      return await resolveSource(cameraEntityId, streamOverride);
    } catch (_error) {
      return null;
    }
  }

  /**
   * Livestream vorab starten (z. B. sobald es klingelt), damit er bereitsteht, wenn die Tablets
   * das Popup öffnen. Hält ihn als Platzhalter-Zuschauer `holdMs` lang offen; danach greift die
   * normale Abschaltlogik, falls niemand zuschaut.
   */
  async function prewarm(cameraEntityId: string, streamOverride: string, holdMs = 60000): Promise<boolean> {
    const base = await deps.getGo2RtcBase();
    if (!base) { return false; }
    let source: LiveSource | null = null;
    try {
      source = await resolveSource(cameraEntityId, streamOverride);
    } catch (_error) {
      return false;
    }
    if (!source) { return false; }
    const held = source;
    addViewer(cameraEntityId);
    setTimeout(() => removeViewer(cameraEntityId, held), holdMs);
    let starting = startPromises.get(cameraEntityId);
    if (!starting) {
      starting = startAndWait(cameraEntityId, held, base).finally(() => startPromises.delete(cameraEntityId));
      startPromises.set(cameraEntityId, starting);
    }
    try { return await starting; } catch (_error) { return false; }
  }

  return { openMjpeg, getSourceInfo, prewarm };
}
