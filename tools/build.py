# Copyright (C) 2026 alanazi8. Licensed under GPL-3.0, see LICENSE.
"""Build the store packages: python tools/build.py

Writes dist/mediaspace-downloader-<version>-chrome.zip (Chrome, Brave, Edge)
and dist/mediaspace-downloader-<version>-firefox.zip. Only the files the
extension runs go in.
"""
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ICONS = ["icon16.png", "icon32.png", "icon48.png", "icon128.png"]
COMMON = ["popup.html", "popup.css", "popup.js", "kaltura.js", "segments.js", "background.js", "LICENSE", *ICONS]
CHROME = [*COMMON, "offscreen.html", "offscreen.js"]


def firefox_manifest(manifest):
    """Firefox runs the background code as a page, so it needs no offscreen document."""
    m = dict(manifest)
    del m["minimum_chrome_version"]
    m["permissions"] = [p for p in m["permissions"] if p != "offscreen"]
    m["background"] = {"scripts": ["kaltura.js", "segments.js", "background.js"]}
    m["browser_specific_settings"] = {
        "gecko": {
            "id": "mediaspace-downloader@alanazi8.github.io",
            "strict_min_version": "140.0",
            # The video's session key and address go to the video's own server.
            "data_collection_permissions": {"required": ["authenticationInfo", "websiteContent"]},
        }
    }
    return m


def write_zip(path, manifest, files):
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        entries = [("manifest.json", (json.dumps(manifest, indent=2) + "\n").encode())]
        entries += [(name, (ROOT / name).read_bytes()) for name in files]
        for name, data in entries:
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))  # fixed date: same input, same zip
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data)
    print(f"{path.relative_to(ROOT)}  {path.stat().st_size / 1024:.0f} KB")


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    dist = ROOT / "dist"
    dist.mkdir(exist_ok=True)
    base = f"mediaspace-downloader-{manifest['version']}"
    write_zip(dist / f"{base}-chrome.zip", manifest, CHROME)
    write_zip(dist / f"{base}-firefox.zip", firefox_manifest(manifest), COMMON)


if __name__ == "__main__":
    main()
