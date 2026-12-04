"""Avvia Gotta Catch 'Em Bugs: API e pagina web sulla stessa porta.

    pip install -r requirements.txt
    python run.py

Poi apri http://localhost:8000 (API docs su http://localhost:8000/api/docs).
Database: se MONGODB_URI non è impostata e sul PC c'è un MongoDB acceso (localhost:27017), usa quello;
altrimenti usa un database in memoria. Un file .env nella cartella (MONGODB_URI=...) viene letto all'avvio.
"""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent

# Optional .env next to this file: KEY=value lines, never overriding variables already set.
_env = ROOT / ".env"
if _env.exists():
    for line in _env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip())
sys.path.insert(0, str(ROOT / "app" / "api" / "src"))
os.environ.setdefault("WEB_DIR", str(ROOT / "app" / "web"))

import uvicorn  # noqa: E402


def _local_mongodb() -> str | None:
    """MongoDB installed on this PC (e.g. the Windows service on port 27017), if it answers."""
    try:
        from pymongo import MongoClient

        uri = "mongodb://localhost:27017"
        MongoClient(uri, serverSelectionTimeoutMS=800).list_database_names()  # also fails if it wants a password
        return uri
    except Exception:
        return None

if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    if not os.getenv("MONGODB_URI") and not os.getenv("RENDER"):
        local = _local_mongodb()
        if local:
            os.environ["MONGODB_URI"] = local
    uri = os.getenv("MONGODB_URI", "")
    database = f"MongoDB ({uri.split('@')[-1]})" if uri else "in memoria (MongoDB non trovato: i dati spariscono allo spegnimento)"
    print(f"\n  Gotta Catch 'Em Bugs -> http://localhost:{port}   ·   database: {database}\n")
    uvicorn.run("gotta_bugs.main:app", host=os.getenv("HOST", "0.0.0.0"), port=port, proxy_headers=True)
