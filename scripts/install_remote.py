#!/usr/bin/env python3
"""Runs ON the Home Assistant host (as root), started by deploy.sh. Safe to run repeatedly.

usage: install_remote.py <unpacked project dir> <HA config dir> <container> <version>
Exit codes: 0 = installed, no restart needed; 10 = installed, restart needed; 1 = nothing was registered.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import uuid

CARD = "/local/weather-hub/weather-hub-card.js"
DASHBOARD = """    weather-hub:
      mode: yaml
      filename: weather-hub.yaml
      title: Weather Hub
      icon: mdi:weather-partly-cloudy
      show_in_sidebar: true
      require_admin: false
"""

# The BOM card loads /local/icons/weather_icons/{static,animated}/<name>.svg, which HACS does not
# install. The Platinum card ships equivalent artwork, so copies of that are put there instead.
ICONS = {
    "sunny-day": "clear-day", "sunny-night": "clear-night", "clear-day": "clear-day", "clear-night": "clear-night",
    "fair-day": "cloudy-1-day", "fair-night": "cloudy-1-night",
    "partly-cloudy-day": "cloudy-2-day", "partly-cloudy-night": "cloudy-2-night",
    "cloudy-day-1": "cloudy-1-day", "cloudy-night-1": "cloudy-1-night",
    "cloudy-day-3": "cloudy-3-day", "cloudy-night-3": "cloudy-3-night",
    "rain": "rainy-3", "rainy-6": "rainy-3", "rainy-7": "hail", "snow": "snowy-3",
    "thunder": "thunderstorms", "!!": "unknown",
    **{n: n for n in ("cloudy", "haze", "fog", "wind", "tornado", "rainy-1-day", "rainy-1-night", "rainy-2",
                      "rain-and-snow-mix", "rain-and-sleet-mix", "scattered-thunderstorms")},
}


def add_dashboard(text):
    """configuration.yaml text with our dashboard registered (unchanged when it already is)."""
    if re.search(r"^ {4}weather-hub:\s*$", text, re.M):
        return text
    found = re.search(r"^lovelace:[ \t]*\n(?:[ \t]*(?:#.*)?\n)*[ ]{2}dashboards:[ \t]*\n", text, re.M)
    if found:
        return text[:found.end()] + DASHBOARD + text[found.end():]
    if re.search(r"^lovelace:", text, re.M):
        raise ValueError("configuration.yaml has a lovelace: section in a layout this script does not know. "
                         "Add the dashboard by hand (see README).")
    return text.rstrip() + "\n\nlovelace:\n  dashboards:\n" + DASHBOARD


def add_resource(data, url):
    """Register or update our resource in the parsed .storage/lovelace_resources; True when changed."""
    items = data.setdefault("data", {}).setdefault("items", [])
    for item in items:
        if item.get("url", "").split("?")[0] == CARD:
            changed = item["url"] != url or item.get("type") != "module"
            item.update(url=url, type="module")
            return changed
    items.append({"id": uuid.uuid4().hex, "type": "module", "url": url})
    return True


def replace_file(path, text, stamp):
    """Back up, then swap in the new text in one step, keeping owner and mode."""
    shutil.copy2(path, f"{path}.bak-{stamp}")
    info = os.stat(path)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path))
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    os.chmod(tmp, info.st_mode & 0o7777)
    os.chown(tmp, info.st_uid, info.st_gid)
    os.replace(tmp, path)


def copy_icons(config):
    source = os.path.join(config, "www/community/platinum-weather-card")
    made = 0
    for folder, prefix in (("static", "s-"), ("animated", "a-")):
        target = os.path.join(config, "www/icons/weather_icons", folder)
        for name, origin in ICONS.items():
            src, dst = os.path.join(source, f"{prefix}{origin}.svg"), os.path.join(target, f"{name}.svg")
            if os.path.exists(src) and not os.path.exists(dst):  # never replaces the user's own icons
                os.makedirs(target, exist_ok=True)
                shutil.copyfile(src, dst)
                os.chmod(dst, 0o644)
                made += 1
    print(f"    BOM card icons: {made} added")


def check_config(container):
    run = subprocess.run(["docker", "exec", container, "python", "-m", "homeassistant", "--script", "check_config",
                          "--config", "/config"], capture_output=True, text=True, timeout=600)
    return run.returncode, (run.stdout + run.stderr).strip()


def main():
    project, config, container, version = sys.argv[1:5]
    stamp = time.strftime("%Y%m%d-%H%M%S")
    conf = os.path.join(config, "configuration.yaml")
    store = os.path.join(config, ".storage/lovelace_resources")

    target = os.path.join(config, "www/weather-hub")
    os.makedirs(target, exist_ok=True)
    for src, dst in ((os.path.join(project, "www/weather-hub/weather-hub-card.js"), os.path.join(target, "weather-hub-card.js")),
                     (os.path.join(project, "dashboards/weather-hub.yaml"), os.path.join(config, "weather-hub.yaml"))):
        shutil.copyfile(src, dst)
        os.chmod(dst, 0o644)
    copy_icons(config)

    restart = False
    with open(conf, encoding="utf-8") as f:
        before = f.read()
    after = add_dashboard(before)
    if after != before:
        replace_file(conf, after, stamp)
        print("    Dashboard added to configuration.yaml; checking the configuration (about a minute)")
        code, output = check_config(container)
        if code:
            shutil.copy2(f"{conf}.bak-{stamp}", conf)
            print("\n".join(output.splitlines()[-25:]))
            print("ERROR: the configuration check failed. configuration.yaml was restored and nothing was restarted.")
            return 1
        restart = True

    with open(store, encoding="utf-8") as f:
        data = json.load(f)
    if add_resource(data, f"{CARD}?v={version}"):
        replace_file(store, json.dumps(data, indent=2), stamp)
        print(f"    Card resource set to version {version}")
        restart = True
    return 10 if restart else 0


if __name__ == "__main__":
    sys.exit(main())
