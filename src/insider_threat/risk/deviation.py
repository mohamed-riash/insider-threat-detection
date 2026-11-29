"""Robust behavioural deviation (notebooks/09_behavioral_deviation.ipynb).

Each feature is scored 0-100 by how far a day sits *above* a baseline, using a
robust z-score (median and MAD, with an IQR fallback), capped at
DEVIATION_Z_CAP. Two baselines are used: the user's own history (personal) and
all users together (global). Features are averaged within their behaviour
group first, so the six email features do not outweigh the three USB ones.

The personal baseline uses each user's whole history. That suits the
retrospective investigation this project does; a live system would have to use
only the days before the one being scored.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from insider_threat import config

MAD_TO_SIGMA = 1.4826
IQR_TO_SIGMA = 1.349


@dataclass
class Deviation:
    personal: pd.DataFrame  # per feature, 0-100
    global_: pd.DataFrame  # per feature, 0-100
    personal_score: pd.Series
    global_score: pd.Series
    combined_score: pd.Series

    def feature_scores(self) -> pd.DataFrame:
        """Per-feature blend of the two baselines, used to explain a day."""
        return config.DEVIATION_PERSONAL_WEIGHT * self.personal + config.DEVIATION_GLOBAL_WEIGHT * self.global_


def _to_score(values: pd.DataFrame, centre, scale) -> pd.DataFrame:
    z = ((values - centre) / scale).clip(lower=0, upper=config.DEVIATION_Z_CAP)
    return z / config.DEVIATION_Z_CAP * 100


def _scale(mad, q1, q3):
    """1.4826 x MAD, or IQR / 1.349 when MAD is zero, or 1 when both are zero."""
    iqr_scale = (q3 - q1) / IQR_TO_SIGMA
    fallback = iqr_scale.where(iqr_scale > 0, 1.0)
    return (MAD_TO_SIGMA * mad).where(mad > 0, fallback)


def global_deviation(values: pd.DataFrame) -> pd.DataFrame:
    median = values.median()
    mad = (values - median).abs().median()
    return _to_score(values, median, _scale(mad, values.quantile(0.25), values.quantile(0.75)))


def personal_deviation(values: pd.DataFrame, users: pd.Series) -> pd.DataFrame:
    grouped = values.groupby(users)
    median = grouped.transform("median")
    mad = (values - median).abs().groupby(users).transform("median")
    q1 = grouped.quantile(0.25).reindex(users).set_axis(values.index)
    q3 = grouped.quantile(0.75).reindex(users).set_axis(values.index)
    return _to_score(values, median, _scale(mad, q1, q3))


def _group_mean(scores: pd.DataFrame) -> pd.Series:
    groups = pd.DataFrame({name: scores[members].mean(axis=1) for name, members in config.FEATURE_GROUPS.items()})
    return groups.mean(axis=1)


def compute(frame: pd.DataFrame) -> Deviation:
    features = [feature for members in config.FEATURE_GROUPS.values() for feature in members]
    values = frame[features].apply(pd.to_numeric, errors="coerce").fillna(0).astype(float)
    personal = personal_deviation(values, frame["user"])
    global_ = global_deviation(values)
    personal_score = _group_mean(personal)
    global_score = _group_mean(global_)
    combined = (config.DEVIATION_PERSONAL_WEIGHT * personal_score + config.DEVIATION_GLOBAL_WEIGHT * global_score).clip(
        0, 100
    )
    return Deviation(personal, global_, personal_score, global_score, combined)


def top_evidence(frame: pd.DataFrame, deviation: Deviation, top_n: int = config.EVIDENCE_TOP_FEATURES) -> pd.Series:
    """'feature (observed: v, deviation: d) | ...' for the strongest deviations above baseline."""
    scores = deviation.feature_scores()
    columns = scores.columns.to_numpy()
    values = scores.to_numpy()
    order = np.argsort(-values, axis=1, kind="stable")[:, :top_n]
    parts = []
    for rank in range(top_n):
        index = order[:, rank]
        feature = pd.Series(columns[index], index=frame.index)
        score = pd.Series(values[np.arange(len(values)), index], index=frame.index)
        observed = pd.Series(frame[columns].to_numpy()[np.arange(len(values)), index], index=frame.index)
        text = (
            feature
            + " (observed: "
            + observed.round(2).astype(str)
            + ", deviation: "
            + score.round(1).astype(str)
            + ")"
        )
        parts.append(text.where(score > 0))
    # Scores are sorted, so once one rank is empty every later rank is empty too.
    joined = parts[0]
    for part in parts[1:]:
        joined = joined + (" | " + part).fillna("")
    return joined.fillna("No feature evidence available")
