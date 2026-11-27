"""Avvia Gotta Catch 'Em Bugs: API e pagina web sulla stessa porta.

    pip install -r requirements.txt
    python run.py

Poi apri http://localhost:8000 (API docs su http://localhost:8000/api/docs).
"""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "app" / "api" / "src"))
os.environ.setdefault("WEB_DIR", str(ROOT / "app" / "web"))

import uvicorn  # noqa: E402

if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    print(f"\n  Gotta Catch 'Em Bugs -> http://localhost:{port}\n")
    uvicorn.run("gotta_bugs.main:app", host=os.getenv("HOST", "0.0.0.0"), port=port, proxy_headers=True)
