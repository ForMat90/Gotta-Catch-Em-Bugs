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
