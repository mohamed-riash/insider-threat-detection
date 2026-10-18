# Data Cleaning Report

**Dataset:** CERT Insider Threat Dataset r4.2
**Notebooks:** `notebooks/01_data_understanding.ipynb` (inspection), `notebooks/02_data_cleaning.ipynb` (cleaning)
**Data dictionary:** `reports/data_dictionary.xlsx`

## 1. Input files

| File | Rows | Columns | Size | Description |
|---|---|---|---|---|
| logon.csv | 854,859 | 5 | 55.8 MB | Logon / logoff events |
| device.csv | 405,380 | 5 | 27.6 MB | USB device connect / disconnect |
| file.csv | 445,581 | 6 | 184.1 MB | Files copied to removable devices |
| email.csv | 2,629,979 | 11 | 1,299 MB | Emails sent by users |
| insiders.csv | 191 | 6 | 13.5 KB | Known malicious insiders (labels) |

The release is r4.2: `file.csv` and `email.csv` don't have an `activity` column (it was added in r5). The logs cover 1000 users from 2010-01-02 to 2011-05-17.

`email.csv` is too large to load at once, so it was inspected without the `content` column and the `content` column was checked in chunks of 500,000 rows. The cleaned email file was also written in chunks.

## 2. Missing values

| Dataset | Column | Missing | % |
|---|---|---|---|
| email | cc | 1,617,054 | 61.49 |
| email | bcc | 2,212,977 | 84.14 |

No other column in any file has missing values.

**Reason:** `cc` and `bcc` are optional. An email always has a `to` recipient (0 missing), but most emails don't have Cc or Bcc recipients, so the field is empty.

**Decision:** kept as empty. Imputing would create recipients that don't exist, and dropping the rows would remove most of the emails. Downstream, an empty `cc`/`bcc` means 0 recipients.

## 3. Duplicates

| Dataset | Rows before | Exact duplicates | Rows after |
|---|---|---|---|
| logon | 854,859 | 0 | 854,859 |
| device | 405,380 | 0 | 405,380 |
| file | 445,581 | 0 | 445,581 |
| email | 2,629,979 | 0 | 2,629,979 |
| insiders | 191 | 0 | 191 |

- Exact duplicates were checked on all columns. For email, each full row (including `content`) was hashed and duplicate hashes were counted.
- All `id` values are unique in every log.
- `device.csv` has 12 rows (6 pairs) that are identical except for `id` (same user, pc, time and activity). Since they have different event ids and it's possible for two events to happen in the same second, there is no evidence that they are the same event, so they were **kept**.

## 4. Data types

| Dataset | Column | Before | After |
|---|---|---|---|
| logon, device, file, email | date | str (`01/02/2010 06:49:00`) | datetime64 (`2010-01-02 06:49:00`) |
| insiders | start, end | str | datetime64 |
| insiders | dataset | float if read by default | str |
| email | size, attachments | int64 | int64 (no change) |

- Dates were parsed with the explicit format `%m/%d/%Y %H:%M:%S`. 0 invalid dates in the four logs.
- In `insiders.csv` some dates have leading zeros and some don't (`3/6/2010` vs `07/01/2010`). Both parse with the same format.
- One insiders row has a broken `start` value: `/21/2011 11:43:39` (user CDE1846, release 6.2). The month is missing so it can't be fixed. This row is removed by the release filter (section 6).
- `size` and `attachments` are already integers with no negative values.
- `id`, `user` and `pc` are kept as text because they are identifiers. `dataset` in insiders is kept as text because `4.2` is a release name.

## 5. Categorical values

| Dataset | Column | Values |
|---|---|---|
| logon | activity | Logon (470,591), Logoff (384,268) |
| device | activity | Connect (203,339), Disconnect (202,041) |
| insiders (r4.2) | scenario | 1 (30), 2 (30), 3 (10) |

- No case or spelling variants were found, so no values needed to be merged.
- All `user` values match `AAA0000` and all `pc` values match `PC-0000`.
- Whitespace was stripped from `user`, `pc` and `activity`. It changed 0 values.
- File names, email addresses and content were not changed.

## 6. insiders.csv

The file has insiders from 9 CERT releases (2, 3.1, 3.2, 4.1, 4.2, 5.1, 5.2, 6.1, 6.2). Only release 4.2 matches our logs, so the other rows were removed:

- 191 rows → **70 rows** (70 users)
- All 70 users exist in logon, device and email. 69 of them exist in file.csv.
- For all 70 rows `start <= end`, and all dates fall inside the logs' date range.

## 7. Summary of changes

| Dataset | Rows before | Rows after | Changes |
|---|---|---|---|
| logon | 854,859 | 854,859 | date → datetime |
| device | 405,380 | 405,380 | date → datetime |
| file | 445,581 | 445,581 | date → datetime |
| email | 2,629,979 | 2,629,979 | date → datetime, cc/bcc kept empty |
| insiders | 191 | 70 | start/end → datetime, filtered to r4.2 |

The raw data was already in good shape. Most of the work was checking it, and the actual changes were converting the dates and filtering the insiders file. Unusual values (big emails, many attachments, night activity) were not removed because that's the kind of behavior the project is trying to detect.

## 8. Output files

| File | Rows | Columns |
|---|---|---|
| data/cleaned/logon_clean.csv | 854,859 | 5 |
| data/cleaned/device_clean.csv | 405,380 | 5 |
| data/cleaned/file_clean.csv | 445,581 | 6 |
| data/cleaned/email_clean.csv | 2,629,979 | 11 |
| data/cleaned/insiders_clean.csv | 70 | 6 |

All files were reloaded after saving to check row counts, duplicates and types.

How to read them:

```python
logon = pd.read_csv("data/cleaned/logon_clean.csv", parse_dates=["date"])
insiders = pd.read_csv("data/cleaned/insiders_clean.csv", parse_dates=["start", "end"], dtype={"dataset": str})
```

`email_clean.csv` is about 1.3 GB, so it's better to use `usecols` (e.g. without `content`) or `chunksize`.
