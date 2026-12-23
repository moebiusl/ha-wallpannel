const test = require("node:test");
const assert = require("node:assert/strict");
const { GateHold, parseCountdownSeconds, gatePhase } = require("../src/tor-hold.ts");

test("Countdown wird als Sekunden gelesen", () => {
  assert.equal(parseCountdownSeconds("45"), 45);
  assert.equal(parseCountdownSeconds("-1.0"), -1);
  assert.equal(parseCountdownSeconds("1:05"), 65);
  assert.equal(parseCountdownSeconds("unavailable"), null);
  assert.equal(parseCountdownSeconds(undefined), null);
});

test("Torphasen", () => {
  assert.equal(gatePhase("öffnet"), "opening");
  assert.equal(gatePhase("offen"), "open");
  assert.equal(gatePhase("schließt"), "closing");
  assert.equal(gatePhase("zu"), "closed");
  assert.equal(gatePhase("FAEHRT_AUF"), "opening");
  assert.equal(gatePhase("AUF"), "open");
  assert.equal(gatePhase("FAEHRT_ZU"), "closing");
  assert.equal(gatePhase("ZU"), "closed");
  assert.equal(gatePhase("???"), "unknown");
});

function make({ enabled = true, yard = () => true } = {}) {
  let t = 0, lastPress = 0, countdownMode = "real";
  const presses = [], logs = [];
  const hold = new GateHold({
    wait60: async () => { presses.push(t); lastPress = t; },
    readYardActive: () => yard(t),
    readCountdown: () => (countdownMode === "none" ? "unavailable" : String(Math.max(0, 60 - Math.round((t - lastPress) / 1000)))),
    now: () => t,
    sleep: async (ms) => { t += ms; await new Promise((r) => setImmediate(r)); },
    log: (a, ok, d) => logs.push(a),
    enabled
  });
  return { hold, presses, logs, time: () => t, noCountdown: () => { countdownMode = "none"; } };
}
const done = async (hold) => { while (hold.status()) { await new Promise((r) => setImmediate(r)); } };

test("Verlängert nach dem Countdown, höchstens 5 Minuten", async () => {
  const { hold, presses, time } = make();
  hold.onGateState("ZU"); hold.onGateState("FAEHRT_AUF"); hold.onGateState("AUF");
  await done(hold);
  assert.ok(presses.length >= 5 && presses.length <= 9, `Drücke: ${presses.length}`);
  for (let i = 1; i < presses.length; i++) { assert.ok(presses[i] - presses[i - 1] >= 30000); }
  assert.ok(time() <= 5 * 60_000 + 2000);
});

test("Ausgeschaltet: nichts passiert", () => {
  const { hold } = make({ enabled: false });
  hold.onGateState("zu"); hold.onGateState("öffnet");
  assert.equal(hold.status(), null);
});

test("Lichtschranke beendet die Verlängerung", async () => {
  const { hold, presses, time } = make();
  hold.onGateState("ZU"); hold.onGateState("FAEHRT_AUF"); hold.onGateState("AUF");
  while (time() < 20_000) { await new Promise((r) => setImmediate(r)); }
  hold.onBarrier("on");
  const before = presses.length;
  await done(hold);
  assert.equal(presses.length, before);
  assert.ok(time() < 60_000);
});

test("Schließt das Tor, endet die Verlängerung", async () => {
  const { hold } = make();
  hold.onGateState("ZU"); hold.onGateState("FAEHRT_AUF"); hold.onGateState("AUF");
  hold.onGateState("FAEHRT_ZU");
  await done(hold);
  assert.equal(hold.status(), null);
});

test("Abbrechen beendet sofort; ohne Countdown alle 45 s", async () => {
  const a = make();
  a.hold.onGateState("ZU"); a.hold.onGateState("FAEHRT_AUF"); a.hold.onGateState("AUF");
  assert.equal(a.hold.cancel(), true);
  await done(a.hold);
  const b = make(); b.noCountdown();
  b.hold.onGateState("ZU"); b.hold.onGateState("FAEHRT_AUF"); b.hold.onGateState("AUF");
  await done(b.hold);
  for (let i = 1; i < b.presses.length; i++) { assert.ok(b.presses[i] - b.presses[i - 1] >= 44000); }
});

test("Keine Person auf dem Hof: nur in der Schonfrist nach dem Öffnen wird verlängert", async () => {
  const { hold, presses } = make({ yard: () => false });
  hold.onGateState("ZU"); hold.onGateState("FAEHRT_AUF"); hold.onGateState("AUF");
  await done(hold);
  assert.ok(presses.length <= 2, `Drücke: ${presses.length}`);
  assert.ok(presses.every((t) => t <= 62_000));
});

test("Person nur die ersten 2 Minuten: danach wird nach der Schonfrist nicht mehr verlängert", async () => {
  const { hold, presses } = make({ yard: (t) => t < 120_000 });
  hold.onGateState("ZU"); hold.onGateState("FAEHRT_AUF"); hold.onGateState("AUF");
  await done(hold);
  assert.ok(presses.length >= 3, `Drücke: ${presses.length}`);
  assert.ok(Math.max(...presses) <= 120_000 + 60_000 + 2000, `letzter Druck bei ${Math.max(...presses)}`);
});

test("Countdown -1 (ruht): kein Druck", async () => {
  let t0 = 0;
  const logs = [];
  const presses = [];
  const hold = new GateHold({
    wait60: async () => { presses.push(1); }, readYardActive: () => true, readCountdown: () => "-1.0",
    now: () => t0, sleep: async (ms) => { t0 += ms; await new Promise((r) => setImmediate(r)); }, log: (a) => logs.push(a)
  });
  hold.onGateState("ZU"); hold.onGateState("FAEHRT_AUF"); hold.onGateState("AUF");
  await done(hold);
  assert.equal(presses.length, 0);
});
