"""Hour-of-day by weekday event counts for the dashboard's analytics page.

The daily feature table has no time-of-day information, so this reads event
timestamps from the cleaned logs. The output is small and committed, so the
dashboard works without the cleaned data on disk.
"""

from __future__ import annotations

import logging

import pandas as pd

from insider_threat import config
from insider_threat.io import require, write_csv

logger = logging.getLogger(__name__)

SOURCES = {
    "logon": "logon_clean.csv",
    "device": "device_clean.csv",
    "file": "file_clean.csv",
    "email": "email_clean.csv",
}
CHUNK_ROWS = 1_000_000


def count_events(path) -> pd.DataFrame:
    totals = None
    for chunk in pd.read_csv(path, usecols=["date"], chunksize=CHUNK_ROWS):
        stamps = pd.to_datetime(chunk["date"], format=config.TIMESTAMP_FORMAT)
        counts = pd.DataFrame({"weekday": stamps.dt.weekday, "hour": stamps.dt.hour}).value_counts().rename("events")
        totals = counts if totals is None else totals.add(counts, fill_value=0)
    return totals.astype(int).reset_index()


def run() -> pd.DataFrame:
    frames = []
    for source, filename in SOURCES.items():
        logger.info("Counting %s events", source)
        counts = count_events(require(config.CLEANED_DIR / filename, "Run the 'clean' stage first."))
        counts.insert(0, "source", source)
        frames.append(counts)
    profile = pd.concat(frames, ignore_index=True).sort_values(["source", "weekday", "hour"])
    write_csv(profile, config.HOURLY_ACTIVITY_FILE)
    return profile
