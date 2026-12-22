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
