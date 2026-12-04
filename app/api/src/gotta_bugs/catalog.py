"""What each bug is, for the organizer's panel only (compressed so it is not read by accident)."""

import base64
import json
import zlib

from .rules import classify, fingerprint

_BLOB = (
    "eJyFV01v40YS/Su1BBa2Admm5I+ZCAgWssajGNB4jJGzmEWUQ6lZogrT7Ga6m0rixZ7yR3Lc8972uv5ji2pSJKWMnctgILNf"
    "VVe9eq/6hx+SyXQ6np2mF8kAkrnN2YyBIZAPDLnjnMEQg8KiZPDWWPAKixVjYDg2pONfLNwWyBrU0fO/wSvHIVh4QO9/ti4D"
    "gi0r2pLzeHKW/DiANuawjQnKGih3J/wKc80YcAysoSDvMc/ZQsaKYJmUGD9bJj20yXTa4H2inH1w+MTW0Bgqgx1wxkAeQ8CC"
    "TCB4CwodhkCOYctkCByvuQoYcC/RYRoTFaCcDQqM60eBDUqigYPVFpbJRCnKuM1vdns/nt3eN/ndGUAdLCBkJAigbFGiI9BH"
    "FKvIZkuKICMNxhZSPV+h5qcnDPYQcSSIiwqmGr3nNSsEAl/BnPKcTIaObV1CUwFtOSPzxAhkgsNiRaAJtlZxg/ru9vP43e3n"
    "XZ4a1qyDkwtJjxQuEyhsTBmN2hB8oMK6X2FO+AUIFgHVF/i4JbfW9mc4Dlza+hNu+95GGO1HcOg4PP8Oy+QTOnsY5ztiT2ZV"
    "5XDcu9fJGcw0Sy0d1zgcG9NARa7mXPnQv96sCT2P1VeO6/5lfJg+eWkBao3CkZYP08l0PJ3sqPbOlhYqAxqNYqnTI5mAgbcM"
    "jgv0gZcJeEUmiyFGcHwxgOEATodnZ2cnh5C7mvT5DgpDqBzW1PdUlI5gvj2Dq0FTHE/S4JsqL6ypGwsyloGwANTgKwuat6S1"
    "PYwXJ35qDVzvjvsuHmvwFAIXFo4fBesNnMN1P+fZaXrdZPyOVlWek9u1rSSnyARhLVgdXExxmKZ/PUwhAixKLAo0mRRwSk7F"
    "C+gjciuU7grtPJknhAK5LrVMy25qqihJjAWN5TzDBhlWpBQG+5dlAsd1mbaMMHm4213g8Xbyob3BqzzeoDEWvnsAQ3ls7QHC"
    "rmu1DnpbOjlQEIhSLVBvJX/ySuj4Rz5FFPmnAbqn+IU1a3JFFJplMucVOVwmu44vk3sZER1/7pr/R8TdGPeSqlXOS1rBQqhl"
    "VrRomHZa2CDdTB7HN5PHDkdZYbd1ok0MoXKGBarhNoLNDQsFPB4ijHrTgrAVf3CMoI8+P4CxZi+t/uHZaXopR5fJo3VG6BCJ"
    "vUwAYc2GYCViLpeA0roQP7ip8ox+aUAW7+/Gi/d3DdnfOzRfYsVQW5fZMWSSk0YoZV5BurTmEGJVy0p7FJdYJp94y0ZxpKKk"
    "u0YwLA5yGOWy6WEtuBnlIlDbaH2OgUXPOVodKhkQ3hFDfuqsSGbIMBzfs1JWP//2v//AlEN4/g1ODgOOmhkWEY3BtCYjPWLI"
    "+fl3KB35GCiOFDoy8W6Of6owczaajGNfaWlsLTJcN9pF78hEOMALoLKHwYcdY73aUIbx86P2wha40Z5mdfipiv/vZG0QZzqK"
    "nTPYKvV0PmnXgzsju0jjs1k9Hp3ZLZO/syRHrdnK2el8slsu9r62LhP7ZigrqYmSiRB0C8dXA7i4GsAoHYhQ7eo8v511lnHE"
    "RSH+H/needLOKaLU+lIyBZGnspY9Gbse2vx21qW2WydI7xl2o6LD63Gang7fjNO03QkYhlfxV/nbbkd5uOsNykKhk7tyNFeC"
    "f0w+zJdJvDECwjmWfG5LMljy2a+FHoBIipCaPPuW0e1KVZuEQNox6HZVU47qXUJzbbKyOvnSitNdpkM4rmV/lIJjtWGSD9h4"
    "poJODkOM+iGyivZ2qzgugYrSOjREMbjwLYhJQr0wZVGi5eQoHe5vmG/72LPbx/r+WIXNeSGBfOBQsa9pXzq7Zh1tt4pLmrNQ"
    "hbgpNvcZpoe3aJaKr8dZRSnaCyP6p9kHhG1lA74OHFeli1egz//pdZX/6yDCkaSO4EtS/ErqrQtf9iM8fFw0IcgoW5lAzu/h"
    "6yM2qlacfqFa5Wkjvn0x4NUeqcTRgWX9dwIielPVqkPeW+iixTaPwELJz/990fX2GYvtRtPyU2GVb8K3wVUERc9A6ynY36Be"
    "ukpjTm/6seQFUDkTy9L5EvqSxFGGKXggKC13mVyll38W4Zuv90bwNfnz0lHGKkCsXD3h0YXVhrHovFQk+zDdDkxt4umcfD+1"
    "C3nIRMMomYxY38tMqvX6zVeZqgkzciuLLuvDpy3c6AW4r89UD+5vmgsO3w7TPX6u2chCcyXSk29aNl6/EOWbP0/69dq2qr6n"
    "Y6JToX0NeC7EYuUl3RlHvfQ09BT3xZrYnYcfSkEc1JvvZ3Dz8f77xTiauhBbxa1ZbKRefmQqTVWQsxDfJ56LlbxM17vHJsfF"
    "GSSLnPO45SCESp7t4uSuEK//8f/YljOA"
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
