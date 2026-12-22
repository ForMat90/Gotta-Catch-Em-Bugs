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
