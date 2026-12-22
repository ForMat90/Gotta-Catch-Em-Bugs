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
