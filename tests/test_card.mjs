// Run: node --test tests/test_card.mjs
// Every name, id and coordinate here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

class FakeElement {
  attachShadow() { this.shadowRoot = { innerHTML: '', querySelector: () => ({ append() {} }), querySelectorAll: () => [], addEventListener() {} }; return this.shadowRoot; }
  addEventListener() {}
  isConnected = true;
  offsetHeight = 0;
}
const defined = new Map();
globalThis.HTMLElement = FakeElement;
globalThis.window = globalThis;
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} };
globalThis.customElements = { define: (n, c) => defined.set(n, c), get: (n) => defined.get(n) };
new Function(readFileSync(new URL('../dist/weather-hub-card.js', import.meta.url), 'utf8'))();
const hub = globalThis.__weatherHub;
const Lazy = defined.get('weather-hub-lazy');
const Card = defined.get('weather-hub-card');

const st = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes });
const hassOf = (list, entities = {}) => ({ states: Object.fromEntries(list.map((s) => [s.entity_id, s])), entities, devices: {} });

test('coordinates never reach the screen, in any spelling', () => {
  for (const s of ['NWS Alerts (12.3456,-65.4321)', 'feed 12.3456, -65.4321', 'gdacs 12 3456 65 4321', 'gps_12_3456_65_4321_api']) {
    assert.doesNotMatch(hub.scrubCoords(s), /3456|4321/, s);
  }
  assert.equal(hub.scrubCoords('Humidor #1 Humidity'), 'Humidor #1 Humidity');
  const hass = hassOf([st('sensor.gdacs_12_3456_65_4321', '2', { friendly_name: 'GDACS (12.3456, -65.4321)' })],
    { 'sensor.gdacs_12_3456_65_4321': { platform: 'gdacs' } });
  assert.doesNotMatch(hub.entityName(hass, 'sensor.gdacs_12_3456_65_4321'), /3456|4321/);
});

test('raw values become readable', () => {
  assert.equal(hub.shorten('-23.7420500907216'), '-23.74');
  assert.equal(hub.shorten('0.004567'), '0.0046');
  assert.equal(hub.shorten('21.5'), '21.5');
  assert.equal(hub.shorten('2026-12-13T07:00:00.123'), '2026-12-13T07:00:00.123');
  assert.equal(hub.tidy('good_air_quality'), 'Good air quality');
  assert.equal(hub.tidy('3 UV index'), '3');
  assert.equal(hub.formatState({}, st('sensor.a', '12.3456', { unit_of_measurement: 'PARTS_PER_BILLION' })), '12.35 ppb');
  assert.equal(hub.formatState({}, st('sensor.a', 'unavailable')), 'Unavailable');
  assert.equal(hub.formatState({}, undefined), 'Not found');
});

test('rounding happens before locale formatting, so 1.234 (German for 1234) survives', () => {
  const hass = { formatEntityState: (_, state) => (state === '1234' ? '1.234 km' : 'wrong') };
  assert.equal(hub.formatState(hass, st('sensor.a', '1234')), '1.234 km');
});

test('matchEntities: platform, include, exclude and within', () => {
  const hass = hassOf(['sensor.home_aqi', 'sensor.home_pollen', 'sensor.cabin_aqi', 'light.lamp'].map((id) => st(id, '1')),
    { 'sensor.home_aqi': { platform: 'air' }, 'sensor.home_pollen': { platform: 'air' }, 'sensor.cabin_aqi': { platform: 'air' }, 'light.lamp': { platform: 'air' } });
  assert.deepEqual(hub.matchEntities(hass, { platform: 'air' }), ['sensor.cabin_aqi', 'sensor.home_aqi', 'sensor.home_pollen']);
  assert.deepEqual(hub.matchEntities(hass, { platform: 'air', within: '*home*', exclude: '*pollen' }), ['sensor.home_aqi']);
  assert.deepEqual(hub.matchEntities(hass, { include: '*cabin*' }), ['sensor.cabin_aqi']);
});

test('a dead alert feed is not read as "no alerts"', () => {
  const hass = hassOf([st('sensor.dead', 'unavailable'), st('sensor.quiet', '0', { Alerts: [] }), st('sensor.busy', '2', { Alerts: [{ Event: 'Test Warning' }] })]);
  assert.equal(hub.readAlerts(hass, 'sensor.dead').ok, false);
  assert.equal(hub.readAlerts(hass, 'sensor.gone').ok, false);
  assert.deepEqual(hub.readAlerts(hass, 'sensor.quiet'), { ok: true, alerts: [] });
  assert.equal(hub.readAlerts(hass, 'sensor.busy').alerts.length, 2, 'an alert without details still counts');
});

test('forecasts map to one row per calendar day', () => {
  const now = new Date(2026, 0, 10, 15);
  const at = (day, hour) => new Date(2026, 0, day, hour).toISOString();
  const days = hub.toDays([
    { datetime: at(10, 18), temperature: 20, condition: 'clear-night', is_daytime: false },
    { datetime: at(11, 6), temperature: 40, condition: 'sunny', is_daytime: true, precipitation_probability: 10 },
    { datetime: at(11, 18), temperature: 25, condition: 'cloudy', is_daytime: false, precipitation_probability: 60 },
    { datetime: 'nonsense', temperature: 99 },
  ], now);
  assert.equal(days.length, 8);
  assert.deepEqual(days[1], { condition: 'sunny', high: 40, low: 25, pop: 60, precip: null });
  assert.equal(days[2], null);
  const states = hub.forecastStates(days, st('weather.x', 'sunny', { temperature_unit: '°F' }));
  assert.equal(states['sensor.whub_fc_high_1'].state, '40');
  assert.equal(states['sensor.whub_fc_high_2'].state, 'unknown');
  assert.equal(hub.pickForecastType(st('weather.x', '', { supported_features: 6 })), 'twice_daily');
});

test('cards that expect hass.resources get translations instead of a crash', () => {
  const hass = hub.withResources({ localize: (k) => (k === 'known' ? 'Known' : '') });
  assert.equal(hass.resources.en.known, 'Known');
  assert.equal(hass.resources.en.other, undefined);
  const own = { resources: {} };
  assert.equal(hub.withResources(own), own);
});

test('relative times: filled in only where Home Assistant has no text', () => {
  const { localize } = hub.withRelativeTime({ localize: (k) => (k === 'known' ? 'Known' : '') });
  const p = 'ui.components.relative_time.';
  assert.equal(localize('known'), 'Known');
  assert.equal(localize('other'), '');
  assert.equal(localize(`${p}duration.minute`, 'count', 1), '1 minute');
  assert.equal(localize(`${p}past`, 'time', localize(`${p}duration.minute`, 'count', 5)), '5 minutes ago');
  assert.equal(localize(`${p}future`, 'time', '2 hours'), 'in 2 hours');
});

test('fishing: sorted by best score, past days dropped, failed downloads are not zeros', () => {
  const st = (fish, forecast, timezone = 'America/Chicago', location = 'Lake') => ({ state: '0', attributes: { fish, forecast, timezone, location, lat: 1, lon: 1 } });
  const f = (score) => ({ score, best_window: '06:00 – 08:00' });
  const hass = { config: { time_zone: 'America/Chicago' }, entities: {}, devices: {}, states: {
    'sensor.a': st('walleye', { '2026-07-01': f(9), '2026-07-02': f(2), '2026-07-03': f(4) }),
    'sensor.b': st('pike', { '2026-07-02': f(6) }),
    'sensor.c': st('carp', {}),
    'sensor.d': st('carp', { '2026-07-03': f(1) }, 'Asia/Shanghai', 'River'),
  } };
  const [lake, river] = hub.readFishing(hass, Object.keys(hass.states), new Date('2026-07-02T18:00:00Z'));
  assert.deepEqual(lake.days, ['2026-07-02', '2026-07-03']);
  assert.deepEqual(lake.rows.map((r) => [r.fish, ...r.scores]), [['Northern pike', 6, null], ['Walleye', 2, 4], ['Carp', null, null]]);
  assert.equal(lake.far, false);
  assert.equal(river.far, true);
  assert.deepEqual(river.days, ['2026-07-03']);
});

const lazy = (config, hass) => {
  const el = new Lazy();
  el.setConfig(config);
  el._onScreen = true;
  el.hass = hass;
  return el;
};
const settle = () => new Promise((r) => setTimeout(r, 5));

test('lazy wrapper: does not load off-screen, and names the missing sensor', async () => {
  let made = 0;
  globalThis.loadCardHelpers = async () => ({ createCardElement: () => { made += 1; return new FakeElement(); } });
  const off = new Lazy();
  off.setConfig({ card: { type: 'x' } });
  off.hass = hassOf([]);
  await settle();
  assert.equal(made, 0);

  const waiting = lazy({ card: { type: 'x' }, requires: ['sensor.nope'] }, hassOf([]));
  await settle();
  assert.equal(made, 0);
  assert.match(waiting.shadowRoot.innerHTML, /Needs sensor\.nope/);
});

test('lazy wrapper: a burst of state changes reaches the card once', async () => {
  let pushes = 0;
  globalThis.loadCardHelpers = async () => ({ createCardElement: () => Object.defineProperty(new FakeElement(), 'hass', { set() { pushes += 1; } }) });
  const el = lazy({ card: { type: 'x' }, throttle: 60 }, hassOf([]));
  await settle();
  for (let i = 0; i < 500; i += 1) el.hass = hassOf([]);
  assert.equal(pushes, 1);
  el._unmount();
});

test('lazy wrapper: a failing card is not retried on every state change', async () => {
  let tries = 0;
  globalThis.loadCardHelpers = async () => { tries += 1; throw new Error('boom'); };
  const el = lazy({ card: { type: 'x' } }, hassOf([]));
  await settle();
  for (let i = 0; i < 50; i += 1) { el.hass = hassOf([]); await null; }
  await settle();
  assert.equal(tries, 1);
  assert.match(el.shadowRoot.innerHTML, /boom/);
});

test('config mistakes are reported', () => {
  assert.throws(() => new Lazy().setConfig({}), /card/);
  assert.throws(() => new Card().setConfig({ mode: 'nonsense' }));
});

// ---- Hour-by-hour chart. The fixture is output of Fishing Assistant's own code for a made-up place and weather.
const fixture = JSON.parse(readFileSync(new URL('./fishing_assistant_hours.json', import.meta.url), 'utf8'));
const { hourly } = globalThis.__weatherHub;

test('sun and moon events match Fishing Assistant', () => {
  const clock = (s) => (s ? +s.slice(0, 2) + +s.slice(3) / 60 : null);
  const names = { sunrise: 'sunrise', sunset: 'sunset', moonrise: 'moonrise', moonset: 'moonset', overhead: 'moon_transit', underfoot: 'moon_underfoot' };
  for (const [date, theirs] of Object.entries(fixture.astro)) {
    const ours = hourly.skyEvents(hourly.hoursOfDay(date, fixture.tz), fixture.tz, fixture.lat, fixture.lon);
    for (const [a, b] of Object.entries(names)) {
      const want = clock(theirs[b]);
      if (want == null) { assert.equal(ours[a], undefined, `${date} ${a}`); continue; }
      // Within three minutes of the hour, the two may land on either side of it.
      const ok = [want - 0.05, want, want + 0.05].map((x) => Math.floor((x + 24) % 24));
      assert.ok(ok.includes(ours[a]), `${date} ${a}: ${ours[a]}, not ${theirs[b]}`);
    }
    assert.equal(ours.phaseChange, theirs.moon_phase != null, `${date} moon quarter`);
  }
});

test('hourly scores match Fishing Assistant', () => {
  let before = null;
  for (const h of fixture.hours) {
    const a = fixture.astro[h.date];
    const at = (s) => (s ? +s.slice(0, 2) : undefined);
    const sky = { sunrise: at(a.sunrise), sunset: at(a.sunset), moonrise: at(a.moonrise), moonset: at(a.moonset), overhead: at(a.moon_transit), underfoot: at(a.moon_underfoot), phaseChange: a.moon_phase != null };
    const w = { ...h, trend: before == null ? null : h.pressure - before };
    before = h.pressure;
    for (const [key, want] of Object.entries(h.scores)) {
      const [f, body] = key.split('/');
      assert.ok(Math.abs(hourly.scoreHour(h.hour, w, sky, f, body) - want) < 0.00501, `${h.date} ${h.hour} ${key}`);
    }
  }
});

test('days have 23 or 25 hours when the clocks change', () => {
  const n = (d) => hourly.hoursOfDay(d, 'America/Chicago').length;
  assert.deepEqual([n('2026-03-08'), n('2026-07-01'), n('2026-11-01')], [23, 24, 25]);
  assert.equal(hourly.addDays('2026-12-31', 1), '2027-01-01');
});

test('forecasts: units converted, first entity wins, gaps in a forecast are marked rough', () => {
  const hass = { states: {
    'weather.a': { attributes: { temperature_unit: '°F', wind_speed_unit: 'mph', pressure_unit: 'inHg', precipitation_unit: 'in' } },
    'weather.b': { attributes: { temperature_unit: '°F', wind_speed_unit: 'mph' } } } };
  const m = hourly.readForecasts(hass, ['weather.a', 'weather.b'], {
    'weather.a': { forecast: [{ datetime: '2026-07-01T12:00:00+00:00', temperature: 68, wind_speed: 10, cloud_coverage: 30, pressure: 30, precipitation: 0.1 }] },
    'weather.b': { forecast: [{ datetime: '2026-07-01T07:00:00-05:00', temperature: 10, wind_speed: 1 },
      { datetime: '2026-07-01T08:00:00-05:00', temperature: 50, wind_speed: 0, condition: 'partlycloudy', precipitation_probability: 80 }, { datetime: '2026-07-01T09:00:00-05:00' }] } });
  assert.equal(m.size, 2);
  const [a, b] = [...m.values()];
  assert.ok(Math.abs(a.temp - 20) < 1e-9 && Math.abs(a.wind - 16.09344) < 1e-9 && Math.abs(a.pressure - 1015.917) < 1e-3 && Math.abs(a.precip - 2.54) < 1e-9 && !a.rough);
  assert.deepEqual([b.temp, b.cloud, b.precip, b.pressure, b.rough], [10, 50, 0.5, null, true]);
});

test('a day joins recorded and forecast hours, and leaves unknown hours empty', () => {
  const spot = { tz: 'America/Chicago', lat: 45, lon: -93, fish: 'walleye', body: 'lake' };
  const t = hourly.hoursOfDay('2026-07-01', spot.tz);
  const w = { temp: 15, wind: 4, cloud: 60, pressure: 1010, precip: 0.5 };
  const rows = hourly.readDay(spot, '2026-07-01', new Map([[t[5], w], [t[6], w]]), new Map([[t[6], { ...w, temp: -30 }], [t[7], w]]));
  assert.deepEqual(rows.map((r, i) => (r.score == null ? null : i)).filter((x) => x != null), [5, 6, 7]);
  assert.deepEqual([rows[5].past, rows[6].past, rows[7].past, rows[6].weather.temp], [true, true, false, 15]);
  assert.equal(hourly.bestHours(rows).from, rows[5]);
  assert.equal(hourly.bestHours(rows.slice(0, 7)), null);
  assert.ok(hourly.readDay({ ...spot, fish: 'unicorn' }, '2026-07-01', new Map([[t[5], w]]), new Map()).every((r) => r.score == null));
});

test('UV and wind direction: read from forecasts, named, and never part of the score', () => {
  const hass = { states: { 'weather.a': { attributes: {} } } };
  const hour = { datetime: '2026-07-01T12:00:00+00:00', temperature: 15, wind_speed: 10 };
  const read = (extra) => [...hourly.readForecasts(hass, ['weather.a'], { 'weather.a': { forecast: [{ ...hour, ...extra }] } })][0];
  const [t, w] = read({ uv_index: 0, wind_bearing: 225 });
  assert.deepEqual([w.uv, w.bearing, read({})[1].uv, read({})[1].bearing], [0, 225, null, null]);
  const score = (x) => hourly.readDay({ tz: 'UTC', lat: 45, lon: -93, fish: 'walleye', body: 'lake' }, '2026-07-01', new Map(), new Map([[t, x]]))[12].score;
  assert.equal(score(w), score({ ...w, uv: 11, bearing: 10 }));
  assert.deepEqual([0, 2.4, 2.5, 5.5, 8, 11].map(hourly.uvLevel), ['low', 'low', 'moderate', 'high', 'very high', 'extreme']);
  assert.deepEqual([0, 360, 337.4, 22.6, 225, 270, -90].map(hourly.compass), ['north', 'north', 'northwest', 'northeast', 'southwest', 'west', 'west']);
  const daily = hourly.readDailyUv(['a', 'b'], { a: { forecast: [{ datetime: '2026-07-01T12:00:00Z', uv_index: 7 }, { datetime: '2026-07-02T12:00:00Z' }] },
    b: { forecast: [{ datetime: '2026-07-01T12:00:00Z', uv_index: 1 }, { datetime: '2026-07-02T12:00:00Z', uv_index: 3 }] } }, 'America/Chicago');
  assert.deepEqual([...daily], [['2026-07-01', 7], ['2026-07-02', 3]]);
});

test('a day of stuck sensors is recognized', () => {
  const rows = (f) => Array.from({ length: 8 }, (_, i) => ({ past: true, weather: { temp: f(i), wind: 5, cloud: 50, pressure: 1010 } }));
  assert.deepEqual([hourly.isStuck(rows(() => 9)), hourly.isStuck(rows((i) => i)), hourly.isStuck(rows(() => 9).slice(0, 3)), hourly.isStuck([])], [true, false, false, false]);
});

test('a finger on the hourly chart picks the hour under it, and stays inside the day', () => {
  const at = (x) => hourly.hourAt(x, 40, 240, 24);
  assert.deepEqual([at(40), at(49), at(51), at(165), at(279)], [0, 0, 1, 12, 23]);
  assert.deepEqual([at(-100), at(280), at(999)], [0, 23, 23]);
  assert.equal(hourly.hourAt(279, 40, 240, 23), 22); // the day the clocks go forward
});

test('cards added from the card picker start with a setup they accept', () => {
  const hass = hassOf([st('sensor.a', '1'), st('weather.lake', 'sunny')]);
  for (const C of defined.values()) new C().setConfig(C.getStubConfig(hass));
  assert.equal(Card.getStubConfig(hass).locations[0].entity, 'weather.lake');
});
