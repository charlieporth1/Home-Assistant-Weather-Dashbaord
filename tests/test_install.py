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
