// Verschlüsselt private/advent/content.json samt Bildern und Tönen nach advent/calendar.enc.
// Aufruf: node -r ts-node/register/transpile-only scripts/advent-pack.cjs
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { encryptBundle } = require("../src/advent");
const root = path.join(__dirname, ".."), source = path.join(root, "private/advent"), keyFile = path.join(source, "key.txt");
const TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".mp4": "video/mp4" };
const content = JSON.parse(fs.readFileSync(path.join(source, "content.json"), "utf8"));
if (!fs.existsSync(keyFile)) {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const group = () => Array.from({ length: 5 }, () => letters[crypto.randomInt(letters.length)]).join("");
  fs.writeFileSync(keyFile, [group(), group(), group(), group()].join("-") + "\n", { mode: 0o600 });
}
const assets = {};
for (const [name, file] of Object.entries(content.files || {})) {
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) { throw new Error("Unbekannter Dateityp: " + file); }
  assets[name] = { type, data: fs.readFileSync(path.join(source, file)).toString("base64") };
}
delete content.files;
fs.mkdirSync(path.join(root, "advent"), { recursive: true });
fs.writeFileSync(path.join(root, "advent/calendar.enc"), encryptBundle({ ...content, assets }, fs.readFileSync(keyFile, "utf8").trim()));
console.log(`${content.days.length} Tage, ${Object.keys(assets).length} Dateien verschlüsselt. Schlüssel: private/advent/key.txt`);
