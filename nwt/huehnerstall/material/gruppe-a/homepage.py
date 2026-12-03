import json
import os
from pathlib import Path
from secrets import compare_digest
from tempfile import NamedTemporaryFile

from flask import Flask, request, send_from_directory

from messwerte import sensor_values, timestamp


def create_app():
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = 2048
    target = Path(os.getenv("COOP_PUBLIC_FILE") or Path.home() / ".smart-coop-public" / "aktuell.json")
    token = os.getenv("COOP_UPLOAD_TOKEN", "")

    @app.get("/")
    def index():
        return send_from_directory(app.root_path, "anzeige.html")

    @app.get("/api/aktuell")
    def latest():
        try:
            value = json.loads(target.read_text(encoding="utf-8"))
        except FileNotFoundError:
            value = None
        response = app.json.response(value)
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.post("/api/publish")
    def publish():
        if len(token) < 32:
            return {"error": "Upload ist nicht konfiguriert."}, 503
        supplied = request.headers.get("Authorization", "")
        if not compare_digest(supplied.encode(), f"Bearer {token}".encode()):
            return {"error": "Upload nicht autorisiert."}, 401
        if not request.is_json:
            return {"error": "Content-Type application/json erwartet."}, 415
        data = request.get_json(silent=True)
        try:
            row = sensor_values(data)
            row["received_at_utc"] = timestamp(data.get("received_at_utc"))
        except ValueError as error:
            return {"error": str(error)}, 400

        target.parent.mkdir(parents=True, exist_ok=True)
        # Readers see either the previous or the complete new record.
        temp = None
        try:
            with NamedTemporaryFile(mode="w", encoding="utf-8", dir=target.parent, delete=False) as file:
                temp = Path(file.name)
                json.dump(row, file, allow_nan=False)
            temp.replace(target)
        finally:
            if temp is not None:
                temp.unlink(missing_ok=True)
        return {"status": "stored"}

    return app
