#!/usr/bin/env python3
"""Runs ON the Home Assistant host (as root), started by deploy.sh. Safe to run repeatedly.

usage: install_remote.py <unpacked project dir> <HA config dir> <container> <version>
Exit codes: 0 = installed, no restart needed; 10 = installed, restart needed; 1 = nothing was registered.
"""
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import uuid
import zipfile

CARD = "/local/weather-hub/weather-hub-card.js"
DASHBOARD = """    weather-hub:
      mode: yaml
      filename: weather-hub.yaml
      title: Weather Hub
      icon: mdi:weather-partly-cloudy
      show_in_sidebar: true
      require_admin: false
"""

PACKAGES = "  packages: !include_dir_named packages\n"

# Entities that change every few seconds or minutes and whose history nothing uses.
NOT_RECORDED = ("sensor.nearest_plane*", "sensor.current_ringset", "geo_location.lightning_strike_*")

# Source of the lightning strikes; a fixed release, checked against its SHA-256.
BLITZORTUNG = ("https://github.com/mrk-its/homeassistant-blitzortung/releases/download/v1.9.0/blitzortung.zip",
               "a21b24b3cc22d36027673fdd92731c8c439aa7d1a5f695353312dbef15aaa049")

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


def add_packages(text):
    """configuration.yaml text that loads the packages folder (unchanged when it already does)."""
    if re.search(r"^ +packages: *!include_dir_(merge_)?named +packages/? *$", text, re.M):
        return text
    if re.search(r"^ {2}packages:", text, re.M):
        raise ValueError("configuration.yaml already loads packages another way. Copy the files in packages/ there by hand.")
    found = re.search(r"^homeassistant:[ \t]*(?:#.*)?\n", text, re.M)
    if found:
        return text[:found.end()] + PACKAGES + text[found.end():]
    if re.search(r"^homeassistant:", text, re.M):
        raise ValueError("configuration.yaml has a homeassistant: section in a layout this script does not know. "
                         "Add the packages line by hand (see README).")
    return text.rstrip() + "\n\nhomeassistant:\n" + PACKAGES


def add_exclusions(text):
    """Keep NOT_RECORDED out of the database, by extending an existing recorder exclude list."""
    found = re.search(r"^recorder:[ \t]*\n(?:(?:[ \t#].*)?\n)*?[ ]{2}exclude:[ \t]*\n(?:(?:[ ]{3,}.*|[ \t]*#.*|[ \t]*)\n)*?[ ]{4}entity_globs:[ \t]*\n", text, re.M)
    if not found:
        print("    NOTE: no recorder exclude list found; see README to keep fast-changing sensors out of the database")
        return text
    new = "".join(f"      - {glob}\n" for glob in NOT_RECORDED if f"- {glob}\n" not in text)
    return text[:found.end()] + new + text[found.end():]


def copy_packages(project, config, stamp):
    """Copy packages/*.yaml; returns [(path, backup or None)] for the files that changed."""
    target = os.path.join(config, "packages")
    os.makedirs(target, exist_ok=True)
    changed = []
    for name in sorted(os.listdir(os.path.join(project, "packages"))):
        src, dst = os.path.join(project, "packages", name), os.path.join(target, name)
        if not name.endswith(".yaml") or name.startswith("."):
            continue
        backup = None
        if os.path.exists(dst):
            if open(src, "rb").read() == open(dst, "rb").read():
                continue
            backup = f"{dst}.bak-{stamp}"
            shutil.copy2(dst, backup)
        shutil.copyfile(src, dst)
        os.chmod(dst, 0o644)
        changed.append((dst, backup))
    return changed


def install_blitzortung(config):
    """Download the integration unless some version is already there; True when it was added."""
    target = os.path.join(config, "custom_components/blitzortung")
    if os.path.exists(target):
        return False
    url, digest = BLITZORTUNG
    with urllib.request.urlopen(url, timeout=60) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("The Blitzortung download does not match its expected checksum; it was not installed.")
    with tempfile.TemporaryDirectory(dir=os.path.dirname(target)) as tmp:
        zipfile.ZipFile(io.BytesIO(data)).extractall(os.path.join(tmp, "blitzortung"))
        os.rename(os.path.join(tmp, "blitzortung"), target)
    print("    Blitzortung integration files added")
    return True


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
    dash = os.path.join(project, "dashboards/weather-hub.local.yaml")  # the owner's own dashboard, else the example
    if not os.path.exists(dash):
        dash = os.path.join(project, "dashboards/weather-hub.yaml")
    os.makedirs(target, exist_ok=True)
    for src, dst in ((os.path.join(project, "dist/weather-hub-card.js"), os.path.join(target, "weather-hub-card.js")),
                     (dash, os.path.join(config, "weather-hub.yaml"))):
        shutil.copyfile(src, dst)
        os.chmod(dst, 0o644)
    copy_icons(config)

    restart = install_blitzortung(config)
    with open(conf, encoding="utf-8") as f:
        before = f.read()
    after = add_exclusions(add_packages(add_dashboard(before)))
    packages = copy_packages(project, config, stamp)
    if after != before or packages:
        if after != before:
            replace_file(conf, after, stamp)
        print("    Configuration changed; checking the configuration (about a minute)")
        code, output = check_config(container)
        if code:
            if after != before:
                shutil.copy2(f"{conf}.bak-{stamp}", conf)
            for path, backup in packages:
                if backup:
                    shutil.copy2(backup, path)
                else:
                    os.remove(path)
            print("\n".join(output.splitlines()[-25:]))
            print("ERROR: the configuration check failed. The previous configuration was restored and nothing was restarted.")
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
