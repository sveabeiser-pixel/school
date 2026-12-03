import csv
import math
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock

FIELDS = ("received_at_utc", "temperature_c", "humidity_pct", "light_raw")
CREATE = """CREATE TABLE IF NOT EXISTS measurements (
    id INTEGER PRIMARY KEY,
    received_at_utc TEXT NOT NULL,
    temperature_c REAL NOT NULL,
    humidity_pct REAL NOT NULL,
    light_raw INTEGER NOT NULL
)"""
INSERT = """INSERT INTO measurements
    (received_at_utc, temperature_c, humidity_pct, light_raw) VALUES (?, ?, ?, ?)"""


def sensor_values(data):
    if not isinstance(data, dict):
        raise ValueError("JSON-Objekt erwartet.")
    result = {}
    for name, lower, upper in (("temperature_c", -40, 85), ("humidity_pct", 0, 100), ("light_raw", 0, 4095)):
        value = data.get(name)
        if type(value) not in (int, float) or not lower <= value <= upper or not math.isfinite(value):
            raise ValueError(f"Ungueltiger Wert: {name}.")
        if name == "light_raw" and type(value) is not int:
            raise ValueError("light_raw muss ganzzahlig sein.")
        result[name] = value
    return result


def timestamp(value):
    if not isinstance(value, str):
        raise ValueError("UTC-Zeitstempel fehlt.")
    time = datetime.fromisoformat(value)
    if time.utcoffset() != timezone.utc.utcoffset(None):
        raise ValueError("UTC-Zeitstempel erwartet.")
    return time.isoformat(timespec="seconds")


def read_csv(path):
    if not path.exists():
        return []
    with path.open(encoding="utf-8", newline="") as file:
        reader = csv.DictReader(file)
        if reader.fieldnames != list(FIELDS):
            raise ValueError("CSV-Kopfzeile passt nicht zum Datenformat.")
        return [dict(received_at_utc=timestamp(row["received_at_utc"]), **sensor_values({
            "temperature_c": float(row["temperature_c"]),
            "humidity_pct": float(row["humidity_pct"]),
            "light_raw": int(row["light_raw"]),
        })) for row in reader]


class Storage:
    def __init__(self, path):
        self.path = Path(path)
        self.sqlite = self.path.suffix == ".sqlite3"
        self.lock = Lock()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        if self.sqlite:
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute(CREATE)

    def save(self, row):
        if self.sqlite:
            with closing(sqlite3.connect(self.path)) as db, db:
                db.execute(INSERT, tuple(row[field] for field in FIELDS))
            return
        # CSV mode runs as one API process; the lock also covers concurrent readers.
        with self.lock, self.path.open("a+", encoding="utf-8", newline="") as file:
            writer = csv.DictWriter(file, fieldnames=FIELDS)
            if file.tell() == 0:
                writer.writeheader()
            writer.writerow(row)

    def latest(self):
        if self.sqlite:
            with closing(sqlite3.connect(self.path)) as db:
                row = db.execute(f"SELECT {', '.join(FIELDS)} FROM measurements ORDER BY id DESC LIMIT 1").fetchone()
            return dict(zip(FIELDS, row)) if row else None
        with self.lock:
            rows = read_csv(self.path)
            return rows[-1] if rows else None
