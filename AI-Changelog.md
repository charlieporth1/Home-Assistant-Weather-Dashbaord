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
- Found that One fishing spot is set to a longitude in China (missing minus sign). Not changed.
- **Testing:** card tests pass. Rendered locally at desktop and phone widths with made-up scores.
