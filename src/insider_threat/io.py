"""Small helpers for reading inputs and writing results consistently."""

from __future__ import annotations

import json
import logging
from pathlib import Path

import pandas as pd

from insider_threat import config

logger = logging.getLogger("insider_threat")


def require(path: Path, hint: str) -> Path:
    if not path.exists():
        raise FileNotFoundError(f"{path} is missing. {hint}")
    return path


def read_user_days(path: Path, hint: str, **kwargs) -> pd.DataFrame:
    """Read a user-day table with `user` as text and `date_only` as a date."""
    frame = pd.read_csv(require(path, hint), **kwargs)
    frame["user"] = frame["user"].astype(str).str.strip()
    frame["date_only"] = pd.to_datetime(frame["date_only"], format="%Y-%m-%d")
    return frame


def read_features() -> pd.DataFrame:
    return read_user_days(config.FEATURES_FILE, "Run the 'features' stage first.")


def write_csv(frame: pd.DataFrame, path: Path, **kwargs) -> Path:
    """Write through a temporary file so a failed run never leaves half a CSV."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".tmp")
    # LF endings on every OS, so a re-run on Windows does not change every committed file.
    frame.to_csv(temporary, index=False, date_format="%Y-%m-%d", lineterminator="\n", **kwargs)
    temporary.replace(path)
    logger.info("Saved %s rows to %s", f"{len(frame):,}", path.relative_to(config.PROJECT_ROOT))
    return path


def _json_value(value):
    """NumPy scalars become plain numbers; anything else (dates) becomes text."""
    return value.item() if hasattr(value, "item") else str(value)


def write_json(payload: dict, path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False, default=_json_value) + "\n", encoding="utf-8")
    logger.info("Saved %s", path.relative_to(config.PROJECT_ROOT))
    return path


def assert_unique_keys(frame: pd.DataFrame, name: str) -> None:
    if frame[config.KEYS].isna().any().any():
        raise ValueError(f"{name} has missing user/date keys.")
    if frame.duplicated(config.KEYS).any():
        raise ValueError(f"{name} has more than one row for some user-days.")
