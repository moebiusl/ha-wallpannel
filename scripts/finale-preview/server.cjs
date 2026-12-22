// Lokale Vorschau des Türchens 24 mit den echten Bildern aus private/advent, ohne Freischaltung und ohne Home Assistant.
// Aufruf: node scripts/finale-preview/server.cjs [Port]   →   http://localhost:3111/
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "..");
const source = path.join(root, "private/advent");
const content = JSON.parse(fs.readFileSync(path.join(source, "content.json"), "utf8"));
const finale = content.finale, files = content.files;
const types = { ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8" };
const port = Number(process.argv[2]) || 3111;
let read = 0, holders = new Map(), since = 0;
function view() {
  const now = Date.now();
  for (const [k, v] of holders) { if (now - v.at > 2500) { holders.delete(k); } }
  let have = 0; for (const v of holders.values()) { have += v.fingers; }
  const need = 5; have = Math.min(need, have);
  if (have < need) { since = 0; } else if (!since) { since = now; }
  const heldMs = since ? now - since : 0;
  if (heldMs >= 3000 && !read) { read = now; }
  const out = { released: true, people: content.profiles.map((p) => ({ id: p.id, name: p.name, nord: finale.columns[p.id].nord, ost: finale.columns[p.id].ost, done: !!read })),
    all: !!read, message: finale.message, clues: finale.clues, symbols: finale.symbols, hold: { have, need, heldMs, holdMs: 3000 }, read, stages: read ? finale.stages : finale.stages.slice(0, 1) };
  if (read) { Object.assign(out, { result: finale.result, film: finale.film, poster: finale.poster, music: finale.music, attractions: finale.attractions, stats: { days: 21, riddles: 63, team: 14, fails: 41, minutes: 96, games: 9, clues: 17, span: 22 }, voucher: { ...finale.voucher, note: "" } }); }
  return out;
}
function send(res, status, body, type, extra) { res.writeHead(status, { "Content-Type": type, ...(extra || {}) }); res.end(body); }
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x"), p = decodeURIComponent(url.pathname);
  if (p === "/api/advent/finale" && req.method === "GET") { return send(res, 200, JSON.stringify({ finale: view() }), "application/json"); }
  if (p === "/api/advent/finale/hold" && req.method === "POST") {
    let b = ""; req.on("data", (c) => { b += c; });
    return req.on("end", () => { try { const j = JSON.parse(b || "{}"); const n = Math.max(0, Math.min(5, Number(j.fingers) || 0)); if (n) { holders.set(String(j.tablet || "t"), { at: Date.now(), fingers: n }); } else { holders.delete(String(j.tablet || "t")); } } catch (e) { /* egal */ } send(res, 200, JSON.stringify({ finale: view() }), "application/json"); });
  }
  if (p === "/reset") { read = 0; since = 0; holders.clear(); return send(res, 200, "ok", "text/plain"); }
  if (p === "/read") { read = Date.now(); return send(res, 200, "ok", "text/plain"); }
  if (p.startsWith("/api/advent/asset/")) {
    let name = p.slice("/api/advent/asset/".length).replace(/\.(mp3|mp4)$/, "");
    const rel = files[name]; if (!rel) { return send(res, 404, "?", "text/plain"); }
    return serve(req, res, path.join(source, rel));
  }
  if (p === "/" || p === "/index.html") { return serve(req, res, path.join(__dirname, "index.html")); }
  const file = path.normalize(path.join(root, "public", p));
  if (!file.startsWith(path.join(root, "public"))) { return send(res, 403, "no", "text/plain"); }
  serve(req, res, file);
}).listen(port, () => console.log("Vorschau: http://localhost:" + port + "/"));
function serve(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { return send(res, 404, "nicht gefunden", "text/plain"); }
    const type = types[path.extname(file).toLowerCase()] || "application/octet-stream", range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
    if (range) {
      const start = range[1] ? Number(range[1]) : 0, end = range[2] ? Number(range[2]) : st.size - 1;
      res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { "Content-Type": type, "Content-Length": st.size, "Accept-Ranges": "bytes", "Cache-Control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  });
}
