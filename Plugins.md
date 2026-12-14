# Supported Plugins

Every weather, sky and flight plugin that Weather Hub is set up for, as installed on the author's server on 2026-12-14 (Home Assistant 2026.12.0). The **Coverage** view in the dashboard shows their live status.

| | Count |
|---|---|
| Integrations on the dashboard | 32 |
| Integrations recognised but not active | 6 |
| Cards on the dashboard | 46 |
| Cards waiting for a sensor | 1 |

## Integrations

"Built in" ships with Home Assistant. "Custom" is installed separately, for example through HACS.

| Integration | Domain | Source | Shown in |
|---|---|---|---|
| AirVisual | `airvisual` | [Built in](https://www.home-assistant.io/integrations/airvisual/) | Air & UV |
| Ambient Weather Network | `ambient_network` | [Built in](https://www.home-assistant.io/integrations/ambient_network/) | Stations |
| AstroWeather | `astroweather` | [Custom](https://github.com/mawinkler/astroweather) | Night sky |
| Aurora | `aurora` | [Built in](https://www.home-assistant.io/integrations/aurora/) | Night sky |
| Blitzortung | `blitzortung` | [Custom](https://github.com/mrk-its/homeassistant-blitzortung) | Stations |
| Electricity Maps | `co2signal` | [Built in](https://www.home-assistant.io/integrations/co2signal/) | Air & UV |
| FAA Delays | `faa_delays` | [Built in](https://www.home-assistant.io/integrations/faa_delays/) | Aviation |
| Fishing Assistant | `fishing_assistant` | [Custom](https://github.com/bairnhard/fishing_assistant) | Fishing |
| Flightradar24 | `flightradar24` | [Custom](https://github.com/AlexandrErohin/home-assistant-flightradar24) | Aviation |
| Forecast.Solar | `forecast_solar` | [Built in](https://www.home-assistant.io/integrations/forecast_solar/) | Sun & solar |
| GDACS | `gdacs` | [Built in](https://www.home-assistant.io/integrations/gdacs/) | Alerts |
| Google Air Quality | `google_air_quality` | [Built in](https://www.home-assistant.io/integrations/google_air_quality/) | Air & UV |
| Google AQI | `google_aqi` | [Custom](https://github.com/bairnhard/home-assistant-google-aqi) | Air & UV |
| Google Weather | `google_weather` | [Built in](https://www.home-assistant.io/integrations/google_weather/) | Overview, Forecasts |
| Humidity Intelligence | `humidity_intelligence` | [Custom](https://github.com/senyo888/Humidity-Intelligence) | Stations |
| ISS | `iss` | [Built in](https://www.home-assistant.io/integrations/iss/) | Night sky |
| Lunar Phase | `lunar_phase` | [Custom](https://github.com/ngocjohn/lunar-phase) | Night sky |
| Moon | `moon` | [Built in](https://www.home-assistant.io/integrations/moon/) | Night sky |
| NASA Astronomy | `nasa_astronomy` | [Custom](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | Night sky, Space |
| National Weather Service | `nws` | [Built in](https://www.home-assistant.io/integrations/nws/) | Overview, Forecasts |
| NEO Watcher | `neo_watcher` | [Custom](https://github.com/danq8/neo_watcher) | Night sky |
| NOAA Space Weather | `noaa_space_weather` | [Custom](https://github.com/tcarwash/home-assistant_noaa-space-weather) | Night sky |
| NWS Alerts | `nws_alerts` | [Custom](https://github.com/finity69x2/nws_alerts) | Alerts |
| OpenUV | `openuv` | [Built in](https://www.home-assistant.io/integrations/openuv/) | Air & UV |
| OpenWeatherMap | `openweathermap` | [Built in](https://www.home-assistant.io/integrations/openweathermap/) | Overview, Forecasts |
| Satellite Tracker | `satellitetracker` | [Custom](https://github.com/djtimca/hasatellitetracker) | Space |
| Season | `season` | [Built in](https://www.home-assistant.io/integrations/season/) | Sun & solar |
| Solstice Season | `solstice_season` | [Custom](https://github.com/moerk-o/ha-solstice_season) | Sun & solar |
| Sun | `sun` | [Built in](https://www.home-assistant.io/integrations/sun/) | Sun & solar |
| Sunlight Intensity | `sunlight_intensity` | [Custom](https://github.com/urbanframe/sunlight-intensity) | Sun & solar |
| Weather Alerts | `weatheralerts` | [Custom](https://github.com/custom-components/weatheralerts) | Alerts |
| Windy Webcams | `windy_webcams` | [Custom](https://github.com/earendil06/Windy-Webcams) | Radar & webcams |

Flightradar24 and OpenUV were only partly reporting when this list was made.

### Recognised but not active

These provide no data yet. Once one is set up, Coverage counts its entities, but it still has to be added to a view.

| Integration | Domain | Source | Status |
|---|---|---|---|
| AccuWeather | `accuweather` | [Built in](https://www.home-assistant.io/integrations/accuweather/) | Disabled in Settings |
| Climate Advisor | `climate_advisor` | [Custom](https://github.com/gunkl/ClimateAdvisor) | Installed but not set up |
| NWS SPC Outlook | `nws_spc_outlook` | [Custom](https://github.com/sedward5/nws_spc_outlook) | Installed but not set up |
| Weather.com | `weatherdotcom` | [Custom](https://github.com/jaydeethree/Home-Assistant-weatherdotcom) | Installed but not set up |
| WeatherFlow Forecast | `weatherflow_forecast` | [Custom](https://github.com/briis/weatherflow_forecast) | Installed but not set up |
| WeatherXM | `weatherxm` | [Custom](https://github.com/elboletaire/ha-weatherxm) | Installed but not set up |

## Cards

| Card | Type | Shown in |
|---|---|---|
| [Air Visual](https://github.com/dnguyen800/air-visual-card) | `custom:air-visual-card` | Air & UV |
| [AlertTicker](https://github.com/djdevil/AlertTicker-Card) | `custom:alert-ticker-card` | Overview |
| [Astronomy: Deep Sky Tonight](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:dso-tonight-table-card` | Night sky |
| [Astronomy: Earth Observation](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:earth-observation-card` | Space |
| [Astronomy: Horizon](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:astro-horizon-card` | Night sky |
| [Astronomy: Horizon Panorama](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:dso-panorama-card` | Night sky |
| [Astronomy: ISS Tracker](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:iss-tracker-card` | Space |
| [Astronomy: Lunar](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:astro-lunar-card` | Night sky |
| [Astronomy: NEO Threat](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:neo-threat-card` | Space |
| [Astronomy: Night Sky Highlights](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:night-sky-highlights-card` | Night sky |
| [Astronomy: Night Sky Highlights 2](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:night-sky-highlights-2-card` | Night sky |
| [Astronomy: Picture of the Day](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:apod-card` | Space |
| [Astronomy: Rocket Launch](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:rocket-launch-card` | Space |
| [Astronomy: Sky Dome](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:dso-dome-card` | Night sky |
| [Astronomy: Sky Map](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:dso-yard-map-card` | Night sky |
| [Astronomy: Solar Activity](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:solar-activity-card` | Space |
| [Astronomy: Solar System](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:solar-system-card` | Space |
| [AstroWeather](https://github.com/mawinkler/astroweather-card) | `custom:astroweather-card` | Night sky |
| [Aurora Weather](https://github.com/Nordranei/Aurora-Weather-Card) | `custom:aurora-weather-card` | Night sky |
| [Barometric Pressure](https://github.com/VitisEK/barometric-pressure-card) | `custom:barometric-pressure-card` | Stations |
| [BOM Weather](https://github.com/DavidFW1960/bom-weather-card) | `custom:bom-weather-card` | Weather cards |
| [Flightradar Flight](https://github.com/plckr/flightradar-flight-card) | `custom:flightradar-flight-card` | Aviation |
| [Flightradar24](https://github.com/AlexandrErohin/home-assistant-flightradar24) | `custom:flightradar24-card` | Aviation |
| [Flightradar24 Radar](https://github.com/Springvar/home-assistant-flightradar24-card) | `custom:flightradar24-radar-card` | Aviation |
| [Flightradar24 Tracking](https://github.com/AlexandrErohin/home-assistant-flightradar24) | `custom:flightradar24-tracking-card` | Aviation |
| [Hourly Weather](https://github.com/decompil3d/lovelace-hourly-weather) | `custom:hourly-weather` | Overview |
| [Lightning Detector](https://github.com/ironsheep/lovelace-lightning-detector-card) | `custom:lightning-detector-card` | Stations |
| [Lunar Phase](https://github.com/ngocjohn/lunar-phase-card) | `custom:lunar-phase-card` | Night sky |
| [Mini Graph](https://github.com/kalkih/mini-graph-card) | `custom:mini-graph-card` | Air & UV, Stations |
| [NWS Alert](https://github.com/sxdjt/ha-nws-alert-card) | `custom:nws-alert-card` | Alerts |
| [Planetary Solar System](https://github.com/marcintk/ha-planetary-solar-system-card) | `custom:ha-planetary-solar-system-card` | Solar system |
| [Platinum Weather](https://github.com/Makin-Things/platinum-weather-card) | `custom:platinum-weather-card` | Weather cards |
| [PV Forecast](https://github.com/dropqube/pv-forecast-card) | `custom:clock-pv-forecast-card` | Sun & solar |
| [Simple Weather](https://github.com/kalkih/simple-weather-card) | `custom:simple-weather-card` | Forecasts |
| [Skywatch](https://github.com/0xwilko/skywatch-card) | `custom:skywatch-card` | Aviation |
| [Sunset Predictor](https://github.com/mishasyrbu/sunset-predictor-card) | `custom:sunset-predictor-card` | Sun & solar |
| [Temperature Heatmap](https://github.com/zanac/temperature-heatmap-card) | `custom:temperature-heatmap-card` | Weather cards |
| [UV Risk](https://github.com/VitisEK/uv-risk-card) | `custom:uv-risk-card` | Air & UV |
| [Weather](https://github.com/bramkragten/weather-card) | `custom:weather-card` | Forecasts |
| [Weather Alerts](https://github.com/custom-components/weatheralerts) | `custom:weatheralerts-alert-card` | Alerts |
| [Weather Chart](https://github.com/mlamberts78/weather-chart-card) | `custom:weather-chart-card` | Forecasts |
| [Weather Conditions](https://github.com/r-renato/ha-card-weather-conditions) | `custom:ha-card-weather-conditions` | Weather cards |
| [Weather Forecast](https://github.com/troinine/ha-weather-forecast-card) | `custom:weather-forecast-card` | Forecasts |
| [Weather Radar](https://github.com/jpettitt/weather-radar-card) | `custom:weather-radar-card` | Overview, Radar & webcams |
| [Weather Station](https://github.com/chriguschneider/weather-station-card) | `custom:weather-station-card` | Weather cards |
| [World Time](https://github.com/korova-sq/world-time-card) | `custom:world-time-card` | Weather cards |

The Flightradar24, Flightradar24 Tracking and Weather Alerts cards come with their integrations, so they need no separate install.

The 16 Astronomy cards are one download, Astronomy Cards. They read the NASA Astronomy integration, which Home Assistant lists as Astronomy Space Suite.

Skywatch, Sunset Predictor and Lightning Detector read sensors from this project's `packages/` folder. The sunset score is a local estimate, not sunset-predictor.com's.

### Waiting for a sensor

The sensor appears once **Observing** is turned on in the NASA Astronomy integration. See [README](README.md#observation-planner).

| Card | Type | Needs | Shown in |
|---|---|---|---|
| [Astronomy: Observation Planner](https://github.com/snfx-johaver/home-assistant-astronomy-suite) | `custom:observation-planner-card` | `sensor.astronomy_space_suite_observing_score` | Night sky |

## Adding another plugin

1. **Integration:** add a group with its domain to an `entities` card in `dashboards/weather-hub.yaml`. Its entities are found automatically.
2. **Card:** wrap it in `custom:weather-hub-lazy` (see [README](README.md#card-configuration)).
3. Add a line for it to the Coverage view at the end of the same file, and to this list.
4. Run `scripts/deploy.sh`.

```yaml
# a new integration
- {name: My Service, platform: my_service}

# a new card
- type: custom:weather-hub-lazy
  card: {type: custom:my-weather-card, entity: weather.openweathermap}
```
