const test = require('node:test');
const assert = require('node:assert/strict');
const { snapshot, pruefeAenderung, timerEnde } = require('../src/licht-zeiten.ts');

const num = (id, v) => ({ entity_id: id, state: String(v), attributes: { min: 0.5, max: 30, step: 0.5 } });
const states = {
  'input_number.hoflicht_minuten_nach_tor_zu': num('input_number.hoflicht_minuten_nach_tor_zu', 2),
  'input_boolean.hoflicht_dauer': { entity_id: 'input_boolean.hoflicht_dauer', state: 'off', attributes: {} },
  'input_number.kellerlicht_minuten_nach_tur_zu': num('input_number.kellerlicht_minuten_nach_tur_zu', 2),
  'input_boolean.kellerlicht_dauer': { entity_id: 'input_boolean.kellerlicht_dauer', state: 'on', attributes: {} },
  'timer.licht_hof_timer': { entity_id: 'timer.licht_hof_timer', state: 'active', attributes: { finishes_at: '2026-12-12T14:00:00+00:00' } },
  'timer.boiler_timer_10min': { entity_id: 'timer.boiler_timer_10min', state: 'idle', attributes: {} },
};
const get = (id) => states[id];
const now = Date.parse('2026-12-12T13:58:00+00:00');

test('licht-zeiten: Snapshot zeigt Werte, Dauer und laufende Timer', () => {
  const s = snapshot(get, now);
  const hof = s.bereiche.find((b) => b.id === 'hof'), keller = s.bereiche.find((b) => b.id === 'keller');
  assert.deepEqual(hof.felder.map((f) => f.wert), [2]);
  assert.equal(hof.erreichbar, true);
  assert.equal(hof.dauer, false);
  assert.equal(keller.dauer, true);
  assert.equal(hof.ende, Date.parse('2026-12-12T14:00:00+00:00'));
  assert.deepEqual(s.laufend.map((t) => t.name), ['Hoflicht']);
  assert.deepEqual(s.dauerAn, ['Kellerlicht']);
});

test('licht-zeiten: fehlende Hilfswerte sind nicht erreichbar, kein Absturz', () => {
  const s = snapshot(() => undefined, now);
  assert.equal(s.bereiche.every((b) => !b.erreichbar && !b.dauer), true);
  assert.deepEqual(s.laufend, []);
});

test('licht-zeiten: Änderungen werden geprüft und gerundet', () => {
  assert.deepEqual(pruefeAenderung('hof', 'zu', 2.7, get), { domain: 'input_number', service: 'set_value', data: { entity_id: 'input_number.hoflicht_minuten_nach_tor_zu', value: 2.5 } });
  assert.deepEqual(pruefeAenderung('keller', 'dauer', true, get), { domain: 'input_boolean', service: 'turn_on', data: { entity_id: 'input_boolean.kellerlicht_dauer' } });
  assert.match(pruefeAenderung('hof', 'zu', 99, get), /zwischen/);
  assert.match(pruefeAenderung('hof', 'zu', 'x', get), /Ungültig/);
  assert.match(pruefeAenderung('keller', 'auf', 3, get), /Unbekanntes/);
  assert.match(pruefeAenderung('garage', 'dauer', true, get), /Unbekannter/);
  assert.match(pruefeAenderung('hof', 'dauer', 'ja', get), /Ungültig/);
});

test('licht-zeiten: timerEnde nur für laufende Timer', () => {
  assert.equal(timerEnde(states['timer.boiler_timer_10min']), null);
  assert.equal(timerEnde(undefined), null);
});

test('licht-zeiten: Grenzen kommen aus HA', () => {
  const eigene = { ...states, 'input_number.hoflicht_minuten_nach_tor_zu': { entity_id: 'input_number.hoflicht_minuten_nach_tor_zu', state: '2.0', attributes: { min: 1, max: 30, step: 1 } } };
  const g = (id) => eigene[id];
  const feld = snapshot(g, now).bereiche[0].felder[0];
  assert.deepEqual([feld.wert, feld.min, feld.step], [2, 1, 1]);
  assert.match(pruefeAenderung('hof', 'zu', 0.2, g), /zwischen 1 und 30/);
  assert.equal(pruefeAenderung('hof', 'zu', 4.4, g).data.value, 4);
  assert.match(pruefeAenderung('hof', 'auf', 3, g), /Unbekanntes/);
});
