import numpy as np
import pandas as pd
import pytest

from insider_threat import config


@pytest.fixture
def features() -> pd.DataFrame:
    """A small synthetic user-day table: 6 users x 40 days with one obvious spike."""
    rng = np.random.default_rng(0)
    users = [f"USR{index:04d}" for index in range(6)]
    days = pd.date_range("2010-01-04", periods=40, freq="D")
    frame = pd.MultiIndex.from_product([users, days], names=config.KEYS).to_frame(index=False)
    for feature in config.ALL_FEATURES:
        frame[feature] = rng.poisson(3, len(frame))
    # Sub-counts must never exceed their totals.
    frame["after_hours_login"] = np.minimum(frame["after_hours_login"], frame["login_count"])
    frame["weekend_login"] = np.minimum(frame["weekend_login"], frame["login_count"])
    for part in ["usb_after_hours", "usb_weekend_count"]:
        frame[part] = np.minimum(frame[part], frame["usb_connect_count"])
    for part in ["file_after_hours", "file_weekend_count"]:
        frame[part] = np.minimum(frame[part], frame["file_copy_count"])
    for part in ["external_email_count", "email_after_hours", "email_weekend_count"]:
        frame[part] = np.minimum(frame[part], frame["email_count"])
    spike = (frame["user"] == "USR0003") & (frame["date_only"] == days[5])
    frame.loc[spike, ["usb_connect_count", "usb_after_hours", "file_copy_count", "file_after_hours"]] = 60
    return frame
