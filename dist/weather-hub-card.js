/**
 * Weather Hub: zero-dependency Home Assistant dashboard elements.
 *
 *   custom:weather-hub-lazy   wraps any other card so it only exists / updates while it is on screen
 *   custom:weather-hub-card   hero | compare | entities | images | coverage
 *
 *   type: custom:fish-dashboard-hourly   (score for every hour of one day, past or future)
 *
 * No network requests of its own: everything comes from Home Assistant.
 */
const VERSION = '1.7.0';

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

const FIT_MS = 3000;

// Starting point for the card picker.
const firstWeather = (hass) => Object.keys(hass?.states || {}).find((id) => id.startsWith('weather.')) || 'weather.home';

class WeatherHubLazy extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._onVisibility = () => this._update();
    this._onScreen = false;
  }

  static getStubConfig() { return { card: { type: 'markdown', content: 'Put any card here' } }; }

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
        if (!this._onScreen) this._shield();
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
      this.shadowRoot.innerHTML = `<style>:host{display:block}.slot{position:relative;isolation:isolate;min-height:${Number(this._height || this._config.min_height) || 0}px}
        .slot>*{display:block}
        .shield{position:absolute;inset:0;z-index:1;width:100%;border:0;padding:0;background:none;cursor:pointer}
        .shield span{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:10px 16px;border-radius:20px;white-space:nowrap;
          font:500 14px/20px var(--ha-font-family-body,sans-serif);background:rgba(0,0,0,.72);color:#fff}
        .shield:focus-visible{outline:2px solid var(--primary-color);outline-offset:-2px}</style><div class="slot"></div>`;
      const slot = this.shadowRoot.querySelector('.slot');
      slot.append(child);
      this._shield();
      // The reserved height only stops the page jumping while the card loads. A card that turns out shorter gives it back.
      clearTimeout(this._fitTimer);
      this._fitTimer = setTimeout(() => { if (child.offsetHeight > 40) slot.style.minHeight = '0'; }, FIT_MS);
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

  // On a touch screen a map would grab the finger that is scrolling the page, so it stays still until it is tapped.
  _shield() {
    const slot = this._config?.tap_to_use && onTouchScreen() && this.shadowRoot.querySelector('.slot');
    if (!slot || slot.querySelector('.shield')) return;
    const b = document.createElement('button');
    b.className = 'shield';
    b.innerHTML = `<span>${esc(this._config.tap_to_use === true ? 'Tap to use the map' : this._config.tap_to_use)}</span>`;
    b.onclick = () => b.remove();
    slot.append(b);
  }

  // Waits for the card's first draw, which clears anything already in its shadow root.
  async _addStyle(child) {
    await child.updateComplete;
    if (!child.shadowRoot) return;
    // A shared sheet, not a <style> element: cards that rewrite their HTML on every update would remove that.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(this._config.css);
    child.shadowRoot.adoptedStyleSheets = [...child.shadowRoot.adoptedStyleSheets, sheet];
  }

  _unmount() {
    for (const t of ['_pushTimer', '_dropTimer', '_fitTimer']) { clearTimeout(this[t]); this[t] = null; }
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
h2 .count{margin-left:auto;flex:none;white-space:nowrap;font-size:12px;font-weight:400;color:var(--secondary-text-color)}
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
/* Phones: narrower columns, and targets big enough for a finger. */
@container (max-width:560px){
th,td{padding:8px 6px}
thead th{min-width:56px}
table.cov{table-layout:fixed}
.cov td.n{white-space:normal}
.cov thead th{min-width:0;width:27%}
.cov thead th:first-child{width:34%}
.cov thead th:nth-child(3):not(:last-child){width:19%}
.cov td,.cov th{overflow-wrap:break-word;font-size:12px;padding-left:3px;padding-right:3px}
.cov thead th{font-size:11px}
.cov .st{white-space:normal}
.imgs{grid-template-columns:repeat(2,minmax(0,1fr))}
.fish thead th{min-width:0;padding:4px 0;font-size:11px}
.fish td{padding:2px 1px}
.fish tbody th{font-size:13px}
.fish th:first-child{padding-right:6px}
.fish .s{min-width:28px}
}
@container (max-width:340px){.fish tbody th{white-space:normal}}
@media (pointer:coarse){
.fish .s{line-height:36px}
.best{min-height:40px}
td button:not(.s){display:block;width:100%;min-height:36px}
.compare td,.compare th{padding-top:2px;padding-bottom:2px}
.alert{min-height:40px;align-items:center}
.more{min-height:44px}
}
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

  static getStubConfig(hass) {
    const entity = firstWeather(hass);
    return { mode: 'hero', locations: [{ name: 'Home', entity }] };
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
    return `${this._head(config.title, config.icon, `${config.sources.length} sources`)}<div class="scroll"><table class="compare">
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

// ---------------------------------------------------------------- Hour-by-hour fishing chart
//
// Fishing Assistant scores every hour but only publishes the daily average, so this repeats its formula
// (score.py) on weather Home Assistant already has: recorded statistics for the past, forecasts for the future.

// Best air temperature (°C) and cloud cover (%) for each fish, from Fishing Assistant's fish_profiles.py.
const FISH_PROFILES = {
  carp: [18, 28, 40], trout: [10, 18, 60], pike: [10, 20, 50], largemouth_bass: [18, 27, 50], smallmouth_bass: [16, 24, 50],
  walleye: [12, 22, 60], catfish: [20, 30, 40], bluegill: [20, 28, 50], crappie: [15, 25, 60], perch: [15, 22, 50],
  muskellunge: [15, 25, 50], brook_trout: [10, 18, 60], brown_trout: [12, 20, 60], rainbow_trout: [10, 18, 60], zander: [12, 22, 80],
  bream: [18, 25, 70], roach: [15, 22, 60], grayling: [8, 16, 70], salmon_atlantic: [8, 15, 60], salmon_chinook: [8, 15, 60],
  steelhead: [8, 16, 60], common_nase: [14, 20, 70], chub: [15, 24, 60], char: [8, 14, 70], huchen: [5, 15, 60], bullhead: [8, 18, 80],
  whitefish: [8, 16, 70], burbot: [2, 10, 80], asp: [16, 26, 50], tench: [18, 25, 80], rudd: [16, 24, 60], bleak: [14, 22, 60],
  wels_catfish: [20, 30, 70],
};

const fishWeights = (body) => {
  const w = { temp: 0.25, cloud: 0.1, pressure: 0.15, wind: 0.1, precip: 0.1, twilight: 0.15, solunar: 0.1, moon: 0.05 };
  if (body === 'river') Object.assign(w, { pressure: 0.05, solunar: 0.05, precip: 0.2 });
  if (body === 'pond') Object.assign(w, { temp: 0.3, precip: 0.2, pressure: 0.2 });
  if (body === 'reservoir') Object.assign(w, { pressure: 0.1, solunar: 0.08, moon: 0.07 });
  const total = Object.values(w).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v / total]));
};

/** One hour, 0 to 1. `w`: temp °C, cloud %, trend hPa since the hour before, wind km/h, precip mm/h. `sky`: from skyEvents. */
const scoreHour = (hour, w, sky, fish, body) => {
  const [low, high, idealCloud] = FISH_PROFILES[fish];
  const near = (h) => h != null && Math.abs(hour - h) <= 1;
  const parts = {
    temp: w.temp < low ? Math.max(0, (w.temp - low + 10) / 10) : w.temp > high ? Math.max(0, (high + 10 - w.temp) / 10) : 1,
    cloud: 1 - Math.abs(w.cloud - idealCloud) / 100,
    pressure: w.trend == null ? 0.7 : w.trend < -2 ? 1 : w.trend > 2 ? 0.4 : 0.7,
    wind: w.wind < 2 ? 0.8 : w.wind < 6 ? 1 : w.wind < 10 ? 0.6 : 0.2,
    precip: w.precip === 0 ? 0.7 : w.precip < 1 ? 1 : w.precip < 5 ? 0.5 : 0.2,
    twilight: sky.sunrise != null && sky.sunset != null && (near(sky.sunrise) || near(sky.sunset)) ? 1 : 0.7,
    solunar: Math.min(1, 0.6 + 0.5 * (near(sky.overhead) + near(sky.underfoot)) + 0.25 * (near(sky.moonrise) + near(sky.moonset))),
    moon: sky.phaseChange ? 1 : 0.7,
  };
  const weights = fishWeights(body);
  return Object.keys(parts).reduce((sum, k) => sum + parts[k] * weights[k], 0);
};

/** Fishing Assistant's 0 to 10 scale, without its rounding to whole numbers. */
const scale10 = (score) => Math.max(0, Math.min(10, ((score - 0.5) / 0.35) * 10));

const HOUR = 3600000;
const zoneFormats = new Map();
const localHour = (ms, tz) => {
  if (!zoneFormats.has(tz)) {
    const opts = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' };
    let f;
    try { f = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: tz }); } catch { f = new Intl.DateTimeFormat('en-US', opts); }
    zoneFormats.set(tz, f);
  }
  const p = Object.fromEntries(zoneFormats.get(tz).formatToParts(ms).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
};

const addDays = (date, n) => new Date(Date.parse(`${date}T00:00Z`) + n * 24 * HOUR).toISOString().slice(0, 10);

/** Start of every hour of a local day: 24 of them, or 23 or 25 when the clocks change. */
const hoursOfDay = (date, tz) => {
  const out = [];
  for (let t = Date.parse(`${date}T00:00Z`) - 15 * HOUR, i = 0; i < 54; i += 1, t += HOUR) if (localHour(t, tz).date === date) out.push(t);
  return out;
};

// Sun and moon, low-precision Astronomical Almanac formulas: good to a minute or two.
const skyAt = (ms, lat, lon) => {
  const rad = Math.PI / 180;
  const sin = (x) => Math.sin(x * rad);
  const cos = (x) => Math.cos(x * rad);
  const d = (ms - Date.UTC(2000, 0, 1, 12)) / 86400000;
  const T = d / 36525;
  const g = 357.528 + 0.9856003 * d;
  const sunLon = 280.46 + 0.9856474 * d + 1.915 * sin(g) + 0.02 * sin(2 * g);
  const moonLon = 218.32 + 481267.881 * T + 6.29 * sin(135 + 477198.87 * T) - 1.27 * sin(259.3 - 413335.36 * T) + 0.66 * sin(235.7 + 890534.22 * T)
    + 0.21 * sin(269.9 + 954397.74 * T) - 0.19 * sin(357.5 + 35999.05 * T) - 0.11 * sin(186.5 + 966404.03 * T);
  const moonLat = 5.13 * sin(93.3 + 483202.02 * T) + 0.28 * sin(228.2 + 960400.89 * T) - 0.28 * sin(318.3 + 6003.15 * T) - 0.17 * sin(217.6 - 407332.21 * T);
  const parallax = 0.9508 + 0.0518 * cos(135 + 477198.87 * T) + 0.0095 * cos(259.3 - 413335.36 * T) + 0.0078 * cos(235.7 + 890534.22 * T);
  const tilt = 23.439 - 0.0000004 * d;
  const sidereal = 280.46061837 + 360.98564736629 * d + lon;
  const place = (l, b) => {
    const x = cos(b) * cos(l);
    const y = cos(tilt) * cos(b) * sin(l) - sin(tilt) * sin(b);
    const dec = Math.asin(sin(tilt) * cos(b) * sin(l) + cos(tilt) * sin(b)) / rad;
    const angle = ((((sidereal - Math.atan2(y, x) / rad) % 360) + 540) % 360) - 180;
    return { angle, alt: Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(angle)) / rad };
  };
  const moon = place(moonLon, moonLat);
  return { sun: place(sunLon, 0).alt + 0.8333, moon: moon.alt - parallax * cos(moon.alt) + 0.5667, angle: moon.angle,
    quarter: Math.floor((((moonLon - sunLon) % 360) + 360) % 360 / 90) };
};

/** The local hour of each sun and moon event of a day, and whether a moon quarter begins that day. */
const skyEvents = (hours, tz, lat, lon) => {
  const out = {};
  if (!hours.length || !Number.isFinite(lat) || !Number.isFinite(lon)) return out;
  const step = HOUR / 12;
  const end = hours[hours.length - 1] + HOUR;
  let a = skyAt(hours[0], lat, lon);
  const first = a;
  for (let t = hours[0]; t < end; t += step) {
    const b = skyAt(t + step, lat, lon);
    const mark = (key, x, y) => { const at = t + (step * x) / (x - y); if (at < end) out[key] = localHour(at, tz).hour; };
    for (const [body, up, down] of [['sun', 'sunrise', 'sunset'], ['moon', 'moonrise', 'moonset']]) {
      if (a[body] < 0 && b[body] >= 0) mark(up, a[body], b[body]);
      if (a[body] >= 0 && b[body] < 0) mark(down, a[body], b[body]);
    }
    if (a.angle < 0 && b.angle >= 0) mark('overhead', a.angle, b.angle);
    if (a.angle > 90 && b.angle < -90) mark('underfoot', a.angle - 180, b.angle + 180);
    a = b;
  }
  out.phaseChange = a.quarter !== first.quarter;
  return out;
};

const toC = (v, u) => (/F/.test(u || '') ? ((v - 32) * 5) / 9 : v);
const toKmh = (v, u) => v * ({ mph: 1.609344, 'm/s': 3.6, kn: 1.852, 'ft/s': 1.09728 }[u] || 1);
const toHpa = (v, u) => v * ({ inHg: 33.8639, mmHg: 1.333224, kPa: 10, psi: 68.94757, Pa: 0.01 }[u] || 1);
const toMm = (v, u) => v * (/^in/.test(u || '') ? 25.4 : /^cm/.test(u || '') ? 10 : 1);

const CLOUD_FROM_CONDITION = { sunny: 10, 'clear-night': 10, windy: 30, partlycloudy: 50 };

/** Hourly forecasts as Map(ms → weather). Earlier entities win; what a forecast leaves out is estimated and marked `rough`. */
const readForecasts = (hass, ids, response) => {
  const out = new Map();
  const num = (v) => (v == null || v === '' || !Number.isFinite(+v) ? null : +v);
  for (const id of ids) {
    const u = hass.states[id]?.attributes || {};
    for (const f of response?.[id]?.forecast || []) {
      const t = Math.floor(Date.parse(f.datetime) / HOUR) * HOUR;
      const temp = num(f.temperature);
      const wind = num(f.wind_speed);
      if (!Number.isFinite(t) || out.has(t) || temp == null || wind == null) continue;
      const cloud = num(f.cloud_coverage);
      const precip = num(f.precipitation);
      const pressure = num(f.pressure);
      out.set(t, {
        temp: toC(temp, u.temperature_unit), wind: toKmh(wind, u.wind_speed_unit),
        cloud: cloud ?? CLOUD_FROM_CONDITION[f.condition] ?? 90,
        precip: precip != null ? toMm(precip, u.precipitation_unit) : (num(f.precipitation_probability) ?? 0) >= 50 ? 0.5 : 0,
        pressure: pressure == null ? null : toHpa(pressure, u.pressure_unit),
        rough: cloud == null || precip == null,
        uv: num(f.uv_index), bearing: num(f.wind_bearing),
      });
    }
  }
  return out;
};

/** Highest UV of each day from daily forecasts, as Map(date → UV index). Earlier entities win. */
const readDailyUv = (ids, response, tz) => {
  const out = new Map();
  for (const id of ids) {
    for (const f of response?.[id]?.forecast || []) {
      const t = Date.parse(f.datetime);
      if (!Number.isFinite(t) || f.uv_index == null || !Number.isFinite(+f.uv_index)) continue;
      const { date } = localHour(t, tz);
      if (!out.has(date)) out.set(date, +f.uv_index);
    }
  }
  return out;
};

// World Health Organization levels, which go by the rounded index.
const uvLevel = (uv) => {
  const n = Math.round(uv);
  return n < 3 ? 'low' : n < 6 ? 'moderate' : n < 8 ? 'high' : n < 11 ? 'very high' : 'extreme';
};
const compass = (deg) => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
// `deg` is where the wind comes from; the arrow points where it goes. Calm air (under 1 mph) has no direction.
const hasWind = (deg, kmh) => deg != null && kmh >= 1.6;
const windArrow = (deg) => `<svg viewBox="0 0 12 12" style="transform:rotate(${Math.round(deg + 180)}deg)" aria-hidden="true"><path d="M6 11V2M2.5 5.5 6 1.5l3.5 4"/></svg>`;

/** Every hour of a day with its weather and score. Recorded weather wins over the forecast. */
const readDay = (spot, date, recorded, forecast) => {
  const at = (t) => recorded.get(t) || forecast.get(t);
  const hours = hoursOfDay(date, spot.tz);
  const sky = skyEvents(hours, spot.tz, spot.lat, spot.lon);
  return hours.map((t) => {
    const { hour } = localHour(t, spot.tz);
    const w = at(t);
    const before = at(t - HOUR)?.pressure;
    if (!w || !FISH_PROFILES[spot.fish]) return { t, hour, score: null };
    const weather = { ...w, trend: w.pressure != null && before != null ? w.pressure - before : null };
    return { t, hour, weather, past: recorded.has(t), sky, score: scale10(scoreHour(hour, weather, sky, spot.fish, spot.body)) };
  });
};

/** The best three hours in a row, as Fishing Assistant picks them. */
const bestHours = (rows) => {
  let best = null;
  for (let i = 0; i + 2 < rows.length; i += 1) {
    const three = rows.slice(i, i + 3).map((r) => r.score);
    if (three.includes(null)) continue;
    const mean = (three[0] + three[1] + three[2]) / 3;
    if (mean > (best?.mean ?? 0)) best = { mean, from: rows[i], to: rows[i + 2] };
  }
  return best;
};

/** True when a day's recorded weather never moved, which means the sensors were stuck, not that the weather was. */
const isStuck = (rows) => {
  const w = rows.filter((r) => r.past).map((r) => r.weather);
  return w.length >= 6 && ['temp', 'wind', 'cloud', 'pressure'].every((k) => w.every((x) => x[k] === w[0][k]));
};

const HOURLY_STYLE = `
:host{display:block;container-type:inline-size}
ha-card{padding:16px;color:var(--primary-text-color);box-sizing:border-box;height:100%}
h2{font-size:16px;font-weight:500;margin:0 0 12px;display:flex;gap:8px;align-items:center}
ha-icon{--mdc-icon-size:20px;color:var(--secondary-text-color);flex:none}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 16px}
.bar .days{display:flex;gap:8px;align-items:center;margin-left:auto}
select,input,.bar button{font:inherit;font-size:14px;height:40px;box-sizing:border-box;color:inherit;background:var(--secondary-background-color,transparent);border:1px solid var(--divider-color);border-radius:8px;padding:0 10px;color-scheme:light dark}
.bar button{min-width:40px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.bar button:disabled{opacity:.4;cursor:default}
:focus-visible{outline:2px solid var(--primary-color);outline-offset:2px}
.day{font-size:14px;margin:0 0 12px}
.day b{font-weight:500}
.plot{position:relative;height:200px;margin:24px 0 0 24px;border-bottom:1px solid var(--secondary-text-color)}
.grid{position:absolute;left:0;right:0;border-top:1px solid var(--divider-color);pointer-events:none}
.grid.good{border-top:1px dashed var(--secondary-text-color)}
.grid span{position:absolute;right:100%;top:-8px;margin-right:8px;font-size:12px;line-height:16px;color:var(--secondary-text-color)}
.cols{position:absolute;inset:0;display:flex}
.cols button{flex:1 1 0;min-width:0;height:100%;padding:0 1px;border:0;background:none;font:inherit;color:inherit;cursor:pointer;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;position:relative}
.cols button:hover,.cols button[aria-pressed=true]{background:color-mix(in srgb,var(--primary-text-color) 8%,transparent)}
.cols i{display:block;width:100%;max-width:24px;min-height:2px;border-radius:4px 4px 0 0;background:#2a78d6}
.cols .none{background:none;color:var(--secondary-text-color);font-style:normal;text-align:center;font-size:12px}
.cols em{position:absolute;left:50%;transform:translateX(-50%);margin-bottom:2px;font-style:normal;font-size:12px;line-height:16px;font-weight:500}
.cols .now::before{content:"";position:absolute;top:0;bottom:0;left:0;border-left:2px solid var(--primary-text-color)}
.axis{display:flex;margin:4px 0 0 24px;font-size:12px;color:var(--secondary-text-color)}
.axis span{flex:1 1 0;min-width:0;display:flex;justify-content:center;white-space:nowrap;overflow:visible}
.axis .now{color:var(--primary-text-color);font-weight:500}
.cap{margin:12px 0 2px 24px;font-size:12px;line-height:16px;color:var(--secondary-text-color)}
.extra{display:flex;margin:0 0 0 24px;font-size:12px;line-height:16px}
.extra span{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;cursor:pointer}
.extra .off{color:var(--secondary-text-color)}
.extra u{display:block;width:calc(100% - 2px);max-width:24px;height:4px;border-radius:2px;margin-top:2px}
svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;flex:none}
[data-uv=low]{background:#0ca30c}[data-uv=moderate]{background:#fab219}[data-uv=high]{background:#ec835a}[data-uv="very high"]{background:#d03b3b}[data-uv=extreme]{background:#4a3aa7}
.live{display:flex;flex-wrap:wrap;gap:8px 32px;margin:0 0 16px;font-size:14px;line-height:20px}
.live:empty{display:none}
.live div{display:flex;gap:8px;align-items:center}
.live svg{width:20px;height:20px}
.live b{font-weight:500}
.live u{width:8px;height:20px;border-radius:4px;flex:none}
.live small{font-size:12px;color:var(--secondary-text-color)}
.read{min-height:42px;margin:12px 0 0;font-size:14px;line-height:21px}
.read b{font-weight:500}
.note{margin:8px 0 0;font-size:12px;line-height:18px;color:var(--secondary-text-color)}
.message{display:flex;align-items:center;justify-content:center;text-align:center;height:232px;font-size:14px;color:var(--secondary-text-color)}
@container (max-width:560px){.bar select{flex:1 1 40%;min-width:0}.bar .days{margin-left:0;width:100%}.bar input{flex:1;min-width:0}.few{display:none!important}select,input{font-size:16px}}
@container (max-width:320px){.bar input{font-size:12px;padding:0 4px}}
/* 24 numbers or arrows do not fit side by side on a phone: show every other one. The UV colours stay. */
@container (max-width:440px){.extra>span:nth-child(even){font-size:0}.extra>span:nth-child(even) svg{visibility:hidden}}
@media (pointer:coarse){.bar button,select,input{height:44px}.bar button{min-width:44px}}
.plot,.axis,.extra{touch-action:pan-y}
`;

const hourAt = (x, left, width, count) => Math.max(0, Math.min(count - 1, Math.floor(((x - left) / width) * count)));
const onTouchScreen = () => typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;

const PAST_FIELDS = ['temperature', 'wind', 'cloud', 'pressure', 'precipitation', 'uv', 'wind_direction'];
const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

class FishHourlyCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._days = new Map();
    this._forecast = new Map();
    this._daily = null;
    this._onVisibility = () => { if (!document.hidden) this._refresh(); };
  }

  static getStubConfig(hass) { return { forecast: [firstWeather(hass)] }; }

  setConfig(config) {
    if (!config.forecast && !config.past) throw new Error('Set "forecast" (weather entities), "past" (weather sensors), or both');
    if (config.good != null && !Number.isFinite(config.good)) throw new Error('"good" must be a number');
    const unknown = Object.keys(config.past || {}).filter((k) => !PAST_FIELDS.includes(k));
    if (unknown.length) throw new Error(`Unknown "past" option: ${unknown.join(', ')}`);
    if (config.past && !['temperature', 'wind', 'cloud'].every((k) => config.past[k])) throw new Error('"past" needs temperature, wind and cloud');
    this._config = config;
    this._days.clear();
    this._forecast = new Map();
    this._forecastAt = 0;
    this._built = false;
    this._refresh();
  }

  set hass(hass) {
    this._hass = hass;
    this._refresh();
  }

  connectedCallback() {
    document.addEventListener('visibilitychange', this._onVisibility);
    this._refresh();
  }

  disconnectedCallback() { document.removeEventListener('visibilitychange', this._onVisibility); }

  getCardSize() { return 7; }

  getGridOptions() { return { columns: 'full', rows: 'auto' }; }

  _findSpots() {
    const { states, entities = {} } = this._hass;
    const ids = Object.keys(states).filter((id) => entities[id]?.platform === 'fishing_assistant' && !entities[id].hidden && states[id].attributes.fish).sort();
    return readFishing(this._hass, ids).map((p) => {
      const a = states[p.rows[0].id].attributes;
      return { name: p.name, body: p.body, tz: p.tz || this._hass.config.time_zone, lat: a.lat, lon: a.lon,
        fish: p.rows.map((r) => ({ key: states[r.id].attributes.fish, name: r.fish })) };
    });
  }

  // `hass` changes many times a second: redraw only once a minute, or when something was chosen or loaded.
  _refresh() {
    if (!this._config || !this._hass || !this.isConnected || document.hidden) return;
    const minute = Math.floor(Date.now() / 60000);
    if (this._built && this._minute === minute) return;
    this._minute = minute;
    this._spots = this._findSpots();
    if (!this._built) this._build();
    this._load();
    this._draw();
  }

  _build() {
    const c = this._config;
    const spot = this._spots.find((s) => s.name === c.place) || this._spots[0];
    this.shadowRoot.innerHTML = `<style>${HOURLY_STYLE}</style><ha-card><h2><ha-icon icon="${esc(c.icon || 'mdi:chart-bar')}"></ha-icon>${esc(c.title || 'Hour by hour')}</h2><div class="live" id="live"></div><div id="body"></div></ha-card>`;
    const body = this.shadowRoot.querySelector('#body');
    if (!spot) { body.innerHTML = '<div class="message">Fishing Assistant is not reporting anything.</div>'; return; }
    this._built = true;
    this._place ??= spot.name;
    this._fish ??= spot.fish.some((f) => f.key === c.fish) ? c.fish : spot.fish[0].key;
    this._date ??= localHour(Date.now(), spot.tz).date;
    body.innerHTML = `<div class="bar"><select id="place" aria-label="Place"></select><select id="fish" aria-label="Fish"></select>
      <div class="days"><button id="prev" aria-label="Day before"><ha-icon icon="mdi:chevron-left"></ha-icon></button><input id="date" type="date" aria-label="Day" required>
      <button id="next" aria-label="Day after"><ha-icon icon="mdi:chevron-right"></ha-icon></button><button id="today">Today</button></div></div>
      <div id="chart" role="group" aria-label="Score for each hour"></div><div class="read" id="read" aria-live="polite"></div><div class="note" id="note"></div>`;
    const $ = (id) => body.querySelector(`#${id}`);
    $('place').onchange = (ev) => { this._place = ev.target.value; this._pick = null; this._load(); this._draw(); };
    $('fish').onchange = (ev) => { this._fish = ev.target.value; this._draw(); };
    $('prev').onclick = () => this._go(addDays(this._date, -1));
    $('next').onclick = () => this._go(addDays(this._date, 1));
    $('today').onclick = () => this._go(this._today());
    $('date').onchange = (ev) => { if (ev.target.value) this._go(ev.target.value); else this._draw(); };
    const chart = $('chart');
    const choose = (ev) => {
      const cell = ev.target.closest?.('[data-i],[data-j]')?.dataset;
      const i = cell?.i ?? cell?.j;
      if (i != null && this._pick !== +i) { this._pick = +i; this._mark(); }
    };
    chart.addEventListener('click', choose);
    chart.addEventListener('focusin', choose);
    chart.addEventListener('pointerover', (ev) => { if (ev.pointerType === 'mouse') choose(ev); });
    // A bar is too thin for a finger, so sliding across the chart picks the hour under it. Up and down still scrolls the page.
    chart.addEventListener('pointermove', (ev) => {
      const cols = ev.pointerType !== 'mouse' && chart.querySelector('.cols')?.getBoundingClientRect();
      if (!cols?.width) return;
      const i = hourAt(ev.clientX, cols.left, cols.width, this._rows.length);
      if (this._pick !== i) { this._pick = i; this._mark(); }
    });
    chart.addEventListener('keydown', (ev) => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
      if (!move || this._pick == null) return;
      ev.preventDefault();
      const i = this._pick + move;
      if (i >= 0 && i < this._rows.length) this._pick = i;
      else if (!this._go(addDays(this._date, move), move > 0 ? 0 : 23)) return;
      this._mark();
      chart.querySelector(`[data-i="${this._pick}"]`)?.focus();
    });
  }

  _spot() { return this._spots.find((s) => s.name === this._place) || this._spots[0]; }

  _today() { return localHour(Date.now(), this._spot().tz).date; }

  _limits() {
    const today = this._today();
    const last = Math.max(0, ...this._forecast.keys());
    return { first: this._first && this._first < today ? this._first : today, last: last ? localHour(last, this._spot().tz).date : today };
  }

  _go(date, pick = null) {
    const { first, last } = this._limits();
    const to = date < first ? first : date > last ? last : date;
    const moved = to !== this._date;
    if (moved) { this._date = to; this._pick = pick; this._load(); }
    this._draw();
    return moved;
  }

  _load() {
    if (!this._built) return;
    this._loadForecast();
    this._loadFirst();
    this._loadPast(this._date);
  }

  async _loadForecast() {
    const ids = asList(this._config.forecast).filter((id) => this._hass.states[id]);
    if (!ids.length || this._forecastBusy || Date.now() - (this._forecastAt || 0) < 30 * 60000) return;
    this._forecastBusy = true;
    this._forecastAt = Date.now();
    // One entity at a time, so that one failing does not lose the others.
    const ask = (id, type) => this._hass.callWS({ type: 'call_service', domain: 'weather', service: 'get_forecasts',
      service_data: { type }, target: { entity_id: id }, return_response: true }).then((r) => r.response, () => null);
    const hasDaily = ids.filter((id) => this._hass.states[id].attributes.supported_features & 1);
    const [replies, daily] = await Promise.all([Promise.all(ids.map((id) => ask(id, 'hourly'))), Promise.all(hasDaily.map((id) => ask(id, 'daily')))]);
    if (daily.some(Boolean)) this._daily = { ids: hasDaily, response: Object.assign({}, ...daily) };
    this._forecastBusy = false;
    const loaded = readForecasts(this._hass, ids, Object.assign({}, ...replies));
    if (loaded.size) this._forecast = loaded;
    else this._forecastAt = Date.now() - 25 * 60000; // nothing came back: try again in five minutes
    this._forecastFailed = !this._forecast.size;
    this._draw();
  }

  // How far back recorded weather goes: the limit for the day picker.
  async _loadFirst() {
    const id = this._config.past?.temperature;
    if (!id || this._first || this._firstBusy) return;
    this._firstBusy = true;
    try {
      const r = await this._hass.callWS({ type: 'recorder/statistics_during_period', start_time: '2000-01-01T00:00:00Z', statistic_ids: [id], period: 'day', types: ['mean'] });
      if (r[id]?.length) this._first = localHour(new Date(r[id][0].start).getTime(), this._spot().tz).date;
    } catch { /* the past stays closed; the next minute tries again */ }
    this._firstBusy = false;
    this._draw();
  }

  async _loadPast(date) {
    const past = this._config.past;
    const { tz } = this._spot();
    if (!past || date > this._today()) return;
    const key = `${date}|${tz}`;
    const have = this._days.get(key);
    const hours = hoursOfDay(date, tz);
    const end = hours[hours.length - 1] + HOUR;
    // A finished day never changes. Statistics for the last hour arrive shortly after it ends.
    if (have && (have.busy || have.at > end + 10 * 60000 || Date.now() - have.at < 5 * 60000)) return;
    const entry = { rows: have?.rows || new Map(), at: Date.now(), busy: true, first: !have };
    this._days.set(key, entry);
    const ask = (ids, units) => this._hass.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(hours[0] - HOUR).toISOString(),
      end_time: new Date(end).toISOString(), statistic_ids: ids.filter(Boolean), period: 'hour', types: ['mean'], units });
    try {
      const [main, rain, extra] = await Promise.all([
        ask([past.temperature, past.wind, past.cloud, past.pressure], { temperature: '°C', speed: 'km/h', pressure: 'hPa' }),
        past.precipitation ? ask([past.precipitation], { speed: 'mm/h' }) : {},
        // Only shown, never scored: the chart still works without them.
        past.uv || past.wind_direction ? ask([past.uv, past.wind_direction]).catch(() => ({})) : {},
      ]);
      const series = (r, id) => new Map((r[id] || []).filter((x) => x.mean != null).map((x) => [new Date(x.start).getTime(), x.mean]));
      const [temp, wind, cloud, pressure, precip] = [series(main, past.temperature), series(main, past.wind), series(main, past.cloud), series(main, past.pressure), series(rain, past.precipitation)];
      const [uv, bearing] = [series(extra, past.uv), series(extra, past.wind_direction)];
      entry.rows = new Map([...temp.keys()].filter((t) => wind.has(t) && cloud.has(t)).map((t) => [t, {
        temp: temp.get(t), wind: wind.get(t), cloud: cloud.get(t), pressure: pressure.get(t) ?? null, precip: precip.get(t) ?? 0, uv: uv.get(t) ?? null, bearing: bearing.get(t) ?? null,
      }]));
      entry.failed = false;
    } catch { entry.failed = true; }
    entry.busy = false;
    entry.first = false;
    this._draw();
  }

  _hourName(t, long = true) {
    const { locale, language } = this._hass;
    const clock = { 12: 'h12', 24: 'h23' }[locale?.time_format];
    const s = new Intl.DateTimeFormat(locale?.language || language || 'en', { hour: 'numeric', ...(long && clock === 'h23' ? { minute: '2-digit' } : {}), ...(clock ? { hourCycle: clock } : {}), timeZone: this._spot().tz }).format(t);
    return s;
  }

  _dailyUv(date) { return this._daily ? readDailyUv(this._daily.ids, this._daily.response, this._spot().tz).get(date) : undefined; }

  // UV and wind at this moment, whatever day the chart shows.
  _drawLive() {
    const a = this._hass.states[this._config.now]?.attributes || {};
    const out = [];
    if (a.uv_index != null) {
      const top = this._dailyUv(this._today());
      out.push(`<div><u data-uv="${uvLevel(a.uv_index)}"></u><span>UV now <b>${Math.round(a.uv_index)}, ${uvLevel(a.uv_index)}</b>${
        Math.round(top ?? 0) > Math.round(a.uv_index) ? ` <small>up to ${Math.round(top)} today</small>` : ''}</span></div>`);
    }
    if (a.wind_speed != null) {
      const unit = a.wind_speed_unit || '';
      const blows = hasWind(a.wind_bearing, toKmh(a.wind_speed, unit));
      out.push(`<div>${blows ? windArrow(+a.wind_bearing) : ''}<span>Wind now <b>${esc(`${Math.round(a.wind_speed)} ${unit}`)}${blows ? ` from the ${compass(a.wind_bearing)}` : ''}</b>${
        a.wind_gust_speed > a.wind_speed ? ` <small>gusts ${Math.round(a.wind_gust_speed)}</small>` : ''}</span></div>`);
    }
    this.shadowRoot.querySelector('#live').innerHTML = out.join('');
  }

  // Under the hours: UV index, then the way the wind blows. A row with nothing to show is left out.
  _extraRows(rows) {
    const row = (name, cell) => `<div class="cap">${name}</div><div class="extra" aria-hidden="true">${rows.map((r, i) => `<span data-j="${i}">${cell(r.weather)}</span>`).join('')}</div>`;
    const none = '<span class="off">–</span>';
    const day = this._date > this._today() && rows.some((r) => r.weather?.uv == null) ? this._dailyUv(this._date) : null;
    const top = day == null ? null : Math.max(day, ...rows.map((r) => r.weather?.uv ?? 0));
    const highest = top == null ? '' : `: up to ${Math.round(top)} (${uvLevel(top)}) this day`;
    return (rows.some((r) => r.weather?.uv != null)
      ? row(`UV index${highest}`, (w) => (w?.uv == null ? none : Math.round(w.uv) === 0 ? '<span class="off">0</span><u></u>' : `${Math.round(w.uv)}<u data-uv="${uvLevel(w.uv)}"></u>`))
      : highest ? `<div class="cap">UV index${highest}. There is no hourly UV forecast this far ahead.</div>` : '')
      + (rows.some((r) => r.weather?.bearing != null)
        ? row('Wind direction: arrows point the way it blows', (w) => (w && hasWind(w.bearing, w.wind) ? windArrow(w.bearing) : none)) : '');
  }

  _draw() {
    if (!this._built) return;
    this._drawLive();
    const $ = (id) => this.shadowRoot.querySelector(`#${id}`);
    const options = (node, list, value) => {
      const html = list.map(([v, name]) => `<option value="${esc(v)}">${esc(name)}</option>`).join('');
      if (node._html !== html) { node._html = html; node.innerHTML = html; }
      node.value = value;
    };
    const spot = this._spot();
    if (!spot) return;
    if (!spot.fish.some((f) => f.key === this._fish)) this._fish = spot.fish[0].key;
    options($('place'), this._spots.map((s) => [s.name, s.name]), spot.name);
    $('place').hidden = this._spots.length < 2;
    options($('fish'), [...spot.fish].sort((a, b) => a.name.localeCompare(b.name)).map((f) => [f.key, f.name]), this._fish);

    const { first, last } = this._limits();
    const today = this._today();
    Object.assign($('date'), { min: first, max: last, value: this._date });
    $('prev').disabled = this._date <= first;
    $('next').disabled = this._date >= last;
    $('today').disabled = this._date === today;

    const past = this._days.get(`${this._date}|${spot.tz}`);
    const rows = readDay({ ...spot, fish: this._fish }, this._date, past?.rows || new Map(), this._forecast);
    this._rows = rows;
    const chart = $('chart');
    if (rows.every((r) => r.score == null)) {
      const waiting = past?.first || (this._forecastBusy && !this._forecast.size);
      chart.innerHTML = `<div class="message">${waiting ? 'Loading…' : !FISH_PROFILES[this._fish] ? 'There is no hourly formula for this fish.'
        : past?.failed || this._forecastFailed ? 'Home Assistant did not send the weather for this day.' : 'No weather for this day.'}</div>`;
      $('read').textContent = '';
      $('note').textContent = '';
      return;
    }
    const good = this._config.good ?? 6;
    const top = rows.reduce((a, r, i) => (r.score != null && r.score > (rows[a]?.score ?? 0) ? i : a), -1);
    const nowAt = Math.floor(Date.now() / HOUR) * HOUR;
    const focused = this.shadowRoot.activeElement?.dataset?.i;
    const line = (v, cls = '') => `<div class="grid ${cls}" style="bottom:${v * 10}%"><span>${v}</span></div>`;
    chart.innerHTML = `<div class="plot">${line(5)}${line(10)}${good === 5 || good === 10 ? '' : line(good, 'good')}<div class="cols">${rows.map((r, i) => {
      const label = `${this._hourName(r.t)}: ${r.score == null ? 'no data' : `${r.score.toFixed(1)} of 10`}`;
      return `<button data-i="${i}" tabindex="-1" class="${r.t === nowAt ? 'now' : ''}" aria-label="${esc(label)}">${r.score == null ? '<i class="none">–</i>'
        : `${i === top ? `<em style="bottom:${r.score * 10}%">${r.score.toFixed(1)}</em>` : ''}<i style="height:${r.score * 10}%"></i>`}</button>`;
    }).join('')}</div></div><div class="axis" aria-hidden="true">${rows.map((r, i) => `<span class="${r.t === nowAt ? 'now' : ''}">${
      i % 3 ? '' : `<b style="font-weight:inherit" class="${i % 6 ? 'few' : ''}">${esc(this._hourName(r.t, false))}</b>`}</span>`).join('')}</div>${this._extraRows(rows)}`;
    const anyPast = rows.some((r) => r.past);
    const anyNext = rows.some((r) => r.score != null && !r.past);
    $('note').textContent = [
      isStuck(rows) ? 'The recorded weather did not change all day, so the sensors were probably stuck. Do not trust these scores.' : '',
      onTouchScreen() ? 'Slide a finger across the chart to see each hour.' : '',
      `Dashed line: ${good}, a good score.`,
      rows.some((r) => r.t === nowAt) ? 'Upright line: now.' : '',
      anyPast && anyNext ? 'Earlier hours use recorded weather, later hours the forecast.' : anyPast ? 'From recorded weather.' : 'From the forecast.',
      rows.some((r) => r.weather?.rough) ? 'Cloud, rain amount and air pressure are estimated for some of these hours, because that forecast leaves them out.' : '',
      rows.some((r) => r.weather?.uv != null || r.weather?.bearing != null) ? 'UV and wind direction do not change the score.' : '',
    ].filter(Boolean).join(' ');
    this._mark();
    if (focused != null) chart.querySelector(`[data-i="${focused}"]`)?.focus();
  }

  // Highlights the chosen hour and describes it. With none chosen, names the best three hours.
  _mark() {
    const read = this.shadowRoot.querySelector('#read');
    const best = bestHours(this._rows);
    const bestIndex = best ? this._rows.indexOf(best.from) + 1 : 0;
    if (this._pick != null) this._pick = Math.min(this._pick, this._rows.length - 1);
    this.shadowRoot.querySelectorAll('[data-i]').forEach((n) => {
      n.setAttribute('aria-pressed', String(+n.dataset.i === this._pick));
      n.tabIndex = +n.dataset.i === (this._pick ?? bestIndex) ? 0 : -1;
    });
    const r = this._rows[this._pick];
    if (!r) {
      read.innerHTML = best ? `Best hours: <b>${esc(this._hourName(best.from.t))} to ${esc(this._hourName(best.to.t))}, about ${best.mean.toFixed(1)} of 10</b>` : 'Every hour scores 0.';
      return;
    }
    if (r.score == null) { read.innerHTML = `<b>${esc(this._hourName(r.t))}</b>: no weather for this hour.`; return; }
    const { weather: w, sky, hour } = r;
    const units = this._hass.config?.unit_system || {};
    const temp = /F/.test(units.temperature || '') ? `${Math.round((w.temp * 9) / 5 + 32)} °F` : `${Math.round(w.temp)} °C`;
    const windUnit = units.wind_speed || 'km/h';
    const near = (h) => h != null && Math.abs(hour - h) <= 1;
    const events = [['sunrise', 'sunrise'], ['sunset', 'sunset'], ['overhead', 'the moon overhead'], ['underfoot', 'the moon underfoot'], ['moonrise', 'moonrise'], ['moonset', 'moonset']]
      .filter(([k]) => near(sky[k])).map(([, name]) => name);
    const pressure = w.trend == null ? '' : w.trend < -2 ? ', air pressure falling fast' : w.trend > 2 ? ', air pressure rising fast' : ', air pressure steady';
    read.innerHTML = `<b>${esc(this._hourName(r.t))}: ${r.score.toFixed(1)} of 10</b><br>${esc(`${temp}, wind ${Math.round(w.wind / toKmh(1, windUnit))} ${windUnit}${hasWind(w.bearing, w.wind) ? ` from the ${compass(w.bearing)}` : ''}, ${w.uv == null ? '' : `UV ${Math.round(w.uv)} (${uvLevel(w.uv)}), `}${Math.round(w.cloud)}% cloud, ${
      w.precip === 0 ? 'dry' : w.precip < 1 ? 'light rain or snow' : 'rain or snow'}${pressure}${events.length ? `. Near ${events.join(' and ')}` : ''}.`)}`;
  }
}

if (!customElements.get('weather-hub-lazy')) customElements.define('weather-hub-lazy', WeatherHubLazy);
if (!customElements.get('weather-hub-card')) customElements.define('weather-hub-card', WeatherHubCard);
if (!customElements.get('weather-hub-fish-hourly')) customElements.define('weather-hub-fish-hourly', FishHourlyCard);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'weather-hub-card')) {
  window.customCards.push(
    { type: 'weather-hub-card', name: 'Weather Hub', description: 'Current conditions, provider comparison, integration entities, webcams and coverage.' },
    { type: 'weather-hub-lazy', name: 'Weather Hub lazy wrapper', description: 'Loads and updates another card only while it is on screen.' },
    { type: 'weather-hub-fish-hourly', name: 'Weather Hub fishing hours', description: 'Fishing score for every hour of a day, past or future.' },
  );
}
console.info(`%c WEATHER-HUB %c ${VERSION} `, 'background:#0b6bcb;color:#fff', 'background:#eee;color:#222');

// Exposed for the Node tests.
globalThis.__weatherHub = {
  scrubCoords, globToRegExp, matchEntities, readAlerts, readValue, toDays, forecastStates, pickForecastType, conditionText,
  entityName, tidy, shorten, formatState, withResources, withRelativeTime, readFishing, VERSION,
  hourly: { skyEvents, hoursOfDay, addDays, scoreHour, readForecasts, readDay, bestHours, hourAt, readDailyUv, uvLevel, compass, isStuck },
};
