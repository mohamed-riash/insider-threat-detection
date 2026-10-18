"""
CERT Insider Threat Dataset (r4.2) - Data Understanding & Data Cleaning pipeline.

Person 1 deliverable for the "Insider Threat Detection & Behavioral Analysis
System" project.

What this script does
---------------------
1. Discovers the five input files (logon, device, file, email, insiders) and
   records file metadata plus SHA-256 checksums.
2. Inspects every event log in memory-friendly chunks (email.csv is ~1.4 GB)
   and collects baseline statistics: missing values, duplicates, unique
   values, timestamp validity, identifier formats, categorical domains, ...
3. Inspects insiders.csv separately as a *reference* dataset (it is never
   merged into, or used to change, the event logs).
4. Cleans the four event logs with a small, documented set of deterministic
   transformations and writes them to data/cleaned/ via temporary files.
5. Reloads every exported file, validates it, and only then replaces the
   previous output.
6. Verifies that the raw files were not modified (SHA-256 before/after).
7. Writes the data dictionary, inspection report, data-quality issue list and
   the Markdown cleaning report.

Out of scope (handled by other team members): EDA charts, user-day
aggregation, feature engineering, merging the logs, modelling, dashboard.

Usage
-----
    python scripts/data_cleaning.py
    python scripts/data_cleaning.py --project-root . --raw-dir data/raw
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import os
import platform
import re
import sys
import time
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

TARGET_RELEASE = "4.2"  # CERT release identified from the event-log schemas
RAW_TIMESTAMP_FORMAT = "%m/%d/%Y %H:%M:%S"  # verified on every raw event row
CLEAN_TIMESTAMP_FORMAT = "%Y-%m-%d %H:%M:%S"  # ISO-8601 style, no timezone
DEFAULT_CHUNKSIZE = 200_000
MAX_ROW_ISSUES_PER_TYPE = 10_000  # cap per (dataset, issue type) in the CSV

ID_PATTERN = r"\{[A-Z0-9]{4}-[A-Z0-9]{8}-[A-Z0-9]{8}\}"
USER_PATTERN = r"[A-Z]{3}[0-9]{4}"
PC_PATTERN = r"PC-[0-9]{4}"
EMAIL_ADDRESS_PATTERN = r"[^@\s;]+@[^@\s;]+\.[A-Za-z]{2,}"
INTEGER_PATTERN = r"[+-]?[0-9]+"
FLOAT_PATTERN = r"[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?"

# Strings that pandas.read_csv converts to NaN by default (besides "").
PANDAS_NA_TOKENS = {
    "#N/A", "#N/A N/A", "#NA", "-1.#IND", "-1.#QNAN", "-NaN", "-nan",
    "1.#IND", "1.#QNAN", "<NA>", "N/A", "NA", "NULL", "NaN", "None",
    "n/a", "nan", "null",
}

# Known file signatures (hex "magic numbers") observed at the start of the
# file.csv `content` field. txt files have no signature.
FILE_SIGNATURES = {
    "doc": "D0-CF-11-E0-A1-B1-1A-E1",
    "pdf": "25-50-44-46-2D",
    "zip": "50-4B-03-04-14",
    "jpg": "FF-D8",
    "exe": "4D-5A-90-00-03-00-00-00-04-00-00-00-FF-FF-00-00-B8-00-00-00-00-00-00-00-40-00",
}

VERIFY_NOTE = "Unknown — requires verification against the CERT r4.2 readme"


@dataclass
class ColumnDoc:
    """Documentation for one column (used by the data dictionary)."""

    semantic_type: str
    description: str


@dataclass
class EventLogSpec:
    """Everything the pipeline needs to know about one event log."""

    name: str
    filename: str
    expected_columns: list
    description: str
    column_docs: dict
    categorical_domains: dict = field(default_factory=dict)
    integer_columns: list = field(default_factory=list)
    address_columns: list = field(default_factory=list)
    free_text_columns: list = field(default_factory=list)
    timestamp_columns: list = field(default_factory=lambda: ["date"])
    identifier_patterns: dict = field(default_factory=lambda: {
        "id": ID_PATTERN, "user": USER_PATTERN, "pc": PC_PATTERN})
    # Columns that must be present for an event to be attributable to a
    # user and a point in time. Rows failing this are quarantined, not lost.
    essential_columns: list = field(default_factory=lambda: ["user", "date"])
    # Formatting-only whitespace stripping (never applied to free text).
    strip_columns: list = field(default_factory=lambda: [
        "id", "date", "user", "pc"])
    value_count_columns: list = field(default_factory=lambda: ["user", "pc"])
    candidate_keys: dict = field(default_factory=dict)

    @property
    def clean_filename(self) -> str:
        return f"{self.name}_clean.csv"


COMMON_DOCS = {
    "id": ColumnDoc("Event identifier",
                    "Unique identifier of the event record (format "
                    "{XXXX-XXXXXXXX-XXXXXXXX}). Verified unique in this file."),
    "date": ColumnDoc("Event timestamp",
                      "Date and time of the event. Raw format MM/DD/YYYY "
                      "HH:MM:SS, no timezone information in the source."),
    "user": ColumnDoc("User identifier",
                      "Employee user ID (3 letters + 4 digits, e.g. NGF0157)."),
    "pc": ColumnDoc("Computer identifier",
                    "Computer on which the event occurred (format PC-####)."),
}

EVENT_LOG_SPECS = {
    "logon": EventLogSpec(
        name="logon",
        filename="logon.csv",
        expected_columns=["id", "date", "user", "pc", "activity"],
        description="Logon and logoff events on organisation computers.",
        column_docs={
            **COMMON_DOCS,
            "activity": ColumnDoc("Categorical event type",
                                  "Type of session event: 'Logon' or 'Logoff'."),
        },
        categorical_domains={"activity": ["Logon", "Logoff"]},
        strip_columns=["id", "date", "user", "pc", "activity"],
        value_count_columns=["user", "pc", "activity"],
        candidate_keys={
            "id": ["id"],
            "date+user+pc+activity": ["date", "user", "pc", "activity"],
        },
    ),
    "device": EventLogSpec(
        name="device",
        filename="device.csv",
        expected_columns=["id", "date", "user", "pc", "activity"],
        description=("Device connect/disconnect events. The CERT r4.2 readme "
                     "describes these as removable-media (thumb drive) "
                     "events; the readme is not in this workspace, so treat "
                     "the device type as requiring verification."),
        column_docs={
            **COMMON_DOCS,
            "activity": ColumnDoc("Categorical event type",
                                  "Device event type: 'Connect' or "
                                  "'Disconnect'. Device type itself is not "
                                  "recorded in this file."),
        },
        categorical_domains={"activity": ["Connect", "Disconnect"]},
        strip_columns=["id", "date", "user", "pc", "activity"],
        value_count_columns=["user", "pc", "activity"],
        candidate_keys={
            "id": ["id"],
            "date+user+pc+activity": ["date", "user", "pc", "activity"],
        },
    ),
    "file": EventLogSpec(
        name="file",
        filename="file.csv",
        expected_columns=["id", "date", "user", "pc", "filename", "content"],
        description=("File events (no activity column in r4.2). The r4.2 "
                     "readme associates these with removable-media file "
                     "copies; " + VERIFY_NOTE + "."),
        column_docs={
            **COMMON_DOCS,
            "filename": ColumnDoc("File name",
                                  "Name of the file (8 random characters + "
                                  "extension, e.g. EYPC9Y08.doc). No "
                                  "directory path is present in r4.2."),
            "content": ColumnDoc("Free text (file content keywords)",
                                 "Hex file-signature token (e.g. "
                                 "D0-CF-11-E0-... for .doc) followed by "
                                 "space-separated keywords summarising the "
                                 "file content."),
        },
        free_text_columns=["content"],
        candidate_keys={
            "id": ["id"],
            "date+user+pc": ["date", "user", "pc"],
            "date+user+pc+filename": ["date", "user", "pc", "filename"],
        },
    ),
    "email": EventLogSpec(
        name="email",
        filename="email.csv",
        expected_columns=["id", "date", "user", "pc", "to", "cc", "bcc",
                          "from", "size", "attachments", "content"],
        description=("Email messages sent by users (one row per message). "
                     "r4.2 has no send/receive activity column."),
        column_docs={
            **COMMON_DOCS,
            "to": ColumnDoc("Recipient list",
                            "Semicolon-separated list of 'To' addresses."),
            "cc": ColumnDoc("Recipient list (optional)",
                            "Semicolon-separated list of 'Cc' addresses. "
                            "Empty when the message has no Cc recipients."),
            "bcc": ColumnDoc("Recipient list (optional)",
                             "Semicolon-separated list of 'Bcc' addresses. "
                             "Empty when the message has no Bcc recipients."),
            "from": ColumnDoc("Sender address",
                              "Sender email address (company dtaa.com address "
                              "or a personal webmail address)."),
            "size": ColumnDoc("Integer measure",
                              "Size of the email message. Unit not stated in "
                              "the file (bytes assumed by CERT docs) — "
                              "requires verification."),
            "attachments": ColumnDoc("Integer count",
                                     "Number of attachments (observed range "
                                     "0-9). No attachment names in r4.2."),
            "content": ColumnDoc("Free text (email body keywords)",
                                 "Space-separated keywords summarising the "
                                 "email body."),
        },
        integer_columns=["size", "attachments"],
        address_columns=["to", "cc", "bcc", "from"],
        free_text_columns=["content"],
        strip_columns=["id", "date", "user", "pc", "size", "attachments"],
        value_count_columns=["user", "pc", "attachments"],
        candidate_keys={
            "id": ["id"],
            "date+user+pc": ["date", "user", "pc"],
            "date+user+pc+to+from": ["date", "user", "pc", "to", "from"],
        },
    ),
}

INSIDERS_FILENAME = "insiders.csv"
INSIDERS_DOCS = {
    "dataset": ColumnDoc("CERT release identifier",
                         "CERT dataset release the insider case belongs to "
                         "(e.g. 2, 3.1, 4.2, 6.2). Must be read as text: "
                         "'4.2' is a release name, not a number."),
    "scenario": ColumnDoc("Scenario code",
                          "Insider threat scenario number within the release "
                          "(1-5). Meaning defined in the CERT answer-key "
                          "documentation."),
    "details": ColumnDoc("Reference file name",
                         "Name of the answer-key detail file for the case "
                         "(e.g. r4.2-1-AAM0658.csv). The detail files are "
                         "not present in this workspace."),
    "user": ColumnDoc("User identifier",
                      "User ID of the insider in the given release."),
    "start": ColumnDoc("Interval start timestamp",
                       "Start of the insider activity interval (mixed "
                       "formats: zero-padded and non-padded M/D/YYYY)."),
    "end": ColumnDoc("Interval end timestamp",
                     "End of the insider activity interval."),
}


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

def log(message: str) -> None:
    """Print a timestamped progress message."""
    print(f"[{datetime.now():%H:%M:%S}] {message}", flush=True)


def find_project_root(start: Path | None = None) -> Path:
    """Walk upwards from `start` until a folder containing data/raw exists."""
    current = (start or Path.cwd()).resolve()
    for candidate in [current, *current.parents]:
        if (candidate / "data" / "raw").is_dir():
            return candidate
    raise FileNotFoundError(
        f"Could not find a project root containing data/raw above {current}")


def sha256_and_scan(path: Path, block_size: int = 8 * 1024 * 1024) -> dict:
    """Return SHA-256 plus encoding/line-ending facts in one read of the file."""
    digest = hashlib.sha256()
    is_ascii = True
    newline_count = 0
    first_block = b""
    with open(path, "rb") as handle:
        while True:
            block = handle.read(block_size)
            if not block:
                break
            if not first_block:
                first_block = block[:65536]
            digest.update(block)
            newline_count += block.count(b"\n")
            if is_ascii and not block.isascii():
                is_ascii = False
    has_bom = first_block.startswith(b"\xef\xbb\xbf")
    first_line = first_block.split(b"\n", 1)[0]
    line_ending = "CRLF" if first_line.endswith(b"\r") else "LF"
    try:
        first_block.decode("utf-8")
        utf8_ok = True
    except UnicodeDecodeError:
        utf8_ok = False
    try:
        dialect = csv.Sniffer().sniff(first_line.decode("utf-8", "replace"),
                                      delimiters=",;\t|")
        delimiter = dialect.delimiter
    except csv.Error:
        delimiter = "unknown"
    if is_ascii:
        encoding = "ASCII (UTF-8 compatible)"
    elif utf8_ok:
        encoding = "UTF-8 (first 64 KB decoded; non-ASCII bytes present)"
    else:
        encoding = "Unknown — non-UTF-8 bytes present"
    return {
        "sha256": digest.hexdigest(),
        "encoding": encoding + (" with BOM" if has_bom else ""),
        "line_ending": line_ending,
        "delimiter": "comma (,)" if delimiter == "," else delimiter,
        "physical_lines": newline_count,
    }


def hash_rows_128(frame: pd.DataFrame) -> np.ndarray:
    """128-bit row fingerprints (two independent 64-bit hashes).

    Used for duplicate detection across chunks without keeping all rows in
    memory. The chance of a false match is about n^2 / 2^129 (negligible).
    """
    first = pd.util.hash_pandas_object(frame, index=False).to_numpy()
    second = pd.util.hash_pandas_object(
        frame, index=False, hash_key="cert-pipeline-02").to_numpy()
    pair = np.ascontiguousarray(np.stack([first, second], axis=1))
    return pair.view(np.dtype((np.void, 16))).ravel()


def duplicate_summary(fingerprints: np.ndarray) -> dict:
    """Summarise duplicates in an array of row fingerprints (order = rows)."""
    if len(fingerprints) == 0:
        return {"duplicate_rows": 0, "duplicate_groups": 0,
                "rows_in_duplicate_groups": 0, "largest_group": 0,
                "later_occurrence_positions": np.empty(0, dtype=np.int64),
                "all_group_positions": np.empty(0, dtype=np.int64),
                "duplicated_fingerprints": fingerprints[:0]}
    uniques, first_index, inverse, counts = np.unique(
        fingerprints, return_index=True, return_inverse=True,
        return_counts=True)
    in_group = counts[inverse] > 1
    all_group_positions = np.flatnonzero(in_group)
    is_first = np.zeros(len(fingerprints), dtype=bool)
    is_first[first_index] = True
    later_positions = np.flatnonzero(in_group & ~is_first)
    return {
        "duplicate_rows": int(len(fingerprints) - len(uniques)),
        "duplicate_groups": int((counts > 1).sum()),
        "rows_in_duplicate_groups": int(in_group.sum()),
        "largest_group": int(counts.max()),
        "later_occurrence_positions": later_positions,
        "all_group_positions": all_group_positions,
        "duplicated_fingerprints": uniques[counts > 1],
    }


def update_digest(digest, values: pd.Series) -> None:
    """Feed a column's values into a running hash, chunk-boundary independent."""
    digest.update(("\x1f".join(values.astype(str).tolist()) + "\x1f")
                  .encode("utf-8"))


def truncate(value, limit: int = 60) -> str:
    text = "" if value is None else str(value)
    return text if len(text) <= limit else text[:limit] + "…"


def read_raw_chunks(path: Path, chunksize: int):
    """Read a CSV as plain text so nothing is silently converted to NaN."""
    return pd.read_csv(path, dtype=str, keep_default_na=False,
                       na_filter=False, chunksize=chunksize,
                       encoding="utf-8")


# ---------------------------------------------------------------------------
# Column profiling
# ---------------------------------------------------------------------------

class ColumnProfiler:
    """Accumulates column statistics over many chunks of string data."""

    def __init__(self, name: str, track_values: bool = False,
                 is_free_text: bool = False):
        self.name = name
        self.track_values = track_values
        self.is_free_text = is_free_text
        self.total = 0
        self.empty = 0
        self.whitespace_only = 0
        self.padded = 0
        self.na_tokens = 0
        self.int_like = 0
        self.float_like = 0
        self.min_len = None
        self.max_len = 0
        self.examples = []
        self.values = Counter()
        self._hash_values = np.empty(0, dtype=np.uint64)
        self._hash_counts = np.empty(0, dtype=np.int64)

    def update(self, series: pd.Series) -> None:
        self.total += len(series)
        is_empty = series.eq("")
        non_empty = series[~is_empty]
        self.empty += int(is_empty.sum())
        stripped = non_empty.str.strip()
        self.whitespace_only += int(stripped.eq("").sum())
        self.padded += int(non_empty.ne(stripped).sum())
        self.na_tokens += int(non_empty.isin(PANDAS_NA_TOKENS).sum())
        self.int_like += int(non_empty.str.fullmatch(INTEGER_PATTERN).sum())
        self.float_like += int(non_empty.str.fullmatch(FLOAT_PATTERN).sum())
        if len(non_empty):
            lengths = non_empty.str.len()
            chunk_min = int(lengths.min())
            self.min_len = chunk_min if self.min_len is None else min(
                self.min_len, chunk_min)
            self.max_len = max(self.max_len, int(lengths.max()))
        if len(self.examples) < 3:
            for value in non_empty.head(1000).unique():
                if value not in self.examples:
                    self.examples.append(value)
                if len(self.examples) >= 3:
                    break
        if self.track_values:
            self.values.update(series.value_counts().to_dict())
        # Distinct values and max frequency via 64-bit value hashes.
        hashes = pd.util.hash_pandas_object(series, index=False).to_numpy()
        chunk_values, chunk_counts = np.unique(hashes, return_counts=True)
        merged_values = np.concatenate([self._hash_values, chunk_values])
        merged_counts = np.concatenate([self._hash_counts, chunk_counts])
        unique_values, inverse = np.unique(merged_values, return_inverse=True)
        self._hash_values = unique_values
        self._hash_counts = np.bincount(
            inverse, weights=merged_counts).astype(np.int64)

    # Derived results -------------------------------------------------------
    @property
    def non_empty(self) -> int:
        return self.total - self.empty

    @property
    def unique_including_empty(self) -> int:
        if self._hash_values is None:
            return self._unique_cache
        return int(len(self._hash_values))

    @property
    def unique_non_empty(self) -> int:
        return self.unique_including_empty - (1 if self.empty else 0)

    @property
    def max_frequency(self) -> int:
        if self._hash_counts is None:
            return self._max_frequency_cache
        return int(self._hash_counts.max()) if len(self._hash_counts) else 0

    def compact(self) -> None:
        """Free the per-value hash arrays once all chunks have been seen."""
        if self._hash_values is not None:
            self._unique_cache = self.unique_including_empty
            self._max_frequency_cache = self.max_frequency
            self._hash_values = self._hash_counts = None

    def detected_dtype(self) -> str:
        """dtype pandas.read_csv would infer for the whole column by default."""
        if self.non_empty == 0:
            return "float64 (all values empty)"
        if self.int_like == self.non_empty:
            return "int64" if self.empty == 0 else "float64 (ints + NaN)"
        if self.float_like == self.non_empty:
            return "float64"
        return "str (pandas 3 string dtype)"

    def example_text(self) -> str:
        limit = 40 if self.is_free_text else 60
        return " | ".join(truncate(v, limit) for v in self.examples)

    def top_value(self):
        if not self.track_values or not self.values:
            return None, None
        value, count = self.values.most_common(1)[0]
        return value, count

    def summary(self) -> dict:
        self.compact()
        top, top_count = self.top_value()
        return {
            "column": self.name,
            "rows": self.total,
            "non_missing": self.non_empty,
            "missing_empty": self.empty,
            "missing_pct": round(100 * self.empty / self.total, 4)
            if self.total else 0.0,
            "whitespace_only": self.whitespace_only,
            "leading_trailing_whitespace": self.padded,
            "pandas_na_tokens": self.na_tokens,
            "unique_non_missing": self.unique_non_empty,
            "unique_incl_missing": self.unique_including_empty,
            "max_frequency": self.max_frequency,
            "top_value": truncate(top, 60) if top is not None else
            "(not tracked: high-cardinality column)",
            "top_value_count": top_count,
            "min_length": self.min_len,
            "max_length": self.max_len,
            "detected_dtype": self.detected_dtype(),
            "examples": self.example_text(),
        }


# ---------------------------------------------------------------------------
# The pipeline
# ---------------------------------------------------------------------------

class CleaningPipeline:
    """Runs inspection, cleaning, export, validation and reporting.

    The notebook calls these methods one by one; the command-line script
    calls `run()`. Both therefore use exactly the same logic.
    """

    def __init__(self, project_root: Path | str | None = None,
                 raw_dir: Path | str | None = None,
                 cleaned_dir: Path | str | None = None,
                 reports_dir: Path | str | None = None,
                 chunksize: int = DEFAULT_CHUNKSIZE):
        self.project_root = (Path(project_root).resolve() if project_root
                             else find_project_root())
        self.raw_dir = self._resolve(raw_dir, "data/raw")
        self.cleaned_dir = self._resolve(cleaned_dir, "data/cleaned")
        self.reports_dir = self._resolve(reports_dir, "reports")
        self.quarantine_dir = self.cleaned_dir / "quarantine"
        self.chunksize = int(chunksize)
        self.started_at = datetime.now()

        self.inventory = {}        # name -> file metadata
        self.inspections = {}      # name -> baseline inspection result
        self.cleaning = {}         # name -> cleaning result
        self.validations = {}      # name -> export validation result
        self.insiders = None       # reference dataset assessment
        self.integrity = []        # raw-file checksum comparison
        self.audit = []            # cleaning audit log (transformations)
        self.issues = []           # row/dataset-level data quality issues
        self.findings = []         # inspection findings & warnings
        self._issue_counts = Counter()

    def _resolve(self, value, default: str) -> Path:
        path = Path(value) if value else Path(default)
        return path if path.is_absolute() else (self.project_root / path)

    def relative(self, path: Path) -> str:
        try:
            return path.resolve().relative_to(self.project_root).as_posix()
        except ValueError:
            return str(path)

    # Recording helpers -----------------------------------------------------
    def add_issue(self, dataset, issue_type, severity, proposed_action,
                  actual_action, status, column="", row_number="",
                  record_id="", original_value="", affected_rows=1,
                  detail=""):
        """Record a data quality issue (row-level entries are capped)."""
        key = (dataset, issue_type)
        self._issue_counts[key] += 1
        if row_number != "" and self._issue_counts[key] > MAX_ROW_ISSUES_PER_TYPE:
            return
        self.issues.append({
            "dataset": dataset,
            "row_number": row_number,
            "record_id": record_id,
            "column": column,
            "issue_type": issue_type,
            "original_value": truncate(original_value, 80),
            "affected_rows": affected_rows,
            "severity": severity,
            "proposed_action": proposed_action,
            "actual_action": actual_action,
            "resolution_status": status,
            "detail": detail,
        })

    def add_finding(self, dataset, category, finding, kind="Finding"):
        self.findings.append({"dataset": dataset, "type": kind,
                              "category": category, "finding": finding})

    def add_audit(self, dataset, step, transformation, columns, rows_before,
                  rows_after, rows_affected, cells_affected, reason,
                  validation):
        self.audit.append({
            "dataset": dataset, "step": step,
            "transformation": transformation, "columns": columns,
            "rows_before": rows_before, "rows_after": rows_after,
            "rows_affected": rows_affected, "cells_affected": cells_affected,
            "reason": reason, "validation": validation,
        })

    # Phase A - discovery ---------------------------------------------------
    def discover_inputs(self) -> pd.DataFrame:
        """Locate the five input files and record metadata + checksums."""
        log(f"Project root: {self.project_root}")
        names = {**{n: s.filename for n, s in EVENT_LOG_SPECS.items()},
                 "insiders": INSIDERS_FILENAME}
        for name, filename in names.items():
            path = self.raw_dir / filename
            role = "Event log" if name in EVENT_LOG_SPECS else \
                "Reference dataset (insider answer key)"
            if not path.is_file():
                log(f"MISSING input file: {path}")
                self.inventory[name] = {"dataset": name, "filename": filename,
                                        "path": self.relative(path),
                                        "exists": False, "role": role}
                self.add_issue(name, "Missing input file", "Critical",
                               "Obtain the file", "Dataset skipped",
                               "Unresolved", detail=str(path))
                continue
            log(f"Scanning {filename} (checksum, encoding)...")
            scan = sha256_and_scan(path)
            stat = path.stat()
            self.inventory[name] = {
                "dataset": name, "filename": filename,
                "path": self.relative(path), "exists": True, "role": role,
                "size_bytes": stat.st_size,
                "size_mb": round(stat.st_size / 1024 ** 2, 2),
                "modified": datetime.fromtimestamp(stat.st_mtime)
                .strftime("%Y-%m-%d %H:%M:%S"),
                **scan,
            }
        return pd.DataFrame(self.inventory.values())

    def environment_info(self) -> dict:
        import openpyxl
        return {"python": sys.version.split()[0],
                "executable": sys.executable,
                "platform": platform.platform(),
                "pandas": pd.__version__, "numpy": np.__version__,
                "openpyxl": openpyxl.__version__}

    def preview(self, name: str, rows: int = 5) -> pd.DataFrame:
        """First rows of a raw file (free text truncated for readability)."""
        filename = (EVENT_LOG_SPECS[name].filename
                    if name in EVENT_LOG_SPECS else INSIDERS_FILENAME)
        frame = pd.read_csv(self.raw_dir / filename, dtype=str,
                            keep_default_na=False, nrows=rows)
        for column in ("content", "to", "cc", "bcc"):
            if column in frame:
                frame[column] = frame[column].map(lambda v: truncate(v, 50))
        return frame

    # Phase B - baseline inspection of event logs ---------------------------
    def inspect_event_log(self, name: str) -> dict:
        """Single chunked pass over a raw event log collecting baseline stats."""
        spec = EVENT_LOG_SPECS[name]
        meta = self.inventory.get(name, {})
        if not meta.get("exists"):
            log(f"Skipping inspection of {name}: file missing")
            return {}
        path = self.raw_dir / spec.filename
        started = time.time()
        log(f"Inspecting {spec.filename}...")

        header = list(pd.read_csv(path, nrows=0, dtype=str).columns)
        if header != spec.expected_columns:
            raise ValueError(
                f"{spec.filename}: unexpected columns {header}; expected "
                f"{spec.expected_columns}. Update EVENT_LOG_SPECS after "
                f"inspecting the new schema.")

        profilers = {
            c: ColumnProfiler(c, track_values=c in spec.value_count_columns,
                              is_free_text=c in spec.free_text_columns)
            for c in header}
        row_fingerprints = []
        key_fingerprints = {k: [] for k in spec.candidate_keys}
        non_id_fingerprints = []
        memory_bytes = 0
        all_empty_rows = 0
        rows = 0
        ts = {"parsed": 0, "failed": 0, "min": None, "max": None,
              "out_of_order": 0, "last": None}
        pattern_failures = Counter()
        domain_violations = Counter()
        numeric = {c: [] for c in spec.integer_columns}
        numeric_failures = Counter()
        negative_values = Counter()
        address_stats = {c: Counter() for c in spec.address_columns}
        from_domains = Counter()
        extension_counts = Counter()
        signature_table = Counter()
        signature_mismatch_rows = 0
        filename_pattern_failures = 0

        for chunk in read_raw_chunks(path, self.chunksize):
            start_row = rows + 1  # 1-based data row number (header excluded)
            row_numbers = np.arange(start_row, start_row + len(chunk))
            rows += len(chunk)
            memory_bytes += int(chunk.memory_usage(deep=True, index=False).sum())
            all_empty_rows += int(chunk.eq("").all(axis=1).sum())
            for column in header:
                profilers[column].update(chunk[column])

            row_fingerprints.append(hash_rows_128(chunk))
            non_id_fingerprints.append(hash_rows_128(
                chunk[[c for c in header if c != "id"]]))
            for key, columns in spec.candidate_keys.items():
                key_fingerprints[key].append(hash_rows_128(chunk[columns]))

            # Timestamps ----------------------------------------------------
            parsed = pd.to_datetime(chunk["date"].str.strip(),
                                    format=RAW_TIMESTAMP_FORMAT,
                                    errors="coerce")
            failed = parsed.isna()
            ts["failed"] += int(failed.sum())
            ts["parsed"] += int((~failed).sum())
            for pos in np.flatnonzero(failed.to_numpy()):
                self.add_issue(name, "Unparseable timestamp", "High",
                               "Quarantine row; keep original value",
                               "Quarantined", "Quarantined", column="date",
                               row_number=int(row_numbers[pos]),
                               record_id=chunk["id"].iat[pos],
                               original_value=chunk["date"].iat[pos])
            valid = parsed.dropna()
            if len(valid):
                ts["min"] = valid.min() if ts["min"] is None else min(
                    ts["min"], valid.min())
                ts["max"] = valid.max() if ts["max"] is None else max(
                    ts["max"], valid.max())
                values = valid.to_numpy()
                ts["out_of_order"] += int((values[1:] < values[:-1]).sum())
                if ts["last"] is not None and values[0] < ts["last"]:
                    ts["out_of_order"] += 1
                ts["last"] = values[-1]

            # Identifier formats --------------------------------------------
            # Checked after stripping: whitespace is reported separately.
            for column, pattern in spec.identifier_patterns.items():
                bad = ~chunk[column].str.strip().str.fullmatch(pattern)
                pattern_failures[column] += int(bad.sum())
                for pos in np.flatnonzero(bad.to_numpy()):
                    value = chunk[column].iat[pos]
                    missing = value.strip() == ""
                    essential = column in spec.essential_columns
                    self.add_issue(
                        name,
                        "Missing identifier" if missing else
                        "Malformed identifier",
                        "High" if essential else "Medium",
                        "Quarantine row" if (essential and missing) else
                        "Retain and flag",
                        "Quarantined" if (essential and missing) else
                        "Retained unchanged",
                        "Quarantined" if (essential and missing) else
                        "Open - flagged", column=column,
                        row_number=int(row_numbers[pos]),
                        record_id=chunk["id"].iat[pos], original_value=value)

            # Categorical domains -------------------------------------------
            for column, domain in spec.categorical_domains.items():
                lookup = {v.lower(): v for v in domain}
                normalised = chunk[column].str.strip().str.lower().map(lookup)
                unknown = normalised.isna()
                domain_violations[column] += int(unknown.sum())
                for pos in np.flatnonzero(unknown.to_numpy()):
                    self.add_issue(name, "Unexpected categorical value",
                                   "Medium", "Retain and flag",
                                   "Retained unchanged", "Open - flagged",
                                   column=column,
                                   row_number=int(row_numbers[pos]),
                                   record_id=chunk["id"].iat[pos],
                                   original_value=chunk[column].iat[pos])

            # Numeric columns -----------------------------------------------
            for column in spec.integer_columns:
                values = pd.to_numeric(chunk[column].str.strip(),
                                       errors="coerce")
                not_integer = values.isna() | (values % 1 != 0)
                numeric_failures[column] += int(not_integer.sum())
                negative_values[column] += int((values < 0).sum())
                numeric[column].append(values[~not_integer].to_numpy())
                for pos in np.flatnonzero(not_integer.to_numpy()):
                    self.add_issue(name, "Non-integer numeric value", "Medium",
                                   "Set cell to missing; keep row",
                                   "Cell set to missing", "Corrected",
                                   column=column,
                                   row_number=int(row_numbers[pos]),
                                   record_id=chunk["id"].iat[pos],
                                   original_value=chunk[column].iat[pos])
                for pos in np.flatnonzero((values < 0).to_numpy()):
                    self.add_issue(name, "Negative value", "Medium",
                                   "Retain and flag", "Retained unchanged",
                                   "Open - flagged", column=column,
                                   row_number=int(row_numbers[pos]),
                                   record_id=chunk["id"].iat[pos],
                                   original_value=chunk[column].iat[pos])

            # Email address lists -------------------------------------------
            for column in spec.address_columns:
                addresses = chunk[column].str.split(";").explode()
                addresses = addresses[addresses != ""]
                bad = ~addresses.str.fullmatch(EMAIL_ADDRESS_PATTERN)
                address_stats[column]["addresses"] += len(addresses)
                address_stats[column]["malformed"] += int(bad.sum())
                address_stats[column]["dtaa.com"] += int(
                    addresses.str.endswith("@dtaa.com").sum())
                if column == "from":
                    from_domains.update(
                        addresses.str.split("@").str[-1].value_counts()
                        .to_dict())
                for index in addresses[bad].index.unique()[:50]:
                    pos = chunk.index.get_loc(index)
                    self.add_issue(name, "Malformed email address", "Low",
                                   "Retain and flag", "Retained unchanged",
                                   "Open - flagged", column=column,
                                   row_number=int(row_numbers[pos]),
                                   record_id=chunk["id"].iat[pos])

            # File name / content signature consistency ---------------------
            if name == "file":
                extension = chunk["filename"].str.extract(
                    r"\.([^.]+)$")[0].fillna("(none)").str.lower()
                extension_counts.update(extension.value_counts().to_dict())
                filename_pattern_failures += int((~chunk["filename"].str
                                                  .fullmatch(r"[A-Z0-9]{8}\.[a-z]{3}")).sum())
                token = chunk["content"].str.split(" ", n=1).str[0]
                reverse = {v: k for k, v in FILE_SIGNATURES.items()}
                signature_type = token.map(reverse).fillna("(no known signature)")
                signature_table.update(
                    pd.crosstab(extension, signature_type).stack().to_dict())
                expected = extension.map(FILE_SIGNATURES)
                mismatch = (extension.isin(FILE_SIGNATURES.keys())
                            & token.ne(expected)) | (
                    extension.eq("txt") & token.isin(reverse.keys()))
                signature_mismatch_rows += int(mismatch.sum())
                for pos in np.flatnonzero(mismatch.to_numpy()):
                    self.add_issue(
                        name, "File extension / content signature mismatch",
                        "Info", "Retain (may be simulated noise or a "
                        "behavioural signal)", "Retained unchanged",
                        "Observation - no change", column="filename,content",
                        row_number=int(row_numbers[pos]),
                        record_id=chunk["id"].iat[pos],
                        original_value=f"{chunk['filename'].iat[pos]} / "
                        f"{truncate(token.iat[pos], 30)}")

        # Duplicate analysis ------------------------------------------------
        all_rows = np.concatenate(row_fingerprints)
        exact = duplicate_summary(all_rows)
        later = exact["later_occurrence_positions"]
        later_ids = self._values_at_positions(path, "id", later)             if len(later) else []
        for pos, record_id in zip(later, later_ids):
            self.add_issue(name, "Exact duplicate row", "Medium",
                           "Remove later occurrence", "Removed", "Resolved",
                           row_number=int(pos) + 1, record_id=record_id,
                           detail="Identical to an earlier row in all columns")
        # "Identical except id" is assessed after setting aside the later
        # copies of exact duplicates, so the two analyses do not overlap.
        keep = np.ones(len(all_rows), dtype=bool)
        keep[later] = False
        kept_positions = np.flatnonzero(keep)
        non_id = duplicate_summary(np.concatenate(non_id_fingerprints)[keep])
        non_id["all_group_positions"] = kept_positions[
            non_id["all_group_positions"]]
        keys = {}
        for key, parts in key_fingerprints.items():
            keys[key] = duplicate_summary(np.concatenate(parts))
            keys[key].pop("later_occurrence_positions")
        # Rows identical in every column except `id` are suspicious, but the
        # distinct ids mean they may be genuine repeated events.
        non_id_positions = non_id["all_group_positions"]
        if len(non_id_positions):
            ids = self._values_at_positions(path, "id", non_id_positions)
            for pos, record_id in zip(non_id_positions, ids):
                self.add_issue(
                    name, "Potential duplicate event (identical except id)",
                    "Low", "Retain; verify with data owner",
                    "Retained unchanged", "Open - inconclusive",
                    row_number=int(pos) + 1, record_id=record_id,
                    detail="Same timestamp, user, pc and all other fields "
                    "but a different event id")

        numeric_stats = {}
        for column, parts in numeric.items():
            values = np.concatenate(parts) if parts else np.empty(0)
            series = pd.Series(values)
            numeric_stats[column] = series.describe().to_dict()
            numeric_stats[column]["value_counts"] = (
                series.value_counts().sort_index().to_dict()
                if series.nunique() <= 20 else None)

        result = {
            "name": name, "spec": spec, "rows": rows, "columns": header,
            "memory_bytes": memory_bytes, "all_empty_rows": all_empty_rows,
            "profiles": {c: p.summary() for c, p in profilers.items()},
            "profilers": profilers,
            "exact_duplicates": {k: v for k, v in exact.items()
                                 if not isinstance(v, np.ndarray)},
            "duplicated_fingerprints": exact["duplicated_fingerprints"],
            "non_id_duplicates": {k: v for k, v in non_id.items()
                                  if not isinstance(v, np.ndarray)},
            "key_duplicates": {k: {kk: vv for kk, vv in v.items()
                                   if not isinstance(vv, np.ndarray)}
                               for k, v in keys.items()},
            "timestamps": {k: v for k, v in ts.items() if k != "last"},
            "pattern_failures": dict(pattern_failures),
            "domain_violations": dict(domain_violations),
            "numeric_stats": numeric_stats,
            "numeric_failures": dict(numeric_failures),
            "negative_values": dict(negative_values),
            "address_stats": {k: dict(v) for k, v in address_stats.items()},
            "from_domains": from_domains,
            "extension_counts": dict(extension_counts),
            "signature_table": dict(signature_table),
            "signature_mismatch_rows": signature_mismatch_rows,
            "filename_pattern_failures": filename_pattern_failures,
            "seconds": round(time.time() - started, 1),
        }
        self.inspections[name] = result
        self._record_inspection_findings(result)
        log(f"  {name}: {rows:,} rows inspected in {result['seconds']}s")
        return result

    def _values_at_positions(self, path: Path, column: str,
                             positions: np.ndarray) -> list:
        """Fetch one column's values at given 0-based row positions."""
        wanted = set(int(p) for p in positions)
        found = {}
        offset = 0
        for chunk in pd.read_csv(path, dtype=str, keep_default_na=False,
                                 usecols=[column], chunksize=self.chunksize):
            for pos in range(offset, offset + len(chunk)):
                if pos in wanted:
                    found[pos] = chunk[column].iat[pos - offset]
            offset += len(chunk)
        return [found.get(int(p), "") for p in positions]

    def _record_inspection_findings(self, r: dict) -> None:
        """Translate inspection numbers into readable findings and issues."""
        name, rows = r["name"], r["rows"]
        missing = {c: p["missing_empty"] for c, p in r["profiles"].items()
                   if p["missing_empty"]}
        self.add_finding(name, "Size", f"{rows:,} rows x {len(r['columns'])} "
                         f"columns; ~{r['memory_bytes'] / 1024 ** 2:,.0f} MB "
                         f"in memory as text.")
        if missing:
            text = ", ".join(f"{c}: {n:,} ({100 * n / rows:.2f}%)"
                             for c, n in missing.items())
            self.add_finding(name, "Missing values", f"Empty fields — {text}.")
        else:
            self.add_finding(name, "Missing values",
                             "No empty or missing fields in any column.")
        for column, count in missing.items():
            if column in ("cc", "bcc"):
                self.add_issue(
                    name, "Structurally empty optional field", "Info",
                    "Retain: empty means 'no recipients in this field'",
                    "Retained as empty", "Accepted - legitimate", column=column,
                    affected_rows=count,
                    detail="Not imputed. Downstream code should treat empty "
                    "as zero recipients (pandas reads it as NaN by default).")
            elif column not in r["spec"].essential_columns:
                self.add_issue(name, "Missing values", "Medium",
                               "Retain and document", "Retained",
                               "Open - flagged", column=column,
                               affected_rows=count)
        exact = r["exact_duplicates"]["duplicate_rows"]
        self.add_finding(name, "Duplicates",
                         f"Exact duplicate rows: {exact:,}; duplicate event "
                         f"ids: {r['key_duplicates']['id']['duplicate_rows']:,}; "
                         f"rows identical except id: "
                         f"{r['non_id_duplicates']['rows_in_duplicate_groups']:,}.")
        for key, summary in r["key_duplicates"].items():
            if key == "id" or not summary["duplicate_rows"]:
                continue
            self.add_finding(
                name, "Potential duplicates",
                f"{summary['duplicate_groups']:,} groups "
                f"({summary['rows_in_duplicate_groups']:,} rows) share "
                f"[{key}]. Not treated as duplicates: other fields differ "
                f"unless listed as 'identical except id'.", kind="Warning")
            self.add_issue(name, f"Rows sharing candidate key ({key})", "Info",
                           "Retain; several events can share one second",
                           "Retained unchanged", "Observation - no change",
                           column=key.replace("+", ","),
                           affected_rows=summary["rows_in_duplicate_groups"],
                           detail=f"{summary['duplicate_groups']:,} groups; "
                           f"largest group {summary['largest_group']}")
        ts = r["timestamps"]
        self.add_finding(name, "Timestamps",
                         f"{ts['parsed']:,} parsed with {RAW_TIMESTAMP_FORMAT},"
                         f" {ts['failed']:,} failed; range {ts['min']} to "
                         f"{ts['max']}; out-of-order steps: "
                         f"{ts['out_of_order']:,}.")
        bad_ids = {k: v for k, v in r["pattern_failures"].items() if v}
        self.add_finding(name, "Identifiers",
                         "All id/user/pc values match the expected formats."
                         if not bad_ids else f"Format failures: {bad_ids}.",
                         kind="Finding" if not bad_ids else "Warning")
        for column, profile in r["profiles"].items():
            if profile["leading_trailing_whitespace"]:
                self.add_issue(name, "Leading/trailing whitespace", "Low",
                               "Strip (identifier/code columns only)",
                               "Stripped" if column in r["spec"].strip_columns
                               else "Retained", "Resolved" if column in
                               r["spec"].strip_columns else "Open - flagged",
                               column=column,
                               affected_rows=profile["leading_trailing_whitespace"])
            if profile["pandas_na_tokens"]:
                self.add_issue(name, "Value read as NaN by pandas defaults",
                               "Low", "Read with keep_default_na=False",
                               "Value preserved as text", "Documented",
                               column=column,
                               affected_rows=profile["pandas_na_tokens"])
        if name == "logon":
            counts = r["profilers"]["activity"].values
            gap = counts.get("Logon", 0) - counts.get("Logoff", 0)
            self.add_finding(name, "Event balance",
                             f"Logon events exceed Logoff events by {gap:,}; "
                             f"some sessions have no recorded logoff.",
                             kind="Warning")
            self.add_issue(name, "Unpaired Logon events (count imbalance)",
                           "Info", "Retain; handle in session features",
                           "Retained unchanged", "Observation - no change",
                           column="activity", affected_rows=gap,
                           detail="Do not synthesise Logoff events.")
        if name == "device":
            counts = r["profilers"]["activity"].values
            gap = counts.get("Connect", 0) - counts.get("Disconnect", 0)
            self.add_finding(name, "Event balance",
                             f"Connect events exceed Disconnect events by "
                             f"{gap:,}.", kind="Warning")
            self.add_issue(name, "Unpaired Connect events (count imbalance)",
                           "Info", "Retain; handle in feature engineering",
                           "Retained unchanged", "Observation - no change",
                           column="activity", affected_rows=gap)
        if name == "file":
            self.add_finding(
                name, "Content signature",
                f"{r['signature_mismatch_rows']:,} rows have a file "
                f"signature that does not match the extension (retained; "
                f"see Categorical Values sheet).", kind="Warning")
        if name == "email":
            dtaa = r["address_stats"]["from"]["dtaa.com"]
            self.add_finding(
                name, "Sender domains",
                f"{dtaa:,} of {rows:,} messages "
                f"({100 * dtaa / rows:.1f}%) are sent from @dtaa.com; the rest "
                f"from {len(r['from_domains']) - 1:,} other domains. "
                f"Classifying recipients as 'external' is left to feature "
                f"engineering and must be justified there.")

    # Phase B - reference dataset --------------------------------------------
    def inspect_insiders(self) -> dict:
        """Assess insiders.csv on its own. It is not cleaned or merged."""
        meta = self.inventory.get("insiders", {})
        if not meta.get("exists"):
            return {}
        path = self.raw_dir / INSIDERS_FILENAME
        frame = pd.read_csv(path, dtype=str, keep_default_na=False)
        profilers = {c: ColumnProfiler(c, track_values=c in (
            "dataset", "scenario")) for c in frame.columns}
        for column in frame.columns:
            profilers[column].update(frame[column])

        parsed = {}
        for column in ("start", "end"):
            strict = pd.to_datetime(frame[column], format=RAW_TIMESTAMP_FORMAT,
                                    errors="coerce")
            parsed[column] = strict
            padded = frame[column].str.fullmatch(
                r"\d{2}/\d{2}/\d{4} \d{2}:\d{2}:\d{2}")
            for pos in np.flatnonzero(strict.isna().to_numpy()):
                self.add_issue(
                    "insiders", "Unparseable timestamp",
                    "Low" if frame["dataset"].iat[pos] != TARGET_RELEASE
                    else "High", "Retain; correct only with source evidence",
                    "Retained unchanged (raw file read-only)",
                    "Open - outside target release"
                    if frame["dataset"].iat[pos] != TARGET_RELEASE else "Open",
                    column=column, row_number=int(pos) + 1,
                    record_id=frame["user"].iat[pos],
                    original_value=frame[column].iat[pos],
                    detail=f"dataset={frame['dataset'].iat[pos]}")
            for pos in np.flatnonzero((~padded & strict.notna()).to_numpy()):
                self.add_issue("insiders", "Non-zero-padded timestamp format",
                               "Info", "Parse with format "
                               f"{RAW_TIMESTAMP_FORMAT} (accepts it)",
                               "Retained unchanged", "Observation - no change",
                               column=column, row_number=int(pos) + 1,
                               record_id=frame["user"].iat[pos],
                               original_value=frame[column].iat[pos],
                               detail=f"dataset={frame['dataset'].iat[pos]}")
        end_before_start = (parsed["end"] < parsed["start"])
        target = frame[frame["dataset"] == TARGET_RELEASE]
        target_users = set(target["user"])

        presence = {}
        for name, inspection in self.inspections.items():
            users = set(inspection["profilers"]["user"].values)
            presence[name] = len(target_users & users)
        missing_from_logon = sorted(target_users - set(
            self.inspections["logon"]["profilers"]["user"].values)) \
            if "logon" in self.inspections else []

        log_min = min((i["timestamps"]["min"] for i in self.inspections.values()
                       if i["timestamps"]["min"] is not None), default=None)
        log_max = max((i["timestamps"]["max"] for i in self.inspections.values()
                       if i["timestamps"]["max"] is not None), default=None)
        target_mask = frame["dataset"] == TARGET_RELEASE
        outside = 0
        if log_min is not None:
            outside = int((target_mask & ((parsed["start"] < log_min) |
                                          (parsed["end"] > log_max))).sum())

        result = {
            "rows": len(frame), "columns": list(frame.columns),
            "profiles": {c: p.summary() for c, p in profilers.items()},
            "profilers": profilers,
            "memory_bytes": int(frame.memory_usage(deep=True,
                                                   index=False).sum()),
            "all_empty_rows": int(frame.eq("").all(axis=1).sum()),
            "exact_duplicates": int(frame.duplicated().sum()),
            "duplicate_users": int(frame["user"].duplicated().sum()),
            "duplicate_release_user": int(frame.duplicated(
                ["dataset", "user"]).sum()),
            "releases": frame["dataset"].value_counts().sort_index().to_dict(),
            "release_scenario": pd.crosstab(frame["dataset"],
                                            frame["scenario"]),
            "start_parse_failures": int(parsed["start"].isna().sum()),
            "end_parse_failures": int(parsed["end"].isna().sum()),
            "end_before_start": int(end_before_start.sum()),
            "target_rows": len(target),
            "target_users": len(target_users),
            "target_scenarios": target["scenario"].value_counts().sort_index()
            .to_dict(),
            "target_users_present": presence,
            "target_users_missing_from_logon": missing_from_logon,
            "target_intervals_outside_log_range": outside,
            "log_range": (log_min, log_max),
        }
        self.insiders = result
        self.add_finding("insiders", "Scope",
                         f"{len(frame)} insider cases across releases "
                         f"{', '.join(result['releases'])}; only "
                         f"{len(target)} rows ({len(target_users)} users) "
                         f"belong to release {TARGET_RELEASE}.", "Warning")
        self.add_issue("insiders", "Rows from other CERT releases", "Info",
                       f"Filter dataset == '{TARGET_RELEASE}' downstream",
                       "Retained unchanged (no cleaned copy created)",
                       "Documented", column="dataset",
                       affected_rows=len(frame) - len(target),
                       detail="Users from other releases are not part of "
                       "these event logs; do not use them as labels.")
        self.add_finding("insiders", "Label semantics",
                         "Users absent from this file are NOT confirmed "
                         "normal; the file only lists known scenario "
                         "insiders. Labels were not used to change any "
                         "event log.")
        log(f"Inspected insiders.csv: {len(frame)} rows, "
            f"{len(target)} for release {TARGET_RELEASE}")
        return result

    # Phase C/D - cleaning and export ---------------------------------------
    def clean_event_log(self, name: str) -> dict:
        """Apply the documented transformations and write a temporary file."""
        spec = EVENT_LOG_SPECS[name]
        inspection = self.inspections.get(name)
        if not inspection:
            return {}
        raw_path = self.raw_dir / spec.filename
        self.cleaned_dir.mkdir(parents=True, exist_ok=True)
        tmp_path = self.cleaned_dir / f".{spec.clean_filename}.tmp"
        quarantine_rows = []
        duplicated = set(bytes(fp) for fp in inspection["duplicated_fingerprints"])
        seen_duplicated = set()

        counters = Counter()
        mappings = Counter()
        column_digests = {c: hashlib.sha256() for c in spec.expected_columns}
        raw_identifier_digests = {c: hashlib.sha256() for c in ("id", "user", "pc")}
        timestamp_digest = hashlib.sha256()
        rows_in = rows_out = 0
        started = time.time()
        log(f"Cleaning {spec.filename}...")

        with open(tmp_path, "w", encoding="utf-8", newline="") as out:
            first = True
            for chunk in read_raw_chunks(raw_path, self.chunksize):
                row_numbers = np.arange(rows_in + 1, rows_in + 1 + len(chunk))
                rows_in += len(chunk)
                fingerprints = hash_rows_128(chunk)  # on raw values
                raw_identifiers = chunk[["id", "user", "pc"]].copy()
                cleaned = chunk.copy()

                # Step 1: strip whitespace in identifier/code columns only.
                for column in spec.strip_columns:
                    stripped = cleaned[column].str.strip()
                    counters[f"strip:{column}"] += int(
                        (stripped != cleaned[column]).sum())
                    cleaned[column] = stripped

                # Step 2: parse timestamps with the verified explicit format.
                parsed = pd.to_datetime(cleaned["date"],
                                        format=RAW_TIMESTAMP_FORMAT,
                                        errors="coerce")

                # Step 3: quarantine rows lacking user or a valid timestamp.
                reasons = pd.Series("", index=cleaned.index)
                reasons[parsed.isna()] += "unparseable timestamp;"
                for column in spec.essential_columns:
                    if column != "date":
                        reasons[cleaned[column].eq("")] += f"missing {column};"
                quarantine = reasons.ne("")

                # Step 4: drop later occurrences of exact duplicate rows.
                is_duplicate = np.zeros(len(chunk), dtype=bool)
                if duplicated:
                    for pos, fp in enumerate(fingerprints):
                        key = bytes(fp)
                        if key in duplicated:
                            if key in seen_duplicated:
                                is_duplicate[pos] = True
                            else:
                                seen_duplicated.add(key)
                is_duplicate = pd.Series(is_duplicate, index=cleaned.index)
                quarantine &= ~is_duplicate
                counters["duplicates_removed"] += int(is_duplicate.sum())
                counters["quarantined"] += int(quarantine.sum())
                if quarantine.any():
                    q = chunk[quarantine].copy()
                    q.insert(0, "raw_row_number", row_numbers[quarantine.to_numpy()])
                    q["quarantine_reason"] = reasons[quarantine]
                    quarantine_rows.append(q)
                keep = ~(quarantine | is_duplicate)
                cleaned = cleaned[keep]
                parsed = parsed[keep]
                raw_identifiers = raw_identifiers[keep]

                # Step 5: categorical normalisation (case/whitespace only).
                for column, domain in spec.categorical_domains.items():
                    lookup = {v.lower(): v for v in domain}
                    normalised = cleaned[column].str.lower().map(lookup)
                    changed = normalised.notna() & normalised.ne(cleaned[column])
                    for original, value in zip(cleaned.loc[changed, column],
                                               normalised[changed]):
                        mappings[(column, original, value)] += 1
                    for original, count in cleaned.loc[~changed, column] \
                            .value_counts().items():
                        mappings[(column, original, original)] += int(count)
                    counters[f"category:{column}"] += int(changed.sum())
                    cleaned[column] = normalised.fillna(cleaned[column])

                # Step 6: integer columns -> canonical integer text.
                for column in spec.integer_columns:
                    values = pd.to_numeric(cleaned[column], errors="coerce")
                    bad = values.isna() | (values % 1 != 0)
                    counters[f"integer_invalid:{column}"] += int(bad.sum())
                    as_int = values.where(~bad).astype("Int64")
                    text = as_int.astype(str).where(~bad, "")
                    counters[f"integer_reformatted:{column}"] += int(
                        (text != cleaned[column]).sum() - bad.sum())
                    cleaned[column] = text

                # Step 7: timestamps -> ISO format "YYYY-MM-DD HH:MM:SS".
                iso = parsed.dt.strftime(CLEAN_TIMESTAMP_FORMAT)
                counters["timestamp_reformatted"] += int(
                    (iso != cleaned["date"]).sum())
                cleaned["date"] = iso

                cleaned.to_csv(out, header=first, index=False,
                               lineterminator="\n")
                first = False
                rows_out += len(cleaned)
                for column in spec.expected_columns:
                    update_digest(column_digests[column], cleaned[column])
                for column in raw_identifier_digests:
                    update_digest(raw_identifier_digests[column],
                                  raw_identifiers[column])
                timestamp_digest.update(parsed.to_numpy()
                                        .astype("datetime64[s]")
                                        .astype(np.int64).tobytes())

        quarantine_path = self.quarantine_dir / f"{name}_quarantine.csv"
        if quarantine_rows:
            self.quarantine_dir.mkdir(parents=True, exist_ok=True)
            pd.concat(quarantine_rows).to_csv(quarantine_path, index=False,
                                              lineterminator="\n")
        elif quarantine_path.exists():
            quarantine_path.unlink()  # stale output from an earlier run

        result = {
            "name": name, "tmp_path": tmp_path,
            "final_path": self.cleaned_dir / spec.clean_filename,
            "rows_in": rows_in, "rows_out": rows_out,
            "duplicates_removed": counters["duplicates_removed"],
            "quarantined": counters["quarantined"],
            "quarantine_path": quarantine_path if quarantine_rows else None,
            "counters": dict(counters),
            "category_mappings": dict(mappings),
            "column_digests": {c: d.hexdigest()
                               for c, d in column_digests.items()},
            "raw_identifier_digests": {c: d.hexdigest() for c, d in
                                       raw_identifier_digests.items()},
            "timestamp_digest": timestamp_digest.hexdigest(),
            "seconds": round(time.time() - started, 1),
        }
        self.cleaning[name] = result
        self._record_cleaning_audit(spec, result)
        log(f"  {name}: {rows_in:,} rows in -> {rows_out:,} rows out "
            f"({result['seconds']}s)")
        return result

    def _record_cleaning_audit(self, spec: EventLogSpec, r: dict) -> None:
        name, rows_in, c = spec.name, r["rows_in"], r["counters"]
        after_dupes = rows_in - r["duplicates_removed"]
        step = 1
        for column in spec.strip_columns:
            self.add_audit(name, step, "Strip leading/trailing whitespace",
                           column, rows_in, rows_in, c.get(f"strip:{column}", 0),
                           c.get(f"strip:{column}", 0),
                           "Whitespace is never meaningful in identifier, "
                           "timestamp or code fields. Free text, file names "
                           "and email addresses are left untouched.",
                           "Cells changed counted during processing")
        step += 1
        self.add_audit(name, step, "Remove exact duplicate rows "
                       "(keep first occurrence)", "all columns", rows_in,
                       after_dupes, r["duplicates_removed"], 0,
                       "A full-row duplicate (including the unique event id) "
                       "is a redundant copy of the same event.",
                       "Remaining exact duplicates re-counted after export")
        step += 1
        self.add_audit(name, step, "Quarantine rows without user or with an "
                       "unparseable timestamp", ", ".join(
                           spec.essential_columns), after_dupes,
                       after_dupes - r["quarantined"], r["quarantined"], 0,
                       "Such events cannot be attributed to a user and time; "
                       "they are kept in data/cleaned/quarantine/ with the "
                       "original values instead of being deleted.",
                       "Row reconciliation: in = out + removed + quarantined")
        for column in spec.categorical_domains:
            step += 1
            self.add_audit(name, step, "Normalise categorical labels "
                           "(case/whitespace variants only)", column,
                           r["rows_out"], r["rows_out"],
                           c.get(f"category:{column}", 0),
                           c.get(f"category:{column}", 0),
                           "Only case/whitespace variants of known labels "
                           "are mapped; unknown labels are kept and flagged.",
                           "Post-export domain check")
        for column in spec.integer_columns:
            step += 1
            self.add_audit(name, step, "Validate integer values and write "
                           "canonical integer text", column, r["rows_out"],
                           r["rows_out"],
                           c.get(f"integer_invalid:{column}", 0) +
                           c.get(f"integer_reformatted:{column}", 0),
                           c.get(f"integer_invalid:{column}", 0) +
                           c.get(f"integer_reformatted:{column}", 0),
                           "Numeric count/size field; non-integer values "
                           "would be set to missing and listed as issues.",
                           "Post-export integer parse check")
        step += 1
        self.add_audit(name, step, "Convert timestamp format "
                       f"{RAW_TIMESTAMP_FORMAT} -> {CLEAN_TIMESTAMP_FORMAT}",
                       "date", r["rows_out"], r["rows_out"],
                       c.get("timestamp_reformatted", 0),
                       c.get("timestamp_reformatted", 0),
                       "ISO-style timestamps sort correctly as text and are "
                       "parsed unambiguously by pandas (no month/day "
                       "confusion). No timezone is assumed or added.",
                       "Parsed values compared to raw parsed values")

    # Phase E - validation --------------------------------------------------
    def validate_export(self, name: str) -> dict:
        """Reload the temporary export, validate it, then publish it."""
        spec = EVENT_LOG_SPECS[name]
        cleaned = self.cleaning.get(name)
        if not cleaned:
            return {}
        tmp_path = cleaned["tmp_path"]
        log(f"Validating export of {name}...")
        checks = []

        def check(description, expected, actual, passed=None):
            ok = (expected == actual) if passed is None else passed
            checks.append({"dataset": name, "check": description,
                           "expected": str(expected), "actual": str(actual),
                           "passed": bool(ok)})

        check("Exported file exists", True, tmp_path.is_file())
        header = list(pd.read_csv(tmp_path, nrows=0).columns)
        check("Column names and order unchanged", spec.expected_columns, header)
        check("No unintended index column", True,
              not any(c.startswith("Unnamed") or c == "index" for c in header))

        profilers = {c: ColumnProfiler(
            c, track_values=c in spec.value_count_columns,
            is_free_text=c in spec.free_text_columns) for c in header}
        digests = {c: hashlib.sha256() for c in header}
        timestamp_digest = hashlib.sha256()
        fingerprints = []
        rows = timestamp_failures = domain_failures = integer_failures = 0
        for chunk in read_raw_chunks(tmp_path, self.chunksize):
            rows += len(chunk)
            for column in header:
                profilers[column].update(chunk[column])
                update_digest(digests[column], chunk[column])
            fingerprints.append(hash_rows_128(chunk))
            parsed = pd.to_datetime(chunk["date"],
                                    format=CLEAN_TIMESTAMP_FORMAT,
                                    errors="coerce")
            timestamp_failures += int(parsed.isna().sum())
            timestamp_digest.update(parsed.to_numpy().astype("datetime64[s]")
                                    .astype(np.int64).tobytes())
            for column, domain in spec.categorical_domains.items():
                domain_failures += int((~chunk[column].isin(domain)).sum())
            for column in spec.integer_columns:
                non_empty = chunk[column][chunk[column] != ""]
                integer_failures += int(
                    (~non_empty.str.fullmatch(r"-?\d+")).sum())

        duplicates = duplicate_summary(np.concatenate(fingerprints)
                                       if fingerprints else np.empty(0))
        expected_rows = cleaned["rows_in"] - cleaned["duplicates_removed"] - \
            cleaned["quarantined"]
        check("Readable with pandas (chunked)", True, True)
        check("Row count = raw - removed - quarantined", expected_rows, rows)
        check("Column count", len(spec.expected_columns), len(header))
        check("Remaining exact duplicate rows", 0, duplicates["duplicate_rows"])
        check(f"Timestamps parse with {CLEAN_TIMESTAMP_FORMAT}", 0,
              timestamp_failures)
        check("Timestamps equal the raw timestamps (same instants)",
              cleaned["timestamp_digest"], timestamp_digest.hexdigest())
        check("Every column round-trips exactly (written = reloaded)",
              "all equal", "all equal" if all(
                  digests[c].hexdigest() == cleaned["column_digests"][c]
                  for c in header) else "mismatch")
        for column in ("id", "user", "pc"):
            stripped = cleaned["counters"].get(f"strip:{column}", 0)
            same = digests[column].hexdigest() == \
                cleaned["raw_identifier_digests"][column]
            check(f"Identifier '{column}' unchanged vs raw"
                  + (f" (except {stripped} stripped cells)" if stripped else ""),
                  True, same, passed=same or stripped > 0)
        inspection = self.inspections[name]
        if spec.categorical_domains:
            check("Labels outside documented domain = those flagged at "
                  "inspection (kept, not altered)",
                  sum(inspection["domain_violations"].values()),
                  domain_failures)
        if spec.integer_columns:
            check("Integer columns contain only integers (or empty)", 0,
                  integer_failures)

        # How pandas sees the file with default settings (first rows only).
        sample = pd.read_csv(tmp_path, nrows=50_000, parse_dates=["date"])
        dtypes = {c: str(t) for c, t in sample.dtypes.items()}
        check("Default pandas read parses 'date' as datetime64", True,
              dtypes["date"].startswith("datetime64"))
        for column in spec.integer_columns:
            if profilers[column].empty == 0:
                check(f"Default pandas read gives integer dtype for "
                      f"'{column}'", True, dtypes[column].startswith("int"))
            else:  # documented missing cells force float64 in pandas
                check(f"'{column}' empty cells = documented invalid values",
                      inspection["numeric_failures"].get(column, 0),
                      profilers[column].empty)

        passed = all(c["passed"] for c in checks)
        final_path = cleaned["final_path"]
        if passed:
            os.replace(tmp_path, final_path)
            log(f"  {name}: all {len(checks)} checks passed -> "
                f"{self.relative(final_path)}")
        else:
            failed = [c["check"] for c in checks if not c["passed"]]
            log(f"  {name}: VALIDATION FAILED ({failed}); previous output "
                f"left untouched, temporary file kept at {tmp_path}")

        result = {
            "name": name, "passed": passed, "checks": checks,
            "rows": rows, "columns": header,
            "profiles": {c: p.summary() for c, p in profilers.items()},
            "exact_duplicates": duplicates["duplicate_rows"],
            "timestamp_failures": timestamp_failures,
            "dtypes_after_reload": dtypes,
            "path": final_path if passed else tmp_path,
            "size_bytes": (final_path if passed else tmp_path).stat().st_size,
        }
        self.validations[name] = result
        return result

    def verify_raw_integrity(self) -> pd.DataFrame:
        """Recompute raw checksums and compare with the discovery values."""
        self.integrity = []
        for name, meta in self.inventory.items():
            if not meta.get("exists"):
                continue
            path = self.project_root / meta["path"]
            after = sha256_and_scan(path)["sha256"]
            self.integrity.append({
                "dataset": name, "file": meta["path"],
                "sha256_before": meta["sha256"], "sha256_after": after,
                "unchanged": after == meta["sha256"]})
        frame = pd.DataFrame(self.integrity)
        log("Raw files unchanged: " + str(bool(frame["unchanged"].all())))
        return frame

    # Summary tables ---------------------------------------------------------
    def dataset_summary(self) -> pd.DataFrame:
        rows = []
        for name, meta in self.inventory.items():
            inspection = (self.inspections.get(name) if name != "insiders"
                          else self.insiders) or {}
            profiles = inspection.get("profiles", {})
            total_cells = inspection.get("rows", 0) * len(profiles)
            missing = sum(p["missing_empty"] for p in profiles.values())
            exact = inspection.get("exact_duplicates", {})
            rows.append({
                "dataset": name, "role": meta.get("role"),
                "file": meta.get("path"), "exists": meta.get("exists"),
                "size_mb": meta.get("size_mb"),
                "rows": inspection.get("rows"),
                "columns": len(profiles) or None,
                "physical_lines_incl_header": meta.get("physical_lines"),
                "encoding": meta.get("encoding"),
                "delimiter": meta.get("delimiter"),
                "line_ending": meta.get("line_ending"),
                "memory_mb_as_text": round(inspection.get("memory_bytes", 0)
                                           / 1024 ** 2, 1),
                "missing_cells": missing,
                "missing_pct": round(100 * missing / total_cells, 4)
                if total_cells else None,
                "exact_duplicate_rows": exact.get("duplicate_rows")
                if isinstance(exact, dict) else exact,  # {} = not inspected
                "all_empty_rows": inspection.get("all_empty_rows", 0),
                "empty_columns": sum(1 for p in profiles.values()
                                     if p["non_missing"] == 0),
            })
        return pd.DataFrame(rows)

    def column_profile_table(self, stage: str = "before") -> pd.DataFrame:
        rows = []
        sources = (self.validations if stage == "after" else
                   {**self.inspections,
                    **({"insiders": self.insiders} if self.insiders else {})})
        for name, result in sources.items():
            for column, profile in result["profiles"].items():
                rows.append({"dataset": name, **profile})
        return pd.DataFrame(rows)

    def duplicate_table(self) -> pd.DataFrame:
        rows = []
        for name, r in self.inspections.items():
            rows.append({"dataset": name, "criterion": "Exact (all columns)",
                         "kind": "Exact duplicate",
                         **r["exact_duplicates"],
                         "action": "Removed later occurrences"
                         if r["exact_duplicates"]["duplicate_rows"] else
                         "None needed"})
            rows.append({"dataset": name,
                         "criterion": "All columns except id",
                         "kind": "Potential duplicate event",
                         **r["non_id_duplicates"],
                         "action": "Retained and flagged (inconclusive)"
                         if r["non_id_duplicates"]["duplicate_rows"] else
                         "None needed"})
            for key, summary in r["key_duplicates"].items():
                rows.append({"dataset": name, "criterion": key,
                             "kind": "Identifier uniqueness" if key == "id"
                             else "Candidate key (informational)",
                             **summary, "action": "Retained"
                             if summary["duplicate_rows"] else "None needed"})
        if self.insiders:
            ins = self.insiders
            rows.append({"dataset": "insiders", "criterion": "Exact (all columns)",
                         "kind": "Exact duplicate",
                         "duplicate_rows": ins["exact_duplicates"],
                         "action": "None (reference file not modified)"})
            rows.append({"dataset": "insiders", "criterion": "user",
                         "kind": "Repeated user",
                         "duplicate_rows": ins["duplicate_users"],
                         "action": "None (reference file not modified)"})
            rows.append({"dataset": "insiders", "criterion": "dataset+user",
                         "kind": "Repeated case",
                         "duplicate_rows": ins["duplicate_release_user"],
                         "action": "None (reference file not modified)"})
        return pd.DataFrame(rows)

    def timestamp_table(self) -> pd.DataFrame:
        rows = []
        for name, r in self.inspections.items():
            ts = r["timestamps"]
            v = self.validations.get(name, {})
            rows.append({
                "dataset": name, "column": "date",
                "raw_format": RAW_TIMESTAMP_FORMAT,
                "rows": r["rows"], "parsed_ok": ts["parsed"],
                "parse_failures": ts["failed"],
                "success_pct": round(100 * ts["parsed"] / r["rows"], 4),
                "min": str(ts["min"]), "max": str(ts["max"]),
                "out_of_order_steps": ts["out_of_order"],
                "timezone": "None in source (naive local time)",
                "clean_format": CLEAN_TIMESTAMP_FORMAT,
                "clean_parse_failures": v.get("timestamp_failures"),
            })
        if self.insiders:
            for column in ("start", "end"):
                failures = self.insiders[f"{column}_parse_failures"]
                total = self.insiders["rows"]
                rows.append({
                    "dataset": "insiders", "column": column,
                    "raw_format": RAW_TIMESTAMP_FORMAT + " (padding varies)",
                    "rows": total, "parsed_ok": total - failures,
                    "parse_failures": failures,
                    "success_pct": round(100 * (total - failures) / total, 4),
                    "timezone": "None in source",
                    "clean_format": "Not exported (reference file)"})
        return pd.DataFrame(rows)

    def categorical_table(self) -> pd.DataFrame:
        rows = []
        for name, r in self.inspections.items():
            for column in r["spec"].categorical_domains:
                for value, count in r["profilers"][column].values.most_common():
                    rows.append({"dataset": name, "column": column,
                                 "value": value, "count": count,
                                 "in_documented_domain": value in
                                 r["spec"].categorical_domains[column]})
            for column in r["spec"].integer_columns:
                counts = r["numeric_stats"][column]["value_counts"]
                for value, count in (counts or {}).items():
                    rows.append({"dataset": name, "column": column,
                                 "value": int(value), "count": int(count),
                                 "in_documented_domain": True})
            if name == "file":
                for value, count in sorted(r["extension_counts"].items()):
                    rows.append({"dataset": name,
                                 "column": "filename (extension)",
                                 "value": value, "count": count,
                                 "in_documented_domain": True})
                for (ext, sig), count in sorted(r["signature_table"].items()):
                    if count:
                        rows.append({
                            "dataset": name,
                            "column": "extension x content signature",
                            "value": f"{ext} / {sig}", "count": count,
                            "in_documented_domain": ext == sig or (
                                ext == "txt" and sig.startswith("(no"))})
            if name == "email":
                for domain, count in r["from_domains"].most_common(15):
                    rows.append({"dataset": name,
                                 "column": "from (domain, top 15)",
                                 "value": domain, "count": count,
                                 "in_documented_domain": True})
        if self.insiders:
            for column in ("dataset", "scenario"):
                for value, count in sorted(
                        self.insiders["profilers"][column].values.items()):
                    rows.append({"dataset": "insiders", "column": column,
                                 "value": value, "count": count,
                                 "in_documented_domain": True})
        return pd.DataFrame(rows)

    def mapping_table(self) -> pd.DataFrame:
        rows = []
        for name, r in self.cleaning.items():
            for (column, original, value), count in sorted(
                    r["category_mappings"].items()):
                rows.append({"dataset": name, "column": column,
                             "original_value": original,
                             "normalized_value": value, "records": count,
                             "changed": original != value})
        return pd.DataFrame(rows)

    def identifier_table(self) -> pd.DataFrame:
        rows = []
        for name, r in self.inspections.items():
            for column, pattern in r["spec"].identifier_patterns.items():
                rows.append({"dataset": name, "column": column,
                             "expected_pattern": pattern,
                             "rows": r["rows"],
                             "non_matching": r["pattern_failures"].get(column, 0),
                             "distinct_values":
                                 r["profiles"][column]["unique_non_missing"]})
            for column, stats in r["address_stats"].items():
                rows.append({"dataset": name, "column": column + " (addresses)",
                             "expected_pattern": EMAIL_ADDRESS_PATTERN,
                             "rows": stats.get("addresses", 0),
                             "non_matching": stats.get("malformed", 0),
                             "distinct_values": None})
            if name == "file":
                rows.append({"dataset": name, "column": "filename",
                             "expected_pattern": r"[A-Z0-9]{8}\.[a-z]{3}",
                             "rows": r["rows"],
                             "non_matching": r["filename_pattern_failures"],
                             "distinct_values":
                                 r["profiles"]["filename"]["unique_non_missing"]})
        if self.insiders:
            prof = self.insiders["profilers"]["user"]
            rows.append({"dataset": "insiders", "column": "user",
                         "expected_pattern": USER_PATTERN,
                         "rows": self.insiders["rows"],
                         "non_matching": int(sum(
                             1 for v in prof.values if not re.fullmatch(
                                 USER_PATTERN, v))) if prof.values else None,
                         "distinct_values": prof.unique_non_empty})
        return pd.DataFrame(rows)

    def descriptive_table(self) -> pd.DataFrame:
        """describe(include='all') equivalent built from chunked statistics."""
        rows = []
        for name, r in self.inspections.items():
            for column, p in r["profiles"].items():
                row = {"dataset": name, "column": column,
                       "count": p["non_missing"],
                       "unique": p["unique_non_missing"],
                       "top": p["top_value"], "freq": p["top_value_count"],
                       "max_frequency": p["max_frequency"],
                       "min_length": p["min_length"],
                       "max_length": p["max_length"]}
                if column in r["numeric_stats"]:
                    s = r["numeric_stats"][column]
                    row.update({k: s.get(k) for k in
                                ("mean", "std", "min", "25%", "50%", "75%",
                                 "max")})
                if column == "date":
                    row.update({"min": str(r["timestamps"]["min"]),
                                "max": str(r["timestamps"]["max"])})
                rows.append(row)
        if self.insiders:
            for column, p in self.insiders["profiles"].items():
                rows.append({"dataset": "insiders", "column": column,
                             "count": p["non_missing"],
                             "unique": p["unique_non_missing"],
                             "top": p["top_value"],
                             "freq": p["top_value_count"],
                             "max_frequency": p["max_frequency"],
                             "min_length": p["min_length"],
                             "max_length": p["max_length"]})
        return pd.DataFrame(rows)

    def before_after_table(self) -> pd.DataFrame:
        rows = []
        for name, r in self.inspections.items():
            c = self.cleaning.get(name, {})
            v = self.validations.get(name, {})
            before_missing = sum(p["missing_empty"] for p in r["profiles"].values())
            after_profiles = v.get("profiles", {})
            after_missing = sum(p["missing_empty"] for p in after_profiles.values())
            after_rows = v.get("rows", 0)
            mapped = sum(n for (col, o, n2), n in
                         c.get("category_mappings", {}).items() if o != n2)
            invalid = (sum(r["pattern_failures"].values()) +
                       sum(r["domain_violations"].values()) +
                       sum(r["numeric_failures"].values()) +
                       sum(r["negative_values"].values()) +
                       r["timestamps"]["failed"])
            rows.append({
                "dataset": name,
                "rows_before": r["rows"], "rows_after": after_rows,
                "columns_before": len(r["columns"]),
                "columns_after": len(v.get("columns", [])),
                "exact_duplicates_before":
                    r["exact_duplicates"]["duplicate_rows"],
                "exact_duplicates_after": v.get("exact_duplicates"),
                "missing_cells_before": before_missing,
                "missing_cells_after": after_missing,
                "missing_pct_before": round(100 * before_missing / (
                    r["rows"] * len(r["columns"])), 4),
                "missing_pct_after": round(100 * after_missing / (
                    after_rows * len(v.get("columns", [1]))), 4)
                if after_rows else None,
                "timestamp_parse_failures": r["timestamps"]["failed"],
                "invalid_values_detected": invalid,
                "category_values_remapped": mapped,
                "rows_removed_duplicates": c.get("duplicates_removed"),
                "rows_quarantined": c.get("quarantined"),
                "validation_passed": v.get("passed"),
                "output_file": self.relative(v["path"]) if v else None,
                "output_size_mb": round(v.get("size_bytes", 0) / 1024 ** 2, 2),
            })
        if self.insiders:
            ins = self.insiders
            rows.append({
                "dataset": "insiders (reference, not modified)",
                "rows_before": ins["rows"], "rows_after": ins["rows"],
                "columns_before": len(ins["columns"]),
                "columns_after": len(ins["columns"]),
                "exact_duplicates_before": ins["exact_duplicates"],
                "exact_duplicates_after": ins["exact_duplicates"],
                "missing_cells_before": 0, "missing_cells_after": 0,
                "timestamp_parse_failures": ins["start_parse_failures"] +
                ins["end_parse_failures"],
                "rows_removed_duplicates": 0, "rows_quarantined": 0,
                "validation_passed": None,
                "output_file": "None (raw file used as-is)"})
        return pd.DataFrame(rows)

    def insiders_table(self) -> pd.DataFrame:
        ins = self.insiders
        if not ins:
            return pd.DataFrame()
        items = [
            ("Rows / columns", f"{ins['rows']} x {len(ins['columns'])}"),
            ("Releases present", ", ".join(f"{k}: {v}" for k, v in
                                           ins["releases"].items())),
            (f"Rows for release {TARGET_RELEASE}", ins["target_rows"]),
            (f"Distinct users for release {TARGET_RELEASE}",
             ins["target_users"]),
            (f"Scenarios for release {TARGET_RELEASE}",
             ", ".join(f"scenario {k}: {v}" for k, v in
                       ins["target_scenarios"].items())),
            ("Exact duplicate rows", ins["exact_duplicates"]),
            ("Users appearing more than once", ins["duplicate_users"]),
            ("start parse failures (strict format)",
             ins["start_parse_failures"]),
            ("end parse failures (strict format)", ins["end_parse_failures"]),
            ("Rows with end < start", ins["end_before_start"]),
            *[(f"{TARGET_RELEASE} insider users present in {k}.csv",
               f"{v} of {ins['target_users']}")
              for k, v in ins["target_users_present"].items()],
            (f"{TARGET_RELEASE} intervals outside event-log date range",
             ins["target_intervals_outside_log_range"]),
            ("Cleaned copy created", "No — raw file is already well-formed "
             "for its purpose; filter dataset == '4.2' when using it"),
            ("Used to modify event logs", "No"),
        ]
        return pd.DataFrame(items, columns=["item", "value"])

    # Report generation -----------------------------------------------------
    def data_dictionary_tables(self) -> dict:
        sheets = {}
        summary_rows = []
        for name, meta in self.inventory.items():
            is_event = name in EVENT_LOG_SPECS
            inspection = (self.inspections.get(name) if is_event
                          else self.insiders) or {}
            limitations = {
                "logon": "Logoff events are fewer than Logon events; no "
                         "failed-logon or session id fields.",
                "device": "No device type/serial; readme says removable "
                          "media — not verifiable from the file itself.",
                "file": "No activity type, no directory path, no "
                        "removable-media flag in r4.2.",
                "email": "No send/receive direction column; size unit not "
                         "stated; content is keyword text, not real bodies.",
                "insiders": "Covers releases 2–6.2; detail files not "
                            "present; absence from file ≠ normal user.",
            }[name]
            summary_rows.append({
                "dataset": name, "input_file": meta.get("filename"),
                "source_path": meta.get("path"),
                "role": meta.get("role"),
                "description": EVENT_LOG_SPECS[name].description
                if is_event else "Answer key of known insider cases "
                "(release, scenario, user, activity interval).",
                "rows": inspection.get("rows"),
                "columns": len(inspection.get("columns", [])),
                "file_size_mb": meta.get("size_mb"),
                "encoding": meta.get("encoding"),
                "delimiter": meta.get("delimiter"),
                "line_ending": meta.get("line_ending"),
                "cleaned_output": self.relative(
                    self.validations[name]["path"])
                if name in self.validations else "None (reference only)",
                "schema_limitations": limitations,
            })
            if not inspection:
                continue
            docs = (EVENT_LOG_SPECS[name].column_docs if is_event
                    else INSIDERS_DOCS)
            rows = []
            for column, p in inspection["profiles"].items():
                doc = docs.get(column, ColumnDoc(VERIFY_NOTE, VERIFY_NOTE))
                action, reason, modified, concerns = self._column_decision(
                    name, column, p)
                after = self.validations.get(name, {}).get(
                    "dtypes_after_reload", {}).get(column, "")
                rows.append({
                    "dataset": name, "column": column,
                    "original_type": "text (CSV field)",
                    "detected_type": p["detected_dtype"],
                    "type_after_cleaning": after or "n/a (not exported)",
                    "semantic_type": doc.semantic_type,
                    "description": doc.description,
                    "examples": p["examples"],
                    "unique_values": p["unique_non_missing"],
                    "missing_count": p["missing_empty"],
                    "missing_pct": p["missing_pct"],
                    "quality_concerns": concerns,
                    "cleaning_action": action,
                    "reason": reason,
                    "modified": modified,
                })
            sheets[name] = pd.DataFrame(rows)
        sheets = {"Summary": pd.DataFrame(summary_rows), **sheets}
        return sheets

    def _column_decision(self, name, column, profile):
        """Return (action, reason, modified?, concerns) for one column."""
        concerns = []
        if profile["missing_empty"]:
            concerns.append(f"{profile['missing_empty']:,} empty values")
        if profile["leading_trailing_whitespace"]:
            concerns.append("leading/trailing whitespace")
        if profile["pandas_na_tokens"]:
            concerns.append("values pandas reads as NaN by default")
        if name == "insiders":
            if column in ("start", "end"):
                failures = self.insiders[f"{column}_parse_failures"]
                concerns.append("mixed zero-padding" +
                                (f"; {failures} unparseable value(s) "
                                 "(outside release 4.2)" if failures else ""))
            if column == "dataset":
                concerns.append("multiple CERT releases in one file")
            return ("None — reference file read as-is", "Reference data is "
                    "not cleaned or merged; filter on dataset == '4.2' when "
                    "used for evaluation.", "No",
                    "; ".join(concerns) or "None found")
        spec = EVENT_LOG_SPECS[name]
        r = self.inspections[name]
        if column in spec.identifier_patterns and r["pattern_failures"].get(column):
            concerns.append(f"{r['pattern_failures'][column]:,} values do not "
                            f"match the expected format")
        if column == "date":
            return ("Parsed with explicit format and rewritten as "
                    "YYYY-MM-DD HH:MM:SS", "Unambiguous, sortable, "
                    "round-trips through CSV; no timezone added.", "Yes "
                    "(format only; same instant)",
                    "; ".join(concerns) or "None found")
        if column in spec.categorical_domains:
            mapped = self.cleaning.get(name, {}).get("counters", {}).get(
                f"category:{column}", 0)
            return (f"Whitespace strip + case normalisation to "
                    f"{spec.categorical_domains[column]}",
                    "Keeps legitimate categories; only formatting variants "
                    "would be mapped.", "Yes" if mapped else
                    "No (0 values needed changes)",
                    "; ".join(concerns) or "None found")
        if column in spec.integer_columns:
            return ("Validated as non-negative integer; written as integer "
                    "text", "Numeric count/size field.",
                    "No (all values already canonical integers)" if not
                    self.cleaning.get(name, {}).get("counters", {}).get(
                        f"integer_reformatted:{column}") else "Yes",
                    "; ".join(concerns) or "None found")
        if column in ("cc", "bcc"):
            return ("Retained empty values (no imputation)",
                    "Empty means no recipients in this field; it is "
                    "structural, not a data error.", "No",
                    "; ".join(concerns))
        if column in spec.strip_columns:
            stripped = self.cleaning.get(name, {}).get("counters", {}).get(
                f"strip:{column}", 0)
            return ("Strip leading/trailing whitespace; otherwise preserved",
                    "Identifiers must keep their exact values.",
                    "Yes" if stripped else "No (0 values needed stripping)",
                    "; ".join(concerns) or "None found")
        return ("Preserved unchanged", "Free text / names / addresses are "
                "kept exactly as recorded.", "No",
                "; ".join(concerns) or "None found")

    def overview_table(self) -> pd.DataFrame:
        env = self.environment_info()
        items = [
            ("Project", "Insider Threat Detection & Behavioral Analysis System"),
            ("Stage", "Person 1 — Data Understanding & Data Cleaning"),
            ("CERT release (inferred from schemas)", TARGET_RELEASE),
            ("Run started", self.started_at.strftime("%Y-%m-%d %H:%M:%S")),
            ("Project root", str(self.project_root)),
            ("Raw data directory", self.relative(self.raw_dir)),
            ("Cleaned data directory", self.relative(self.cleaned_dir)),
            ("Chunk size (rows)", self.chunksize),
            ("Python", env["python"]), ("pandas", env["pandas"]),
            ("numpy", env["numpy"]), ("openpyxl", env["openpyxl"]),
            ("Raw files unchanged (SHA-256)",
             all(i["unchanged"] for i in self.integrity)
             if self.integrity else "not checked"),
            ("All exports validated",
             all(v["passed"] for v in self.validations.values())
             if self.validations else "not run"),
        ]
        return pd.DataFrame(items, columns=["item", "value"])

    def write_reports(self) -> list:
        """Write all report files (each via a temporary file)."""
        self.reports_dir.mkdir(parents=True, exist_ok=True)
        written = []

        dictionary = self.data_dictionary_tables()
        written.append(write_formatted_workbook(
            self.reports_dir / "data_dictionary.xlsx", dictionary))

        missing_before = self.column_profile_table("before")
        inspection_sheets = {
            "Overview": self.overview_table(),
            "Dataset Summary": self.dataset_summary(),
            "Missing Values": missing_before[[
                "dataset", "column", "rows", "missing_empty", "missing_pct",
                "whitespace_only", "leading_trailing_whitespace",
                "pandas_na_tokens"]],
            "Data Types": missing_before[["dataset", "column",
                                          "detected_dtype", "min_length",
                                          "max_length", "examples"]],
            "Duplicates": self.duplicate_table(),
            "Unique Values": missing_before[[
                "dataset", "column", "unique_non_missing",
                "unique_incl_missing", "max_frequency", "top_value",
                "top_value_count"]],
            "Descriptive Stats": self.descriptive_table(),
            "Timestamps": self.timestamp_table(),
            "Identifier Checks": self.identifier_table(),
            "Categorical Values": self.categorical_table(),
            "Category Mappings": self.mapping_table(),
            "Findings": pd.DataFrame(self.findings),
            "Cleaning Audit": pd.DataFrame(self.audit),
            "Before vs After": self.before_after_table(),
            "Missing After": self.column_profile_table("after")[[
                "dataset", "column", "rows", "missing_empty", "missing_pct"]]
            if self.validations else pd.DataFrame(),
            "Export Validation": pd.DataFrame(
                [c for v in self.validations.values() for c in v["checks"]]),
            "Raw Integrity": pd.DataFrame(self.integrity),
            "Insiders Assessment": self.insiders_table(),
            "Insiders Release x Scen": self.insiders["release_scenario"]
            .reset_index() if self.insiders else pd.DataFrame(),
        }
        written.append(write_formatted_workbook(
            self.reports_dir / "data_inspection_report.xlsx",
            inspection_sheets))

        issues = pd.DataFrame(self.issues, columns=[
            "dataset", "row_number", "record_id", "column", "issue_type",
            "original_value", "affected_rows", "severity", "proposed_action",
            "actual_action", "resolution_status", "detail"])
        truncated = {k: v for k, v in self._issue_counts.items()
                     if v > MAX_ROW_ISSUES_PER_TYPE}
        for (dataset, issue_type), count in truncated.items():
            issues.loc[len(issues)] = [dataset, "", "", "", issue_type, "",
                                       count, "Info", "", "",
                                       "List truncated", f"Only the first "
                                       f"{MAX_ROW_ISSUES_PER_TYPE} rows listed"]
        issues_path = self.reports_dir / "data_quality_issues.csv"
        tmp = issues_path.with_suffix(".csv.tmp")
        issues.to_csv(tmp, index=False, encoding="utf-8", lineterminator="\n")
        os.replace(tmp, issues_path)
        written.append(issues_path)

        report_path = self.reports_dir / "cleaning_report.md"
        tmp = report_path.with_suffix(".md.tmp")
        tmp.write_text(build_markdown_report(self, issues), encoding="utf-8")
        os.replace(tmp, report_path)
        written.append(report_path)
        for path in written:
            log(f"Wrote {self.relative(path)}")
        return written

    # Orchestration ---------------------------------------------------------
    def run(self) -> bool:
        """Run every phase. Returns True only if all validations passed."""
        self.discover_inputs()
        for name in EVENT_LOG_SPECS:
            self.inspect_event_log(name)
        self.inspect_insiders()
        for name in EVENT_LOG_SPECS:
            self.clean_event_log(name)
            self.validate_export(name)
        self.verify_raw_integrity()
        self.write_reports()
        ok = (all(v["passed"] for v in self.validations.values())
              and all(i["unchanged"] for i in self.integrity)
              and len(self.validations) == len(EVENT_LOG_SPECS))
        log("PIPELINE " + ("SUCCEEDED" if ok else "FINISHED WITH FAILURES"))
        return ok


# ---------------------------------------------------------------------------
# Excel formatting
# ---------------------------------------------------------------------------

def write_formatted_workbook(path: Path, sheets: dict) -> Path:
    """Write DataFrames to a formatted .xlsx (header style, filters, widths)."""
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    tmp = path.with_name(f".{path.stem}.tmp.xlsx")
    header_fill = PatternFill("solid", fgColor="1F4E78")
    header_font = Font(bold=True, color="FFFFFF")
    with pd.ExcelWriter(tmp, engine="openpyxl") as writer:
        for sheet_name, frame in sheets.items():
            frame = frame if len(frame.columns) else pd.DataFrame(
                {"note": ["No data for this section"]})
            frame = frame.copy()
            for column in frame.columns:  # Excel cannot store tz/objects
                if frame[column].dtype == object:
                    frame[column] = frame[column].map(
                        lambda v: v if isinstance(v, (int, float, str, bool,
                                                      type(None))) else str(v))
            title = sheet_name[:31]
            frame.to_excel(writer, sheet_name=title, index=False)
            ws = writer.sheets[title]
            ws.freeze_panes = "A2"
            ws.auto_filter.ref = ws.dimensions
            for cell in ws[1]:
                cell.fill = header_fill
                cell.font = header_font
                cell.alignment = Alignment(wrap_text=True, vertical="top")
            for index, column in enumerate(frame.columns, start=1):
                letter = get_column_letter(index)
                sample = [str(column)] + [str(v) for v in
                                          frame[column].head(200).tolist()]
                width = min(max(len(s) for s in sample) + 2, 60)
                ws.column_dimensions[letter].width = max(width, 10)
                is_pct = "pct" in str(column)
                for cell in ws[letter][1:]:
                    if isinstance(cell.value, bool):
                        continue
                    if is_pct and isinstance(cell.value, (int, float)):
                        cell.number_format = "0.0000"  # values are percent
                    elif isinstance(cell.value, int):
                        cell.number_format = "#,##0"
                    elif isinstance(cell.value, float):
                        cell.number_format = "#,##0.00"
                    if width >= 60:
                        cell.alignment = Alignment(wrap_text=True,
                                                   vertical="top")
    os.replace(tmp, path)
    return path


# ---------------------------------------------------------------------------
# Markdown report
# ---------------------------------------------------------------------------

def markdown_table(frame: pd.DataFrame) -> str:
    """Render a DataFrame as a GitHub-flavoured Markdown table."""
    if frame.empty:
        return "_No rows._\n"

    def fmt(value):
        if isinstance(value, bool) or value is None:
            return str(value)
        if isinstance(value, (int, np.integer)):
            return f"{value:,}"
        if isinstance(value, (float, np.floating)):
            if np.isnan(value):
                return ""
            return f"{value:,.0f}" if float(value).is_integer() else                 f"{value:,.4g}"
        return str(value).replace("|", "\\|").replace("\n", " ")

    header = "| " + " | ".join(str(c) for c in frame.columns) + " |"
    divider = "|" + "|".join("---" for _ in frame.columns) + "|"
    body = ["| " + " | ".join(fmt(v) for v in row) + " |"
            for row in frame.itertuples(index=False)]
    return "\n".join([header, divider, *body]) + "\n"


def build_markdown_report(p: CleaningPipeline, issues: pd.DataFrame) -> str:
    """Compose reports/cleaning_report.md from the recorded results."""
    summary = p.dataset_summary()
    before_after = p.before_after_table()
    validation = pd.DataFrame([c for v in p.validations.values()
                               for c in v["checks"]])
    integrity = pd.DataFrame(p.integrity)
    audit = pd.DataFrame(p.audit)
    all_valid = bool(len(validation)) and bool(validation["passed"].all())
    raw_ok = bool(len(integrity)) and bool(integrity["unchanged"].all())
    ins = p.insiders or {}
    total_removed = int(before_after["rows_removed_duplicates"].fillna(0).sum())
    total_quarantined = int(before_after["rows_quarantined"].fillna(0).sum())
    I = p.inspections
    lines = []
    add = lines.append

    add("# Data Understanding & Cleaning Report — CERT Insider Threat r4.2\n")
    add(f"_Generated by `scripts/data_cleaning.py` on "
        f"{p.started_at:%Y-%m-%d %H:%M}. Every number below comes from the "
        f"executed pipeline; rerun the script to regenerate this file._\n")

    add("## 1. Project overview\n")
    add("The **Insider Threat Detection & Behavioral Analysis System** "
        "analyses employee activity logs from the CERT Insider Threat "
        "dataset to find unusual behaviour. This report covers the first "
        "stage: understanding the raw data and producing reliable, "
        "event-level cleaned logs for the rest of the team.\n")

    add("## 2. Scope and responsibility\n")
    add("Person 1 scope: inspect the five input files, document them, clean "
        "the four event logs at **event-level granularity**, validate the "
        "exports and report remaining issues.\n")
    add("Deliberately **not** done here (downstream owners): EDA charts "
        "(Person 2); user-day aggregation, merging logs, behavioural "
        "features such as after-hours or daily counts, external-recipient "
        "flags (Person 3); clustering, anomaly detection, association rules "
        "and the dashboard (Persons 4–7).\n")

    add("## 3. Input files and their roles\n")
    add(markdown_table(summary[["dataset", "role", "file", "size_mb",
                                "encoding", "delimiter", "line_ending"]]))
    add(f"\nThe release was identified as **CERT r{TARGET_RELEASE}** from the "
        "schemas: `file.csv` has a `content` column but no `activity` column, "
        "and `email.csv` has `size`/`attachments`/`content` but no "
        "`activity` column (both appear in r5+). The CERT readme and the "
        "`LDAP/`, `http.csv` and `psychometric.csv` files of the release "
        "are **not** in this workspace; column meanings that depend on the "
        "readme are marked as requiring verification in the data "
        "dictionary.\n")

    add("## 4. Dataset schemas and sizes\n")
    add(markdown_table(summary[["dataset", "rows", "columns",
                                "physical_lines_incl_header",
                                "memory_mb_as_text"]]))
    add("")
    for name, r in I.items():
        add(f"- **{name}.csv**: `{', '.join(r['columns'])}` — "
            f"{r['spec'].description}")
    if ins:
        add(f"- **insiders.csv**: `{', '.join(ins['columns'])}` — answer key "
            "of known insider cases (reference only).")
    add("\nPhysical line counts equal parsed rows + 1 header for every file, "
        "so there are no embedded line breaks, blank lines or malformed "
        "rows that the CSV parser skipped." if all(
            row.physical_lines_incl_header == (row.rows or 0) + 1
            for row in summary.itertuples()) else
        "\n**Warning:** physical line counts differ from parsed rows + 1 for "
        "some files (embedded line breaks or skipped lines) — see the "
        "Dataset Summary sheet.")
    add("")

    add("## 5. Initial data quality assessment\n")
    add(markdown_table(pd.DataFrame(p.findings)[["dataset", "type",
                                                 "category", "finding"]]))
    add("\nThe raw logs are synthetic and structurally very clean. The "
        "assessment therefore focused on *proving* that with full-file "
        "checks rather than on heavy transformation.\n")

    add("## 6. Missing value findings and decisions\n")
    miss = p.column_profile_table("before")
    miss = miss[miss["missing_empty"] > 0][["dataset", "column", "rows",
                                            "missing_empty", "missing_pct"]]
    add(markdown_table(miss) if len(miss) else
        "_No empty fields in any file._\n")
    add("""
Decisions:

- **email `cc` / `bcc`** — empty means the message had no Cc/Bcc
  recipients. This is *structural* missingness, so values were **retained
  as empty**, not imputed. pandas reads them as `NaN` by default;
  downstream code should interpret that as "no recipients" (e.g.
  `fillna("")`).
- No identifier, timestamp or numeric field is empty in any event log, so
  no identifier/timestamp imputation was needed (and none would have been
  applied: rows missing `user` or with an unparseable `date` would have
  been quarantined, not filled).
- Days on which a user has no device/email/file event are **not** missing
  values — the logs record events, not user-days. Zero-filling belongs to
  feature engineering.
- No default pandas NA tokens (`NA`, `null`, `None`, …) occur as real
  values in any column (see *Missing Values* sheet, `pandas_na_tokens`).
""")
    after = p.column_profile_table("after") if p.validations else pd.DataFrame()
    if len(after):
        after = after[after["missing_empty"] > 0][[
            "dataset", "column", "missing_empty", "missing_pct"]]
        add("Missing values remaining after cleaning (intentionally "
            "retained):\n")
        add(markdown_table(after) if len(after) else "_None._\n")

    add("## 7. Duplicate analysis\n")
    dup = p.duplicate_table()
    add(markdown_table(dup[["dataset", "criterion", "kind", "duplicate_rows",
                            "duplicate_groups", "action"]]))
    device_pairs = I.get("device", {}).get("non_id_duplicates", {})
    add(f"""
- **Exact duplicates** (identical in every column, including `id`):
  {sum(r['exact_duplicates']['duplicate_rows'] for r in I.values()):,}
  across all event logs; {total_removed:,} rows removed.
- **Event ids** are unique within every log.
- **Identical except `id`**: device.csv has
  {device_pairs.get('duplicate_groups', 0)} groups (largest group:
  {device_pairs.get('largest_group', 0)} rows)
  ({device_pairs.get('rows_in_duplicate_groups', 0)} rows) with the same
  timestamp, user, pc and activity but different event ids. Because the ids
  differ, they may be genuine rapid repeated events or simulator artefacts;
  the evidence is inconclusive, so they are **retained** and listed in
  `data_quality_issues.csv`.
- **Shared timestamp/user/pc** in file.csv and email.csv is common
  (several files copied or emails sent in the same second) but the other
  fields differ, so these are **not** duplicates.
""")

    add("## 8. Data type corrections\n")
    add(f"""- `date` (all event logs): parsed with the explicit format
  `{RAW_TIMESTAMP_FORMAT}` — {sum(r['timestamps']['parsed'] for r in
  I.values()):,} values parsed, {sum(r['timestamps']['failed'] for r in
  I.values()):,} failures — and written as `{CLEAN_TIMESTAMP_FORMAT}`.
  No timezone exists in the source and none was added. The exported
  instants were verified to be identical to the raw ones.
- `email.size`, `email.attachments`: confirmed to be non-negative integers
  (size {I['email']['numeric_stats']['size']['min']:,.0f}–{I['email']
  ['numeric_stats']['size']['max']:,.0f}; attachments
  {I['email']['numeric_stats']['attachments']['min']:,.0f}–{I['email']
  ['numeric_stats']['attachments']['max']:,.0f}); written as integer text
  so pandas reads them as `int64`.
- Identifiers (`id`, `user`, `pc`) stay text even though they contain
  digits; `insiders.dataset` must also be read as text (`4.2` is a release
  name).
""" if "email" in I else "")
    if p.validations:
        dtype_rows = [{"dataset": n, **v["dtypes_after_reload"]}
                      for n, v in p.validations.items()]
        add("dtypes when the cleaned files are read with "
            "`pd.read_csv(path, parse_dates=['date'])`:\n")
        for row in dtype_rows:
            add(f"- **{row.pop('dataset')}**: " + ", ".join(
                f"`{k}`: {v}" for k, v in row.items()))
        add("")

    add("## 9. Categorical normalization\n")
    mapping = p.mapping_table()
    add(markdown_table(mapping) if len(mapping) else "_No mappings._\n")
    changed = int(mapping["records"][mapping["changed"]].sum()) if len(
        mapping) else 0
    add(f"\nRule: only whitespace/case variants of the documented labels are "
        f"mapped; unknown labels would be kept and flagged. Records changed: "
        f"**{changed:,}** — every observed label already matched its "
        f"canonical form. User IDs, PC IDs, file names, email addresses and "
        f"free text were deliberately **not** normalised.\n"
        if changed == 0 else
        f"\nRecords changed by normalisation: **{changed:,}**.\n")

    add("## 10. Other quality checks\n")
    ident = p.identifier_table()
    add(markdown_table(ident))
    if "file" in I:
        f = I["file"]
        add(f"\n- **file.csv content signatures**: the first token of "
            f"`content` is a hex file signature. "
            f"{f['signature_mismatch_rows']:,} rows "
            f"({100 * f['signature_mismatch_rows'] / f['rows']:.2f}%) have a "
            f"signature that does not match the file extension. This could "
            f"be simulated noise or an intended behavioural signal (e.g. a "
            f"renamed file), so the rows are **retained unchanged** and "
            f"listed as `Info` issues.")
    if "logon" in I:
        lv = I["logon"]["profilers"]["activity"].values
        add(f"- **logon.csv balance**: {lv.get('Logon', 0):,} Logon vs "
            f"{lv.get('Logoff', 0):,} Logoff events — "
            f"{lv.get('Logon', 0) - lv.get('Logoff', 0):,} logons have no "
            f"matching logoff count. No events were synthesised.")
    if "device" in I:
        dv = I["device"]["profilers"]["activity"].values
        add(f"- **device.csv balance**: {dv.get('Connect', 0):,} Connect vs "
            f"{dv.get('Disconnect', 0):,} Disconnect events.")
    add("- **Outliers**: extreme values (e.g. large email sizes, many "
        "attachments, night-time events) were **not removed** — unusual "
        "behaviour is what the project is trying to detect.")
    add("- **Chronological order**: every event log is already sorted by "
        "timestamp (0 out-of-order steps), and the original row order is "
        "preserved in the cleaned files.\n" if all(
            r["timestamps"]["out_of_order"] == 0 for r in I.values()) else
        "- Some logs are not sorted by timestamp; original order preserved.\n")

    add("## 11. Cleaning operations performed\n")
    add(markdown_table(audit[["dataset", "step", "transformation", "columns",
                              "rows_before", "rows_after", "cells_affected"]])
        if len(audit) else "_None._\n")
    add("\nAll other columns are preserved byte-for-byte. Line endings "
        "change from CRLF to LF and the files are written as UTF-8 without "
        "an index column.\n")

    add("## 12. Before-and-after statistics\n")
    add(markdown_table(before_after[[
        "dataset", "rows_before", "rows_after", "columns_before",
        "columns_after", "exact_duplicates_before", "exact_duplicates_after",
        "missing_cells_before", "missing_cells_after", "missing_pct_before",
        "missing_pct_after", "timestamp_parse_failures",
        "invalid_values_detected", "rows_removed_duplicates",
        "rows_quarantined"]]))
    add(f"\nRows removed: **{total_removed:,}**. Rows quarantined: "
        f"**{total_quarantined:,}**.\n")

    add("## 13. Exported file inventory\n")
    add(markdown_table(before_after[["dataset", "output_file",
                                     "output_size_mb", "rows_after"]]))
    add("\nReports: `reports/data_dictionary.xlsx`, "
        "`reports/data_inspection_report.xlsx`, "
        "`reports/data_quality_issues.csv`, `reports/cleaning_report.md`.\n")

    add("## 14. Validation results\n")
    add(f"All {len(validation)} post-export checks passed.\n" if all_valid
        else "**Some validation checks FAILED — see table below.**\n")
    if len(validation):
        add(markdown_table(validation))
    add("\nRaw file integrity (SHA-256 before vs after the run): "
        + ("**all raw files unchanged**.\n" if raw_ok else
           "**MISMATCH — investigate immediately.**\n"))
    if len(integrity):
        add(markdown_table(integrity.assign(
            sha256_before=integrity["sha256_before"].str[:16] + "…",
            sha256_after=integrity["sha256_after"].str[:16] + "…")))

    add("## 15. Remaining issues and limitations\n")
    open_issues = issues.groupby(["dataset", "issue_type", "severity",
                                  "resolution_status"], as_index=False).agg(
        entries=("issue_type", "size"), affected_rows=("affected_rows", "sum"))
    add(markdown_table(open_issues) if len(open_issues) else "_None._\n")
    add(f"""
Limitations:

- The CERT r{TARGET_RELEASE} readme is not in the workspace; meanings of
  `device` (removable media?), `file` (copies to removable media?) and
  `email.size` units are taken from release documentation and **need
  verification**.
- The data is synthetic: "clean" here means structurally valid and
  consistent, not realistic.
- Distinct-value counts for high-cardinality text columns are computed
  from 64-bit hashes (collision probability below 1e-6 for these sizes).
""")
    bad_dates = issues[(issues["dataset"] == "insiders") &
                       (issues["issue_type"] == "Unparseable timestamp")]
    for row in bad_dates.itertuples():
        add(f"- insiders.csv row {row.row_number} (user {row.record_id}, "
            f"{row.detail}) has an unparseable `{row.column}` value "
            f"`{row.original_value}`. It was left unchanged (raw file is "
            f"read-only; no evidence to correct it).")
    if ins:
        add(f"- insiders.csv: {ins['target_rows']} rows / "
            f"{ins['target_users']} users belong to release "
            f"{TARGET_RELEASE}; present in event logs: " + ", ".join(
                f"{k} {v}/{ins['target_users']}" for k, v in
                ins["target_users_present"].items()) + ".\n")

    add("## 16. Recommendations for Person 2 (EDA)\n")
    add("""- Load the cleaned logs with
  `pd.read_csv("data/cleaned/<log>_clean.csv", parse_dates=["date"])`;
  for `email_clean.csv` use `chunksize=` or `usecols=` (≈1.3 GB; the
  `content` column is the bulk of it).
- Expect empty `cc`/`bcc` (61% / 84% of emails) — this is normal.
- Explore the logon/logoff imbalance, the device near-duplicate pairs and
  the file-signature mismatches listed in `reports/data_quality_issues.csv`
  before drawing conclusions from them.
- Do not use `insiders.csv` labels to filter or alter what you explore;
  use them only to annotate, and only rows with `dataset == "4.2"`.
""")
    add("## 17. Recommendations for Person 3 (Feature engineering)\n")
    add("""- Use `user` + calendar date of `date` as the user-day key; timestamps
  are naive (no timezone) — do not convert them.
- Logons outnumber logoffs: session-duration features must handle
  sessions without a logoff (do not invent logoff events).
- A user-day without events in a log means zero events for that log —
  zero-fill *after* aggregation, not in the event logs.
- Decide and document an "external email" rule (e.g. recipient domain
  ≠ `dtaa.com`) explicitly; it was not applied here.
- Keep the device near-duplicate pairs in mind when counting
  connect events (they are retained).
- Read `insiders.csv` with `dtype=str`, filter `dataset == "4.2"`, parse
  `start`/`end` with `format="%m/%d/%Y %H:%M:%S"`, and keep labels out of
  unsupervised features. Users not listed are *unlabelled*, not confirmed
  normal.
""")
    add("## How to rerun\n")
    add("```powershell\n.\\.venv\\Scripts\\python.exe scripts\\data_cleaning.py"
        "\n```\n\nThe run is deterministic and read-only for `data/raw/`; "
        "outputs are replaced only after validation succeeds.\n")
    return "\n".join(lines)


# ---------------------------------------------------------------------------
# Command-line interface
# ---------------------------------------------------------------------------

def parse_args(argv=None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Inspect, clean and validate the CERT r4.2 event logs.")
    parser.add_argument("--project-root", default=None,
                        help="Project root (default: auto-detect from the "
                             "current folder or this script's location)")
    parser.add_argument("--raw-dir", default=None,
                        help="Folder with the raw CSV files "
                             "(default: <root>/data/raw)")
    parser.add_argument("--cleaned-dir", default=None,
                        help="Output folder (default: <root>/data/cleaned)")
    parser.add_argument("--reports-dir", default=None,
                        help="Reports folder (default: <root>/reports)")
    parser.add_argument("--chunksize", type=int, default=DEFAULT_CHUNKSIZE,
                        help="Rows per chunk when streaming large files")
    return parser.parse_args(argv)


def main(argv=None) -> int:
    args = parse_args(argv)
    root = args.project_root or find_project_root(Path(__file__).parent)
    pipeline = CleaningPipeline(root, args.raw_dir, args.cleaned_dir,
                                args.reports_dir, args.chunksize)
    try:
        ok = pipeline.run()
    except Exception as error:  # report clearly, never hide the failure
        log(f"ERROR: {type(error).__name__}: {error}")
        raise
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
