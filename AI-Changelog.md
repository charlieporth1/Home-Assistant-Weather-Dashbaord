# AI Changelog

Changes made to this project with AI assistance (Claude Code).

## 1.0.0 (2026-12-13): Weather Hub dashboard, deployed to the server

**Request:** Make a custom Home Assistant dashboard in this directory that connects and displays all currently installed weather plugins, cards and Home Assistant items, with a `README.md` and `AI-Changelog.md`, and deploy it on the server to test.

- **Discovery:**
  - Listed the installed weather integrations, cards and entities on the server (Home Assistant 2026.12.0): 29 integrations with data, 1 disabled, 7 installed but not set up, and 30 cards.
- **Dashboard (`dashboards/weather-hub.yaml`):**
  - 12 views covering all of them, plus a Coverage view that shows the state of each.
  - Three cards have no sensor to read yet (Lightning Detector, Sunset Predictor, Skywatch). They show what they need.
- **Card (`www/weather-hub/weather-hub-card.js`):**
  - `weather-hub-card`: current conditions, source comparison, automatic entity lists, webcam tiles and coverage.
  - `weather-hub-lazy`: loads other cards only near the screen, limits how often they update, and removes heavy ones when out of sight. This is meant to prevent tab freezing; the cause of earlier freezes was not measured.
  - Supplies per-day forecast sensors to the BOM and Platinum cards, which still expect them.
  - Works around a Simple Weather crash on current Home Assistant versions.
  - Removes home coordinates from displayed names, and shows a dead alert feed as "no data".
- **Deployment (`scripts/`):**
  - Repeatable install with backups, a configuration check before any restart, and automatic restore if the check fails.
- **Testing:**
  - 11 card tests and the installer tests pass.
  - All 12 views were rendered in a local Home Assistant of the same version using a copy of the real states. Fixed from that: barometer units and double sea-level correction, unrounded values, identical sensor names, BOM layout, and a cramped Coverage table.
  - Deployed on 2026-12-13. Configuration check passed, the card and dashboard return HTTP 200, and the weather entities report after the restart. The live dashboard was not viewed while signed in.

## Documentation (2026-12-13): supported plugin list

**Request:** Create a `Plugins.md` file with a supported plugin list.

- Added `Plugins.md`: integrations and cards with their domain or card type, source link, dashboard view and status. Linked from the README.
- Found one installed card the dashboard does not use, `flightradar24-tracking-card`, and listed it as not added.

## Dashboard update (2026-12-13): Flightradar24 tracking card

**Request:** Add the missing Flightradar24 tracking card to the Aviation view and redeploy.

- Added `flightradar24-tracking-card` to the Aviation and Coverage views; the dashboard now has 31 cards. Updated `README.md` and `Plugins.md`.
- It follows flights you choose to track in the Flightradar24 integration, and shows "No tracked flights" until there is one.
- **Testing:** rendered locally with no flights and with a made-up sample flight. Card and installer tests pass.

## 1.1.0 (2026-12-13): sensors for the three waiting cards

**Request:** Set up the missing sensors for the Lightning Detector, Skywatch and Sunset Predictor cards.

- **Skywatch:** added the card author's sensor package (`packages/skywatch.yaml`). The one change: home position is rounded to 0.1° before it is sent.
- **Sunset Predictor:** added a local estimate from existing forecasts, because the original service needs an account.
- **Lightning Detector:** added ring counts built from Blitzortung strikes, and the Blitzortung files. Still to do by the user: allow `blitzortung.ha.sed.pl` in Pi-hole and add the integration. A reachability check prevents a false "no lightning".
- **Card wrapper:** new `css` option, `unavailable` sensors count as missing, and time texts Home Assistant removed are supplied. The barometer gauge now fits narrow cards.
- **Installer:** copies packages, adds history exclusions, and restores both if the configuration check fails.
- **Testing:** card and installer tests pass. Planes were checked with live data, the sunset estimate with made-up clouds, and lightning with simulated strikes only.
- **Fixed after the first deploy:** rounding the home position failed while Home Assistant was still starting, which stopped the Skywatch sensors from loading. No other sensors on the server use that component.

## 1.2.0 (2026-12-13): Fishing view

**Request:** Add a fishing score page with everything related to fishing.

- Added a Fishing view: 7-day scores and best hours for all 35 fish sensors, current weather and forecast, weather alerts, sun and moon times, air pressure, 90-day score history, and the existing fishing alert automations. Fishing scores moved here from Stations.
- New `fishing` mode in the hub card. A failed forecast download shows as no data instead of a score of 0, and a place in a far-off time zone gets a warning.
- One fishing spot was set to a longitude in China (missing minus sign). With approval, corrected its longitude, time zone and elevation in Fishing Assistant on the server; all 19 fish now have local forecasts.
- **Testing:** card tests pass. Rendered locally at desktop and phone widths with made-up scores.
- With approval, fixed the "Next 3 Day" and "Next 4 Day" fishing alerts in the server's `automations.yaml`: both checked smallmouth bass on day 5. They take effect after automations are reloaded or Home Assistant restarts.
- With approval, allowed `blitzortung.ha.sed.pl` in Pi-hole on the server. The rule blocking other `.pl` addresses is unchanged. Blitzortung still has to be added in Home Assistant.

## 1.3.0 (2026-12-13): Hourly fishing chart

**Request:** An hourly chart for both fishing dashboards that can go into the future and the past; deploy both to the server.

- New card `custom:weather-hub-fish-hourly` on the Fishing page. The same chart is in the standalone Fish Dashboard (`../ha-fish-dashboard`).
- The hourly fishing chart: choose a place, fish and day; step by day or hour, or jump to a date. The past uses recorded weather, the future about 6 days of forecasts.
- Repeats Fishing Assistant's hourly formula, which it uses but does not publish. Nothing is sent to a new service.
- **Testing:** hourly scores, sun and moon events match the output of Fishing Assistant's own code for 16 days of made-up weather (`tests/fishing_assistant_hours.json`). Rendered in a local Home Assistant at desktop and phone widths with a copy of the recorded weather and made-up forecasts. Fixed from that: coordinates in the weather service's entity name reached the chart's note, and the highest bar was drawn too short.
- **Deployed** to the server on 2026-12-13 with one restart for both dashboards; configuration check passed. The live page was not viewed while signed in.

## 1.4.0 (2026-12-13): UV and wind direction on the Fishing page

**Request:** Add UV indicators and wind direction to both fishing dashboards.

- The hourly chart shows UV and wind for this moment, a UV row and a wind arrow row under the hours, and both in the selected hour's details. They do not change the score.
- Past values come from recorded UV (Google) and wind direction (OpenWeatherMap). The forecast has hourly UV for 24 hours, then only each day's highest; wind direction covers the whole forecast.
- A day whose recorded weather never changed now gets a warning. October 4, 2026 is one.
- Wrote out the second weather alerts card in the dashboard file, which stops two duplicate key warnings in the Home Assistant log.
- **Testing:** card and installer tests pass. Rendered in a local Home Assistant at desktop and phone widths, light and dark, with a copy of the recorded weather and made-up forecasts.
- **Deployed** to the server on 2026-12-13 with one restart for both dashboards. The live page was not viewed while signed in.

## 1.5.0 (2026-12-14): Blitzortung, NASA Astronomy, Satellite Tracker and Astronomy Cards

**Request:** Add the additional plugins that were installed.

- New **Space** view: picture of the day, Earth and Sun images, rocket launches, ISS map, solar activity, near-Earth objects, planet positions and satellites overhead.
- **Night sky** gained what is visible tonight, deep-sky objects, sky maps, and sun and moon paths. **Stations** gained lightning by place.
- All 16 Astronomy cards are placed. Observation Planner waits until the observing forecast is turned on in the integration.
- **Lightning fix:** Blitzortung now watches several places, and each strike reports its distance from the place that saw it. The rings used that number, so a strike far away could have appeared overhead at home. They now measure from home and count each strike once.
- One astronomy card printed the home's coordinates and showed UTC times as local. Both are hidden. The wrapper's `css` option now also works on cards that rebuild themselves on every update.
- Coverage and Plugins.md list the new integrations and cards.
- **Testing:** card and installer tests pass. Rendered in a local Home Assistant at desktop and phone widths with a copy of the server's readings. Lightning was tested with simulated strikes only.
- **Deployed** to the server on 2026-12-14 with one restart. The live page was not viewed while signed in.

## 1.6.0 (2026-12-14): Works on phones

**Request:** Make both dashboards work on mobile.

- No view scrolls sideways any more. Forecasts, Weather cards and, on the smallest phones, Air & UV did.
- Radar, space station and sky dome maps stay still until tapped, so they no longer trap a finger that is scrolling the page (new `tap_to_use` option).
- **Fishing:** all 7 days fit on the screen. Sliding a finger across the hourly chart picks the hour.
- Larger buttons for fingers: scores, readings, alerts, dates and the solar system controls.
- Coverage fits without cutting off columns, webcams are two to a row, and the Overview radar is shorter on small screens.
- The wrapper gives back reserved space once a card has loaded, which removes the gaps under short cards. This applies on desktop too.
- **Testing:** card and installer tests pass. In a local Home Assistant, all 14 views were checked at 375 pixels, with checks at 320 and 430, sideways and desktop widths. Scrolling, sliding and tapping were tested with simulated touches in Chrome, not on a real phone.
- **Deployed** to the server on 2026-12-14 with one restart for both dashboards. The live page was not viewed while signed in.

## 1.7.0 (2026-12-14): Icon and HACS support

**Request:** Give both plugins an icon, and publish both to HACS.

- New icon in `images/` (SVG and PNG), shown in the README. HACS has no icon setting for dashboard cards, so its list keeps a standard one.
- Installable with HACS as a custom repository: `hacs.json`, and the card moved from `www/` to `dist/`. Its address on a server set up with the deploy script is unchanged.
- All three cards now start with a working setup when added from the card picker.
- `scripts/deploy.sh` no longer contains a server address. It reads `HA_HOST` and `HA_CONFIG_DIR`, or `scripts/deploy.local`, which git ignores.
- GitHub runs HACS validation and the tests on every push.
- **Testing:** card and installer tests pass. The deploy script was run against a stand-in server folder, not the real server.
- **Not deployed** to the server: nothing on the dashboard itself changed.
- **Later the same day:** replaced place, county, station and webcam names in the published files with placeholders. The real dashboard is now `dashboards/weather-hub.local.yaml`, which git ignores and `scripts/deploy.sh` uses when present.
