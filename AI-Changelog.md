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
