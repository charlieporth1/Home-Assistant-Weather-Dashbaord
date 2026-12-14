# Weather Hub: one Home Assistant dashboard for every weather plugin

![Weather Hub icon](images/icon.png)

[![HACS: custom repository](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](#install-with-hacs)

A dashboard that puts every weather integration, weather card and weather entity installed on this Home Assistant in one place: 14 views, 47 cards and 32 integrations.

Open it at `http://<home-assistant>:8123/weather-hub/overview`, or pick **Weather Hub** in the sidebar.

## Install with HACS

1. In Home Assistant open **HACS**, then **⋮ → Custom repositories**.
2. Enter `https://github.com/charlieporth1/Home-Assistant-Weather-Dashbaord`, choose type **Dashboard** and select **Add**.
3. Open **Weather Hub** in the HACS list, select **Download**, then reload the browser.

This installs the cards, which you can then add to any dashboard:

- `custom:weather-hub-card`, `custom:weather-hub-lazy`: see [Card Configuration](#card-configuration)
- `custom:weather-hub-fish-hourly`: see [Fishing hour by hour](#fishing-hour-by-hour)

HACS does not install the 14-view dashboard. [dashboards/weather-hub.yaml](dashboards/weather-hub.yaml) is an example with placeholder places and stations. Copy it to `dashboards/weather-hub.local.yaml`, which git ignores, and change the entity names to yours. `scripts/deploy.sh` installs your copy when it exists, and the example when it does not.

Use either HACS or the deploy script below, not both, or the card is loaded twice.

## Features

- **Uses the cards you already installed.** 47 weather, sky and flight cards are set up with your own entities. See [Plugins.md](Plugins.md) for the full list.
- **Finds entities by itself.** Lists are filled from the entity registry by integration, so a new sensor from a known integration appears without editing anything.
- **Compares sources.** Google Weather, NWS, OpenWeatherMap and a nearby station are shown side by side with the range between them.
- **Two places.** Home and a second home.
- **Honest alerts.** A feed that is down is shown as "no data", never as "no active alerts".
- **Adds missing sensors.** Two Home Assistant packages supply the Skywatch, Sunset Predictor and Lightning Detector cards. See [Added Sensors](#added-sensors).
- **Coverage view.** Shows which integrations and cards are live, partial, waiting for data, disabled or never set up.
- **Keeps your location off the screen.** Some integrations put home coordinates in entity names. The hub card removes them from what it displays.

## Project Structure

```text
ha-weather-dashbaord/
├── hacs.json                              # tells HACS which file to install
├── images/                                # icon (SVG and PNG)
├── dashboards/weather-hub.yaml            # the dashboard (14 views)
├── dist/weather-hub-card.js               # hub card and lazy wrapper, no dependencies
├── packages/skywatch.yaml                 # nearest plane (third-party, MIT)
├── packages/weather_hub.yaml              # lightning rings and sunset estimate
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
| Sun & solar | Forecast.Solar, sun position, seasons, sunset estimate |
| Night sky | AstroWeather, Moon, Aurora, space weather, ISS, near-Earth objects, planets and deep-sky objects visible tonight, sky maps, sun and moon paths |
| Space | Astronomy Picture of the Day, Earth and Sun images, rocket launches, ISS map, solar activity, near-Earth objects, planet positions, satellites overhead |
| Solar system | Planetary Solar System card |
| Fishing | 7-day score for every fish and best hours, hour-by-hour chart for past and future days, weather, sun and moon times, score history, fishing alerts |
| Stations | Neighbourhood stations, barometer, lightning near home and by place, indoor climate, all service readings |
| Aviation | Flightradar24 cards, nearest plane, FAA delays |
| Coverage | Status of every integration and card |

## Added Sensors

| Card | Sensors | Where the data comes from |
|---|---|---|
| Skywatch | `sensor.nearest_plane`, `sensor.nearest_plane_route` | adsb.fi and adsbdb.com, no account needed |
| Sunset Predictor | `sensor.sunset_prediction` | Estimated here from your AstroWeather cloud forecast and weather entity |
| Lightning Detector | `sensor.current_ringset` | Blitzortung lightning network, see [Lightning](#lightning) |

- **Planes:** your home position is rounded to 0.1° (about 7 miles) before it is sent to adsb.fi. Distances are worked out locally from the exact position.
- **Sunset:** the score is a rule of thumb: mid and high cloud help, low cloud and rain hurt. It is not sunset-predictor.com's score, which needs an account with them.

### Lightning

1. If a DNS filter such as Pi-hole blocks `blitzortung.ha.sed.pl`, allow it.
2. Go to **Settings → Devices & services → Add integration → Blitzortung** and choose your home zone. You can add more places.

The rings always measure from home: a strike near another place counts only if it is within 60 miles of home, and one seen from two places counts once. **Lightning by place** under the card lists every place.

If the server cannot be reached, the card says it is waiting for data. `binary_sensor.lightning_server_reachable` checks the address, because a blocked one would otherwise look like "no lightning".

Strikes come from a volunteer network, not a sensor at home, and carry no strength, so the card's power reading is hidden. Do not rely on it for safety.

### Observation Planner

This card stays empty until you turn on the observing forecast under **Settings → Devices & services → Astronomy Space Suite → Configure → Observing conditions**. It is off by default. Turning it on makes the integration download an observing forecast for your location from Open-Meteo.

### Not set up

AccuWeather is disabled in Settings. Climate Advisor, NWS SPC Outlook, Weather.com, WeatherFlow Forecast and WeatherXM are installed but not set up. Once one is set up, the Coverage view counts its entities; add it to a view to see them.

## Why the tab should not freeze

Home Assistant sends every card an update whenever any entity changes, and this server has about 5,000 entities. Many radar, map and chart cards redrawing on one page is a likely cause of a frozen tab. That cause has not been measured here. The dashboard avoids it like this:

- Third-party cards sit inside `weather-hub-lazy`, which loads a card only when it is near the screen.
- Updates reach each wrapped card at most once every 5 seconds (longer for slow data).
- Cards marked `heavy` are removed 10 seconds after they scroll away, or after a minute in a hidden tab.
- A card that fails to load is retried once a minute, not on every update.
- The hub card redraws only when an entity it shows has changed.
- Content is spread over 14 views instead of one long page.

## On a phone

Every view fits a phone screen from 320 pixels wide without scrolling sideways. Wide tables scroll inside their own card, and the name column stays in place.

Radar, space station and sky dome maps stay still until you tap them, so a swipe scrolls the page. They lock again once they are off the screen.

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
| `min_height` | `120` | Space to reserve while the card loads, in pixels |
| `tap_to_use` | `false` | On touch screens, keep a map still until it is tapped, so it does not stop the page from scrolling. Text replaces the default "Tap to use the map" |
| `css` | none | Extra CSS added inside the card |

The BOM and Platinum cards expect one sensor per forecast day. With `forecast_entity`, the wrapper supplies them as `sensor.whub_fc_<icon|summary|high|low|pop|pos>_<0-7>` from a real forecast. They exist only inside that card and are never written to Home Assistant.

### `custom:weather-hub-card`

| `mode` | Shows |
|---|---|
| `hero` | Current conditions and alert status for each place |
| `compare` | Sources side by side with a range column |
| `entities` | Entity groups, chosen by `platform`, `include`, `exclude` and `within` |
| `fishing` | Fishing Assistant's 7-day scores by place, best fish first; scores of `good` (default 6) or more are outlined |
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

### Fishing hour by hour

Pick a place, a fish and a day. The arrows move one day, the date box jumps to any day, and the left and right arrow keys move by hour, on into the next day. Select an hour for its weather and what else counts.

- **Past:** from recorded hourly weather, as far back as Home Assistant has it (September 7, 2026 here). Hours without a recording show a dash.
- **Future:** about 6 days. Google covers the first 24 hours; after that the National Weather Service forecast leaves out cloud, rain amount and air pressure, so those are estimated and the chart says so.
- **UV and wind direction:** shown for this moment, under every hour, and for the hour you select. Arrows point the way the wind blows. Neither changes the score, because Fishing Assistant's formula does not use them.
- Hourly UV is forecast for the first 24 hours only. After that the chart gives the day's highest UV instead.
- **On a phone:** slide a finger across the chart to move through the hours; sliding up or down scrolls the page. UV numbers and wind arrows show for every other hour.
- A day when the recorded weather never changed (October 4, 2026 here) gets a warning: its sensors were probably stuck.
- Fishing Assistant publishes only daily averages. The chart repeats its formula for each hour, and the tests compare it with Fishing Assistant's own output. The weather comes from your own weather entities rather than Open-Meteo, so a day's hours may not average to exactly its daily score.
- Past scores are recalculated from what the weather was. They are not the forecast shown at the time.
- Every place uses the same weather entities. A spot far from home needs its own card with nearby ones.
- Nothing is sent to a new service. Sun and moon times are worked out in the browser.
- Fishing Assistant's formula could change in an update. The chart would need the same change.

```yaml
type: custom:weather-hub-fish-hourly
fish: walleye                  # shown first (Fishing Assistant's own name)
place: Home                    # shown first
good: 6                        # height of the dashed line
now: weather.home_2            # UV and wind at this moment
forecast: [weather.home_2, weather.home_airport]   # first one with a value for an hour wins
past:                          # sensors with long-term statistics; the first three are needed
  temperature: sensor.home_temperature_2
  wind: sensor.home_wind_speed_2
  cloud: sensor.home_cloud_coverage
  pressure: sensor.home_atmospheric_pressure
  precipitation: sensor.home_precipitation_intensity
  uv: sensor.home_uv_index_2
  wind_direction: sensor.openweathermap_wind_bearing   # degrees the wind comes from
```

## Deployment

```bash
scripts/deploy.sh
```

It connects to your server with your SSH key and needs passwordless `sudo` there. Home Assistant must run in Docker. Set the variables below, or keep them in `scripts/deploy.local`, which git ignores:

```bash
: "${HA_HOST:=user@homeassistant.local}"
: "${HA_CONFIG_DIR:=/path/to/ha-config}"
```

 It is safe to run again, and Home Assistant restarts when `configuration.yaml`, a package or the hub card has changed. A change to the dashboard YAML alone needs no restart.

| Variable | Meaning |
|---|---|
| `HA_HOST` | SSH target (required) |
| `HA_CONTAINER` | Docker container name (default `home-assistant`) |
| `HA_CONFIG_DIR` | Home Assistant config folder on the server (required) |
| `NO_RESTART=1` | Install, but leave the restart to you |

What it changes on the server:

- adds the card as `www/weather-hub/weather-hub-card.js`, plus `weather-hub.yaml` and the two files in `packages/`
- turns on packages in `configuration.yaml` and keeps the fast-changing plane and lightning sensors out of the history database
- downloads the Blitzortung integration v1.9.0 (checksum verified) if it is not installed; it does nothing until you add it
- copies the Platinum card's icons into the BOM card's folder, which ships without them (existing files are kept)
- adds the `weather-hub` dashboard to `configuration.yaml` and the card to `.storage/lovelace_resources`, each with a dated `.bak-…` copy first

If Home Assistant's own configuration check fails, the old `configuration.yaml` and packages are put back and nothing is restarted.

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
3. Delete `weather-hub.yaml`, `www/weather-hub/`, `packages/skywatch.yaml` and `packages/weather_hub.yaml` from the config folder. If you added Blitzortung, remove it in Settings first, then delete `custom_components/blitzortung/`.
4. Restart Home Assistant.

Your other dashboards, including the earlier Weather one, are not touched.

## Known Limits

These come from the third-party cards and integrations:

- **Fishing Assistant** uses air temperature in place of water temperature, so scores sit near 0 in a cold winter. They say nothing about ice fishing or ice safety. It downloads weather separately for every fish and some downloads time out; those fish show dashes until a later update (it tries every 30 minutes).
- **NASA Astronomy** gives planet rise, set and visibility times in UTC. One of its cards shows them as local time, so the dashboard hides them there; the full list on the Space view says they are UTC. The same card prints the home's coordinates, which are hidden too.
- **Lightning Detector** needs time texts Home Assistant has removed. The wrapper supplies them in English.
- **Simple Weather** crashes on current Home Assistant versions. The wrapper works around it. The card also labels pressure "hPa" whatever the unit, so pressure is left out.
- **UV Risk** downloads part of its code from unpkg.com, so it needs internet access.
- **Weather Radar** now needs an API key for its CARTO map styles. This dashboard uses the `Auto` style, which does not.
- **Barometric Pressure** mislabels units when left on `auto`, so the unit is set. It does its own sea-level correction, so it reads the station's absolute pressure.
