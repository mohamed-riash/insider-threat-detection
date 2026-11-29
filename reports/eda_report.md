# Exploratory Data Analysis Report

Source: [`notebooks/03_eda.ipynb`](../notebooks/03_eda.ipynb), run on the cleaned CERT r4.2 logs in `data/cleaned/`.
All counts below come from that notebook's output.

## 1. Overview

| Log | Records | Users | Computers | Missing values | Duplicates |
| --- | ---: | ---: | ---: | --- | ---: |
| Logon | 854,859 | 1,000 | | none | 0 |
| Device (USB) | 405,380 | 265 | 971 | none | 0 |
| File | 445,581 | 264 | 956 | none | 0 |
| Email | 2,629,979 | 1,000 | 1,000 | Cc empty on 61.5%, Bcc on 84.1% (expected) | 0 |
| Insiders (r4.2) | 70 | 70 | | none | 0 |

Activity runs from 2 January 2010 to mid-May 2011. May 2011 is a partial month in every log, so monthly
totals for it are low by construction.

## 2. Logon activity

* 470,591 logons (55%) and 384,268 logoffs (45%). There are fewer logoffs because sessions are not always closed
  with a recorded logoff.
* Logons peak at 07:00-08:00 (about 147,000 and 140,000) and logoffs at 16:00-18:00, a clear working-day pattern.
* Weekend activity is small: about 10,000 events on each weekend day compared with 160,000-172,000 on weekdays.
* One computer, PC-4124, records 25,514 logon events, six times more than the next computer. It is a shared or
  service machine and should be read as context, not as one person's behaviour.

## 3. Removable devices (USB)

* Only 265 of the 1,000 users ever connect a removable device, so USB use is itself a distinguishing behaviour.
* Connect (203,339) and Disconnect (202,041) events nearly match. The largest per-user gap is 22 events.
* Use is very uneven: the mean is 1,530 events per user and the median 779. The most active user (AJF0370)
  has 8,502 events across 642 different computers, consistent with an IT or support role.
* Activity peaks at 14:00-15:00 and falls to under 1,000 events per hour between midnight and 06:00.

## 4. File copies

* 445,581 file events (files written to removable media) from 264 users on 956 computers.
* `.doc` files dominate (285,897), followed by `.pdf` (87,953). `.doc` is the most common type for 257 of the 264 users.
* Activity is heavily skewed: the mean is 1,688 events per user and the median 647. On computers the mean is 466
  and the median 24.
* Most users copy from a single computer (median 1), but a few use hundreds (AJF0370: 417).

## 5. Email

* 2,629,979 sent messages; every user sends from exactly one computer (a strict one-to-one mapping, unlike the
  device and file logs).
* Emails per user range from 34 to 12,034 (median 3,002), and about 5,260 emails are sent per day.
* Message size: median 28,455 bytes (range 6,182-141,909). 79% of messages have no attachment; at most 9.
* Most messages go to one recipient (mean 1.64 in To). Cc and Bcc are used less often.

## 6. Insiders

* 70 insiders: Scenario 1 (30), Scenario 2 (30) and Scenario 3 (10), each user appearing once.
* Incident length differs sharply by scenario: Scenario 1 lasts 0.4 to 261 hours (mean 127), Scenario 2
  lasts 1,058 to 1,403 hours (about two months), and Scenario 3 lasts 30 to 36 hours.
* Incidents start between June 2010 and April 2011.

## 7. Implications for the rest of the project

* **Aggregate to user-days.** Logon, device, file and email activity follow a strong weekday rhythm, so a daily
  profile per user is a natural unit, with explicit after-hours and weekend counts.
* **Compare users with themselves.** Volumes differ by orders of magnitude between users (and some machines are
  shared), so a global threshold alone would mostly flag naturally busy users. This motivated the personal
  baseline in the behavioural deviation score.
* **Expect short incidents.** Scenarios 1 and 3 last hours to days. Any user-level score that averages over a year
  will hide them, which is why the final user score is the peak day (see [methodology.md](methodology.md)).
* **Mind the missing web logs.** Scenario 1's upload to wikileaks.org is recorded in `http.csv`, which this project
  does not use.

## 8. Corrections to the notebook

Two of the written summaries in the notebook were corrected during review:

* The summary titled "Logon Dataset - EDA Findings" (cell 87) described the device log (Connect/Disconnect events)
  and is now titled "Device Dataset - EDA Findings", with the device record count.
* The insider duration summary (cell 105) reported hours as minutes.
