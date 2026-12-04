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
