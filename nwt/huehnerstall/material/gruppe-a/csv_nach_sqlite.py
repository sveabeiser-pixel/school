import argparse
import sqlite3
from contextlib import closing
from pathlib import Path

from messwerte import CREATE, FIELDS, INSERT, read_csv


def migrate(source, target):
    if source.suffix != ".csv" or target.suffix != ".sqlite3":
        raise ValueError("Eine .csv-Quelldatei und eine neue .sqlite3-Zieldatei angeben.")
    rows = read_csv(source)
    if not rows:
        raise ValueError("Keine Messwerte zum Importieren vorhanden.")
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("xb"):
        pass
    try:
        with closing(sqlite3.connect(target)) as db, db:
            db.execute(CREATE)
            db.executemany(INSERT, [tuple(row[field] for field in FIELDS) for row in rows])
            if db.execute("SELECT COUNT(*) FROM measurements").fetchone()[0] != len(rows):
                raise ValueError("Anzahl der importierten Zeilen stimmt nicht.")
    except Exception:
        target.unlink()
        raise
    return len(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="CSV einmalig in eine neue SQLite-Datei importieren")
    parser.add_argument("csv", type=Path)
    parser.add_argument("sqlite", type=Path)
    args = parser.parse_args()
    try:
        print(f"{migrate(args.csv, args.sqlite)} Zeilen importiert.")
    except (ValueError, OSError, sqlite3.Error) as error:
        parser.exit(1, f"{error}\n")
