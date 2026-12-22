"""What each bug is, for the organizer's panel only (compressed so it is not read by accident)."""

import base64
import json
import zlib

from .rules import classify, fingerprint

_BLOB = (
    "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"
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
