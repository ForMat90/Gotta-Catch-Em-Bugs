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
