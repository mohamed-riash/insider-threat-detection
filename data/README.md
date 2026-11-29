# Data

The dataset is **not** stored in this repository. It is about 1.6 GB, and its terms of use do not allow
redistribution.

## Getting the data

1. Download **CERT Insider Threat Test Dataset, release r4.2** from Carnegie Mellon University's
   KiltHub repository (search for "CERT Insider Threat Test Dataset").
2. Copy these files from the r4.2 archive into `data/raw/`:

   ```text
   data/raw/logon.csv
   data/raw/device.csv
   data/raw/file.csv
   data/raw/email.csv
   data/raw/insiders.csv   (from the "answers" folder; it lists the insiders of every release)
   ```

3. Run `python -m insider_threat run --stage clean`, then `python -m insider_threat run`.

## Folders

| Folder | Contents | Written by |
| --- | --- | --- |
| `raw/` | The original CSV files, never modified | You |
| `cleaned/` | Validated, de-duplicated logs with ISO timestamps (`*_clean.csv`, about 1.6 GB) | `clean` stage / notebook 02 |
| `features/` | `user_daily_features.csv`: one row per user per day (330,452 rows) | `features` stage / notebook 04 |

All three folders are ignored by Git. Everything the dashboard needs is in `results/`, which is committed
through Git LFS, so the API and dashboard run without the dataset.
