/**
 * Weather Hub: zero-dependency Home Assistant dashboard elements.
 *
 *   custom:weather-hub-lazy   wraps any other card so it only exists / updates while it is on screen
 *   custom:weather-hub-card   hero | compare | entities | images | coverage
 *
 * No network requests of its own: everything comes from the `hass` object.
 */
const VERSION = '1.2.0';

// ───────────────────────────── helpers ─────────────────────────────

const MISSING = new Set(['unavailable', 'unknown', 'none', '', 'None']);

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const isMissing = (st) => !st || MISSING.has(String(st.state));

/** Some integrations put exact coordinates in friendly names. Keep them off the screen. */
const COORDS = /\(?[\s_]*(?:GPS[:\s_]*)?-?\d{1,3}[._ ]\d{3,}[\s,_]+-?\d{1,3}[._ ]\d{3,}[\s_]*\)?/gi;
const scrubCoords = (s) => String(s ?? '')
  .replace(COORDS, ' ')
  .replace(/\s*:\s+/g, ': ').replace(/^[\s:,-]+|[\s:,-]+$/g, '').replace(/\s{2,}/g, ' ');

const globToRegExp = (glob) => new RegExp(
  `^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);

const asArray = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

const CONDITIONS = {
  'clear-night': ['Clear', 'mdi:weather-night'],
  cloudy: ['Cloudy', 'mdi:weather-cloudy'],
  exceptional: ['Exceptional', 'mdi:alert-circle-outline'],
  fog: ['Fog', 'mdi:weather-fog'],
  hail: ['Hail', 'mdi:weather-hail'],
  lightning: ['Lightning', 'mdi:weather-lightning'],
  'lightning-rainy': ['Thunderstorms', 'mdi:weather-lightning-rainy'],
  partlycloudy: ['Partly cloudy', 'mdi:weather-partly-cloudy'],
  pouring: ['Heavy rain', 'mdi:weather-pouring'],
  rainy: ['Rain', 'mdi:weather-rainy'],
  snowy: ['Snow', 'mdi:weather-snowy'],
  'snowy-rainy': ['Sleet', 'mdi:weather-snowy-rainy'],
  sunny: ['Sunny', 'mdi:weather-sunny'],
  windy: ['Windy', 'mdi:weather-windy'],
  'windy-variant': ['Windy, cloudy', 'mdi:weather-windy-variant'],
};
const conditionText = (c) => (CONDITIONS[c] ? CONDITIONS[c][0] : String(c ?? ''));
const conditionIcon = (c) => (CONDITIONS[c] ? CONDITIONS[c][1] : 'mdi:weather-partly-cloudy');

const DOMAIN_ICON = {
  weather: 'mdi:weather-partly-cloudy', sensor: 'mdi:eye', binary_sensor: 'mdi:checkbox-blank-circle-outline',
  calendar: 'mdi:calendar', geo_location: 'mdi:map-marker-alert', image: 'mdi:image', sun: 'mdi:white-balance-sunny',
};

const UNIT_ATTR = {
  temperature: 'temperature_unit', apparent_temperature: 'temperature_unit', dew_point: 'temperature_unit',
  pressure: 'pressure_unit', wind_speed: 'wind_speed_unit', wind_gust_speed: 'wind_speed_unit',
  visibility: 'visibility_unit', humidity: '%', cloud_coverage: '%', uv_index: '', wind_bearing: '°',
};

const round = (n, digits) => {
  const s = Number(n).toFixed(digits);
  return digits ? s.replace(/\.?0+$/, '') : s;
};

const UNIT_TEXT = { PARTS_PER_BILLION: 'ppb', PARTS_PER_MILLION: 'ppm', MICROGRAMS_PER_CUBIC_METER: 'µg/m³' };
const cleanUnit = (u) => (/^(uv )?index$/i.test(u || '') ? '' : UNIT_TEXT[u] || u || '');

/** `29.8675110101406` → `29.87`. Works on the raw state, before locale separators are added. */
const shorten = (state) => (/^-?\d+\.\d{3,}$/.test(String(state))
  ? String(Number(Math.abs(state) >= 1 ? Number(state).toFixed(2) : Number(state).toPrecision(2))) : state);

/** Raw API values arrive as `good_air_quality` or with a constant's name as unit; make them readable. */
const tidy = (s) => {
  let out = String(s).replace(/\b(PARTS_PER_BILLION|PARTS_PER_MILLION|MICROGRAMS_PER_CUBIC_METER)\b/g, (u) => UNIT_TEXT[u])
    .replace(/(\d)\s+(?:uv )?index$/i, '$1');
  if (/^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(out)) out = out[0].toUpperCase() + out.slice(1).replace(/_/g, ' ');
  return out;
};

const formatState = (hass, st) => {
  if (!st) return 'Not found';
  if (st.state === 'unavailable') return 'Unavailable';
  if (isMissing(st)) return 'Unknown';
  const state = shorten(st.state);
  if (typeof hass.formatEntityState === 'function') {
    try { return tidy(hass.formatEntityState(st, state)); } catch (_) { /* fall through */ }
  }
  const unit = st.attributes?.unit_of_measurement;
  return tidy(unit ? `${state} ${unit}` : state);
};

/** `{entity}` → that state; `{weather, attr}` → that weather attribute. Null when there is no reading. */
const readValue = (hass, ref) => {
  if (!ref) return null;
  const id = typeof ref === 'string' ? ref : (ref.entity || ref.weather);
  const st = hass.states[id];
  if (!st) return null;
  if (typeof ref === 'string' || ref.entity) {
    if (isMissing(st)) return null;
    return { id, raw: st.state, num: Number(st.state), unit: cleanUnit(st.attributes?.unit_of_measurement) };
  }
  if (st.state === 'unavailable') return null;
  const raw = ref.attr === 'state' ? st.state : st.attributes?.[ref.attr];
  if (raw == null || MISSING.has(String(raw))) return null;
  const u = UNIT_ATTR[ref.attr];
  return { id, raw, num: Number(raw), unit: u == null ? '' : (st.attributes[u] ?? (u.endsWith('_unit') ? '' : u)) };
};

const entityName = (hass, id) => {
  const reg = hass.entities?.[id];
  const st = hass.states[id];
  const name = scrubCoords(reg?.name || st?.attributes?.friendly_name || '');
  if (name) return tidy(name);
  // No usable name: fall back to the id, which may itself be made of coordinates.
  const fromId = scrubCoords(id.split('.')[1]?.replace(/_/g, ' '));
  return fromId || deviceName(hass, id) || (reg?.platform ? `${reg.platform.replace(/_/g, ' ')} ${id.split('.')[0]}` : 'Unnamed entity');
};

const deviceName = (hass, id) => {
  const dev = hass.devices?.[hass.entities?.[id]?.device_id];
  return dev ? scrubCoords(dev.name_by_user || dev.name || '') : '';
};

const HIDDEN_BY_DEFAULT = [/_latitude$/, /_longitude$/];
const DEFAULT_DOMAINS = ['sensor', 'binary_sensor', 'weather', 'calendar', 'geo_location', 'sun'];

/**
 * Every entity id that matches a group: by integration (`platform`) or id globs (`include`),
 * minus `exclude`, and limited to `within` globs when given.
 */
const matchEntities = (hass, group) => {
  const platforms = new Set(asArray(group.platform));
  const include = asArray(group.include).map(globToRegExp);
  const exclude = asArray(group.exclude).map(globToRegExp);
  const within = asArray(group.within).map(globToRegExp);
  const domains = new Set(asArray(group.domains).length ? asArray(group.domains) : DEFAULT_DOMAINS);
  const ids = new Set([...Object.keys(hass.states), ...(platforms.size ? Object.keys(hass.entities || {}) : [])]);
  const out = [];
  for (const id of ids) {
    if (!domains.has(id.split('.')[0])) continue;
    const reg = hass.entities?.[id];
    const st = hass.states[id];
    const hit = (reg && platforms.has(reg.platform))
      // geo_location entities are not in the registry; they carry their origin in `source`.
      || (!reg && st?.attributes?.source && platforms.has(st.attributes.source))
      || include.some((r) => r.test(id));
    if (!hit || !st || reg?.hidden) continue;
    if (HIDDEN_BY_DEFAULT.some((r) => r.test(id)) || exclude.some((r) => r.test(id))) continue;
    if (within.length && !within.some((r) => r.test(id))) continue;
    out.push(id);
  }
  return out.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
};

/** NWS Alerts, Weather Alerts and similar sensors list alerts under slightly different attribute names. */
const readAlerts = (hass, id) => {
  const st = hass.states[id];
  if (isMissing(st)) return { ok: false, alerts: [] };
  const a = st.attributes || {};
  const list = [a.Alerts, a.alerts].find(Array.isArray) || [];
  const alerts = list.map((x) => ({
    title: x.Event || x.event || x.title || x.Headline || x.headline || 'Weather alert',
    severity: x.Severity || x.severity || '',
    ends: x.Ends || x.ends || x.Expires || x.expires || '',
  }));
  const n = Number(st.state);
  while (alerts.length < (Number.isFinite(n) ? n : 0)) alerts.push({ title: 'Weather alert', severity: '', ends: '' });
  return { ok: true, alerts };
};

// ───────────────────────── forecast feed ─────────────────────────
// Home Assistant removed the `forecast` attribute in 2024.4. The BOM and Platinum cards still want
// one sensor per day, so a real forecast subscription is turned into in-memory per-day states that
// only the wrapped card sees. Nothing is written to Home Assistant.

const FORECAST_DAYS = 8;

const pickForecastType = (st) => {
  const f = Number(st?.attributes?.supported_features || 0);
  if (f & 1) return 'daily';
  if (f & 4) return 'twice_daily';
  return f & 2 ? 'hourly' : 'daily';
};

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Any forecast type → one row per local calendar day, index 0 = today. */
const toDays = (forecast, now = new Date()) => {
  const byDay = new Map();
  for (const f of forecast || []) {
    const d = new Date(f.datetime);
    if (Number.isNaN(d.getTime())) continue;
    const k = dayKey(d);
    const row = byDay.get(k) || { temps: [], condition: null, pop: null, precip: null, low: null };
    byDay.set(k, row);
    if (f.temperature != null) row.temps.push(Number(f.temperature));
    if (f.templow != null) row.low = Number(f.templow);
    if (f.condition && (row.condition == null || f.is_daytime === true)) row.condition = f.condition;
    if (f.precipitation_probability != null) row.pop = Math.max(row.pop ?? 0, Number(f.precipitation_probability));
    if (f.precipitation != null) row.precip = (row.precip ?? 0) + Number(f.precipitation);
  }
  return Array.from({ length: FORECAST_DAYS }, (_, i) => {
    const row = byDay.get(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12)));
    if (!row) return null;
    return {
      condition: row.condition,
      high: row.temps.length ? Math.max(...row.temps) : null,
      low: row.low ?? (row.temps.length > 1 ? Math.min(...row.temps) : null),
      pop: row.pop,
      precip: row.precip == null ? null : Math.round(row.precip * 100) / 100,
    };
  });
};

const forecastStates = (days, weather, prefix = 'fc') => {
  const a = weather?.attributes || {};
  const now = new Date().toISOString();
  const out = {};
  const put = (key, i, value, unit) => {
    const entity_id = `sensor.whub_${prefix}_${key}_${i}`;
    out[entity_id] = {
      entity_id,
      state: value == null ? 'unknown' : String(value),
      attributes: { friendly_name: `Forecast ${key} day ${i}`, ...(unit ? { unit_of_measurement: unit } : {}) },
      last_changed: now, last_updated: now, context: { id: '', parent_id: null, user_id: null },
    };
  };
  days.forEach((d, i) => {
    put('icon', i, d?.condition);
    put('summary', i, d?.condition ? conditionText(d.condition) : null);
    put('high', i, d?.high == null ? null : Math.round(d.high), a.temperature_unit);
    put('low', i, d?.low == null ? null : Math.round(d.low), a.temperature_unit);
    put('pop', i, d?.pop == null ? null : Math.round(d.pop), '%');
    put('pos', i, d?.precip, a.precipitation_unit);
  });
  return out;
};

/** One shared subscription per weather entity, however many cards use it. */
const feeds = new Map();
const subscribeForecast = (hass, entityId, onDays) => {
  let feed = feeds.get(entityId);
  if (!feed || feed.connection !== hass.connection) {
    feed = { connection: hass.connection, listeners: new Set(), days: null, error: null, unsub: null };
    feeds.set(entityId, feed);
    const tell = () => feed.listeners.forEach((l) => l(feed.days, feed.error));
    feed.unsub = hass.connection.subscribeMessage((msg) => {
      feed.days = msg.forecast?.length ? toDays(msg.forecast) : null;
      feed.error = feed.days ? null : 'The forecast is empty right now.';
      tell();
    }, {
      type: 'weather/subscribe_forecast', entity_id: entityId, forecast_type: pickForecastType(hass.states[entityId]),
    });
    feed.unsub.catch((e) => { feed.error = e?.message || 'Forecast not available.'; tell(); });
  }
  feed.listeners.add(onDays);
  if (feed.days || feed.error) onDays(feed.days, feed.error);
  return () => {
    feed.listeners.delete(onDays);
    if (feed.listeners.size) return;
    if (feeds.get(entityId) === feed) feeds.delete(entityId);
    Promise.resolve(feed.unsub).then((u) => u && u()).catch(() => {});
  };
};

// ───────────────────────────── lazy wrapper ─────────────────────────────

const OFFSCREEN_UNMOUNT_MS = 10_000;
const HIDDEN_UNMOUNT_MS = 60_000;
const RETRY_MS = 60_000;

/**
 * Home Assistant no longer exposes `hass.resources`, and simple-weather-card crashes without it.
 * Answer those lookups through `hass.localize`.
 */
const withResources = (hass) => {
  if (hass.resources) return hass;
  const table = new Proxy({}, {
    get: (_, key) => (typeof key === 'string' && typeof hass.localize === 'function' ? hass.localize(key) || undefined : undefined),
  });
  return { ...hass, resources: new Proxy({}, { get: () => table }) };
};

/**
 * The Lightning Detector card builds "5 minutes ago" from translations Home Assistant has removed,
 * which leaves those texts empty. Supply them (in English) when Home Assistant has none.
 */
const withRelativeTime = (hass) => {
  const prefix = 'ui.components.relative_time.';
  if (typeof hass.localize !== 'function') return hass;
  return {
    ...hass,
    localize: (key, ...args) => {
      const text = hass.localize(key, ...args);
      if (text || !String(key).startsWith(prefix)) return text;
      const [kind, unit] = key.slice(prefix.length).split('.');
      if (kind === 'duration') return `${args[1]} ${unit}${args[1] === 1 ? '' : 's'}`;
      return { past: `${args[1]} ago`, future: `in ${args[1]}` }[kind] || text;
    },
  };
};

const hasData = (hass, id) => !!hass.states[id] && hass.states[id].state !== 'unavailable';

class WeatherHubLazy extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._onVisibility = () => this._update();
    this._onScreen = false;
  }

  setConfig(config) {
    if (!config?.card?.type) throw new Error('weather-hub-lazy: "card" with a "type" is required');
    this._config = { throttle: 5, min_height: 120, ...config };
    this._failedAt = null; // an edited config deserves an immediate retry
    this._unmount();
    if (this.isConnected) this._update();
  }

  set hass(hass) {
    this._hass = hass;
    this._update();
  }

  get hass() { return this._hass; }

  connectedCallback() {
    document.addEventListener('visibilitychange', this._onVisibility);
    if (typeof IntersectionObserver === 'function') {
      this._io = new IntersectionObserver((entries) => {
        this._onScreen = entries[entries.length - 1].isIntersecting;
        this._update();
      }, { rootMargin: '250px 0px' });
      this._io.observe(this);
    } else {
      this._onScreen = true;
    }
    this._update();
  }

  disconnectedCallback() {
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._io?.disconnect();
    this._io = null;
    this._onScreen = false;
    this._unmount();
  }

  getCardSize() { return Math.ceil((this._config?.min_height || 120) / 50); }

  getGridOptions() { return { columns: 12, rows: 'auto', ...(this._config?.grid_options || {}) }; }

  get _active() { return this._onScreen && !document.hidden; }

  _missing() {
    return asArray(this._config.requires).filter((id) => !hasData(this._hass, id));
  }

  _update() {
    if (!this._config || !this._hass || !this.isConnected) return;
    if (!this._active) {
      clearTimeout(this._pushTimer);
      this._pushTimer = null;
      if (this._config.heavy && this._child && !this._dropTimer) {
        this._dropTimer = setTimeout(() => this._unmount(), this._onScreen ? HIDDEN_UNMOUNT_MS : OFFSCREEN_UNMOUNT_MS);
      }
      if (!this._child && !this._note) this._showNote('', '');
      return;
    }
    clearTimeout(this._dropTimer);
    this._dropTimer = null;

    const missing = this._missing();
    if (missing.length) {
      if (this._child) this._unmount();
      this._showNote('mdi:timer-sand', `Waiting for data. Needs ${missing.join(', ')}.`, this._config.hint);
      return;
    }
    if (this._config.forecast_entity && !this._stopForecast) {
      if (!this._hass.states[this._config.forecast_entity]) {
        this._showNote('mdi:timer-sand', `Waiting for data. Needs ${this._config.forecast_entity}.`);
        return;
      }
      this._stopForecast = subscribeForecast(this._hass, this._config.forecast_entity, (days, error) => {
        this._days = days;
        this._forecastError = error;
        this._lastPush = 0;
        // Deferred: this can run before `_stopForecast` has been assigned.
        Promise.resolve().then(() => this._update());
      });
    }
    if (this._config.forecast_entity && !this._days) {
      this._showNote('mdi:timer-sand', this._forecastError || 'Loading the forecast…');
      return;
    }
    if (!this._child) {
      // After a failed load, wait before trying again instead of retrying on every state change.
      if (!this._failedAt || Date.now() - this._failedAt > RETRY_MS) this._mount();
      return;
    }
    const wait = this._config.throttle * 1000 - (Date.now() - (this._lastPush || 0));
    if (wait <= 0) this._push();
    else if (!this._pushTimer) this._pushTimer = setTimeout(() => { this._pushTimer = null; this._update(); }, wait);
  }

  _push() {
    clearTimeout(this._pushTimer);
    this._pushTimer = null;
    if (!this._child || this._sent === this._hass && !this._config.forecast_entity) return;
    this._sent = this._hass;
    this._lastPush = Date.now();
    try { this._child.hass = this._childHass(); } catch (e) {
      console.warn(`weather-hub-lazy: ${this._config.card.type} failed to update`, e);
    }
  }

  _childHass() {
    const hass = withRelativeTime(withResources(this._hass));
    if (!this._days) return hass;
    const weather = hass.states[this._config.forecast_entity];
    return { ...hass, states: { ...hass.states, ...forecastStates(this._days, weather) } };
  }

  async _mount() {
    if (this._mounting) return;
    const token = {};
    this._mounting = token;
    try {
      const helpers = await window.loadCardHelpers();
      if (this._mounting !== token || !this.isConnected) return;
      const child = helpers.createCardElement(this._config.card);
      // Home Assistant fires this when a card that was still downloading becomes available.
      child.addEventListener('ll-rebuild', (ev) => {
        ev.stopPropagation();
        if (this._child === child) { this._unmount(); this._update(); }
      }, { once: true });
      this._child = child;
      this._failedAt = null;
      this._note = null;
      this._sent = null;
      this._push();
      this.shadowRoot.innerHTML = `<style>:host{display:block}.slot{min-height:${Number(this._config.min_height) || 0}px}
        .slot>*{display:block}</style><div class="slot"></div>`;
      this.shadowRoot.querySelector('.slot').append(child);
      if (this._config.css) this._addStyle(child);
    } catch (e) {
      if (this._mounting === token) {
        this._failedAt = Date.now();
        this._showNote('mdi:alert-circle-outline', `Could not load ${this._config.card.type}: ${e?.message || e}`);
      }
    } finally {
      if (this._mounting === token) this._mounting = null;
    }
  }

  // Waits for the card's first draw, which clears anything already in its shadow root.
  async _addStyle(child) {
    await child.updateComplete;
    if (!child.shadowRoot) return;
    const style = document.createElement('style');
    style.textContent = this._config.css;
    child.shadowRoot.append(style);
  }

  _unmount() {
    for (const t of ['_pushTimer', '_dropTimer']) { clearTimeout(this[t]); this[t] = null; }
    this._stopForecast?.();
    this._stopForecast = null;
    this._days = null;
    this._forecastError = null;
    this._mounting = null;
    // Keep the space the card took up so the page does not jump while scrolling.
    if (this._child) this._height = this.offsetHeight || this._height;
    this._child = null;
    this._note = null;
    this._sent = null;
    if (this._config) this._showNote('', '');
  }

  _showNote(icon, text, hint) {
    const key = `${icon}|${text}`;
    if (this._note === key) return;
    this._note = key;
    const h = text ? 0 : (this._height || this._config.min_height);
    this.shadowRoot.innerHTML = `<style>:host{display:block}
      ha-card{min-height:${Number(h) || 0}px;box-sizing:border-box}
      .n{display:flex;gap:12px;align-items:center;padding:16px;color:var(--secondary-text-color);font-size:14px;line-height:1.4;overflow-wrap:anywhere}
      .n b{display:block;color:var(--primary-text-color);font-weight:500}</style>
      <ha-card>${text ? `<div class="n"><ha-icon icon="${esc(icon)}"></ha-icon><div><b>${
        esc(this._config.title || this._config.card.type)}</b>${esc(text)}${hint ? ` ${esc(hint)}` : ''}</div></div>` : ''}</ha-card>`;
  }
}

// ───────────────────────────── hub card ─────────────────────────────

const FISH_NAMES = {
  muskellunge: 'Muskie', pike: 'Northern pike', salmon_atlantic: 'Atlantic salmon', salmon_chinook: 'Chinook salmon',
};
const fishName = (f) => FISH_NAMES[f] || tidy(String(f || '')).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const zoneOffset = (tz, now) => {
  const at = (timeZone) => new Date(now.toLocaleString('en-US', { timeZone })).getTime();
  try { return (at(tz) - at('UTC')) / 3600000; } catch { return null; }
};

/**
 * Fishing Assistant scores by place. A failed download leaves a score of 0 with no forecast behind it,
 * so only the forecast counts as data.
 */
const readFishing = (hass, ids, now = new Date()) => {
  const places = new Map();
  for (const id of ids) {
    const a = hass.states[id]?.attributes || {};
    const name = deviceName(hass, id) || a.location || entityName(hass, id);
    const key = `${name}|${a.lat}|${a.lon}`;
    if (!places.has(key)) places.set(key, { name, body: a.body_type || '', tz: a.timezone, rows: [] });
    const p = places.get(key);
    p.tz ||= a.timezone;
    p.body ||= a.body_type || '';
    p.rows.push({ id, fish: fishName(a.fish || entityName(hass, id)), forecast: a.forecast || {}, next: a.next_top_window });
  }
  return [...places.values()].map((p) => {
    let today;
    try { today = now.toLocaleDateString('en-CA', { timeZone: p.tz }); } catch { today = now.toLocaleDateString('en-CA'); }
    const days = [...new Set(p.rows.flatMap((r) => Object.keys(r.forecast)))].filter((d) => d >= today).sort().slice(0, 7);
    const rows = p.rows.map((r) => {
      const scores = days.map((d) => (Number.isFinite(r.forecast[d]?.score) ? r.forecast[d].score : null));
      const have = scores.filter((s) => s != null);
      return { ...r, scores, windows: days.map((d) => r.forecast[d]?.best_window || ''), best: have.length ? Math.max(...have) : -1, sum: have.reduce((x, y) => x + y, 0) };
    }).sort((x, y) => y.best - x.best || y.sum - x.sum || x.fish.localeCompare(y.fish));
    const here = zoneOffset(hass.config?.time_zone, now);
    const there = zoneOffset(p.tz, now);
    return { ...p, today, days, rows, far: here != null && there != null && Math.abs(here - there) > 4 };
  });
};

const STYLE = `
:host{display:block;container-type:inline-size}
ha-card{padding:16px;color:var(--primary-text-color);box-sizing:border-box;height:100%}
h2{font-size:16px;font-weight:500;margin:0 0 12px;display:flex;gap:8px;align-items:center}
h2 .count{margin-left:auto;font-size:12px;font-weight:400;color:var(--secondary-text-color)}
h3{font-size:13px;font-weight:500;margin:16px 0 4px;color:var(--secondary-text-color)}
h3:first-of-type{margin-top:0}
ha-icon{--mdc-icon-size:20px;color:var(--secondary-text-color);flex:none}
button{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:inherit;cursor:pointer}
button:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px;border-radius:4px}
.muted{color:var(--secondary-text-color)}
.empty{color:var(--secondary-text-color);font-size:14px}
.rows{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr));column-gap:24px}
.row{display:flex;gap:10px;align-items:center;width:100%;min-height:36px;padding:4px 0;border-bottom:1px solid var(--divider-color);font-size:14px}
.row .k{flex:1 1 50%;min-width:0;overflow-wrap:anywhere}
.row .v{flex:0 1 auto;max-width:60%;text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.row:hover .k{color:var(--primary-color)}
.more{margin-top:12px;color:var(--primary-color);font-size:14px;min-height:32px}
.places{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:24px}
.now{display:flex;gap:16px;align-items:center;width:100%}
.now ha-icon{--mdc-icon-size:56px;color:var(--primary-text-color)}
.now .t{font-size:48px;line-height:1;font-weight:400}
.now .c{font-size:14px;color:var(--secondary-text-color);margin-top:4px}
.stats{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:12px 16px;margin-top:16px}
.stat .l{font-size:12px;color:var(--secondary-text-color)}
.stat .v{font-size:16px}
.alerts{margin-top:16px;border-top:1px solid var(--divider-color);padding-top:12px;display:grid;gap:8px;font-size:14px}
.alert{display:flex;gap:8px;align-items:flex-start;width:100%}
.alert.on{font-weight:500}
.alert.on ha-icon,.st.warn ha-icon{color:var(--warning-color,#ffa600)}
.alert.ok ha-icon,.st.good ha-icon{color:var(--success-color,#43a047)}
.st.bad ha-icon{color:var(--error-color,#db4437)}
.scroll{overflow-x:auto;margin:0 -16px;padding:0 16px}
table{border-collapse:collapse;width:100%;font-size:14px;font-variant-numeric:tabular-nums}
th,td{padding:8px 12px;border-bottom:1px solid var(--divider-color);text-align:right;vertical-align:middle;white-space:nowrap}
thead th{font-weight:500;font-size:12px;color:var(--secondary-text-color);vertical-align:bottom;white-space:normal;min-width:64px}
th:first-child,td:first-child{text-align:left;position:sticky;left:0;background:var(--ha-card-background,var(--card-background-color,#fff));padding-left:0}
tbody th{font-weight:400}
td.range{color:var(--secondary-text-color)}
td button{text-align:right}
.cov td,.cov th{text-align:left;white-space:normal}
.cov td.n{text-align:right;white-space:nowrap}
.st{display:inline-flex;gap:6px;align-items:center;white-space:nowrap}
.st ha-icon{--mdc-icon-size:18px}
.waters{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,600px),1fr));gap:24px 32px}
.waters section{min-width:0}
.best{display:block;font-size:14px;margin:0 0 12px;width:100%}
.best b{font-weight:500}
.warnbox{display:flex;gap:8px;font-size:14px;margin:0 0 12px}
.warnbox ha-icon{color:var(--warning-color,#ffa600)}
.fish th,.fish td{padding:4px 2px}
.fish thead th{min-width:44px;text-align:center;font-weight:400}
.fish thead th:first-child{text-align:left}
.fish th:first-child{padding-right:12px}
.fish td:last-child,.fish thead th:last-child{text-align:right;padding-left:12px}
.fish .s{display:block;width:100%;min-width:40px;line-height:28px;border-radius:4px;text-align:center;background:color-mix(in srgb,#2a78d6 calc(var(--s)*6%),transparent)}
.fish .s.good{font-weight:700;outline:2px solid var(--primary-text-color);outline-offset:-2px}
.scale{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:16px;font-size:12px;color:var(--secondary-text-color)}
.scale i{width:96px;height:10px;border-radius:4px;background:linear-gradient(90deg,transparent,color-mix(in srgb,#2a78d6 60%,transparent));border:1px solid var(--divider-color)}
.imgs{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));gap:12px}
.img{display:block;width:100%;min-width:0}
.img img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:var(--secondary-background-color)}
.img span{display:block;font-size:13px;margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
`;

const MODES = ['hero', 'compare', 'entities', 'fishing', 'images', 'coverage'];
const RENDER_MS = 2000;

const COMPARE_ROWS = [
  ['condition', 'Condition', 'state', null],
  ['temperature', 'Temperature', 'temperature', 0],
  ['feels_like', 'Feels like', 'apparent_temperature', 0],
  ['dew_point', 'Dew point', 'dew_point', 0],
  ['humidity', 'Humidity', 'humidity', 0],
  ['pressure', 'Pressure', 'pressure', 2],
  ['wind_speed', 'Wind', 'wind_speed', 0],
  ['wind_gust', 'Gusts', 'wind_gust_speed', 0],
  ['visibility', 'Visibility', 'visibility', 1],
  ['cloud_cover', 'Cloud cover', 'cloud_coverage', 0],
  ['uv_index', 'UV index', 'uv_index', 1],
  ['rain', 'Rain rate', null, 2],
  ['rain_today', 'Rain today', null, 2],
];

class WeatherHubCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._expanded = new Set();
    this._html = null;
    this.shadowRoot.addEventListener('click', (ev) => this._click(ev));
    this._onVisibility = () => { if (!document.hidden) this._schedule(); };
  }

  setConfig(config) {
    if (!MODES.includes(config?.mode)) throw new Error(`weather-hub-card: "mode" must be one of ${MODES.join(', ')}`);
    if (config.mode === 'hero' && !asArray(config.locations).length) throw new Error('weather-hub-card: hero needs "locations"');
    if (config.mode === 'compare' && !asArray(config.sources).length) throw new Error('weather-hub-card: compare needs "sources"');
    if (config.mode === 'entities' && !asArray(config.groups).length) throw new Error('weather-hub-card: entities needs "groups"');
    this._config = config;
    this._html = null;
    this._shell = false;
    this._last = 0;
    this._schedule();
  }

  set hass(hass) {
    const prev = this._hass;
    this._hass = hass;
    if (prev && this._html != null && this._watched && prev.entities === hass.entities
      && !this._watched.some((id) => prev.states[id] !== hass.states[id])
      && !(this._dynamic && Object.keys(prev.states).length !== Object.keys(hass.states).length)) return;
    this._schedule();
  }

  get hass() { return this._hass; }

  connectedCallback() {
    document.addEventListener('visibilitychange', this._onVisibility);
    this._schedule();
  }

  disconnectedCallback() {
    document.removeEventListener('visibilitychange', this._onVisibility);
    clearTimeout(this._timer);
    this._timer = null;
  }

  getCardSize() { return { hero: 6, compare: 8, entities: 6, fishing: 12, images: 10, coverage: 12 }[this._config?.mode] || 4; }

  getGridOptions() { return { columns: 12, rows: 'auto' }; }

  _schedule() {
    if (!this._config || !this._hass || !this.isConnected || document.hidden || this._timer) return;
    const wait = RENDER_MS - (Date.now() - (this._last || 0));
    if (wait <= 0) { this._render(); return; }
    this._timer = setTimeout(() => { this._timer = null; if (!document.hidden) this._render(); }, wait);
  }

  _render() {
    if (!this._hass || !this._config) return;
    this._last = Date.now();
    this._watched = [];
    this._dynamic = false;
    if (!this._shell) {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card><div id="body"></div></ha-card>`;
      this._shell = true;
    }
    const body = this.shadowRoot.querySelector('#body');
    if (this._config.mode === 'images') { this._renderImages(body); return; }
    const html = this[`_${this._config.mode}`](this._hass, this._config);
    if (html === this._html) return;
    // Re-rendering replaces the buttons, so put keyboard focus back where it was.
    const focusKey = this.shadowRoot.activeElement?.dataset?.key;
    const scroll = body.querySelector('.scroll')?.scrollLeft;
    this._html = html;
    body.innerHTML = html;
    if (scroll) body.querySelector('.scroll').scrollLeft = scroll;
    if (focusKey) [...body.querySelectorAll('[data-key]')].find((n) => n.dataset.key === focusKey)?.focus();
  }

  _click(ev) {
    const el = ev.target.closest?.('[data-entity],[data-expand]');
    if (!el) return;
    if (el.dataset.expand != null) {
      const k = el.dataset.expand;
      if (this._expanded.has(k)) this._expanded.delete(k); else this._expanded.add(k);
      this._render();
      return;
    }
    this.dispatchEvent(new CustomEvent('hass-more-info', {
      detail: { entityId: el.dataset.entity }, bubbles: true, composed: true,
    }));
  }

  _watch(...ids) { this._watched.push(...ids.filter(Boolean)); }

  _head(title, icon, count) {
    if (!title) return '';
    return `<h2>${icon ? `<ha-icon icon="${esc(icon)}"></ha-icon>` : ''}<span>${esc(title)}</span>${
      count ? `<span class="count">${esc(count)}</span>` : ''}</h2>`;
  }

  // Current conditions + alerts for each location.
  _hero(hass, config) {
    return `<div class="places">${config.locations.map((loc) => {
      const st = hass.states[loc.entity];
      const alertIds = asArray(loc.alerts);
      this._watch(loc.entity, ...alertIds);
      const attrs = st?.attributes || {};
      const stat = (s) => {
        const ref = s.entity ? { entity: s.entity } : { weather: loc.entity, attr: s.attr };
        this._watch(s.entity);
        const v = readValue(hass, ref);
        if (!v) return '';
        const text = s.entity && !Number.isFinite(v.num) ? formatState(hass, hass.states[s.entity])
          : `${Number.isFinite(v.num) ? round(v.num, s.digits ?? 0) : v.raw}${/^[%°]/.test(v.unit) ? v.unit : v.unit ? ` ${v.unit}` : ''}`;
        return `<button class="stat" data-entity="${esc(v.id)}" data-key="${esc(loc.name + s.label)}"><div class="l">${esc(s.label)}</div><div class="v">${esc(text)}</div></button>`;
      };
      const temp = attrs.temperature;
      const now = isMissing(st)
        ? `<div class="empty">${esc(loc.entity)} is ${st ? 'unavailable' : 'missing'}.</div>`
        : `<button class="now" data-entity="${esc(loc.entity)}" data-key="${esc(loc.name)}">
            <ha-icon icon="${conditionIcon(st.state)}"></ha-icon>
            <div><div class="t">${temp == null ? '–' : `${Math.round(temp)}${esc(attrs.temperature_unit || '°')}`}</div>
            <div class="c">${esc(conditionText(st.state))}</div></div></button>`;
      return `<section>${this._head(loc.name, 'mdi:map-marker')}${now}
        <div class="stats">${asArray(loc.stats).map(stat).join('')}</div>
        ${alertIds.length ? `<div class="alerts">${this._alerts(hass, alertIds)}</div>` : ''}</section>`;
    }).join('')}</div>`;
  }

  _alerts(hass, ids) {
    const line = (cls, icon, text, id) => `<button class="alert ${cls}" data-entity="${esc(id)}" data-key="a${esc(id + text)}"><ha-icon icon="${icon}"></ha-icon><span>${esc(text)}</span></button>`;
    const read = ids.map((id) => ({ id, ...readAlerts(hass, id) }));
    const seen = new Set();
    const active = read.flatMap((r) => r.alerts.map((a) => ({ ...a, id: r.id })))
      .filter((a) => { const dup = seen.has(a.title); seen.add(a.title); return !dup; });
    const down = read.filter((r) => !r.ok);
    const out = active.map((a) => line('on', 'mdi:alert', a.severity ? `${a.title} (${a.severity})` : a.title, a.id));
    if (!active.length && down.length < read.length) {
      out.push(line('ok', 'mdi:check-circle', 'No active alerts', read.find((r) => r.ok).id));
    }
    // Never let a dead alert feed look like an all-clear.
    for (const r of down) out.push(line('', 'mdi:help-circle-outline', `${entityName(hass, r.id)}: no data`, r.id));
    return out.join('');
  }

  // Same metric from every provider, side by side.
  _compare(hass, config) {
    const rows = COMPARE_ROWS.map(([key, label, attr, digits]) => {
      const cells = config.sources.map((src) => {
        const ref = src.sensors?.[key] ? { entity: src.sensors[key] }
          : (src.weather && attr ? { weather: src.weather, attr } : null);
        this._watch(ref?.entity, ref?.weather);
        return readValue(hass, ref);
      });
      const have = cells.filter(Boolean);
      if (!have.length) return '';
      const units = new Set(have.map((c) => c.unit));
      const unit = units.size === 1 ? [...units][0] : null;
      const nums = have.map((c) => c.num).filter(Number.isFinite);
      const numeric = digits != null && nums.length === have.length;
      const fmt = (c) => {
        if (!numeric) return key === 'condition' ? conditionText(c.raw) : String(c.raw);
        return `${round(c.num, digits)}${unit == null && c.unit ? ` ${c.unit}` : ''}`;
      };
      const lo = numeric && round(Math.min(...nums), digits);
      const hi = numeric && round(Math.max(...nums), digits);
      const range = numeric && unit != null && nums.length > 1 ? (lo === hi ? lo : `${lo} to ${hi}`) : '';
      return `<tr><th scope="row">${esc(label)}${unit ? ` <span class="muted">${esc(unit)}</span>` : ''}</th>${cells.map((c, i) => (
        c ? `<td><button data-entity="${esc(c.id)}" data-key="${key}${i}">${esc(fmt(c))}</button></td>`
          : '<td class="muted" aria-label="Not reported">–</td>')).join('')}<td class="range">${esc(range)}</td></tr>`;
    }).join('');
    return `${this._head(config.title, config.icon, `${config.sources.length} sources`)}<div class="scroll"><table>
      <thead><tr><th scope="col"><span class="muted">Metric</span></th>${config.sources.map((s) => `<th scope="col">${esc(s.name)}</th>`).join('')}<th scope="col">Range</th></tr></thead>
      <tbody>${rows || '<tr><td>No source is reporting.</td></tr>'}</tbody></table></div>`;
  }

  // Everything an integration provides, discovered from the entity registry.
  _entities(hass, config) {
    this._dynamic = true;
    let total = 0;
    const sections = config.groups.map((g, gi) => {
      const ids = matchEntities(hass, g);
      total += ids.length;
      this._watch(...ids);
      if (!ids.length) return g.hide_empty ? '' : `${g.name ? `<h3>${esc(g.name)}</h3>` : ''}<div class="empty">${esc(g.empty || 'Nothing is being reported.')}</div>`;
      const live = ids.filter((id) => !isMissing(hass.states[id]));
      const dead = ids.filter((id) => isMissing(hass.states[id]));
      const key = `g${gi}`;
      const open = this._expanded.has(key);
      const limit = g.limit ?? config.limit ?? 12;
      const shown = open ? [...live, ...dead] : live.slice(0, limit);
      const hidden = ids.length - shown.length;
      const devices = new Set(ids.map((id) => deviceName(hass, id)).filter(Boolean));
      const labelOf = (id) => {
        const name = entityName(hass, id);
        const dev = deviceName(hass, id);
        return devices.size > 1 && dev && !name.toLowerCase().startsWith(dev.toLowerCase()) ? `${dev} ${name}` : name;
      };
      const used = new Map();
      for (const id of ids) used.set(labelOf(id), (used.get(labelOf(id)) || 0) + 1);
      const row = (id) => {
        const st = hass.states[id];
        let label = labelOf(id);
        // Several sensors called "Humidity warning" are useless side by side; the full name or id tells them apart.
        if (used.get(label) > 1) {
          const full = scrubCoords(st.attributes?.friendly_name || '');
          label = full && full !== label ? full : tidy(scrubCoords(id.split('.')[1].replace(/_/g, ' '))) || label;
        }
        const icon = st.attributes?.icon || (st.entity_id?.startsWith('weather.') ? conditionIcon(st.state) : DOMAIN_ICON[id.split('.')[0]]);
        const hasStateIcon = typeof customElements !== 'undefined' && customElements.get('ha-state-icon');
        return `<button class="row" data-entity="${esc(id)}" data-key="${esc(id)}">${
          hasStateIcon ? `<ha-state-icon data-icon-for="${esc(id)}"></ha-state-icon>` : `<ha-icon icon="${esc(icon || 'mdi:eye')}"></ha-icon>`
        }<span class="k">${esc(label)}</span><span class="v${isMissing(st) ? ' muted' : ''}">${esc(
          id.startsWith('weather.') && CONDITIONS[st.state] ? conditionText(st.state) : formatState(hass, st))}</span></button>`;
      };
      const more = hidden > 0 || open
        ? `<button class="more" data-expand="${key}" data-key="more${key}" aria-expanded="${open}">${open ? 'Show fewer'
          : `Show all ${ids.length}${dead.length ? ` (${dead.length} without data)` : ''}`}</button>` : '';
      return `${g.name ? `<h3>${esc(g.name)}</h3>` : ''}<div class="rows">${shown.map(row).join('')}</div>${more}`;
    }).join('');
    queueMicrotask(() => {
      for (const el of this.shadowRoot.querySelectorAll('[data-icon-for]')) {
        el.hass = this._hass;
        el.stateObj = this._hass.states[el.dataset.iconFor];
      }
    });
    return this._head(config.title, config.icon, `${total} ${total === 1 ? 'entity' : 'entities'}`) + sections;
  }

  // Fishing Assistant: every fish for the next seven days, best first.
  _fishing(hass, config) {
    this._dynamic = true;
    const ids = matchEntities(hass, { platform: 'fishing_assistant', include: config.include, exclude: config.exclude });
    this._watch(...ids);
    const head = this._head(config.title, config.icon);
    if (!ids.length) return `${head}<div class="empty">Fishing Assistant is not reporting anything.</div>`;
    const good = config.good ?? 6;
    const lang = hass.locale?.language || hass.language || 'en';
    const hour12 = { 12: true, 24: false }[hass.locale?.time_format];
    const hours = (w) => {
      const h = [...String(w).matchAll(/(\d\d):(\d\d)/g)].map((m) => new Date(2000, 0, 1, +m[1], +m[2]));
      if (h.length !== 2) return '';
      return new Intl.DateTimeFormat(lang, { hour: 'numeric', ...(hour12 === false ? { minute: '2-digit' } : {}), hour12 }).formatRange(h[0], h[1]);
    };
    const day = (d, opts) => new Date(`${d}T12:00`).toLocaleDateString(lang, opts);
    const waters = readFishing(hass, ids).map((p) => {
      const dayName = (d) => (d === p.today ? 'Today' : day(d, { weekday: 'short' }));
      const blank = p.rows.filter((r) => r.best < 0).length;
      const top = p.rows[0];
      let best = `<div class="best empty">No forecast right now. Fishing Assistant could not get its weather data.</div>`;
      if (top.best === 0) best = '<div class="best">Every fish scores 0 all week.</div>';
      if (top.best > 0) {
        const i = top.scores.indexOf(top.best);
        const same = p.rows.filter((r) => r.scores[i] === top.best).length - 1;
        const when = hours(top.windows[i]);
        best = `<button class="best" data-entity="${esc(top.id)}" data-key="best${esc(p.name)}">Best this week: <b>${esc(top.fish)}${same ? ` and ${same} more` : ''}, ${
          p.days[i] === p.today ? 'today' : esc(day(p.days[i], { weekday: 'long' }))}, ${top.best} of 10</b>${when ? ` (${esc(when)})` : ''}</button>`;
      }
      const far = p.far ? `<div class="warnbox"><ha-icon icon="mdi:map-marker-alert"></ha-icon><span>This spot is set to the ${esc(p.tz)} time zone, so these scores are for the wrong place. Set it up again in Fishing Assistant with the right coordinates.</span></div>` : '';
      const cell = (r, i) => {
        const s = r.scores[i];
        if (s == null) return '<td class="muted" style="text-align:center" aria-label="No data">–</td>';
        const tip = `${r.fish}, ${day(p.days[i], { weekday: 'long', month: 'short', day: 'numeric' })}: ${s} of 10${r.windows[i] ? `, best ${hours(r.windows[i])}` : ''}`;
        return `<td><button class="s${s >= good ? ' good' : ''}" style="--s:${Math.max(0, Math.min(10, s))}" title="${esc(tip)}" aria-label="${esc(tip)}" data-entity="${esc(r.id)}" data-key="${esc(r.id + i)}">${s}</button></td>`;
      };
      const next = (r) => {
        const [, when, w] = /^(\w+): (.*)$/.exec(r.next || '') || [];
        return when && hours(w) ? `${when} ${hours(w)}` : '–';
      };
      return `<section>${this._head(p.name, p.body === 'river' ? 'mdi:waves' : 'mdi:fish', `${p.rows.length} fish${blank ? `, ${blank} without data` : ''}`)}${far}${p.far ? '' : best}${
        p.days.length ? `<div class="scroll"><table class="fish"><thead><tr><th scope="col">Fish</th>${p.days.map((d) => `<th scope="col">${esc(dayName(d))}<br>${esc(day(d, { day: 'numeric' }))}</th>`).join('')}<th scope="col">Next best hours</th></tr></thead><tbody>${
          p.rows.map((r) => `<tr><th scope="row">${esc(r.fish)}</th>${p.days.map((_, i) => cell(r, i)).join('')}<td class="muted">${esc(next(r))}</td></tr>`).join('')}</tbody></table></div>` : ''}</section>`;
    }).join('');
    return `${head}<div class="waters">${waters}</div><div class="scale"><span>0 poor</span><i></i><span>10 best</span><span>Outlined: ${good} or higher</span></div>`;
  }

  // Image tiles are updated in place: the proxy token rotates constantly and must not reload pictures.
  _renderImages(body) {
    const hass = this._hass;
    const config = this._config;
    this._dynamic = true;
    const all = matchEntities(hass, { domains: ['image', 'camera'], ...config });
    const first = asArray(config.first).filter((id) => all.includes(id));
    const ids = [...first, ...all.filter((id) => !first.includes(id))].filter((id) => hass.states[id].state !== 'unavailable');
    this._watch(...all);
    const open = this._expanded.has('images');
    const limit = config.limit ?? 9;
    const shown = open ? ids : ids.slice(0, limit);
    const key = `${shown.join()}|${open}|${all.length}`;
    if (this._html !== key) {
      this._html = key;
      this._seen = new Map();
      const focusKey = this.shadowRoot.activeElement?.dataset?.key;
      body.innerHTML = `${this._head(config.title, config.icon, `${ids.length} of ${all.length} online`)}${
        shown.length ? `<div class="imgs">${shown.map((id) => `<button class="img" data-entity="${esc(id)}" data-key="${esc(id)}"><img loading="lazy" decoding="async" alt="${esc(entityName(hass, id))}"><span>${esc(this._imageName(hass, id))}</span></button>`).join('')}</div>`
          : '<div class="empty">No pictures are available.</div>'}${
        ids.length > limit ? `<button class="more" data-expand="images" data-key="moreimages" aria-expanded="${open}">${open ? 'Show fewer' : `Show all ${ids.length}`}</button>` : ''}`;
      if (focusKey) [...body.querySelectorAll('[data-key]')].find((n) => n.dataset.key === focusKey)?.focus();
      body.querySelectorAll('img').forEach((img) => img.addEventListener('error', () => {
        this._seen.delete(img.closest('[data-entity]').dataset.entity);
      }));
    }
    body.querySelectorAll('[data-entity]').forEach((el) => {
      const id = el.dataset.entity;
      const st = hass.states[id];
      const src = st?.attributes?.entity_picture;
      if (!src || this._seen.get(id) === st.state) return;
      this._seen.set(id, st.state);
      const img = el.querySelector('img');
      const url = typeof hass.hassUrl === 'function' ? hass.hassUrl(src) : src;
      img.src = `${url}${url.includes('?') ? '&' : '?'}state=${encodeURIComponent(st.state)}`;
    });
  }

  _imageName(hass, id) { return deviceName(hass, id) || entityName(hass, id); }

  // One row per installed integration and card, with live status.
  _coverage(hass, config) {
    this._dynamic = true;
    const status = (cls, icon, text) => `<span class="st ${cls}"><ha-icon icon="${icon}"></ha-icon>${esc(text)}</span>`;
    const integrations = asArray(config.integrations).map((it) => {
      const ids = matchEntities(hass, { domains: [...DEFAULT_DOMAINS, 'image', 'switch', 'number', 'select', 'button'], ...it });
      this._watch(...ids);
      const live = ids.filter((id) => !isMissing(hass.states[id])).length;
      const st = !ids.length ? status('', 'mdi:minus-circle-outline', it.inactive || 'No entities')
        : live === 0 ? status('bad', 'mdi:close-circle', 'No data')
          : live < ids.length / 2 ? status('warn', 'mdi:alert', 'Partial') : status('good', 'mdi:check-circle', 'Live');
      return `<tr><th scope="row">${esc(it.name)}</th><td>${st}</td><td class="n">${ids.length ? `${live} of ${ids.length}` : '–'}</td><td class="muted">${esc(it.note || it.view || '')}</td></tr>`;
    }).join('');
    const cards = asArray(config.cards).map((c) => {
      const loaded = typeof customElements !== 'undefined' && !!customElements.get(c.type);
      const missing = asArray(c.requires).filter((id) => !hasData(hass, id));
      this._watch(...asArray(c.requires));
      const st = !loaded ? status('bad', 'mdi:close-circle', 'Not loaded')
        : missing.length ? status('warn', 'mdi:timer-sand', 'Waiting for data') : status('good', 'mdi:check-circle', 'Loaded');
      return `<tr><th scope="row">${esc(c.name)}</th><td>${st}</td><td class="muted">${esc(missing.length ? `Needs ${missing.join(', ')}` : c.view || '')}</td></tr>`;
    }).join('');
    // Card scripts download in parallel with the page, so look again shortly after the first draw.
    if (config.cards && !this._rechecked) {
      this._rechecked = true;
      setTimeout(() => this.isConnected && this._render(), 6000);
    }
    return `${this._head(config.title, config.icon)}
      ${integrations ? `<h3>Integrations</h3><div class="scroll"><table class="cov"><thead><tr><th scope="col">Integration</th><th scope="col">Status</th><th scope="col">Entities with data</th><th scope="col">Where</th></tr></thead><tbody>${integrations}</tbody></table></div>` : ''}
      ${cards ? `<h3>Cards</h3><div class="scroll"><table class="cov"><thead><tr><th scope="col">Card</th><th scope="col">Status</th><th scope="col">Where</th></tr></thead><tbody>${cards}</tbody></table></div>` : ''}`;
  }
}

if (!customElements.get('weather-hub-lazy')) customElements.define('weather-hub-lazy', WeatherHubLazy);
if (!customElements.get('weather-hub-card')) customElements.define('weather-hub-card', WeatherHubCard);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'weather-hub-card')) {
  window.customCards.push(
    { type: 'weather-hub-card', name: 'Weather Hub', description: 'Current conditions, provider comparison, integration entities, webcams and coverage.' },
    { type: 'weather-hub-lazy', name: 'Weather Hub lazy wrapper', description: 'Loads and updates another card only while it is on screen.' },
  );
}
console.info(`%c WEATHER-HUB %c ${VERSION} `, 'background:#0b6bcb;color:#fff', 'background:#eee;color:#222');

// Exposed for the Node tests.
globalThis.__weatherHub = {
  scrubCoords, globToRegExp, matchEntities, readAlerts, readValue, toDays, forecastStates, pickForecastType, conditionText,
  entityName, tidy, shorten, formatState, withResources, withRelativeTime, readFishing, VERSION,
};
