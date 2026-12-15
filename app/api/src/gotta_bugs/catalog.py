"""What each bug is, for the organizer's panel only (compressed so it is not read by accident)."""

import base64
import json
import zlib

from .rules import classify, fingerprint

_BLOB = (
    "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"
    "IcyD"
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
