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
