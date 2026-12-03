import argparse
from datetime import datetime, timezone
from pathlib import Path

from matplotlib import use

from messwerte import read_csv

use("Agg")
from matplotlib import dates, pyplot as plt


def draw(csv_path, output):
    rows = sorted(read_csv(csv_path), key=lambda row: row["received_at_utc"])
    if not rows:
        raise ValueError("Die CSV-Datei enthaelt noch keine Messwerte.")
    times = [datetime.fromisoformat(row["received_at_utc"]) for row in rows]
    temperatures = [row["temperature_c"] for row in rows]
    fig, ax = plt.subplots(figsize=(8, 4), layout="constrained")
    ax.scatter(times, temperatures, color="#156179", s=24)
    ticks = dates.AutoDateLocator(tz=timezone.utc)
    ax.xaxis.set_major_locator(ticks)
    ax.xaxis.set_major_formatter(dates.ConciseDateFormatter(ticks, tz=timezone.utc))
    ax.set(xlabel="Empfangszeit (UTC)", ylabel="Temperatur (°C)", title="Temperatur am Hühnerstall")
    ax.grid(alpha=.25)
    fig.savefig(output, dpi=140)
    plt.close(fig)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Temperaturdiagramm aus einer CSV-Messreihe")
    parser.add_argument("csv", type=Path)
    parser.add_argument("--output", type=Path, default=Path("temperatur.png"))
    args = parser.parse_args()
    try:
        draw(args.csv, args.output)
    except (ValueError, OSError) as error:
        parser.exit(1, f"{error}\n")
    print(args.output.resolve())
