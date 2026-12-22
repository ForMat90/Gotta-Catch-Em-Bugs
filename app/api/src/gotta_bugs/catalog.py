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
