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
