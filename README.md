# Weather Hub: one Home Assistant dashboard for every weather plugin

A dashboard that puts every weather integration, weather card and weather entity installed on this Home Assistant in one place: 12 views, 30 cards and 29 integrations with data.

Open it at `http://<home-assistant>:8123/weather-hub/overview`, or pick **Weather Hub** in the sidebar.

## Features

- **Uses the cards you already installed.** 30 weather, sky and flight cards are set up with your own entities. See [Plugins.md](Plugins.md) for the full list.
- **Finds entities by itself.** Lists are filled from the entity registry by integration, so a new sensor from a known integration appears without editing anything.
- **Compares sources.** Google Weather, NWS, OpenWeatherMap and a nearby station are shown side by side with the range between them.
- **Two places.** Home and a second home.
- **Honest alerts.** A feed that is down is shown as "no data", never as "no active alerts".
- **Coverage view.** Shows which integrations and cards are live, partial, waiting for data, disabled or never set up.
- **Keeps your location off the screen.** Some integrations put home coordinates in entity names. The hub card removes them from what it displays.

## Project Structure

```text
ha-weather-dashbaord/
├── dashboards/weather-hub.yaml            # the dashboard (12 views)
├── www/weather-hub/weather-hub-card.js    # hub card and lazy wrapper, no dependencies
├── scripts/deploy.sh                      # run this: copies, installs, restarts if needed, checks
├── scripts/install_remote.py              # runs on the server, called by deploy.sh
├── tests/test_card.mjs                    # card tests
├── tests/test_install.py                  # installer tests
├── Plugins.md                             # supported integrations and cards, with links
├── AI-Changelog.md
├── LICENSE
└── README.md
```

## Dashboard Views

| View | What is in it |
|---|---|
| Overview | Both homes now, alerts, next 24 hours, daily forecasts, radar, source comparison |
| Forecasts | NWS, Google Weather and OpenWeatherMap forecasts |
| Weather cards | Platinum, BOM, Weather Station, Weather Conditions, temperature heatmap, World Time |
| Radar & webcams | Weather Radar card and Windy webcams |
| Alerts | NWS Alerts, Weather Alerts, GDACS |
| Air & UV | AirVisual, Google Air Quality, Google AQI, OpenUV, Electricity Maps |
| Sun & solar | Forecast.Solar, sun position, seasons |
| Night sky | AstroWeather, Moon, Aurora, space weather, ISS, near-Earth objects |
| Solar system | Planetary Solar System card |
| Stations | Neighbourhood stations, barometer, indoor climate, fishing scores, all service readings |
| Aviation | Flightradar24 cards, FAA delays |
| Coverage | Status of every integration and card |

### Waiting for a sensor

These cards are installed, but the sensor they read does not exist yet. They show a short note and start working once it does.

| Card | Needs |
|---|---|
| Lightning Detector | `sensor.current_ringset` (a Blitzortung or AS3935 sensor) |
| Sunset Predictor | `sensor.sunset_prediction` |
| Skywatch | `sensor.nearest_plane` and `sensor.nearest_plane_route` |

AccuWeather is disabled in Settings. Climate Advisor, NASA Astronomy, NWS SPC Outlook, Satellite Tracker, Weather.com, WeatherFlow Forecast and WeatherXM are installed but not set up. Once one is set up, the Coverage view counts its entities; add it to a view to see them.

## Why the tab should not freeze

Home Assistant sends every card an update whenever any entity changes, and this server has about 5,000 entities. Many radar, map and chart cards redrawing on one page is a likely cause of a frozen tab. That cause has not been measured here. The dashboard avoids it like this:

- Third-party cards sit inside `weather-hub-lazy`, which loads a card only when it is near the screen.
- Updates reach each wrapped card at most once every 5 seconds (longer for slow data).
- Cards marked `heavy` are removed 10 seconds after they scroll away, or after a minute in a hidden tab.
- A card that fails to load is retried once a minute, not on every update.
- The hub card redraws only when an entity it shows has changed.
- Content is spread over 12 views instead of one long page.

## Card Configuration

### `custom:weather-hub-lazy`

Wraps any other card.

| Option | Default | Meaning |
|---|---|---|
| `card` | required | The card to show |
| `requires` | none | Entities that must exist first; otherwise a note is shown |
| `hint`, `title` | none | Extra text and title for that note |
| `forecast_entity` | none | Gives the card one sensor per forecast day (see below) |
| `throttle` | `5` | Seconds between updates |
| `heavy` | `false` | Remove the card while it is out of sight |
| `min_height` | `120` | Space to reserve, in pixels |

The BOM and Platinum cards expect one sensor per forecast day. With `forecast_entity`, the wrapper supplies them as `sensor.whub_fc_<icon|summary|high|low|pop|pos>_<0-7>` from a real forecast. They exist only inside that card and are never written to Home Assistant.

### `custom:weather-hub-card`

| `mode` | Shows |
|---|---|
| `hero` | Current conditions and alert status for each place |
| `compare` | Sources side by side with a range column |
| `entities` | Entity groups, chosen by `platform`, `include`, `exclude` and `within` |
| `images` | Webcam and image tiles |
| `coverage` | Status table of integrations and cards |

```yaml
type: custom:weather-hub-card
mode: entities
title: Air quality
groups:
  - name: Google Air Quality
    platform: google_air_quality
    exclude: "*pollen*"
    limit: 8
```

## Deployment

```bash
scripts/deploy.sh
```

It connects to the server over Tailscale using your SSH key and needs passwordless `sudo` there. It is safe to run again, and Home Assistant restarts only when `configuration.yaml` has changed.

| Variable | Meaning |
|---|---|
| `HA_HOST` | SSH target |
| `HA_CONTAINER` | Docker container name (default `home-assistant`) |
| `HA_CONFIG_DIR` | Home Assistant config folder on the server |
| `NO_RESTART=1` | Install, but leave the restart to you |

What it changes on the server:

- adds `www/weather-hub/weather-hub-card.js` and `weather-hub.yaml`
- copies the Platinum card's icons into the BOM card's folder, which ships without them (existing files are kept)
- adds the `weather-hub` dashboard to `configuration.yaml` and the card to `.storage/lovelace_resources`, each with a dated `.bak-…` copy first

If Home Assistant's own configuration check fails, the old `configuration.yaml` is put back and nothing is restarted.

### Adding the dashboard by hand

If the script cannot edit `configuration.yaml`, add this under `lovelace:` → `dashboards:` and restart:

```yaml
    weather-hub:
      mode: yaml
      filename: weather-hub.yaml
      title: Weather Hub
      icon: mdi:weather-partly-cloudy
      show_in_sidebar: true
```

## Testing

```bash
node --test tests/test_card.mjs
python3 tests/test_install.py
```

## Rollback

1. Remove the `weather-hub:` block from `configuration.yaml`.
2. Remove the `weather-hub-card.js` entry in **Settings → Dashboards → ⋮ → Resources**.
3. Delete `weather-hub.yaml` and `www/weather-hub/` from the config folder.
4. Restart Home Assistant.

Your other dashboards, including the earlier Weather one, are not touched.

## Known Limits

These come from the third-party cards:

- **Simple Weather** crashes on current Home Assistant versions. The wrapper works around it. The card also labels pressure "hPa" whatever the unit, so pressure is left out.
- **UV Risk** downloads part of its code from unpkg.com, so it needs internet access.
- **Weather Radar** now needs an API key for its CARTO map styles. This dashboard uses the `Auto` style, which does not.
- **Barometric Pressure** mislabels units when left on `auto`, so the unit is set. It does its own sea-level correction, so it reads the station's absolute pressure.
