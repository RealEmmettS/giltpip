#!/usr/bin/env python3
"""Find a Gemini API key in this environment without ever printing it.

Usage:
    python find_key.py                    # look, then confirm the key with a free call
    python find_key.py --no-validate      # look only, no network
    python find_key.py --dotenv .env      # also read one named file (opt-in)

Prints one JSON object. The key value is never printed, logged or written.
Each candidate is identified by where it came from, its length and a short
SHA-256 fingerprint, so two keys can be told apart without revealing either.

Where it looks, in order:
  1. Process environment: GEMINI_API_KEY, then GOOGLE_API_KEY.
  2. Windows only: the user and machine environment in the registry, which
     holds variables set after this shell was started.
  3. Files named with --dotenv. Nothing is read unless you name it.
  4. The official `gemini-api` CLI, if installed: reports only whether it is
     on PATH and whether `gemini-api whoami` exits cleanly. Its stored key
     (OS keychain) is not readable from here; use the CLI itself for calls.

Exit codes:
  0  a usable key was found (confirmed, or present and not checked)
  1  no key found
  2  every key found was rejected by the API

Source for variable names and precedence: https://aistudio.google.com/docs/api-key
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request

ENV_NAMES = ("GEMINI_API_KEY", "GOOGLE_API_KEY")
API_ROOT = "https://generativelanguage.googleapis.com/v1beta"
DEFAULT_MODEL = "gemini-nano-banana-3"
KEYS_PAGE = "https://aistudio.google.com/api-keys"


def _clean(value):
    """Strip whitespace and one pair of surrounding quotes. Empty means absent."""
    if value is None:
        return None
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        value = value[1:-1].strip()
    return value or None


def fingerprint(key):
    return {
        "length": len(key),
        "sha256_8": hashlib.sha256(key.encode("utf-8")).hexdigest()[:8],
    }


def from_process_env():
    found = []
    for name in ENV_NAMES:
        key = _clean(os.environ.get(name))
        if key:
            found.append((f"env:{name}", key))
    return found


def from_windows_registry():
    """Variables saved in Windows but not yet loaded into this process."""
    if os.name != "nt":
        return []
    try:
        import winreg
    except ImportError:
        return []
    places = (
        ("winreg:HKCU", winreg.HKEY_CURRENT_USER, r"Environment"),
        (
            "winreg:HKLM",
            winreg.HKEY_LOCAL_MACHINE,
            r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment",
        ),
    )
    found = []
    for label, hive, path in places:
        try:
            with winreg.OpenKey(hive, path) as handle:
                for name in ENV_NAMES:
                    try:
                        value, _type = winreg.QueryValueEx(handle, name)
                    except OSError:
                        continue
                    key = _clean(str(value))
                    if key:
                        found.append((f"{label}:{name}", key))
        except OSError:
            continue
    return found


_DOTENV_LINE = re.compile(r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$")


def from_dotenv(path):
    """Read only the two key variables from one file. Other lines are ignored."""
    found = []
    try:
        with open(path, encoding="utf-8-sig") as handle:
            for line in handle:
                if line.lstrip().startswith("#"):
                    continue
                match = _DOTENV_LINE.match(line)
                if not match or match.group(1) not in ENV_NAMES:
                    continue
                value = match.group(2)
                if value[:1] not in "\"'":
                    value = value.split(" #", 1)[0]
                key = _clean(value)
                if key:
                    found.append((f"dotenv:{path}:{match.group(1)}", key))
    except OSError as exc:
        found.append((f"dotenv:{path}:unreadable ({exc.__class__.__name__})", None))
    return found


def cli_status():
    """Is the official CLI installed, and does it report a credential?

    Output of `gemini-api whoami` is discarded: this script has not been run
    against the CLI, so it does not assume what that command prints.
    """
    exe = shutil.which("gemini-api")
    if not exe:
        return {"installed": False}
    status = {"installed": True}
    try:
        result = subprocess.run(
            [exe, "whoami"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=20,
            check=False,
        )
        status["whoami_exit_code"] = result.returncode
    except (OSError, subprocess.TimeoutExpired) as exc:
        status["whoami_error"] = exc.__class__.__name__
    return status


def _parse_error(raw):
    """Google returns {"error": {...}} or the same thing wrapped in a list."""
    try:
        data = json.loads(raw)
    except (ValueError, TypeError):
        return {}
    if isinstance(data, list) and data:
        data = data[0]
    if isinstance(data, dict) and isinstance(data.get("error"), dict):
        return data["error"]
    return {}


def validate(key, model=DEFAULT_MODEL, timeout=20):
    """Confirm the key with a metadata read, which generates nothing and costs nothing.

    ok is True (accepted), False (rejected) or None (could not tell).
    """
    request = urllib.request.Request(
        f"{API_ROOT}/models/{model}",
        headers={"x-goog-api-key": key},
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return {"ok": True, "http_status": response.status, "model": model}
    except urllib.error.HTTPError as exc:
        error = _parse_error(exc.read().decode("utf-8", "replace"))
        message = str(error.get("message", "")).replace(key, "<key>")
        result = {
            "http_status": exc.code,
            "code": error.get("status") or error.get("code"),
            "message": message[:300],
            "model": model,
        }
        if exc.code in (400, 401, 403):
            result["ok"] = False
        elif exc.code == 404:
            result["ok"] = None
            result["note"] = (
                "The key was not rejected, but this model was not found for it. "
                "Check the model name or the project's access."
            )
        else:
            result["ok"] = None
            result["note"] = "Could not confirm (rate limit or server error). Try again."
        return result
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return {
            "ok": None,
            "note": f"Network problem, key not checked: {exc.__class__.__name__}",
            "model": model,
        }


def gather(dotenv_paths=()):
    """All candidates, de-duplicated by key value, in priority order."""
    raw = from_process_env() + from_windows_registry()
    for path in dotenv_paths:
        raw += from_dotenv(path)
    merged, notes = [], []
    for source, key in raw:
        if key is None:
            notes.append(source)
            continue
        for item in merged:
            if item["key"] == key:
                item["sources"].append(source)
                break
        else:
            merged.append({"key": key, "sources": [source]})
    return merged, notes


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Find a Gemini API key without printing it."
    )
    parser.add_argument(
        "--no-validate", action="store_true", help="skip the free confirmation call"
    )
    parser.add_argument(
        "--model", default=DEFAULT_MODEL, help="model id used for the confirmation call"
    )
    parser.add_argument(
        "--dotenv",
        action="append",
        default=[],
        metavar="PATH",
        help="also read GEMINI_API_KEY / GOOGLE_API_KEY from this file (repeatable)",
    )
    args = parser.parse_args(argv)

    merged, notes = gather(args.dotenv)
    report = {
        "found": bool(merged),
        "usable": None,
        "candidates": [],
        "cli": cli_status(),
        "notes": notes,
    }

    usable = None
    for item in merged:
        entry = {"sources": item["sources"], **fingerprint(item["key"])}
        if not args.no_validate:
            entry["check"] = validate(item["key"], args.model)
            if usable is None and entry["check"]["ok"] is not False:
                usable = entry
        elif usable is None:
            usable = entry
        report["candidates"].append(entry)

    if len(merged) > 1:
        report["notes"].append(
            "More than one distinct key is set. Google's SDKs prefer GOOGLE_API_KEY; "
            "the gemini-api CLI reads only GEMINI_API_KEY; nb.py tries the candidates "
            "in the order listed here and moves on when one is rejected."
        )

    if usable:
        report["usable"] = {
            "source": usable["sources"][0],
            "sha256_8": usable["sha256_8"],
            "confirmed": bool(usable.get("check", {}).get("ok")),
        }
        code = 0
    elif merged:
        report["next_step"] = (
            "Every key found was rejected. Ask the user for a working key "
            f"(create one at {KEYS_PAGE}; Nano Banana 3 needs the paid tier)."
        )
        code = 2
    else:
        report["next_step"] = (
            "No key in this environment. Ask the user for one "
            f"(create at {KEYS_PAGE}; Nano Banana 3 needs the paid tier). "
            "Prefer that they set GEMINI_API_KEY themselves over pasting it in chat."
        )
        if report["cli"].get("whoami_exit_code") == 0:
            report["next_step"] = (
                "No key in environment variables, but the gemini-api CLI reports a "
                "stored credential. Use `gemini-api image -m gemini-nano-banana-3 ...` "
                "for calls instead of nb.py."
            )
        code = 1

    print(json.dumps(report, indent=2))
    return code


if __name__ == "__main__":
    sys.exit(main())
