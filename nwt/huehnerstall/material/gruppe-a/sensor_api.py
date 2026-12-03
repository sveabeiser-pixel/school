import os
import re
from datetime import datetime, timezone
from pathlib import Path
from secrets import compare_digest

from flask import Flask, request, send_from_directory

from messwerte import Storage, sensor_values


def load_api_key():
    path = os.getenv("COOP_API_KEY_FILE")
    if path is None:
        return None  # Only for the isolated introductory test.
    try:
        key = Path(path).read_text(encoding="ascii").strip()
    except (OSError, UnicodeError) as error:
        raise RuntimeError("API-Schluesseldatei nicht lesbar.") from error
    if not re.fullmatch(r"[0-9a-f]{64}", key):
        raise RuntimeError("API-Schluessel erwartet 64 klein geschriebene Hex-Zeichen.")
    return key.encode("ascii")


def create_app():
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = 2048
    api_key = load_api_key()
    store = Storage(os.getenv("COOP_DATA_FILE") or Path.home() / ".smart-coop" / "messwerte.csv")

    @app.get("/")
    def preview():
        return send_from_directory(app.root_path, "anzeige.html")

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.post("/api/messwerte")
    def receive():
        if api_key is not None:
            supplied = request.headers.get("X-API-Key", "").encode("utf-8")
            if not compare_digest(supplied, api_key):
                return {"error": "Schreibzugriff nicht autorisiert."}, 401
        if not request.is_json:
            return {"error": "Content-Type application/json erwartet."}, 415
        try:
            row = sensor_values(request.get_json(silent=True))
        except ValueError as error:
            return {"error": str(error)}, 400
        row["received_at_utc"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        store.save(row)
        return row, 201

    @app.get("/api/aktuell")
    def latest():
        response = app.json.response(store.latest())
        response.headers["Cache-Control"] = "no-store"
        return response

    return app
