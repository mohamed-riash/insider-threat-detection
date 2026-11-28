"""Build the hour-of-day / day-of-week activity profile used by the dashboard.

The daily feature table has no time-of-day information, so this reads the event
timestamps from data/cleaned/ and counts events per source, weekday and hour.
The output is small and is committed, so the dashboard works without the
cleaned data on disk.

Usage:
    python scripts/build_activity_profile.py
"""
from pathlib import Path

import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[1]
CLEANED_DIR = PROJECT_ROOT / "data" / "cleaned"
OUTPUT = PROJECT_ROOT / "results" / "analytics" / "hourly_activity.csv"

SOURCES = {
    "logon": "logon_clean.csv",
    "device": "device_clean.csv",
    "file": "file_clean.csv",
    "email": "email_clean.csv",
}

CHUNK_ROWS = 1_000_000


def count_events(path: Path) -> pd.DataFrame:
    totals = None
    for chunk in pd.read_csv(path, usecols=["date"], chunksize=CHUNK_ROWS):
        stamps = pd.to_datetime(chunk["date"], format="%Y-%m-%d %H:%M:%S")
        counts = (
            pd.DataFrame({"weekday": stamps.dt.weekday, "hour": stamps.dt.hour})
            .value_counts()
            .rename("events")
        )
        totals = counts if totals is None else totals.add(counts, fill_value=0)
    return totals.astype(int).reset_index()


def main() -> None:
    frames = []
    for source, filename in SOURCES.items():
        path = CLEANED_DIR / filename
        if not path.exists():
            raise FileNotFoundError(f"Missing {path}. Run notebooks/02_data_cleaning.ipynb first.")
        print(f"Counting {source} events...")
        counts = count_events(path)
        counts.insert(0, "source", source)
        frames.append(counts)

    profile = pd.concat(frames, ignore_index=True).sort_values(["source", "weekday", "hour"])
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    profile.to_csv(OUTPUT, index=False)
    print(f"Saved {len(profile)} rows to {OUTPUT}")


if __name__ == "__main__":
    main()
