"""What each bug is, for the organizer's panel only (compressed so it is not read by accident)."""

import base64
import json
import zlib

from .rules import classify, fingerprint

_BLOB = (
    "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"
    "re4YoCJNU+dBne07P/zwHzVi74A="
)


def bugs() -> list[dict]:
    """Every planted bug, in the order of the organizer's list."""
    entries = json.loads(zlib.decompress(base64.b64decode(_BLOB)))
    out = []
    for number, (key, text) in enumerate(entries, start=1):
        section, rule = key.split(":")
        out.append({"number": number, "section": section, "rule": rule, "kind": classify(section, rule),
                    "fingerprint": fingerprint(section, rule), "description": text})
    return out
