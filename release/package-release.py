#!/usr/bin/env python3
"""Package the curated Studio source build and optionally its private browser configuration."""

import argparse
import json
from pathlib import Path
import re
import zipfile


def browser_config(path):
    if not path.is_file() or path.is_symlink() or path.stat().st_size > 8192:
        raise ValueError("Expected a small Firebase browser configuration file.")
    try:
        config = json.loads(path.read_text(encoding="utf-8-sig"))
        if set(config) != {"firebase", "cloudModel", "recaptchaEnterpriseSiteKey"}:
            raise ValueError
        firebase = config["firebase"]
        if set(firebase) not in ({"apiKey", "projectId", "appId"}, {"apiKey", "projectId", "appId", "authDomain"}):
            raise ValueError
        project = firebase["projectId"]
        if not all(re.fullmatch(pattern, value) for pattern, value in (
            (r"[a-z][a-z0-9-]{4,28}[a-z0-9]", project),
            (r"AIza[0-9A-Za-z_-]{35}", firebase["apiKey"]),
            (r"1:[0-9]+:web:[0-9a-f]+", firebase["appId"]),
            (r"gemini-[0-9a-z.-]+", config["cloudModel"]),
            (r"6[0-9A-Za-z_-]{30,79}", config["recaptchaEnterpriseSiteKey"]),
        )):
            raise ValueError
        if "authDomain" in firebase and firebase["authDomain"] != f"{project}.firebaseapp.com":
            raise ValueError
    except (KeyError, TypeError, ValueError):
        raise ValueError("Only Firebase browser settings, the Gemini model and the reCAPTCHA site key are allowed.") from None
    return (json.dumps(config, indent=2, sort_keys=True) + "\n").encode("utf-8")


def package(source, destination, config=None):
    dist = source / "dist"
    entries = {name: (source / "release" / name).read_bytes() for name in
               ("Start-EscapeWorld.cmd", "start-escapeworld.py", "START-HERE.md")}
    for name in ("LICENSE", "THIRD-PARTY-NOTICES.txt"):
        entries[name] = (source / name).read_bytes()
    if not (dist / "index.html").is_file():
        raise ValueError("Run npm run build first.")
    for file in sorted(dist.rglob("*")):
        if file.is_dir():
            continue
        name = file.relative_to(dist).as_posix()
        bundled = re.fullmatch(r"assets/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(js|css|wasm)", name)
        hand = name in {"assets/generic-hand/" + part for part in ("left.glb", "right.glb", "LICENSE.md", "ASSET-SOURCE.md")}
        if file.is_symlink() or not (name == "index.html" or bundled or hand):
            raise ValueError("Review unexpected production file: " + name)
        entries["run/studio/" + name] = file.read_bytes()
    if config is not None:
        entries["run/studio/firebase-config.json"] = browser_config(config)
    with zipfile.ZipFile(destination, "w") as archive:
        for name, data in sorted(entries.items()):
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("output", type=Path)
    cli.add_argument("--firebase-web-config", type=Path, help="Include the project's browser settings in a private ZIP.")
    args = cli.parse_args()
    package(Path(__file__).resolve().parents[1], args.output, args.firebase_web_config)
