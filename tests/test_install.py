"""python3 tests/test_install.py : the parts of the installer that edit Home Assistant's files."""
import os
import sys
import tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
import install_remote as ir  # noqa: E402

existing = "default_config:\n\nlovelace:\n  dashboards:\n    other-dash:\n      mode: yaml\n\nfoo: !include foo.yaml\n"
once = ir.add_dashboard(existing)
assert once.index("    weather-hub:") < once.index("    other-dash:") < once.index("foo: !include")
assert once.replace(ir.DASHBOARD, "") == existing, "nothing else may change"
assert ir.add_dashboard(once) == once, "second run is a no-op"

fresh = ir.add_dashboard("default_config:\n")
assert fresh.endswith("lovelace:\n  dashboards:\n" + ir.DASHBOARD)

try:
    ir.add_dashboard("lovelace: !include lovelace.yaml\n")
    raise AssertionError("an unknown layout must be refused, not duplicated")
except ValueError:
    pass

pack = "homeassistant:\n" + ir.PACKAGES
assert ir.add_packages("a: 1\n") == "a: 1\n\n" + pack
assert ir.add_packages(ir.add_packages("a: 1\n")) == ir.add_packages("a: 1\n")
assert ir.add_packages("homeassistant:\n  name: X\n") == pack + "  name: X\n"
assert ir.add_packages("#homeassistant:\na: 1\n").endswith(pack), "a commented-out section does not count"
for odd in ("homeassistant: !include x.yaml\n", "homeassistant:\n  packages: !include_dir_named other\n"):
    try:
        ir.add_packages(odd)
        raise AssertionError("an unknown layout must be refused")
    except ValueError:
        pass

rec = "recorder:\n  purge_keep_days: 5 # x\n  exclude:\n    domains:\n      - button\n    entity_globs:\n      # note\n      - sensor.a*\n\nfoo:\n"
new = ir.add_exclusions(rec)
assert new.replace("".join(f"      - {g}\n" for g in ir.NOT_RECORDED), "") == rec and new != rec
assert ir.add_exclusions(new) == new
other = "recorder:\n  purge_keep_days: 5\nlogbook:\n  exclude:\n    entity_globs:\n      - sensor.a*\n"
assert ir.add_exclusions(other) == other, "only the recorder's own list may change"

with tempfile.TemporaryDirectory() as tmp:
    project = os.path.join(tmp, "project")
    os.makedirs(os.path.join(project, "packages"))
    source = os.path.join(project, "packages/a.yaml")
    open(source, "w").write("one")
    dst = os.path.join(tmp, "packages/a.yaml")
    assert ir.copy_packages(project, tmp, "1") == [(dst, None)]
    assert ir.copy_packages(project, tmp, "2") == []
    open(source, "w").write("two")
    assert ir.copy_packages(project, tmp, "3") == [(dst, dst + ".bak-3")]
    assert open(dst + ".bak-3").read() == "one" and open(dst).read() == "two"

data = {"data": {"items": [{"id": "a", "type": "module", "url": "/local/x.js"}]}}
assert ir.add_resource(data, ir.CARD + "?v=1") is True
assert ir.add_resource(data, ir.CARD + "?v=1") is False
assert ir.add_resource(data, ir.CARD + "?v=2") is True
assert [i["url"] for i in data["data"]["items"]] == ["/local/x.js", ir.CARD + "?v=2"]

with tempfile.TemporaryDirectory() as tmp:
    plat = os.path.join(tmp, "www/community/platinum-weather-card")
    own = os.path.join(tmp, "www/icons/weather_icons/static")
    os.makedirs(plat)
    os.makedirs(own)
    for prefix in "sa":
        for origin in set(ir.ICONS.values()):
            open(os.path.join(plat, f"{prefix}-{origin}.svg"), "w").write(origin)
    open(os.path.join(own, "rain.svg"), "w").write("mine")
    ir.copy_icons(tmp)
    assert open(os.path.join(own, "rain.svg")).read() == "mine", "existing icons are kept"
    assert open(os.path.join(own, "thunder.svg")).read() == "thunderstorms"
    assert len(os.listdir(os.path.join(own, "../animated"))) == len(ir.ICONS)

print("installer tests passed")
